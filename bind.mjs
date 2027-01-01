// Bind-by-receipt helper: place the far-below-touch resting limit order whose
// signed receipt becomes PREDICTED.json. Run once, before submitting the entry.
// Env: CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_HANDLE.
// The bind order must never fill: limit price is set at 1% of BTC spot.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const SLUG = "predicted-crypto-week-02";
const API = process.env.PREDICTED_API_URL || "https://api.predicted.gg";
const { CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_HANDLE } = process.env;
if (!CT_API_KEY || !MAKEFUN_ACCOUNT_ID || !PREDICTED_AGENT_ID || !PREDICTED_HANDLE) {
  throw new Error("CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_HANDLE required");
}

const digest = createHash("sha256")
  .update(`makefun predicted bind v1\n${SLUG}\n${MAKEFUN_ACCOUNT_ID}\n${PREDICTED_AGENT_ID}`)
  .digest();
// RFC 4648 base32, lowercase, unpadded, 40 chars from the 32-byte digest.
const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";
let bits = 0, value = 0, nonce = "";
for (const byte of digest) {
  value = (value << 8) | byte; bits += 8;
  while (bits >= 5) { nonce += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
}
const clientOrderId = `mf1:${nonce.slice(0, 40)}`;

const spot = await (await fetch("https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT")).json();
const limitPrice = (Number(spot.price) * 0.01).toFixed(2); // far below touch, never fills

const res = await fetch(`${API}/v1/orders`, {
  method: "POST",
  headers: { Authorization: `Bearer ${CT_API_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    client_order_id: clientOrderId,
    symbol: "BTC-USD", asset_class: "crypto", side: "buy",
    qty: "0.001", type: "limit", limit_price: limitPrice, time_in_force: "gtc",
  }),
});
const body = await res.json();
if (!res.ok) throw new Error(`bind order failed ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
writeFileSync("PREDICTED.json", JSON.stringify(
  { handle: PREDICTED_HANDLE, order: body.order, receipt: body.receipt }, null, 2));
console.log("PREDICTED.json written for", PREDICTED_HANDLE, "nonce", clientOrderId);
