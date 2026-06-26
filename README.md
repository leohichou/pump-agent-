# Pump Agent

Pump Agent is a local, read-only prototype for scanning Solana/Pump.fun-style token feeds.

It does not connect to Phantom, store keys, sign transactions, or place trades. It is designed for:

- market scoring
- risk filtering
- watch/avoid/paper-buy alerts
- paper-trading simulation
- exporting an analysis report
- fetching live read-only Pump.fun token data through a local proxy

## Open It

For sample/import-only mode, open `index.html` in a browser.

For live Pump.fun data, run:

```bash
node server.mjs
```

Then open:

```text
http://127.0.0.1:8787/
```

The live feed uses `https://frontend-api-v3.pump.fun/coins` through the local server. That public endpoint can change or rate-limit without notice.

## Import Format

Use the `Import JSON feed` button with an array of token objects, or an object shaped like `{ "tokens": [...] }`.

Useful fields:

```json
{
  "name": "TOKEN",
  "symbol": "TOK",
  "mint": "MintAddress",
  "ageMinutes": 42,
  "liquiditySol": 62,
  "volume5mSol": 18,
  "volume1hSol": 96,
  "priceChange5mPct": 24,
  "priceChange1hPct": 118,
  "topHolderPct": 11,
  "devHoldingPct": 4,
  "uniqueHolders": 730,
  "buySellRatio": 1.38,
  "mintAuthority": false,
  "freezeAuthority": false,
  "website": true,
  "socialScore": 68,
  "priceSol": 0.0000018
}
```

## Real Trading Safety

Do not give any bot your Phantom seed phrase or private key. If you later add real transaction creation, keep it human-confirmed through Phantom and test with a burner wallet funded with a tiny amount.

Live Pump.fun rows do not include complete holder concentration, dev holding, or short-window volume fields. The dashboard marks those as unavailable and keeps live signals conservative.
