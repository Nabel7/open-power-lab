---
title: Dispatch down
---

```js
import "../../components/shell.js";
import {isFlagged, unflagged, daysNotQuoted, dayKey, farmDays} from "../../components/flags.js";
import {COLOURS, REGION_NAMES, monthName, shortMonth as monthChip, dayName, percent, gwh, energy, euros, key, reasonKey, plotStyle, shareDown} from "../../components/format.js";

const monthly = FileAttachment("data/monthly.csv").csv({typed: true});
const daily = FileAttachment("data/daily.csv").csv({typed: true});
const farms = FileAttachment("data/farms.csv").csv({typed: true});
const farmMonthly = FileAttachment("data/farm_monthly.csv").csv({typed: true});
const farmDaily = FileAttachment("data/farm_daily.csv").csv({typed: true});
const places = FileAttachment("data/farm_locations.csv").csv({typed: true});
const meta = FileAttachment("data/meta.json").json();
// The weekly commentary, written by the Dispatch down analyst and merged by hand.
const commentary = FileAttachment("commentary.json").json();
const island = FileAttachment("../../data/ireland.json").json(); // outline, from Natural Earth
```

```js
// Default to the latest month with most of its days covered, so a month that has
// only just started isn't the headline.
const allMonths = monthly.filter((d) => d.region === "ALL");
const mostlyCovered = allMonths.filter((d) => d.days_with_data >= 0.8 * d.days_in_month);
const monthInput = Inputs.radio(
  allMonths.map((d) => d.month),
  {value: (mostlyCovered.at(-1) ?? allMonths.at(-1)).month, format: monthChip}
);
monthInput.classList.add("chips");
const month = Generators.input(monthInput);
```

```js
const sameMonth = (date) =>
  date.getUTCFullYear() === month.getUTCFullYear() && date.getUTCMonth() === month.getUTCMonth();
const row = (region) => monthly.find((d) => d.region === region && sameMonth(d.month));
const all = row("ALL");
const roi = row("ROI");
const ni = row("NI");
const constraintShare = all.constraint_mwh / all.lost_mwh;

// Solar farms stay out of the wind figures. SEMO lists them as wind.
const solar = new Set(farms.filter((d) => d.technology === "solar").map((d) => d.unit));
const windDaily = farmDaily.filter((d) => !solar.has(d.unit));
const shortMonth = d3.utcFormat("%B")(month);

// Constraint vs curtailment as one bar, with a colour key underneath.
const split = html`<div class="split">
    <span style="width: ${100 * constraintShare}%; background: ${COLOURS.constraint}"></span>
    <span style="width: ${100 * (1 - constraintShare)}%; background: ${COLOURS.curtailment}"></span>
  </div>
  <p>${key(COLOURS.constraint)}Constraint: local grid full<br>
  ${key(COLOURS.curtailment)}Curtailment: too much for the island</p>
`;
```

```js
// The latest week: written from the data at every build, so it is always as fresh as the
// data (SEMO publishes the per-farm reports a day or two late).
const islandDays = daily.filter((d) => d.region === "ALL").sort((a, b) => d3.ascending(a.day, b.day));
const weekDays = islandDays.slice(-7);
const prevDays = islandDays.slice(-14, -7);
const weekStart = weekDays[0].day;
const weekEnd = weekDays.at(-1).day;
const inWeek = (d) => d.day >= weekStart && d.day <= weekEnd;
const regionWeek = (region) => shareDown(daily.filter((d) => d.region === region && inWeek(d)));
const weekPct = shareDown(weekDays);
const prevPct = shareDown(prevDays);
const weekLost = d3.sum(weekDays, (d) => d.lost_mwh);
const weekValue = d3.sum(weekDays, (d) => d.lost_value_eur);
const weekConstraint = d3.sum(weekDays, (d) => d.constraint_mwh) / weekLost;
// Days to keep out of "worst day" figures: partial days, and days where farm-days we leave out are a big part of the loss.
const notQuoted = daysNotQuoted(farmDaily, daily, meta);
const quotableWeekDays = weekDays.filter((d) => !notQuoted.has(dayKey(d.day)));
const worst = d3.greatest(quotableWeekDays.length ? quotableWeekDays : weekDays, (d) => d.dispatch_down_pct);
const worstReason = worst.constraint_mwh >= worst.curtailment_mwh ? "the local grid was full" : "there was too much wind for the island";
const change = weekPct - prevPct;
const changeText = Math.abs(change) < 0.5
  ? html`about the same as the week before (${percent(prevPct)})`
  : html`${change > 0 ? "up" : "down"} from ${percent(prevPct)} the week before`;

// Each named wind farm over the week, against its own previous four weeks.
const weekSolar = new Set(farms.filter((d) => d.technology === "solar").map((d) => d.unit));
const weekInfo = new Map(farms.map((d) => [d.unit, d]));
const baseStart = d3.utcDay.offset(weekStart, -28);
// Farm-days with a zero meter reading all day and no corrected file are left out.
const weekLeftOut = farmDaily.filter((d) => d.day >= baseStart && isFlagged(d) && !weekSolar.has(d.unit) && weekInfo.get(d.unit)?.farm_name);
const farmWeek = d3
  .groups(unflagged(farmDaily).filter((d) => !weekSolar.has(d.unit) && weekInfo.get(d.unit)?.farm_name && d.day >= baseStart), (d) => weekInfo.get(d.unit).farm_id)
  .map(([id, rows]) => {
    const info = weekInfo.get(rows[0].unit);
    const week = rows.filter(inWeek);
    const before = rows.filter((d) => d.day < weekStart);
    const lost = d3.sum(week, (d) => d.lost_mwh);
    return {
      id,
      name: info.farm_name,
      region: REGION_NAMES[info.region] ?? "",
      lost,
      available: lost + d3.sum(week, (d) => d.produced_mwh),
      pct: shareDown(week),
      usual: shareDown(before),
      value: d3.sum(week, (d) => d.lost_value_eur),
      heldShare: d3.sum(week, (d) => d.held_down_half_hours) / d3.sum(week, (d) => d.half_hours)
    };
  })
  .filter((d) => d.available > 0);
const hardestHit = farmWeek.filter((d) => d.lost > 0).sort((a, b) => d3.descending(a.lost, b.lost)).slice(0, 8);
// Far worse than usual: at least 15 points above its own last four weeks, over 30% turned
// down, and big enough to matter (over 200 MWh of wind available in the week).
const worseThanUsual = farmWeek
  .filter((d) => Number.isFinite(d.usual) && d.available > 200 && d.pct > 30 && d.pct - d.usual >= 15)
  .sort((a, b) => d3.descending(a.pct - a.usual, b.pct - b.usual))
  .slice(0, 5);
// Show the commentary only while it is about the last fortnight of data.
const showCommentary = commentary.paragraphs?.length && commentary.week_end && commentary.week_end >= d3.utcFormat("%Y-%m-%d")(d3.utcDay.offset(weekEnd, -7));
const farmLink = (name, i, data) => html`<a href="./farms/${data[i].id}">${name}</a>`;
```

<div class="hero">
  <div>
    <p class="eyebrow">This week · ${dayName(weekStart)} to ${dayName(weekEnd)}</p>
    <h1><span class="headline-number">${percent(weekPct)}</span> of Irish wind was turned down in the latest week</h1>
    <p class="lede">That is <strong>${energy(weekLost)}</strong>, worth about <strong>${euros(weekValue)}</strong> at market prices, ${changeText}. About ${d3.format(".0f")(100 * weekConstraint)}% was because the local grid was full. The worst day was ${dayName(worst.day)}, at ${percent(worst.dispatch_down_pct)}${(worst.constraint_mwh >= worst.curtailment_mwh) === (weekConstraint >= 0.5) ? "" : `, mostly because ${worstReason}`}.</p>
    ${showCommentary ? html`<div class="card" style="margin: 1rem 0 0.6rem; padding: 0.9rem 1.1rem;">
      <p class="label" style="margin-bottom: 0.4rem;">Our analysis · week to ${dayName(new Date(`${commentary.week_end}T00:00Z`))}</p>
      ${commentary.paragraphs.map((t) => html`<p style="margin: 0.3rem 0;">${t}</p>`)}
    </div>` : ""}
    <p class="muted chip-note">Latest data: ${dayName(weekEnd)}</p>
  </div>
</div>

<div class="stats">
  <div class="stat">
    <span class="label">Turned down this week</span>
    <span class="value">${percent(weekPct)}</span>
    <p>${change >= 0 ? "▲" : "▼"} ${d3.format(".1f")(Math.abs(change))} points on the week before</p>
  </div>
  <div class="stat">
    <span class="label">Energy lost</span>
    <span class="value">${energy(weekLost)}</span>
    <p>Worth ${euros(weekValue)} at day-ahead prices</p>
  </div>
  <div class="stat">
    <span class="label">Worst day</span>
    <span class="value accent">${dayName(worst.day)}</span>
    <p>${percent(worst.dispatch_down_pct)} turned down, ${energy(worst.lost_mwh)}</p>
  </div>
  <div class="stat">
    <span class="label">By region, this week</span>
    <div class="pair">
      <div><span class="value">${percent(regionWeek("ROI"))}</span><div class="label">Ireland</div></div>
      <div><span class="value">${percent(regionWeek("NI"))}</span><div class="label">N. Ireland</div></div>
    </div>
  </div>
</div>

<div class="section">
  <div class="grid grid-cols-2">
    <div>
      <p class="label" style="margin-bottom: 0.6rem;">Hardest hit this week</p>
      <div class="card" style="padding: 0.5rem 1rem;">

```js
Inputs.table(hardestHit, {
  columns: ["name", "lost", "pct", "usual", "region"],
  header: {name: "Farm", lost: "Energy lost", pct: "Turned down", usual: "Last 4 weeks", region: "Region"},
  format: {name: farmLink, lost: energy, pct: percent, usual: percent},
  layout: "auto",
  select: false,
  sort: "lost",
  reverse: true
})
```

  </div>
    </div>
    <div>
      <p class="label" style="margin-bottom: 0.6rem;">Turned down far more than usual</p>
      <div class="card" style="padding: 0.5rem 1rem;">

```js
worseThanUsual.length
  ? Inputs.table(worseThanUsual, {
      columns: ["name", "pct", "usual", "heldShare"],
      header: {name: "Farm", pct: "This week", usual: "Last 4 weeks", heldShare: "Half-hours held down"},
      format: {name: farmLink, pct: percent, usual: percent, heldShare: (x) => `${d3.format(".0f")(100 * x)}%`},
      layout: "auto",
      select: false
    })
  : html`<p class="muted">No farm was turned down far more than its usual this week (15 points or more above its last four weeks, and over 30%).</p>`
```

  </div>
    </div>
  </div>
  <p class="muted" style="margin-top: 0.9rem;">Named wind farms only.${weekLeftOut.length ? ` We leave out ${farmDays(weekLeftOut.length)} in these tables (the week and the four weeks before it) when a farm's meter read zero all day and SEMO's corrected file isn't available.` : ""} A farm turned down much more than usual may be behind a grid outage or new constraint nearby; open its page to see when in the day it was held down.</p>
</div>

<div class="hatch" style="margin-top: clamp(2.5rem, 5vw, 4rem);"></div>

<div class="hero">
  <div>
    <p class="eyebrow">Monthly</p>
    <h1>In ${shortMonth}, <span class="headline-number">${percent(all.dispatch_down_pct)}</span> of Irish wind power was turned down</h1>
    <p class="lede">Wind farms were told to produce <strong>${gwh(all.lost_mwh)}</strong> less than the wind allowed, worth about <strong>${euros(all.lost_value_eur)}</strong> at market prices. About ${d3.format(".0f")(100 * constraintShare)}% of it was because the local grid was full.</p>
    ${monthInput}
    ${+month === +allMonths.at(-1).month && all.days_with_data < all.days_in_month
      ? html`<p class="muted chip-note">Month to date</p>`
      : ""}
  </div>
</div>

<div class="stats">
  <div class="stat">
    <span class="label">Energy lost</span>
    <span class="value">${gwh(all.lost_mwh)}</span>
    <p>${percent(all.dispatch_down_pct)} of what the wind allowed; ${gwh(all.produced_mwh)} was produced</p>
  </div>
  <div class="stat">
    <span class="label">Market value</span>
    <span class="value">${euros(all.lost_value_eur)}</span>
    <p>The lost energy at day-ahead prices</p>
  </div>
  <div class="stat">
    <span class="label">Why it was lost</span>
    <span class="value accent">~${d3.format(".0f")(100 * constraintShare)}%</span>
    ${split}
  </div>
  <div class="stat">
    <span class="label">By region</span>
    <div class="pair">
      <div><span class="value">${percent(roi.dispatch_down_pct)}</span><div class="label">Ireland</div></div>
      <div><span class="value">${percent(ni.dispatch_down_pct)}</span><div class="label">N. Ireland</div></div>
    </div>
  </div>
</div>

```js
const days = daily
  .filter((d) => d.region === "ALL" && sameMonth(d.day))
  .flatMap((d) => [
    {day: d.day, reason: "Constraint", gwh: d.constraint_mwh / 1000},
    {day: d.day, reason: "Curtailment", gwh: d.curtailment_mwh / 1000}
  ]);

// The five days with the most energy lost this month. Days that are partial, or where farm-days
// we leave out are a big part of the loss (see daysNotQuoted), are skipped.
const monthDays = daily.filter((d) => d.region === "ALL" && sameMonth(d.day));
const worstDays = monthDays
  .filter((d) => !notQuoted.has(dayKey(d.day)))
  .sort((a, b) => d3.descending(a.lost_mwh, b.lost_mwh))
  .slice(0, 5)
  .map((d) => ({
    day: d.day,
    pct: d.dispatch_down_pct,
    gwh: d.lost_mwh / 1000,
    cause: d.constraint_mwh >= d.curtailment_mwh ? "Constraint" : "Curtailment",
    share: Math.max(d.constraint_mwh, d.curtailment_mwh) / d.lost_mwh
  }));
const worstSkipped = monthDays.filter((d) => notQuoted.has(dayKey(d.day))).length;

// For the small map: every placed unit, this month.
const where = new Map(places.filter((d) => d.located_by).map((d) => [d.unit, d]));
const dots = farmMonthly
  .filter((d) => sameMonth(d.month) && where.has(d.unit) && !solar.has(d.unit))
  .map((d) => ({...d, ...where.get(d.unit)}))
  .sort((a, b) => d3.ascending(a.lost_mwh, b.lost_mwh));
```

<div class="hatch" style="margin-top: clamp(2.5rem, 5vw, 4rem);"></div>

<div class="section">
  <div class="section-head">
    <div>
      <p class="label" style="margin-bottom: 0.8rem;">01 / Day by day</p>
      <h2 class="section-title">When it was lost, and where</h2>
    </div>
    ${reasonKey()}
  </div>
  <div class="grid grid-cols-3">
    <div class="card grid-colspan-2">
      <div class="card-head"><span class="label">Energy lost each day</span><span class="label">GWh · all-island · ${monthName(month)}</span></div>
      ${resize((width) =>
        Plot.plot({ariaLabel: "Bar chart: energy lost to dispatch down each day, all-island, by cause",
          width,
          height: 300,
          marginLeft: 32,
          style: plotStyle,
          x: {type: "utc", label: null, tickFormat: dayName, ticks: Math.max(3, Math.floor(width / 110))},
          y: {label: null, grid: true, tickFormat: (v) => `${v}`},
          color: {domain: ["Constraint", "Curtailment"], range: [COLOURS.constraint, COLOURS.curtailment]},
          marks: [
            Plot.rectY(days, {
              x: "day",
              interval: "day",
              y: "gwh",
              fill: "reason",
              insetLeft: 1,
              insetRight: 1,
              tip: {format: {x: dayName, y: (v) => `${v.toFixed(1)} GWh`}}
            }),
            Plot.ruleY([0], {stroke: "var(--line-strong)"})
          ]
        })
      )}
    </div>
    <div class="card" style="padding: 0.5rem 1rem;">
      <div class="card-head"><span class="label">Worst days</span><span class="label">${monthName(month)}</span></div>
${worstDays.length ? Inputs.table(worstDays, {
  columns: ["day", "pct", "gwh", "cause"],
  header: {day: "Day", pct: "% down", gwh: "GWh", cause: "Cause"},
  format: {
    day: (d) => dayName(d),
    pct: percent,
    gwh: (v) => d3.format(".1f")(v),
    cause: (v) => html`${key(v === "Constraint" ? COLOURS.constraint : COLOURS.curtailment)}${v}`
  },
  sort: "gwh",
  reverse: true,
  layout: "auto",
  select: false,
  maxWidth: "100%"
}) : html`<p class="muted">No day this month can be listed yet.</p>`}
      <p class="muted" style="margin: 0.6rem 0 0;">${worstSkipped ? `${worstSkipped} day${worstSkipped === 1 ? "" : "s"} left out: partial, or too much of that day's loss rests on farm meters that read zero all day. ` : ""}"% down" is the share of available wind turned down, "GWh" the energy lost, and "Cause" whichever of constraint or curtailment lost more.</p>
    </div>
  </div>
  <div class="grid grid-cols-3">
    <a class="card grid-colspan-3" href="./map" style="display: flex; flex-direction: column;">
      <div class="card-head"><span class="label">Where</span><span class="label">Open the map →</span></div>
      ${resize((width) =>
        Plot.plot({ariaLabel: "Chart: where wind is turned down, by region",
          width,
          height: 300,
          margin: 4,
          style: plotStyle,
          projection: {
            type: "mercator",
            domain: {type: "MultiPoint", coordinates: [[-10.6, 51.4], [-5.4, 55.4]]}
          },
          r: {range: [1.5, 12]},
          marks: [
            Plot.geo(island, {fill: "var(--line)", fillOpacity: 0.6, stroke: "var(--line-strong)", strokeWidth: 0.75}),
            Plot.dot(dots, {
              x: "lon",
              y: "lat",
              r: "lost_mwh",
              fill: "var(--accent)",
              fillOpacity: (d) => 0.25 + (0.75 * Math.min(d.dispatch_down_pct, 50)) / 50,
              stroke: "var(--surface)",
              strokeWidth: 0.5
            })
          ]
        })
      )}
    </a>
  </div>
</div>

```js
// Leave out months with less than 80% of their days, which would look misleadingly low or high.
const shownMonths = new Set(mostlyCovered.map((d) => +d.month));
const byMonth = monthly.filter((d) => d.region !== "ALL" && shownMonths.has(+d.month));
```

<div class="section">
  <div class="section-head">
    <div>
      <p class="label" style="margin-bottom: 0.8rem;">02 / Month by month</p>
      <h2 class="section-title">Share of available wind energy turned down</h2>
    </div>
    <span class="label"><span>${key(COLOURS.ROI)}Ireland</span> <span>${key(COLOURS.NI)}Northern Ireland</span></span>
  </div>
  <div class="card">
    ${resize((width) =>
      Plot.plot({ariaLabel: "Bar chart: share of available wind turned down each month, Ireland and Northern Ireland",
        width,
        height: 220,
        marginLeft: 36,
        style: plotStyle,
        fx: {label: null, tickFormat: monthName},
        x: {axis: null, domain: ["ROI", "NI"], padding: 0.4},
        y: {label: null, grid: true, tickFormat: (v) => `${v}%`},
        color: {domain: ["ROI", "NI"], range: [COLOURS.ROI, COLOURS.NI]},
        marks: [
          Plot.barY(byMonth, {
            fx: "month",
            x: "region",
            y: "dispatch_down_pct",
            fill: "region",
            tip: {
              channels: {Region: (d) => REGION_NAMES[d.region], Month: (d) => monthName(d.month)},
              format: {fx: false, x: false, fill: false, y: (v) => `${v.toFixed(1)}%`}
            }
          }),
          Plot.ruleY([0], {stroke: "var(--line-strong)"})
        ]
      })
    )}
    <p class="muted" style="margin-top: 0.75rem;">For every month since 2016, from EirGrid's own figures and adjusted for the weather, see <a href="./history">ten years of dispatch down →</a></p>
  </div>
</div>

```js
// This month, one row per farm page (units at the same farm added together).
const farmInfo = new Map(farms.map((d) => [d.unit, d]));
const monthLeftOut = farmDaily.filter((d) => sameMonth(d.day) && isFlagged(d) && !solar.has(d.unit) && farmInfo.get(d.unit)?.farm_name && !/^GU_/.test(farmInfo.get(d.unit).farm_name)).length;
const topFarms = d3
  .groups(unflagged(farmDaily).filter((d) => sameMonth(d.day) && !solar.has(d.unit)), (d) => farmInfo.get(d.unit)?.farm_id ?? d.unit)
  .map(([id, units]) => {
    const info = units.map((d) => farmInfo.get(d.unit));
    const lost = d3.sum(units, (d) => d.lost_mwh);
    return {
      id,
      name: info[0]?.farm_name ?? id,
      company: [...new Set(info.map((d) => d?.company))].join(", "),
      region: REGION_NAMES[info[0]?.region] ?? "",
      lost,
      pct: (100 * lost) / (lost + d3.sum(units, (d) => d.produced_mwh)),
      value: d3.sum(units, (d) => d.lost_value_eur)
    };
  })
  // Named farms only: SEMO unit codes (GU_...) aren't shown in the tables.
  .filter((d) => !/^GU_/.test(d.name))
  .sort((a, b) => d3.descending(a.lost, b.lost))
  .slice(0, 10);
```

<div class="section">
  <div class="section-head">
    <div>
      <p class="label" style="margin-bottom: 0.8rem;">03 / Farms</p>
      <h2 class="section-title">Most affected farms</h2>
    </div>
    <a class="label" href="./farms/">All farms →</a>
  </div>
  <div class="card" style="padding: 0.5rem 1rem;">

```js
Inputs.table(topFarms, {
  // Name and numbers first, so they show on a phone without scrolling sideways.
  columns: ["name", "lost", "pct", "value", "company", "region"],
  header: {
    name: "Farm",
    lost: "Energy lost",
    pct: "Turned down",
    value: "Market value",
    company: "Company",
    region: "Region"
  },
  format: {
    name: (name, i, data) => html`<a href="./farms/${data[i].id}">${name}</a>`,
    lost: energy,
    pct: percent,
    value: euros
  },
  layout: "auto",
  select: false,
  sort: "lost",
  reverse: true,
  rows: 11
})
```

  </div>
  <p class="muted" style="margin-top: 0.9rem;">${monthName(month)}. Company: the supplier that sells the farm's output.${monthLeftOut ? ` We leave out ${farmDays(monthLeftOut)} this month when a farm's meter read zero all day and SEMO's corrected file isn't available.` : ""}</p>
</div>
