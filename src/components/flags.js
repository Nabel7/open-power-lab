// Farm-days we don't quote. SEMO's next-day meter file sometimes shows a farm at zero all
// day while the farm says it was available, and the corrected file (five days later) is
// not there to fix it. isem-data marks those farm-days `uncorrected_zero`; the farm and
// daily pages leave them out of any single-farm or single-day figure.

import * as d3 from "npm:d3";

// farm_daily.csv is read with typed: true, but pandas writes "True", which d3 keeps as text.
export const isFlagged = (d) => d.uncorrected_zero === true || d.uncorrected_zero === "True" || d.uncorrected_zero === "true";

export const unflagged = (rows) => rows.filter((d) => !isFlagged(d));

// A day isn't quoted as one of the worst if it is missing or partial in the data, or if
// farm-days we leave out make up more than this share of the energy lost that day.
export const FLAGGED_SHARE = 0.05;

// The days (as "YYYY-MM-DD") to keep out of "worst day" lists and callouts.
export function daysNotQuoted(farmDaily, daily, meta, share = FLAGGED_SHARE) {
  const bad = new Set([...(meta.partial_days ?? []), ...(meta.missing_days ?? [])]);
  const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
  const flaggedLost = d3.rollup(farmDaily.filter(isFlagged), (v) => d3.sum(v, (d) => d.lost_mwh), (d) => iso(d.day));
  for (const d of daily) {
    if (d.region !== "ALL") continue;
    const lost = flaggedLost.get(iso(d.day)) ?? 0;
    if (d.lost_mwh > 0 && lost / d.lost_mwh > share) bad.add(iso(d.day));
  }
  return bad;
}

export const dayKey = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));

// "N farm-days" / "1 farm-day".
export const farmDays = (n) => `${d3.format(",")(n)} farm-day${n === 1 ? "" : "s"}`;
