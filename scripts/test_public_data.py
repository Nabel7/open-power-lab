"""Checks public_data.py on a small made-up copy of the site's data."""

import json
import shutil
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).parent))
import public_data as pub  # noqa: E402

DAYS = [d.strftime("%Y-%m-%d") for d in pd.date_range("2026-10-01", periods=45)]
FLAGGED = ("A1", "2026-10-02")


def energy(lost, made=100.0, held=10):
    return {
        "produced_mwh": made, "constraint_mwh": lost, "curtailment_mwh": 0.0, "lost_mwh": lost,
        "dispatch_down_pct": 0, "lost_value_eur": 50 * lost, "half_hours": 48, "held_down_half_hours": held,
    }  # fmt: skip


def save(path: Path, content) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.suffix == ".json":
        path.write_text(json.dumps(content))
    else:
        pd.DataFrame(content).to_csv(path, index=False)


@pytest.fixture
def src(tmp_path):
    """Farm a has units A1 (loses 10 a day; one flagged day losing 500) and A2 (1 a day); farm b
    has B1, which loses 20 a day and is held down throughout."""
    root, dd = tmp_path / "src", tmp_path / "src" / pub.DISPATCH
    lost = {"A1": 10.0, "A2": 1.0, "B1": 20.0}
    rows = [
        {"unit": u, "day": d, **energy(500.0 if (u, d) == FLAGGED else lost[u], held=48 if u == "B1" else 10),
         "meter_source": "x", "uncorrected_zero": (u, d) == FLAGGED}
        for u in lost for d in DAYS
    ]  # fmt: skip
    save(dd / "farm_daily.csv", rows)
    save(dd / "farm_monthly.csv", [{"unit": "A1", "month": "2026-10"}])
    save(dd / "daily.csv", [{"day": d, "region": "ALL", **energy(521.0 if d == FLAGGED[1] else 31.0), "a_new_field": 1} for d in DAYS])
    save(dd / "monthly.csv", [{"month": "2026-10", "region": "ALL", **energy(1), "days_with_data": 31, "days_in_month": 31}])
    units = [("A1", "a"), ("A2", "a"), ("B1", "b")]
    save(dd / "farms.csv", [{"unit": u, "farm_id": f, "farm_name": f, "technology": "wind", **energy(1)} for u, f in units])
    save(dd / "farm_locations.csv", [{"unit": "A1", "farm_name": "a", "lat": 1, "lon": 2, "capacity_mw": 3, "located_by": "name"}])
    save(dd / "meta.json", {"first_day": DAYS[0], "last_day": DAYS[-1], "missing_days": ["2026-09-30"], "note": "how", "meter_source": {}})
    save(dd / "history_meta.json", {"workbook": "w", "wind_explains_pct": 1})
    for farm in ["a", "b"]:
        mine = [u for u, f in units if f == farm]
        daily = [{"day": d, **energy(sum(r["lost_mwh"] for r in rows if r["day"] == d and r["unit"] in mine))} for d in DAYS]
        hours = [{"month": m, "hour": h, "constraint_mwh": 1, "curtailment_mwh": 2, "half_hours": 2, "held_down_half_hours": 1}
                 for m in ["2026-10", "2026-11"] for h in range(24)]  # fmt: skip
        save(dd / "farms" / f"{farm}.json", {
            "id": farm, "technology": "wind", "last_day": DAYS[-1], "note": "how",
            "units": [{"unit": u, "lost_mwh": 0} for u in mine],
            "uncorrected_zero_days": [FLAGGED[1]] if farm == "a" else [],
            "daily": daily, "monthly": [], "hours": hours, "recent": {"start": "x", "declared_mw": [1]},
        })  # fmt: skip

    save(root / pub.WIND / "daily.csv", [{"day": d, "mae_mw": 900 if d == DAYS[3] else 1} for d in DAYS])
    save(root / pub.WIND / "halfhours.csv", [{"timestamp_utc": f"{d}T12:00Z", "day": d, "secret": 1} for d in DAYS])
    save(root / pub.WIND / "meta.json", {"days": 45, "fallback_versions": []})
    save(root / pub.PRICES / "daily.csv", [{"day": d, "method": "ours", "mae": 900 if d == DAYS[3] else 1} for d in DAYS])
    save(root / pub.PRICES / "halfhours.csv", [{"timestamp_utc": f"{d}T12:00Z", "ours": 1} for d in DAYS])
    save(root / pub.LIVE / "halfhours.csv", [{"timestamp_utc": f"{d}T12:00Z", "day": d, "ours": 1} for d in DAYS])
    times = pd.date_range("2026-10-01", periods=45 * 48, freq="30min").strftime("%Y-%m-%dT%H:%MZ")
    save(root / pub.BATTERIES / "fleet_hh.csv", [{"timestamp_utc": t, "discharging_mw": 3, "charging_mw": 1, "price": 9} for t in times])
    save(root / pub.BATTERIES / "meta.json", {"batteries": 27})
    pub.main(root)
    return root


def load(path: Path):
    return json.loads(path.read_text()) if path.suffix == ".json" else pd.read_csv(path)


def test_only_listed_fields_are_kept(src):
    for name, fields in [*pub.CSV.items(), *pub.JSON.items()]:
        assert set(load(src / name)) <= set(fields), name
    farm = load(src / pub.DISPATCH / "farms/a.json")
    assert set(farm) <= set(pub.FARM) and "declared_mw" not in farm["recent"]


def test_the_daily_history_of_every_farm_is_gone(src):
    assert not (src / pub.DISPATCH / "farm_daily.csv").exists()
    assert [d["day"] for d in load(src / pub.DISPATCH / "farms/a.json")["daily"]] == DAYS[-30:]


def test_months_leave_out_flagged_days_and_count_them(src):
    table = load(src / pub.DISPATCH / "farm_monthly.csv").set_index(["unit", "month"])
    october = table.loc[("A1", "2026-10")]
    assert (october["lost_mwh"], october["days"], october["left_out"]) == (300, 30, 1)
    assert october["dispatch_down_pct"] == pytest.approx(100 * 300 / 3300, abs=0.001)


def test_a_farm_page_has_its_totals_and_rank(src):
    a, b = (load(src / pub.DISPATCH / f"farms/{f}.json") for f in "ab")
    assert a["totals"]["lost_mwh"] == 44 * 11 and b["totals"]["lost_mwh"] == 45 * 20  # a's flagged day is out
    assert (b["rank"], a["rank"], a["of"], a["left_out"]) == (1, 2, 2, 1)
    assert [u["lost_mwh"] for u in a["units"]] == [440, 44]  # both units, as the farm's day is out
    assert len(a["hours"]) == 24 and a["hours"][5]["curtailment_mwh"] == 4


def test_the_week_and_the_four_weeks_before(src):
    b1 = load(src / pub.DISPATCH / "farm_week.csv").set_index("unit").loc["B1"]
    assert (b1["lost_mwh"], b1["before_lost_mwh"], b1["days_held_throughout"]) == (140, 560, 7)


def test_days_resting_on_flagged_figures_are_not_quoted(src):
    meta = load(src / pub.DISPATCH / "meta.json")
    assert meta["not_quoted"] == ["2026-09-30", "2026-10-02"]
    assert meta["curtailment_by_hour"]["2026-10"] == [4] * 24


def test_half_hourly_files_are_cut(src):
    wanted = {DAYS[3], *DAYS[-30:]}  # the worst day stays
    assert set(load(src / pub.WIND / "halfhours.csv")["day"]) == wanted
    assert set(load(src / pub.PRICES / "halfhours.csv")["timestamp_utc"].str[:10]) == wanted
    assert set(load(src / pub.LIVE / "halfhours.csv")["day"]) == {DAYS[-1]}
    assert len(load(src / pub.BATTERIES / "fleet_hh.csv")) == 28 * 48
    assert load(src / pub.BATTERIES / "meta.json")["by_hour"][0] == {"hour": 0, "discharging_mw": 3, "charging_mw": 1, "price": 9}


def test_running_it_twice_changes_nothing(src, tmp_path):
    shutil.copytree(src, tmp_path / "once")
    pub.main(src)
    for path in src.rglob("*.*"):
        assert path.read_text() == (tmp_path / "once" / path.relative_to(src)).read_text(), path.name
