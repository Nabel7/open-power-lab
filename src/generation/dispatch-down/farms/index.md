---
title: Farms
---

<div class="page-head">
  <p class="eyebrow">Farms</p>
  <h1>Every wind and solar farm, one page each</h1>
  <p class="lede">Search for a farm, or sort by how much it lost. Open one to see its last two weeks half-hour by half-hour, when in the day it's held down, and its month-by-month figures.</p>
</div>

```js
import "../../../components/shell.js";
import {REGION_NAMES, monthName, percent, energy, euros} from "../../../components/format.js";
import {isFlagged, farmDays} from "../../../components/flags.js";

const farmList = FileAttachment("../data/farms.csv").csv({typed: true});
const farmMonthly = FileAttachment("../data/farm_monthly.csv").csv({typed: true});
const farmDaily = FileAttachment("../data/farm_daily.csv").csv({typed: true});
```

```js
// Choose a month, or the whole period.
const months = [...new Set(farmMonthly.map((d) => +d.month))].sort().map((t) => new Date(t));
const periodInput = Inputs.select([null, ...months], {
  format: (m) => (m ? monthName(m) : "Whole period"),
  value: null
});
const period = Generators.input(periodInput);
```

```js
// One row per farm: its units added together (e.g. phases), for the chosen period.
// Days when a meter read zero all day, with no corrected file to fix it, are left out.
const unitInfo = new Map(farmList.map((d) => [d.unit, d]));
const inPeriod = (d) => !period || (d.day.getUTCFullYear() === period.getUTCFullYear() && d.day.getUTCMonth() === period.getUTCMonth());
const periodDays = farmDaily.filter(inPeriod);
const rows = periodDays.filter((d) => !isFlagged(d));
const leftOutDays = periodDays.length - rows.length;
const leftOutFarms = new Set(periodDays.filter(isFlagged).map((d) => unitInfo.get(d.unit).farm_id)).size;
// Under about 10 MWh available (made plus lost) is too little for a meaningful %.
const SMALL_MWH = 10;
const farms = d3
  .groups(rows, (d) => unitInfo.get(d.unit).farm_id)
  .map(([id, units]) => {
    const info = [...new Set(units.map((d) => d.unit))].map((u) => unitInfo.get(u));
    const lost = d3.sum(units, (d) => d.lost_mwh);
    const produced = d3.sum(units, (d) => d.produced_mwh);
    const held = d3.sum(units, (d) => d.held_down_half_hours);
    const halfHours = d3.sum(units, (d) => d.half_hours);
    const unnamed = /^GU_/.test(info[0].farm_name);
    return {
      id,
      name: unnamed ? "Unnamed unit" : info[0].farm_name,
      code: unnamed ? info.map((d) => d.unit).join(", ") : "",
      technology: info[0].technology,
      region: [...new Set(info.map((d) => REGION_NAMES[d.region]))].join(", "),
      company: [...new Set(info.map((d) => d.company))].join(", "),
      lost,
      available: lost + produced,
      pct: lost + produced > 0 ? (100 * lost) / (lost + produced) : NaN,
      held: halfHours > 0 ? (100 * held) / halfHours : NaN,
      perHeld: held > 0 ? lost / held : NaN,
      value: d3.sum(units, (d) => d.lost_value_eur),
      constraint: lost > 0 ? (100 * d3.sum(units, (d) => d.constraint_mwh)) / lost : NaN
    };
  });
// A link from site search can pass a company or farm name as ?q=...
const searchInput = Inputs.search(farms, {placeholder: "Search farms, companies, regions…", query: new URLSearchParams(location.search).get("q") ?? ""});
const found = Generators.input(searchInput);
```

<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin: 0 0 1rem;">
  ${searchInput}
  <span class="label">Period</span> ${periodInput}
</div>

<div class="card" style="padding: 0.5rem 1rem;">

```js
Inputs.table(found, {
  columns: ["name", "lost", "pct", "held", "perHeld", "constraint", "value", "region", "company"],
  header: {
    name: "Farm",
    lost: "Energy lost",
    pct: "Turned down",
    held: "Held down",
    perHeld: "Lost per held-down half-hour",
    constraint: "Constraint share",
    value: "Market value",
    region: "Region",
    company: "Company"
  },
  format: {
    name: (name, i, data) => html`<a href="./${data[i].id}">${name}</a>${data[i].code ? html` <span class="muted"><code>${data[i].code}</code></span>` : ""}${data[i].technology === "solar" ? html` <span class="muted">solar</span>` : ""}`,
    lost: energy,
    pct: (v, i, data) => (data[i].available < SMALL_MWH
      ? html`<span class="muted" title="Too little output for a meaningful %">${percent(v)}*</span>`
      : percent(v)),
    held: (v) => (isNaN(v) ? "–" : `${d3.format(".0f")(v)}% of half-hours`),
    perHeld: (v) => (isNaN(v) ? "–" : `${d3.format(".1f")(v)} MWh`),
    constraint: (v) => (isNaN(v) ? "–" : percent(v)),
    value: euros
  },
  sort: "lost",
  reverse: true,
  layout: "auto",
  select: false,
  rows: 25
})
```

</div>

<p class="muted">${farms.length} farms. Multi-phase farms are shown as one. Units with no farm name in SEMO's lists show as "Unnamed unit" with their SEMO code.</p>
<p class="muted">* Under ${SMALL_MWH} MWh of wind available in the period (energy made plus energy lost): too little output for a meaningful %. "Held down" is the share of half-hours with an instruction to limit output, however small the cut; the next column shows how much energy that cost on average per held-down half-hour.</p>
${leftOutDays
  ? html`<p class="muted">We leave out ${farmDays(leftOutDays)} (${leftOutFarms === 1 ? "1 farm" : `${leftOutFarms} farms`}) when a farm's meter read zero all day and SEMO's corrected file isn't available.</p>`
  : ""}
