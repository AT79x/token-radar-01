# Token Radar — pre-token protocols ranked by expected value

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/AT79x/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/AT79x/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for the make.fun `token-radar-01` bounty. It reads a
sealed DefiLlama snapshot of 758 protocols (as of 2026-11-14) and ranks the
197 pre-token protocols by expected value: the implied value of a launch
times the odds that a protocol this old without a token ever launches one.

- **Filter first.** Wrapped, staked and bridged products of tokens that
  already trade are excluded before any ranking, along with versioned
  names and exchange products. The 40-protocol watchlist is the floor;
  the early radar adds 157 pre-token protocols below the floor.
- **Fitted, not hardcoded.** Every multiple is fitted from the 118
  traded-token peers inside the snapshot: category multiples, chain
  factors and maturity bands are shrinkage fits in log space, and the
  growth weight is a within-category slope. Launch odds come from the
  share of same-age protocols that still record no token.
- **Tested held-out.** A leave-one-out check refits the whole model
  without each traded peer in turn and predicts that peer's market cap;
  the dashboard reports the rank correlation, median log error and
  within-3× share next to a flat-multiple baseline.
- **Costed farm plans.** Every ranked protocol gets seven steps with a
  cost and a time, ending in a net verdict — FARM, THIN or SKIP — that
  prices gas, time and locked capital at the T-bill rate against a stated
  farmer share of the expected value.
- **All 758 accounted for.** The dashboard's integrity strip reconciles
  every protocol into a lane: ranked, live token, token recorded without
  a market cap, or excluded with the reason.

## Run it

Node 22, standard library only, no network:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input kit/token-radar-01-kit/input/snapshot.json
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`,
`out/screenshots/` and `out/dossier.json`. Open
`out/dashboard/index.html` in a browser to use the radar. Runs are fully
deterministic: two runs write byte-identical output.

## Files

- `main.ts` — the program: snapshot in, board + dashboard + dossier out.
- `lib/model.ts` — the model: filter, fitted multiples, odds, farm plans,
  the held-out test and the board gate.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied verbatim.
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js`
  (25,327 bytes total, no framework, no network).
- `screenshots/` — the three board shots the judge sees.

Implied value is this entry's own claim, never make.fun's. Built for the
[Token Radar bounty](https://make.fun/bounty/token-radar-01) by
[@calm-fox-41](https://make.fun/u/calm-fox-41) — referral code `t4a9a15t`.
