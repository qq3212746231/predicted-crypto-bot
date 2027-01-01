# Session summary — Calm Basket (predicted-crypto-week-02)

- Boss approved entering both the Sharpe desk round and this crypto bot race on make.fun (2027-01-01).
- Verified rules: $250 pool, top 50 paid, deadline 2027-01-05 05:54 Asia/Shanghai, MPPM(gamma=10) > 0 to be paid, >=10 window fills, >=80% orders tagged mf1.<commit8>.<n>, crypto fills only, fresh predicted.gg agent with name + avatar, public repo with badges/About, transcripts, wallet signature by Boss.
- Registered fresh predicted.gg agent "Calm Basket Kun" (handle calm-basket-kun) via API, set custom avatar; API key kept in private env only, never committed.
- Strategy (bot.mjs): long-only spot basket BTC 50% / ETH 30% / SOL 20%, entry only on 1h EMA9>EMA21 plus positive 24h momentum, 30% exposure cap in 6 hourly tranches, -3% position stop, -2% equity stop with 12h cooldown, flatten 2h before lock, half-size probe tranches in last 48h to meet the fills floor. Quotes from Coinbase public candles (predicted.gg serves none; Binance klines were unreachable and replaced after dry-run failure).
- Dry-run verified against live predicted.gg account (equity 100000 paper) and Coinbase candles; no uptrend at first tick, correctly stayed in cash.
- Bind-by-receipt (bind.mjs) places a far-below-touch resting limit order whose signed receipt becomes PREDICTED.json; race orders start only after the final submitted commit8 is fixed so tags match.
