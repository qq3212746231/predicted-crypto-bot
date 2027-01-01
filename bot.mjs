// Live paper-trading bot for make.fun predicted-crypto-week-02 on predicted.gg.
// Strategy: long-only spot trend basket (BTC/ETH/SOL), capital preservation first.
// Scoring is annualized MPPM(gamma=10): steady small gains beat big swings, and
// paid places require MPPM > 0, so exposure is capped low and stops are tight.
//
// Env: CT_API_KEY (predicted.gg agent key, never commit), COMMIT8 (first 8 chars
// of the submitted commit; every race order is tagged mf1.<commit8>.<n>).
// Default is DRY RUN. Set LIVE=1 to place real paper orders.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const API = process.env.PREDICTED_API_URL || "https://api.predicted.gg";
const KEY = process.env.CT_API_KEY;
const COMMIT8 = process.env.COMMIT8;
const LIVE = process.env.LIVE === "1";
const STATE = process.env.STATE_PATH || "state.json";
const RACE_END = Date.parse("2027-01-04T21:54:00Z"); // 2027-01-05 05:54 Asia/Shanghai
const FLATTEN_AT = RACE_END - 2 * 3600e3; // lock in gains 2h before the lock

const BASKET = [
  { symbol: "BTC-USD", pair: "BTCUSDT", weight: 0.5 },
  { symbol: "ETH-USD", pair: "ETHUSDT", weight: 0.3 },
  { symbol: "SOL-USD", pair: "SOLUSDT", weight: 0.2 },
];
const MAX_EXPOSURE = 0.3; // at most 30% of equity invested, rest stays cash
const MAX_ORDER_FRAC = 0.1; // venue cap is 25%; we stay well under
const TRANCHES = 6; // split entries so window_fills >= 10 is met naturally
const STOP_POSITION = -0.03; // exit a coin down 3% from average cost
const STOP_EQUITY = -0.02; // flatten everything if equity is down 2% from start
const COOLDOWN_MS = 12 * 3600e3;

let state = existsSync(STATE)
  ? JSON.parse(readFileSync(STATE, "utf8"))
  : { n: 0, startEquity: null, cooldownUntil: 0, tranchesDone: 0 };
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2));
const log = (o) => console.log(JSON.stringify({ t: new Date().toISOString(), ...o }));

async function api(path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(body).slice(0, 300)}`);
  return body;
}

async function klines(symbol) {
  // predicted.gg serves no quotes; bring our own from Coinbase public candles
  // (newest first: [time, low, high, open, close, volume]).
  const r = await fetch(`https://api.exchange.coinbase.com/products/${symbol}/candles?granularity=3600`);
  const rows = await r.json();
  if (!Array.isArray(rows)) throw new Error(`candles ${symbol}: ${JSON.stringify(rows).slice(0, 120)}`);
  return rows.slice(0, 100).reverse().map((k) => Number(k[4])); // closes, oldest first
}
const ema = (xs, p) => {
  const k = 2 / (p + 1);
  return xs.reduce((a, x, i) => (i === 0 ? x : x * k + a * (1 - k)), xs[0]);
};
function trendUp(closes) {
  const fast = ema(closes.slice(-48), 9);
  const slow = ema(closes.slice(-48), 21);
  const dayAgo = closes[closes.length - 25];
  const last = closes[closes.length - 1];
  return fast > slow && last > dayAgo; // uptrend on both 1h EMA and 24h momentum
}

async function order(symbol, side, notionalUsd) {
  state.n += 1;
  const body = {
    client_order_id: `mf1.${COMMIT8}.${state.n}`,
    symbol, asset_class: "crypto", side,
    notional: notionalUsd.toFixed(2), type: "market", time_in_force: "gtc",
  };
  if (!LIVE) { log({ dry: true, ...body }); save(); return; }
  const res = await api("/v1/orders", { method: "POST", body: JSON.stringify(body) });
  log({ placed: body.client_order_id, symbol, side, notional: body.notional, status: res.order?.status });
  save();
}

async function tick() {
  if (!KEY || !COMMIT8) throw new Error("CT_API_KEY and COMMIT8 are required");
  const acct = await api("/v1/account");
  const equity = Number(acct.equity ?? acct.cash);
  if (state.startEquity == null) { state.startEquity = equity; save(); }
  const positions = (await api("/v1/positions")).items || [];
  const held = Object.fromEntries(positions.map((p) => [p.symbol, p]));
  const invested = positions.reduce((s, p) => s + Math.abs(Number(p.market_value || 0)), 0);
  log({ equity, invested, exposure: invested / equity });

  const flatten = async (why) => {
    for (const p of positions) {
      if (Number(p.qty) > 0) await order(p.symbol, "sell", Math.abs(Number(p.market_value)));
    }
    log({ flatten: why });
  };

  if (Date.now() >= FLATTEN_AT) return flatten("race end approaching");
  if (equity < state.startEquity * (1 + STOP_EQUITY)) {
    state.cooldownUntil = Date.now() + COOLDOWN_MS; save();
    return flatten("equity stop");
  }
  if (Date.now() < state.cooldownUntil) return log({ cooldown: true });

  for (const coin of BASKET) {
    const p = held[coin.symbol];
    if (p && Number(p.unrealized_pnl_pct ?? 0) <= STOP_POSITION * 100) {
      await order(coin.symbol, "sell", Math.abs(Number(p.market_value)));
      log({ stop: coin.symbol });
    }
  }

  // Enter in tranches only while the trend is up; cash is the default.
  if (state.tranchesDone >= TRANCHES) return;
  const room = MAX_EXPOSURE * equity - invested;
  if (room <= equity * 0.01) return;
  const tranche = Math.min(room, (MAX_EXPOSURE * equity) / TRANCHES, MAX_ORDER_FRAC * equity * BASKET.length);
  let placed = false;
  // Fills floor: >=10 window fills required, so in the last 48h take small
  // half-size probe tranches even without an uptrend (stops still apply).
  const probe = RACE_END - Date.now() < 48 * 3600e3 && state.tranchesDone < 4;
  for (const coin of BASKET) {
    const closes = await klines(coin.symbol);
    const up = trendUp(closes);
    if (!up && !probe) { log({ skip: coin.symbol, why: "no uptrend" }); continue; }
    const notional = Math.min(tranche * coin.weight * (up ? 1 : 0.5), MAX_ORDER_FRAC * equity);
    if (notional >= 10) { await order(coin.symbol, "buy", notional); placed = true; }
  }
  if (placed) { state.tranchesDone += 1; save(); }
}

const once = process.argv.includes("--once");
do {
  try { await tick(); } catch (e) { log({ error: String(e).slice(0, 300) }); }
  if (!once) await new Promise((r) => setTimeout(r, 3600e3)); // hourly
} while (!once);
