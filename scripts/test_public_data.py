"""Checks that public_data.py keeps only the listed fields, on a copy of the site's data."""

import json
import shutil
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
import public_data  # noqa: E402

FARM_FILE = f"{public_data.DISPATCH}/farms/test-farm.json"


def make(src: Path) -> None:
    for name, fields in public_data.CSV.items():
        (src / name).parent.mkdir(parents=True, exist_ok=True)
        row = {**{f: "1" for f in fields if f != "left_out"}, "meter_source": "D1", "a_new_field": "x"}
        if "left_out" in fields:
            row["uncorrected_zero"] = "True"
        pd.DataFrame([row]).to_csv(src / name, index=False)
    for name, fields in public_data.JSON.items():
        (src / name).write_text(json.dumps({**{f: 1 for f in fields}, "note": "how", "meter_source": {}}))
    (src / FARM_FILE).parent.mkdir(exist_ok=True)
    farm = {"id": "test-farm", "uncorrected_zero_days": ["2026-10-01"], "note": "how"}
    farm["daily"] = [{"day": "2026-10-01", "lost_mwh": 1.5, "meter_source": "D1"}]
    farm["recent"] = {"start": "2026-10-01T00:00Z", "available_mw": [1.0], "declared_mw": [2.0]}
    (src / FARM_FILE).write_text(json.dumps(farm))


def test_only_listed_fields_are_kept_and_flags_survive(tmp_path):
    make(tmp_path)
    public_data.main(tmp_path)
    for name, fields in public_data.CSV.items():
        assert list(pd.read_csv(tmp_path / name)) == fields
    for name, fields in public_data.JSON.items():
        assert list(json.loads((tmp_path / name).read_text())) == fields
    farm = json.loads((tmp_path / FARM_FILE).read_text())
    assert farm["left_out_days"] == ["2026-10-01"] and "note" not in farm
    assert farm["daily"] == [{"day": "2026-10-01", "lost_mwh": 1.5}]
    assert "declared_mw" not in farm["recent"]
    assert pd.read_csv(tmp_path / f"{public_data.DISPATCH}/farm_daily.csv")["left_out"].eq(True).all()


def test_running_it_twice_changes_nothing(tmp_path):
    make(tmp_path)
    public_data.main(tmp_path)
    shutil.copytree(tmp_path, tmp_path.parent / "once")
    public_data.main(tmp_path)
    for path in tmp_path.rglob("*.*"):
        assert path.read_text() == (tmp_path.parent / "once" / path.relative_to(tmp_path)).read_text()
