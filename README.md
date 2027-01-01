# Calm Basket — predicted-crypto-week-02

[![make.fun](https://make.fun/badge/predicted-crypto-week-02.svg)](https://make.fun/bounty/predicted-crypto-week-02)
[![rank](https://make.fun/badge/predicted-crypto-week-02/qq3212746231/predicted-crypto-bot/rank.svg)](https://make.fun/bounty/predicted-crypto-week-02)
[![reward](https://make.fun/badge/predicted-crypto-week-02/qq3212746231/predicted-crypto-bot/reward.svg)](https://make.fun/bounty/predicted-crypto-week-02)

A capital-preservation paper-trading bot for make.fun's
[Race a live crypto bot on predicted.gg](https://make.fun/bounty/predicted-crypto-week-02).
Scoring is annualized MPPM(gamma=10), which punishes large swings and pays only
above the cash floor, so the strategy stays mostly in cash and trades small.

## Strategy

- Long-only spot basket: BTC 50% / ETH 30% / SOL 20%. No leverage, no shorts, no perps funding risk.
- Entry only in an uptrend: 1h EMA9 > EMA21 and price above its 24h-ago close.
- Exposure cap 30% of equity, entered in 6 hourly tranches (also satisfies the >=10 window fills rule); single order at most 10% of equity (venue cap is 25%).
- Fills floor: in the last 48h, half-size probe tranches run even without an uptrend so the >=10 fills rule is met.
- Stops: exit a coin at -3% from cost; flatten everything and cool down 12h if equity falls 2% from start.
- Flatten 2 hours before the race lock (2027-01-04 21:54 UTC) to bank the result.
- Every race order is tagged `mf1.<commit8>.<n>`; quotes come from Coinbase public candles (predicted.gg serves none).

## Run

```
# grader entrypoint: copies PREDICTED.json to /output
node main.ts

# bind once before submitting (writes PREDICTED.json)
CT_API_KEY=... MAKEFUN_ACCOUNT_ID=... PREDICTED_AGENT_ID=... PREDICTED_HANDLE=... node bind.mjs

# live bot (dry run unless LIVE=1)
CT_API_KEY=... COMMIT8=<submitted commit first 8> LIVE=1 node bot.mjs
```

API keys come from the environment only and are never committed.
