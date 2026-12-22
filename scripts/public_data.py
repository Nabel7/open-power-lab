"""Cut the site's data files down to what its pages show.

The built site is public, data files included. This runs last in update-data.sh, after the
pipeline has written its files, and keeps only the fields listed here: a field added to the
pipeline later stays out of the site until it is added to a list. Safe to run twice.

    python scripts/public_data.py
"""

import json
import sys
from pathlib import Path

import pandas as pd

SRC = Path(__file__).resolve().parent.parent / "src"
DISPATCH = "generation/dispatch-down/data"
WIND = "forecasts/data/wind-forecast"

ENERGY = [
    "produced_mwh", "constraint_mwh", "curtailment_mwh", "lost_mwh", "dispatch_down_pct",
    "lost_value_eur", "half_hours", "held_down_half_hours",
]
RENAME = {"uncorrected_zero": "left_out", "uncorrected_zero_days": "left_out_days"}

CSV = {
    f"{DISPATCH}/daily.csv": ["day", "region", *ENERGY],
    f"{DISPATCH}/monthly.csv": ["month", "region", *ENERGY, "days_with_data", "days_in_month"],
    f"{DISPATCH}/farm_daily.csv": ["unit", "day", *ENERGY, "left_out"],
    f"{DISPATCH}/farm_monthly.csv": ["unit", "month", *ENERGY],
    f"{DISPATCH}/farms.csv": [
        "unit", "farm_id", "farm_name", "semo_name", "technology", "company", "region",
        "first_day", "last_day", *ENERGY,
    ],
    f"{DISPATCH}/farm_locations.csv": ["unit", "farm_name", "lat", "lon", "capacity_mw", "located_by"],
    f"{WIND}/halfhours.csv": [
        "timestamp_utc", "day", "day_ahead_mw", "available_mw", "output_mw", "latest_mw", "latest_hours_ahead",
    ],
}
JSON = {
    f"{DISPATCH}/meta.json": [
        "built_at_utc", "first_day", "last_day", "missing_days", "partial_days", "farms", "credit", "map_credit",
    ],
    f"{DISPATCH}/history_meta.json": [
        "built_at_utc", "workbook", "workbook_url", "first_month", "last_month", "season_level_year", "season_wind_cf_pct",
    ],
    f"{WIND}/meta.json": [
        "built_at_utc", "first_day", "last_day", "days", "farms", "day_ahead", "latest", "against_output", "mae_by_day_ahead",
    ],
}
FARM = [
    "id", "name", "technology", "regions", "companies", "units", "first_day", "last_day", "lat", "lon",
    "capacity_mw", "left_out_days", "monthly", "daily", "hours", "recent",
]
ROWS = {  # the fields inside a farm's lists
    "units": ["unit", "semo_name", "company", "lost_mwh"],
    "monthly": ["month", *ENERGY],
    "daily": ["day", *ENERGY],
    "hours": ["month", "hour", "constraint_mwh", "curtailment_mwh", "half_hours", "held_down_half_hours"],
}
RECENT = ["start", "available_mw", "output_mw", "reason"]


def pick(record: dict, fields: list[str]) -> dict:
    record = {RENAME.get(k, k): v for k, v in record.items()}
    return {k: record[k] for k in fields if k in record}


def public_csv(path: Path, fields: list[str]) -> None:
    table = pd.read_csv(path, dtype=str, keep_default_na=False).rename(columns=RENAME)
    if "located_by" in table:  # where a position comes from, not how it was matched
        table["located_by"] = table["located_by"].map(lambda v: "OpenStreetMap" if v else "")
    table[[f for f in fields if f in table]].to_csv(path, index=False)


def public_farm(farm: dict) -> dict:
    farm = pick(farm, FARM)
    for name, fields in ROWS.items():
        farm[name] = [pick(row, fields) for row in farm.get(name, [])]
    farm["recent"] = pick(farm.get("recent", {}), RECENT)
    return pick(farm, FARM)  # the same order every time


def main(src: Path = SRC) -> None:
    for name, fields in CSV.items():
        public_csv(src / name, fields)
    for name, fields in JSON.items():
        path = src / name
        path.write_text(json.dumps(pick(json.loads(path.read_text()), fields), indent=2) + "\n")
    for path in sorted((src / DISPATCH / "farms").glob("*.json")):
        path.write_text(json.dumps(public_farm(json.loads(path.read_text()))) + "\n")


if __name__ == "__main__":
    main(*(Path(a) for a in sys.argv[1:]))
