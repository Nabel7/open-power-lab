"""Cut the site's data files down to what its pages show.

The built site is public, data files included. This runs last in update-data.sh, after the
pipeline has written its files, and keeps only the fields listed here: a field added to the
pipeline later stays out of the site until it is added to a list. Safe to run twice.

It also keeps the detailed history out: every farm's day-by-day figures are turned into the
totals the pages show, and half-hourly files are cut to their latest days.

    python scripts/public_data.py
"""

import json
import sys
from pathlib import Path

import pandas as pd

SRC = Path(__file__).resolve().parent.parent / "src"
DISPATCH = "generation/dispatch-down/data"
WIND = "forecasts/data/wind-forecast"
PRICES = "forecasts/data/prices"
LIVE = "forecasts/data/live"
BATTERIES = "data/batteries"

FARM_DAYS = 30  # days of daily figures on a farm's page
PICKER_DAYS = 30  # days a page's day picker offers, plus the worst one
FLEET_DAYS = 28  # days of half-hourly battery figures (the weekly charts use four weeks)
# A day isn't quoted as one of the worst if farm-days we leave out are more than this share
# of the energy lost that day.
LEFT_OUT_SHARE = 0.05

ENERGY = [
    "produced_mwh", "constraint_mwh", "curtailment_mwh", "lost_mwh", "dispatch_down_pct",
    "lost_value_eur", "half_hours", "held_down_half_hours",
]
RENAME = {"uncorrected_zero": "left_out", "uncorrected_zero_days": "left_out_days"}

CSV = {
    f"{DISPATCH}/daily.csv": ["day", "region", *ENERGY],
    f"{DISPATCH}/monthly.csv": ["month", "region", *ENERGY, "days_with_data", "days_in_month"],
    f"{DISPATCH}/farm_monthly.csv": ["unit", "month", *ENERGY, "days", "left_out"],
    f"{DISPATCH}/farm_week.csv": [
        "unit", "produced_mwh", "lost_mwh", "lost_value_eur", "half_hours", "held_down_half_hours",
        "days_held_throughout", "before_produced_mwh", "before_lost_mwh", "left_out",
    ],
    f"{DISPATCH}/farms.csv": [
        "unit", "farm_id", "farm_name", "semo_name", "technology", "company", "region",
        "first_day", "last_day", "produced_mwh", "lost_mwh",
    ],
    f"{DISPATCH}/farm_locations.csv": ["unit", "farm_name", "lat", "lon", "capacity_mw", "located_by"],
    f"{WIND}/halfhours.csv": [
        "timestamp_utc", "day", "day_ahead_mw", "available_mw", "output_mw", "latest_mw", "latest_hours_ahead",
    ],
}
JSON = {
    f"{DISPATCH}/meta.json": [
        "built_at_utc", "first_day", "last_day", "missing_days", "partial_days", "farms", "not_quoted",
        "curtailment_by_hour", "credit", "map_credit",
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
    "capacity_mw", "rank", "of", "left_out", "totals", "monthly", "daily", "hours", "recent",
]
ROWS = {  # the fields inside a farm's lists
    "units": ["unit", "semo_name", "company", "lost_mwh"],
    "monthly": ["month", *ENERGY],
    "daily": ["day", "constraint_mwh", "curtailment_mwh"],
    "hours": ["hour", "constraint_mwh", "curtailment_mwh", "half_hours", "held_down_half_hours"],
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


def read(path: Path) -> pd.DataFrame:
    return pd.read_csv(path).rename(columns=RENAME)


def flag(table: pd.DataFrame) -> pd.Series:
    if "left_out" not in table:
        return pd.Series(False, index=table.index)
    return table["left_out"].astype(str).str.lower().eq("true")


def share_down(table: pd.DataFrame) -> pd.Series:
    available = table["lost_mwh"] + table["produced_mwh"]
    return (100 * table["lost_mwh"] / available.where(available > 0)).round(3)


SUMS = [c for c in ENERGY if c != "dispatch_down_pct"]


def farm_months(daily: pd.DataFrame) -> pd.DataFrame:
    """Each unit's months, from the days we keep: `days` of them, and `left_out` not kept."""
    daily = daily.assign(month=daily["day"].str[:7])
    keys = ["unit", "month"]
    table = daily.groupby(keys).agg(left_out=("left_out", "sum")).astype(int)
    kept = daily[~daily["left_out"]].groupby(keys)
    table = table.join(kept[SUMS].sum().round(3)).join(kept.size().rename("days")).fillna(0)
    table["dispatch_down_pct"] = share_down(table)
    whole = ["days", "left_out", "half_hours", "held_down_half_hours"]
    return table.astype(dict.fromkeys(whole, int)).reset_index()


def farm_week(daily: pd.DataFrame, island: pd.DataFrame) -> pd.DataFrame:
    """Each unit's latest week (the island's latest seven days) and the four weeks before it."""
    week = sorted(island["day"])[-7:]
    base = (pd.Timestamp(week[0]) - pd.Timedelta(days=28)).strftime("%Y-%m-%d")
    daily = daily[(daily["day"] >= base) & (daily["day"] <= week[-1])]
    kept = daily[~daily["left_out"]]
    now, before = kept[kept["day"] >= week[0]], kept[kept["day"] < week[0]]
    throughout = (now["half_hours"] > 0) & (now["held_down_half_hours"] == now["half_hours"])
    table = daily.groupby("unit").agg(left_out=("left_out", "sum")).astype(int)
    table = table.join(now.groupby("unit")[["produced_mwh", "lost_mwh", "lost_value_eur", "half_hours", "held_down_half_hours"]].sum())
    table = table.join(throughout.groupby(now["unit"]).sum().rename("days_held_throughout"))
    table = table.join(before.groupby("unit")[["produced_mwh", "lost_mwh"]].sum().add_prefix("before_"))
    return table.fillna(0).round(3).reset_index()


def days_not_quoted(daily: pd.DataFrame, island: pd.DataFrame, meta: dict) -> list[str]:
    """Days to keep out of "worst day" figures: missing, partial, or resting on days we leave out."""
    out = daily[daily["left_out"]].groupby("day")["lost_mwh"].sum()
    lost = island.set_index("day")["lost_mwh"]
    share = out.reindex(lost.index).fillna(0) / lost.where(lost > 0)
    return sorted({*meta.get("partial_days", []), *meta.get("missing_days", []), *share.index[share > LEFT_OUT_SHARE]})


def farm_totals(src: Path) -> None:
    """Turn every farm's day-by-day figures into what the pages show, then delete them."""
    folder = src / DISPATCH
    source = folder / "farm_daily.csv"
    if not source.exists():
        return  # done already
    daily = read(source)
    daily["left_out"] = flag(daily)
    island = read(folder / "daily.csv").query("region == 'ALL'")
    farm_months(daily).to_csv(folder / "farm_monthly.csv", index=False)
    farm_week(daily, island).to_csv(folder / "farm_week.csv", index=False)

    # Rank by energy lost. A farm's day is left out if any of its units is flagged that day.
    farms = read(folder / "farms.csv")
    daily["farm_id"] = daily["unit"].map(farms.set_index("unit")["farm_id"])
    out = daily.groupby(["farm_id", "day"])["left_out"].transform("any")
    unit_lost = daily[~out].groupby("unit")["lost_mwh"].sum()
    by_farm = farms["unit"].map(unit_lost).fillna(0).groupby(farms["farm_id"], sort=False).sum()
    ranks = {farm: i + 1 for i, farm in enumerate(by_farm.sort_values(ascending=False, kind="stable").index)}

    curtailed: dict[str, list[float]] = {}  # by month and Irish hour, all wind farms
    for path in sorted((folder / "farms").glob("*.json")):
        farm = {RENAME.get(k, k): v for k, v in json.loads(path.read_text()).items()}
        if farm.get("technology") == "wind":
            for row in farm["hours"]:
                hours = curtailed.setdefault(row["month"], [0.0] * 24)
                hours[row["hour"]] += row["curtailment_mwh"] or 0
        path.write_text(json.dumps(farm_page(farm, ranks, unit_lost)) + "\n")

    path = folder / "meta.json"
    meta = json.loads(path.read_text())
    meta["not_quoted"] = days_not_quoted(daily, island, meta)
    meta["curtailment_by_hour"] = {m: [round(v, 1) for v in hours] for m, hours in sorted(curtailed.items())}
    path.write_text(json.dumps(meta))
    source.unlink()


def farm_page(farm: dict, ranks: dict, unit_lost: pd.Series) -> dict:
    left_out = set(farm.get("left_out_days", []))
    days = pd.DataFrame(farm["daily"], columns=["day", *ENERGY])
    days = days[~days["day"].isin(left_out)]
    months = days.groupby(days["day"].str[:7].rename("month"))[SUMS].sum().round(3)
    months["dispatch_down_pct"] = share_down(months)
    recent = (pd.Timestamp(farm["last_day"]) - pd.Timedelta(days=FARM_DAYS - 1)).strftime("%Y-%m-%d")
    hours = pd.DataFrame(farm["hours"], columns=["month", *ROWS["hours"]]).drop(columns="month")
    records = lambda table: json.loads(table.to_json(orient="records", double_precision=3))
    farm |= {
        "rank": ranks.get(farm["id"]),
        "of": len(ranks),
        "left_out": len(left_out),
        "totals": {c: round(float(days[c].sum()), 3) for c in SUMS[:5]},
        "monthly": records(months.reset_index()),
        "daily": records(days[days["day"] >= recent]),
        "hours": records(hours.groupby("hour").sum().reset_index()),
    }
    for unit in farm["units"]:
        unit["lost_mwh"] = round(float(unit_lost.get(unit["unit"], 0)), 3)
    return public_farm(farm)


def latest_days(days: pd.Series, worst: str) -> pd.Series:
    """Which rows are in the latest days a page's picker offers, or on the worst day."""
    return days.isin([*sorted(days.unique())[-PICKER_DAYS:], worst])


def cut_history(src: Path) -> None:
    """Half-hourly files, cut to the days their pages show."""
    path, daily = src / WIND / "halfhours.csv", read(src / WIND / "daily.csv")
    table = pd.read_csv(path, dtype=str, keep_default_na=False)
    table[latest_days(table["day"], daily.loc[daily["mae_mw"].idxmax(), "day"])].to_csv(path, index=False)

    path, daily = src / PRICES / "halfhours.csv", read(src / PRICES / "daily.csv").query("method == 'ours'")
    table = pd.read_csv(path, dtype=str, keep_default_na=False)
    times = pd.to_datetime(table["timestamp_utc"], utc=True) + pd.Timedelta(hours=1)  # days start at 23:00
    days = times.dt.tz_convert("Europe/Dublin").dt.strftime("%Y-%m-%d")
    table[latest_days(days, daily.loc[daily["mae"].idxmax(), "day"])].to_csv(path, index=False)

    path = src / LIVE / "halfhours.csv"  # not committed: made by export_live.py
    if path.exists():
        table = pd.read_csv(path, dtype=str, keep_default_na=False)
        table[table["day"] == table["day"].max()].to_csv(path, index=False)

    path, notes = src / BATTERIES / "fleet_hh.csv", src / BATTERIES / "meta.json"
    table, meta = pd.read_csv(path), json.loads(notes.read_text())
    times = pd.to_datetime(table["timestamp_utc"], utc=True)
    if times.max() - times.min() > pd.Timedelta(days=FLEET_DAYS):  # else cut already
        hour = times.dt.tz_convert("Europe/Dublin").dt.hour.rename("hour")
        means = table.groupby(hour)[["discharging_mw", "charging_mw", "price"]].mean().round(2)
        meta["by_hour"] = json.loads(means.reset_index().to_json(orient="records"))
        notes.write_text(json.dumps(meta, indent=2) + "\n")
        table[times > times.max() - pd.Timedelta(days=FLEET_DAYS)].to_csv(path, index=False)


def main(src: Path = SRC) -> None:
    farm_totals(src)
    for name, fields in CSV.items():
        public_csv(src / name, fields)
    for name, fields in JSON.items():
        path = src / name
        path.write_text(json.dumps(pick(json.loads(path.read_text()), fields), indent=2) + "\n")
    cut_history(src)


if __name__ == "__main__":
    main(*(Path(a) for a in sys.argv[1:]))
