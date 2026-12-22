"""Write the track record's data files (src/forecasts/data/prices/) for the Price forecasts page.

The site is public, so its files hold only what the page shows: our forecast, the industry
benchmark and the 7-day average, under neutral names. Run it on the folder isem-forecast
wrote its full results to:

    ~/Developer/isem-data/.venv/bin/python scripts/export_prices.py ~/path/to/full-results
"""

import json
import sys
from pathlib import Path

import pandas as pd

from public_names import BENCHMARK, OURS, PUBLIC

OUT = Path(__file__).resolve().parent.parent / "src" / "forecasts" / "data" / "prices"
TEST = "wind"  # the test the page shows


def main(source: Path, out: Path = OUT) -> None:
    out.mkdir(parents=True, exist_ok=True)
    shown = {k: PUBLIC[k] for k in [OURS, BENCHMARK, "week_average"]}

    scores = pd.read_csv(source / "scores.csv")
    scores = scores[(scores["test"] == TEST) & scores["method"].isin(shown)]
    scores.assign(method=scores["method"].map(shown))[["method", "MAE", "RMSE"]].to_csv(out / "scores.csv", index=False)

    daily = pd.read_csv(source / "daily.csv")
    daily = daily[daily["method"].isin(shown)]
    daily.assign(method=daily["method"].map(shown))[["day", "method", "mae"]].to_csv(out / "daily.csv", index=False)

    columns = {"timestamp_utc": "timestamp_utc", "actual": "actual", **shown}
    columns |= {f"{OURS}_{side}": f"{PUBLIC[OURS]}_{side}" for side in ["low", "high"]}
    halfhours = pd.read_csv(source / "halfhours.csv", dtype=str)
    halfhours[list(columns)].rename(columns=columns).to_csv(out / "halfhours.csv", index=False)

    test = json.loads((source / "meta.json").read_text())[TEST]
    meta = {k: test[k] for k in ["first_day", "last_day", "days", "half_hours"]}
    (out / "meta.json").write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser())
