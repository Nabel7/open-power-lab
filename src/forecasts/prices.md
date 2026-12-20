---
title: Price forecasts
---

```js
import "../components/shell.js";
import {COLOURS, eurMwh, longDay, shortDay, monthName, shortMonth, irishTime, plotStyle, key, percent} from "../components/format.js";

const scores = FileAttachment("data/prices/scores.csv").csv({typed: true});
const monthly = FileAttachment("data/prices/monthly.csv").csv({typed: true});
const daily = FileAttachment("data/prices/daily.csv").csv({typed: true});
const halfhours = FileAttachment("data/prices/halfhours.csv").csv({typed: true});
const meta = FileAttachment("data/prices/meta.json").json();

// The live record (scripts/export_live.py): every forecast saved so far, and the scores.
const liveHalfhours = FileAttachment("data/live/halfhours.csv").csv({typed: true});
const liveDays = FileAttachment("data/live/days.csv").csv({typed: true});
const liveScores = FileAttachment("data/live/scores.csv").csv({typed: true});
const liveMeta = FileAttachment("data/live/meta.json").json();
// Hourly day-ahead prices from ENTSO-E, for days SEMO hasn't published yet.
const ahead = FileAttachment("../data/markets/prices_ahead.csv").csv({typed: true});
```

```js
import {asDay, irishDay, irishClock, relativeDay} from "../components/format.js";
import {LIVE_REPOSITORY, savedAt, fetchForecast} from "../components/live.js";

// Tomorrow's forecast, read from the public repository when the page opens: it is saved
// overnight, before the 09:00 UTC cut-off, often after the site's last build. Null until then.
const fetched = await fetchForecast(irishDay(1), (text) => d3.csvParse(text, d3.autoType));
```

```js
const isoDay = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
// Shown: our forecast and the simple bar to beat. Other models run alongside it are kept internal.
const LIVE_ORDER = ["chronos2_wind", "week_average"];
// TimesFM 2.5 joined the live forecast on 7 Dec 2026; days before have no forecast from it.
const TIMESFM_FROM = "2026-12-07";

// The newest forecast: tomorrow's if it has been saved, otherwise the newest in the build.
const newest = (() => {
  const built = liveMeta.forecasts.at(-1);
  if (fetched && (!built || fetched.info.day > built.day)) return {info: fetched.info, rows: fetched.rows};
  if (!built) return null;
  return {info: built, rows: liveHalfhours.filter((d) => isoDay(d.day) === built.day)};
})();

// The price each half-hour turned out to be: SEMO's, or ENTSO-E's hour until SEMO publishes.
const semo = new Map(liveHalfhours.filter((d) => d.actual != null).map((d) => [+d.timestamp_utc, d.actual]));
const entsoe = new Map(ahead.map((d) => [+d.timestamp_utc, d.price]));
const resultOf = (t) => semo.get(+t) ?? entsoe.get(+t - (t.getUTCMinutes() === 30 ? 18e5 : 0)) ?? null;
const newestRows = newest ? newest.rows.map((d) => ({...d, actual: resultOf(d.timestamp_utc)})) : [];
const resultFrom = newestRows.length && newestRows.every((d) => semo.has(+d.timestamp_utc))
  ? "semo"
  : newestRows.some((d) => d.actual != null) ? "entsoe" : null;

const missOf = (day, method) => liveDays.find((d) => isoDay(d.day) === day && d.method === method)?.mae;
const STATUS = {
  scored: "Scored",
  waiting: "Waiting for SEMO",
  late: "Late: not counted",
  incomplete: "A method gave no forecast: not counted"
};
// Made without a wind forecast (none was published in time): the wind models are empty.
const noWind = (f) => f.wind_forecast_published_utc == null;
// Every forecast, newest first, with tomorrow's on top once it is saved.
const record = [
  ...(fetched && !liveMeta.forecasts.some((f) => f.day === fetched.info.day) ? [{...fetched.info, status: "auction"}] : []),
  ...liveMeta.forecasts.slice().reverse()
].map((f) => ({
  day: asDay(f.day),
  made: new Date(f.made_at_utc),
  in_time: f.in_time,
  can_count: f.in_time && !noWind(f),
  // A late forecast says so straight away, not only once it is scored.
  status: !f.in_time && f.status !== "late"
    ? "Late: won't count"
    : noWind(f) && f.status !== "late"
    ? `No wind forecast: ${f.status === "incomplete" ? "not counted" : "won't count"}`
    : f.status === "auction" ? "Waiting for the auction" : STATUS[f.status],
  ...Object.fromEntries(LIVE_ORDER.map((m) => [m, missOf(f.day, m)])),
  link: f.day
}));
// Days with no forecast saved at all (every run missed the cut-off): listed, so nothing is
// silently left out, but not counted.
{
  // Only between the days this build knows about, so a build that lags never shows a gap.
  const saved = new Set(record.map((f) => +f.day));
  const known = liveMeta.forecasts.map((f) => asDay(f.day));
  const first = d3.min(known), last = d3.max(known);
  if (first) for (const day of d3.utcDays(first, last)) if (!saved.has(+day))
    record.push({day, made: null, in_time: false, can_count: false, status: "Not published", link: null});
  record.sort((a, b) => b.day - a.day);
}
const missedDays = record.filter((f) => f.made == null).length;
const counted = liveMeta.days_counted;
const firstInTime = record.filter((f) => f.can_count).at(-1);
```

```js
// One colour per method, the same on every chart.
const METHOD_COLOURS = {
  chronos2_wind: COLOURS.price,
  chronos2: "#c4b8ff",
  lightgbm_wind: "#d97706",
  lightgbm: "#f3c78f",
  lear_wind: "#0e8fb0",
  lear: "#8fd3e3",
  average_wind: "#15803d",
  timesfm25_wind: "#be185d",
  week_average: "var(--ink-faint)",
  yesterday: "#a3abb4",
  last_week: "var(--line-strong)"
};
// The back-tests' names, plus those of methods only in the live record so far.
const LABELS = {
  chronos2_wind: "Our forecast",
  chronos2: "Our forecast, prices only",
  lear_wind: "Industry benchmark",
  lear: "Industry benchmark, prices only",
  week_average: "7-day average",
  yesterday: "Same as yesterday",
  last_week: "Same as last week"
};
const SHOWN = new Set(Object.keys(LABELS));
const label = (method) => LABELS[method] ?? meta.labels[method];
const score = (test, method) => scores.find((d) => d.test === test && d.method === method);

const withWind = score("wind", "chronos2_wind");
const alone = score("wind", "chronos2");
const simple = score("wind", "week_average");
const fitted = score("wind", "lightgbm_wind");
const benchmark = score("wind", "lear_wind");
const better = 1 - withWind.MAE / alone.MAE;
const beatsBenchmark = 1 - withWind.MAE / benchmark.MAE;
const beatsSimple = 1 - withWind.MAE / simple.MAE;
const range = (d) => `${longDay(new Date(`${d.first_day}T00:00Z`))} to ${longDay(new Date(`${d.last_day}T00:00Z`))}`;

// Each delivery day of the wind test, newest first, with how far each method missed.
const toDay = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Dublin"});
const dayOf = (t) => new Date(`${toDay.format(new Date(+t + 3600e3))}T00:00Z`); // 23:00 starts the next day
const byDay = d3.group(daily, (d) => +d.day);
const days = [...byDay.keys()].sort((a, b) => b - a).map((day) => {
  const misses = Object.fromEntries(byDay.get(day).map((d) => [d.method, d.mae]));
  return {day: new Date(day), ...misses};
});
const worst = d3.greatest(days, (d) => d.chronos2_wind);

// The scores of one test, best first.
function scoreTable(test) {
  return Inputs.table(scores.filter((d) => d.test === test && SHOWN.has(d.method)), {
    columns: ["method", "MAE", "RMSE"],
    header: {method: "", MAE: "Average miss", RMSE: "RMSE", inside_range: "Inside 80% range"},
    format: {method: label, MAE: eurMwh, RMSE: eurMwh, inside_range: (v) => (v == null ? "" : percent(v * 100))},
    layout: "auto",
    select: false
  });
}
```

```js
const dayInput = Inputs.select(days, {
  format: (d) => `${d3.utcFormat("%a %-d %b %Y")(d.day)}  ·  missed by ${eurMwh(d.chronos2_wind)}`,
  value: days[0]
});
const chosen = Generators.input(dayInput);

// A shortcut to the day it missed by most.
const worstButton = html`<button type="button" class="text-button">Show its worst day</button>`;
worstButton.onclick = () => {
  dayInput.value = worst;
  dayInput.dispatchEvent(new Event("input", {bubbles: true}));
};
```

```js
const order = ["chronos2_wind", "lear_wind", "week_average"];
const theDay = halfhours.filter((d) => +dayOf(d.timestamp_utc) === +chosen.day);
const lines = order.flatMap((method) => theDay.map((d) => ({time: d.timestamp_utc, method, price: d[method]})));
```

<div class="page-head">
  <p class="crumbs">Forecasts / Price forecasts</p>
  <h1>Day-ahead price forecast</h1>
  <p class="lede">Our forecast of the next day's 48 half-hourly SEM prices, with a likely range, published before the day-ahead auction closes and scored against every result. Over the test period it missed by <strong>${Math.round(beatsBenchmark * 100)}% less</strong> than the industry-standard benchmark, and ${Math.round(beatsSimple * 100)}% less than a 7-day average.</p>
</div>

```js
// The live record's three cards.
const newestMethods = LIVE_ORDER.filter((m) => newestRows.some((d) => d[m] != null));
// Methods scored over fewer days than the rest (added later): their own count is shown.
const fewerDays = liveScores.filter((d) => d.days < counted);
const newestCard = newest ? html`<div class="card">
    <div class="card-head">
      <span class="label">${[relativeDay(newest.info.day), longDay(asDay(newest.info.day))].filter(Boolean).join(", ")}</span>
      <span class="label">Made ${irishClock(new Date(newest.info.made_at_utc))} Irish time, ${newest.info.in_time ? "before" : "after"} the ${irishClock(new Date(newest.info.cutoff_utc))} cut-off · <a href=${savedAt(newest.info.day)}>when it was saved</a></span>
    </div>
    ${resize((width) =>
      Plot.plot({ariaLabel: "Line chart: our latest day-ahead price forecast and its range, with the result once known",
        width,
        height: 280,
        marginLeft: 42,
        style: plotStyle,
        x: {type: "utc", label: null, tickFormat: (t) => irishClock(t)},
        y: {label: null, grid: true},
        marks: [
          Plot.areaY(newestRows, {x: "timestamp_utc", y1: "chronos2_wind_low", y2: "chronos2_wind_high", fill: COLOURS.price, fillOpacity: 0.15, curve: "step-after"}),
          ...newestMethods.map((m) => Plot.lineY(newestRows, {x: "timestamp_utc", y: m, stroke: METHOD_COLOURS[m], strokeWidth: m === "chronos2_wind" ? 2 : 1.4, strokeDasharray: m === "week_average" ? "3,3" : null, curve: "step-after"})),
          Plot.lineY(newestRows, {x: "timestamp_utc", y: "actual", stroke: "var(--ink)", strokeWidth: 1.6, curve: "step-after"}),
          Plot.tip(newestRows, Plot.pointerX({x: "timestamp_utc", y: (d) => d.chronos2_wind ?? d.week_average, title: (d) => [irishTime(d.timestamp_utc), d.actual != null ? `Result ${eurMwh(d.actual)}` : null, `${label("chronos2_wind")} ${eurMwh(d.chronos2_wind)} (80%: ${eurMwh(d.chronos2_wind_low)} to ${eurMwh(d.chronos2_wind_high)})`, `${label("week_average")} ${eurMwh(d.week_average)}`].filter(Boolean).join("\n")}))
        ]
      })
    )}
    <p class="label" style="margin-top: 0.4rem;">${resultFrom ? html`<span>${key("var(--ink)")}Result</span>` : ""}${newestMethods.map((m) => html`<span>${key(METHOD_COLOURS[m])}${label(m)}${resultFrom === "semo" ? `: missed by ${eurMwh(missOf(newest.info.day, m))}` : ""}</span>`)}</p>
    <p class="muted" style="margin-top: 0.4rem;">Shaded: our 80% range. ${resultFrom === "semo" ? "Scored against SEMO's half-hourly prices." : "Scored once the auction's half-hourly results are published."}</p>
  </div>` : html`<div class="card"><p class="muted" style="margin: 0;">The next forecast is published overnight, before the auction.</p></div>`;

const scoreCard = html`<div class="card" style="margin-top: 0.75rem;">
    <div class="card-head"><span class="label">The score so far</span><span class="label">${counted ? `${counted} day${counted === 1 ? "" : "s"}, ${shortDay(asDay(liveMeta.first_counted))} to ${shortDay(asDay(liveMeta.last_counted))}` : "no days yet"}</span></div>
    ${counted ? Inputs.table(liveScores.filter((d) => LIVE_ORDER.includes(d.method)), {
      columns: ["method", "MAE", "days_beaten"],
      header: {method: "", MAE: "Average miss", inside_range: "Inside 80% range", days_beaten: `Days better than the ${label(liveMeta.bar).toLowerCase()}`},
      format: {method: label, MAE: eurMwh, inside_range: (v) => (v == null ? "" : percent(v * 100)), days_beaten: (v, i, rows) => (v == null ? "" : `${v} of ${rows[i].days}`)},
      layout: "auto",
      select: false
    }) : html`<p class="muted" style="margin: 0;">${firstInTime ? `The first day forecast in time, ${longDay(firstInTime.day)}, is scored once SEMO publishes its prices, the morning after.` : "Nothing to score yet: no forecast so far was made in time with every method."}</p>`}
  </div>`;

// How often the actual price fell inside each method's 80% range, against the 80% aim.
const RANGE_AIM = 0.8;
const RANGE_LABELS = {...LABELS, lightgbm_wind: "Our second forecast", timesfm25_wind: "Our third forecast"};
const rangeRows = liveScores.filter((d) => d.inside_range != null);
const rangeHeld = rangeRows.find((d) => d.method === "chronos2_wind") ?? rangeRows[0];
const rangeTenths = rangeHeld ? Math.round(rangeHeld.inside_range * 10) : null;
const rangeVerdict = !rangeHeld ? "" : rangeHeld.inside_range < RANGE_AIM - 0.1 ? "they are too narrow, and we are working on it" : rangeHeld.inside_range > RANGE_AIM + 0.1 ? "they are wider than they need to be, and we are working on it" : "that is close to the 80% we aim for";
const tooFew = counted < liveMeta.too_few_days;
const rangeCard = rangeRows.length ? html`<div class="card" style="margin-top: 0.75rem;">
    <div class="card-head"><span class="label">How often the 80% range held</span><span class="label">Aim: ${Math.round(RANGE_AIM * 100)}%</span></div>
    ${Inputs.table(rangeRows, {
      columns: ["method", "inside_range", "days"],
      header: {method: "", inside_range: "Actual price inside the range", days: "Days scored"},
      format: {method: (m) => RANGE_LABELS[m] ?? label(m), inside_range: (v) => percent(v * 100), days: (v) => (v < liveMeta.too_few_days ? `${v} (too few days to judge)` : `${v}`)},
      layout: "auto",
      select: false
    })}
    <p class="muted" style="margin-top: 0.4rem;">Our 80% ranges have held about ${rangeTenths} times in 10 so far: ${rangeVerdict}.${tooFew ? ` With only ${counted} scored day${counted === 1 ? "" : "s"}, there are too few days to judge.` : ""}</p>
  </div>` : "";

const recordCard = record.length ? html`<div class="card" style="margin-top: 0.75rem;">
    <div class="card-head"><span class="label">Every forecast</span><span class="label">Average miss, €/MWh</span></div>
    ${Inputs.table(record, {
      columns: ["day", "made", "status", ...LIVE_ORDER, "link"],
      header: {day: "Day", made: "Published (Irish time)", status: "", chronos2_wind: "Our forecast", week_average: "7-day average", link: ""},
      format: {
        day: (d) => d3.utcFormat("%a %-d %b")(d),
        made: (d) => (d ? irishTime(d) : "–"),
        chronos2_wind: eurMwh,
        week_average: eurMwh,
        link: (day) => (day ? html`<a href=${savedAt(day)}>record</a>` : "")
      },
      layout: "auto",
      select: false
    })}
  </div>` : "";
```

<div class="section first">
  <div class="section-head"><h2>The live record</h2><p>Each forecast is published overnight, before the auction closes, to a timestamped record that can't be changed afterwards, and scored against the auction result the morning after.</p></div>

${newestCard}

${scoreCard}

${rangeCard}

${recordCard}
</div>

<div class="section">
  <div class="section-head"><h2>Track record</h2><p>${shortDay(new Date(`${meta.wind.first_day}T00:00Z`))} to ${shortDay(new Date(`${meta.wind.last_day}T00:00Z`))}: every day forecast as on the morning before its auction, with only what was known by then.</p></div>
</div>

<div class="stats">
  <div class="stat">
    <span class="label">Our forecast</span>
    <span class="value accent">${eurMwh(withWind.MAE)}<small>/MWh</small></span>
    <span class="sub">Average miss over ${meta.wind.days} days</span>
  </div>
  <div class="stat">
    <span class="label">Industry benchmark</span>
    <span class="value">${eurMwh(benchmark.MAE)}<small>/MWh</small></span>
    <span class="sub">The standard model in price forecasting research</span>
  </div>
  <div class="stat">
    <span class="label">7-day average</span>
    <span class="value">${eurMwh(simple.MAE)}<small>/MWh</small></span>
    <span class="sub">The simple bar to beat</span>
  </div>
  <div class="stat">
    <span class="label">Half-hours scored</span>
    <span class="value">${meta.wind.half_hours.toLocaleString("en-IE")}</span>
    <span class="sub">Every half-hour of every auction</span>
  </div>
</div>

<div class="card">
  <div class="card-head"><span class="label">One day's forecast</span><span class="label">€/MWh, Irish time · shaded: our 80% range</span></div>
  <div class="toolbar" style="margin: 0 0 0.5rem;">${dayInput}${worstButton}</div>
  ${resize((width) =>
    Plot.plot({ariaLabel: "Line chart: our price forecast against the actual prices, for one day",
      width,
      height: 300,
      marginLeft: 42,
      style: plotStyle,
      x: {type: "utc", label: null, tickFormat: (t) => t.toLocaleTimeString("en-IE", {timeZone: "Europe/Dublin", hour: "2-digit", minute: "2-digit"})},
      y: {label: null, grid: true},
      color: {domain: order, range: order.map((m) => METHOD_COLOURS[m])},
      marks: [
        Plot.areaY(theDay, {x: "timestamp_utc", y1: "chronos2_wind_low", y2: "chronos2_wind_high", fill: COLOURS.price, fillOpacity: 0.15, curve: "step-after"}),
        Plot.lineY(lines, {x: "time", y: "price", stroke: "method", strokeWidth: (d) => (d.method === "chronos2_wind" ? 2 : 1.4), strokeDasharray: (d) => (d.method === "week_average" ? "3,3" : null), curve: "step-after"}),
        Plot.lineY(theDay, {x: "timestamp_utc", y: "actual", stroke: "var(--ink)", strokeWidth: 1.6, curve: "step-after"}),
        Plot.ruleY([0], {stroke: "var(--line-strong)"}),
        Plot.tip(theDay, Plot.pointerX({x: "timestamp_utc", y: "actual", title: (d) => `${irishTime(d.timestamp_utc)}\nActual ${eurMwh(d.actual)}\n${label("chronos2_wind")} ${eurMwh(d.chronos2_wind)} (80%: ${eurMwh(d.chronos2_wind_low)} to ${eurMwh(d.chronos2_wind_high)})\n${label("lear_wind")} ${eurMwh(d.lear_wind)}\n${label("week_average")} ${eurMwh(d.week_average)}\nWind forecast ${d3.format(",.0f")(d.wind_forecast_mw)} MW`}))
      ]
    })
  )}
  <p class="label" style="margin-top: 0.4rem;"><span>${key("var(--ink)")}Actual</span><span>${key(COLOURS.price)}${label("chronos2_wind")}: missed by ${eurMwh(chosen.chronos2_wind)}</span><span>${key(METHOD_COLOURS.lear_wind)}${label("lear_wind")}: ${eurMwh(chosen.lear_wind)}</span><span>${key(METHOD_COLOURS.week_average)}${label("week_average")}: ${eurMwh(chosen.week_average)}</span></p>
  ${resize((width) =>
    Plot.plot({ariaLabel: "Line chart: EirGrid's wind forecast for the day",
      width,
      height: 110,
      marginLeft: 42,
      style: plotStyle,
      x: {type: "utc", label: null, axis: null},
      y: {label: null, grid: true, ticks: 3, tickFormat: (v) => `${v / 1000}k`},
      marks: [
        Plot.areaY(theDay, {x: "timestamp_utc", y: "wind_forecast_mw", fill: COLOURS.wind, fillOpacity: 0.25, curve: "step-after"}),
        Plot.lineY(theDay, {x: "timestamp_utc", y: "wind_forecast_mw", stroke: COLOURS.wind, curve: "step-after"})
      ]
    })
  )}
  <p class="label"><span>${key(COLOURS.wind)}EirGrid's wind forecast for the day, MW, as published before the auction</span></p>
</div>

<div class="card" style="margin-top: 0.75rem;">
  <div class="card-head"><span class="label">Average miss, day by day</span><span class="label">€/MWh, lower is better</span></div>
  ${resize((width) =>
    Plot.plot({ariaLabel: "Line chart: average price forecast miss, day by day, for each method",
      width,
      height: 240,
      marginLeft: 42,
      style: plotStyle,
      x: {type: "utc", label: null},
      y: {label: null, grid: true},
      marks: [
        Plot.lineY(daily.filter((d) => order.includes(d.method)), {x: "day", y: "mae", stroke: (d) => METHOD_COLOURS[d.method], z: "method", strokeWidth: (d) => (d.method === "chronos2_wind" ? 2 : 1.3), strokeDasharray: (d) => (d.method === "week_average" ? "3,3" : null)}),
        Plot.ruleX([chosen.day], {stroke: "var(--line-strong)"}),
        Plot.ruleY([0], {stroke: "var(--line-strong)"}),
        Plot.tip(days, Plot.pointerX({x: "day", y: "chronos2_wind", title: (d) => `${longDay(d.day)}\n${label("chronos2_wind")} ${eurMwh(d.chronos2_wind)}\n${label("lear_wind")} ${eurMwh(d.lear_wind)}\n${label("week_average")} ${eurMwh(d.week_average)}`}))
      ]
    })
  )}
  <p class="label" style="margin-top: 0.4rem;">${order.map((m) => html`<span>${key(METHOD_COLOURS[m])}${label(m)}</span>`)}</p>
</div>

<div class="section">
  <div class="section-head"><h2>The scores</h2><p>Scored on the same half-hours. RMSE weighs large misses more heavily.</p></div>
  <div class="card">
    <div class="card-head"><span class="label">${range(meta.wind)}</span><span class="label">${meta.wind.half_hours.toLocaleString("en-IE")} half-hours</span></div>
    ${scoreTable("wind")}
  </div>
</div>

<div class="section">
  <div class="section-head"><h2>How we score it</h2></div>
  <div class="steps">
    <div class="step">
      <span class="label"><span>1</span><span>Inputs</span></span>
      <h3>Only what a trader had</h3>
      <p>Recent prices and EirGrid's wind forecast as published before the auction. Nothing from after the cut-off.</p>
    </div>
    <div class="step">
      <span class="label"><span>2</span><span>Output</span></span>
      <h3>48 prices and a range</h3>
      <p>A central forecast for every half-hour of the trading day, with the range we expect the price to land in 80% of the time.</p>
    </div>
    <div class="step">
      <span class="label"><span>3</span><span>Scoring</span></span>
      <h3>Every auction, in public</h3>
      <p>Each forecast is timestamped before the auction closes and scored against SEMO's result: the average miss in €/MWh, against the industry benchmark and simple rules.</p>
    </div>
  </div>
</div>
