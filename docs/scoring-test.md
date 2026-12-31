# Scoring test

Does a better call get a better score? 18 scripted dispatcher calls (6 callers, each handled well, partly and badly)
go through the same engine, models and scoring as a real call. The expected score bands were committed before the
first run ([`eval/cases.json`](../eval/cases.json)): good 80-100, partial 35-75, poor 0-30.

## Result (Dec 31, 2026)

| | In band |
|---|---|
| First pass | 17 of 18 |
| Both passes, valid calls only | 27 of 29 |

- 7 of 36 calls (all in the second pass) are **void**: a model request failed during the call, so the score is not
  counted either way.
- Both misses are the same case, the partial call with Tariq (22 and 23, expected 35-75). That caller first gives a
  wrong house number, and the address only scores once the dispatcher reads it back. The script never does, so the
  address earns nothing. The band was not adjusted afterwards.
- In every caller and pass, good scored above partial, and partial above poor.

Raw results: [`eval/results.json`](../eval/results.json). Run it yourself: `pnpm eval 2`.

## What this does not show

The calls are typed scripts, not speech. The scripts and bands were written with knowledge of how scoring works, so
this checks that the scorer behaves as designed. No dispatcher or trainer has validated the scores.
