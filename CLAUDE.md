# Open Power Lab: the website

Market intelligence for Ireland's all-island electricity market (I-SEM), at https://theopenpowerlab.com. Observable Framework pages in `src/`, data files made by `scripts/`. `README.md` says how it fits together; read it first.

This repository is public, and so is everything it ships. Keep private matters out of the code, comments, commits and pull requests, this file included.

## How changes happen

1. Work on a branch from an up-to-date `origin/main`. Never commit to `main`.
2. Run the checks below, then open a pull request.
3. **Nab merges. Never merge, and never turn on auto-merge.** `main` goes live at the next daily build, usually within hours, so merging is publishing.
4. No attribution lines anywhere: no `Co-Authored-By`, no "Generated with" footers.

Scheduled agents also follow the rules in their own desk repository. Where the two differ, the stricter one applies.

## Checks

GitHub runs these on every pull request (`.github/workflows/tests.yml`). To run them here, with isem-data set up at `~/Developer/isem-data`:

```bash
~/Developer/isem-data/.venv/bin/pip install -r scripts/requirements-test.txt   # once
~/Developer/isem-data/.venv/bin/python -m pytest -q scripts
node --test scripts/*.test.mjs
npx observable build   # every page; run scripts/export_live.py first if src/forecasts/data/live/ is missing
```

- **Fix the cause of a failing test. Don't loosen the test to make it pass.** If the test itself is wrong, say so in the pull request.
- **When a mistake gets through, add a test that would have caught it**, in the same pull request as the fix.
- After changing a page, open it (`npm run dev`), at phone width too. A page can build and still be blank.

## "Done" means

The pull request says, in plain English and briefly:

- what changed for a reader of the site;
- what you ran to check it, and what came back;
- **what you didn't check**;
- any decision you made that Nab might have made differently.

If a figure on the site changes, give one worked example: the farm or day, the old and new figure, and the sum behind it from the source, so it can be repeated by hand.

## Numbers

- **Times are UTC in the data and Irish on the page.** A trading day runs 23:00 to 23:00 Irish time, so it has 46 half-hours when the clocks go forward and 50 when they go back. Never assume 48.
- **A zero may be a missing reading.** Farm-days marked `left_out` rest on readings we don't trust: keep them out of totals, rankings and "worst day" claims.
- **MW is power, MWh is energy.** A half-hour at 100 MW is 50 MWh.
- **Lost energy isn't lost income.** The € value is the energy at day-ahead prices, not what an owner lost.
- **Constraint** is the local grid being full. **Curtailment** is an island-wide limit. The total is dispatch down.
- Before saying something is unusual, or that a forecast was wrong, check the range it was given with and the figure for the same period before.

## What the site may show

- **Ship only what a page shows.** `scripts/public_data.py` lists the fields allowed in the data files; a new field stays out until it's added there. Don't add bulk history or downloads.
- Page text gives findings. It doesn't name forecasting models, their inputs or source report codes, or discuss faults in the data. Public names for the forecasts are in `scripts/public_names.py`.
- Keep the source and licence credits, the "not affiliated" line and the word "estimates".
- Don't name a company or farm as badly run. Say what was measured.

## Words

- Plain English and short sentences. Write as a firm: "we", never "independent".
- "Dispatch down" as two words on the page (the folders keep the hyphen).
- Don't invent staff, clients or credentials. No hype.

## Files with one owner

| File | Changed by |
|---|---|
| `src/news/items.json` | the News desk's `news/...` pull requests |
| `src/generation/dispatch-down/commentary.json` | the Dispatch down analyst's `dispatch-down/...` pull requests |
| `src/**/data/`, `src/data/` | `npm run update-data`, never by hand |

`scripts/content.test.mjs` checks the shape of the first two. Whether they're true is for the person merging.
