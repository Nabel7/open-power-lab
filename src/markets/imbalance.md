---
title: Imbalance prices
---

```js
import "../components/shell.js";
import {COLOURS, eurMwh, longDay, irishClock, plotStyle, key, relativeDay} from "../components/format.js";
import {tradingDay, dayBefore, halfHours, fiveMinutes, dayAheadHourly} from "../components/imbalance.js";

const pricesHH = FileAttachment("../data/markets/prices_hh.csv").csv({typed: true});
const pricesAhead = FileAttachment("../data/markets/prices_ahead.csv").csv({typed: true});
```

```js
const dayInput = Inputs.radio(["Today", "Yesterday"], {value: "Today"});
dayInput.classList.add("segmented");
const dayChoice = Generators.input(dayInput);
```

```js
// A tick every five minutes while the page is open: SEMO adds a 5-minute price about that often.
const tick = Generators.observe((notify) => {
  notify(Date.now());
  const timer = setInterval(() => notify(Date.now()), 5 * 60e3);
  return () => clearInterval(timer);
});
```

```js
tick;
const today = tradingDay();
const day = dayChoice === "Today" ? today : dayBefore(today);
// Each fetch can fail on its own (SEMO's service is sometimes slow); the page says so in place.
const halves = await halfHours(day).catch(() => null);
const fives = await fiveMinutes(today).catch(() => null);
const daLive = await dayAheadHourly(day).catch(() => []);
const updated = new Date();
```

```js
// The day-ahead price for each of the day's half-hours: SEMO's half-hourly results once the
// site has them (after the day is over), else SEMO's hourly prices read live (EA-025, out the
// afternoon before), else ENTSO-E's hourly prices.
const daSemo = new Map(pricesHH.filter((d) => tradingDay(d.timestamp_utc) === day).map((d) => [+d.timestamp_utc, d.price]));
const daSemoHourly = new Map(daLive.map((d) => [+d.start, d.price]));
const daHourly = new Map(pricesAhead.filter((d) => tradingDay(d.timestamp_utc) === day).map((d) => [+d.timestamp_utc, d.price]));
const hourOf = (start) => +d3.utcHour.floor(start);
const dayAhead = (start) => daSemo.get(+start) ?? daSemoHourly.get(hourOf(start)) ?? daHourly.get(hourOf(start)) ?? null;

const rows = (halves ?? []).map((d) => ({...d, dayAhead: dayAhead(d.start)}));
const paired = rows.filter((d) => d.dayAhead != null);
const latest = fives?.at(-1);
const shortCount = rows.filter((d) => d.volume > 0).length;
const avgImbalance = d3.mean(rows, (d) => d.price);
const avgPairedImbalance = d3.mean(paired, (d) => d.price);
const avgDayAhead = d3.mean(paired, (d) => d.dayAhead);
const spread = avgPairedImbalance - avgDayAhead;
const highest = d3.greatest(rows, (d) => d.price);
const lowest = d3.least(rows, (d) => d.price);
// The day's 48 half-hours: 23:00 Irish time the evening before to 23:00 (46 or 50 when the clocks change).
const dayStart = new Date(Date.parse(`${day}T00:00Z`) - 864e5);
const domainStart = rows[0]?.start ?? dayStart;
const domainEnd = d3.utcHour.offset(domainStart, 24);
const daySource = daSemo.size ? "SEMO, half-hourly" : daSemoHourly.size ? "SEMO, hourly" : daHourly.size ? "ENTSO-E, hourly" : "not in yet";
const named = (d) => `${relativeDay(d) || ""}${relativeDay(d) ? ", " : ""}${longDay(new Date(`${d}T00:00Z`))}`;
const state = (v) => (v == null ? "" : v > 0 ? `system short by ${d3.format(",.1f")(v)} MWh` : v < 0 ? `system long by ${d3.format(",.1f")(-v)} MWh` : "system balanced");
// The same, as a line of its own; SEMO sometimes leaves a half-hour's volume blank.
const stateLine = (v) => (v == null ? "Volume not published" : state(v)[0].toUpperCase() + state(v).slice(1));
```

<div class="page-head">
  <p class="crumbs">Markets / Imbalance prices</p>
  <h1>Imbalance prices</h1>
  <p class="lede">The price at which every generator and supplier settles the energy it was short or long against its traded position. SEMO sets it every five minutes from the actions EirGrid takes to keep the system balanced, and settles each half-hour at the average. Live from SEMO, refreshed every five minutes while this page is open.</p>
  <div class="meta">
    <span>Trading day: ${named(day)}</span>
    <span>Times are Irish time; a trading day runs 23:00 to 23:00</span>
    <span>Updated ${irishClock(updated)}</span>
  </div>
</div>

<div class="toolbar">${dayInput}<span class="muted">${halves == null ? "SEMO's reports can't be reached just now. We'll try again in five minutes." : `${rows.length} of 48 half-hours published`}</span></div>

<div class="stats">
  <div class="stat">
    <span class="label">Latest five minutes</span>
    <span class="value">${latest ? eurMwh(latest.price) : "–"}<small>/MWh</small></span>
    <span class="sub">${latest ? `${irishClock(latest.start)}–${irishClock(latest.end)} · ${state(latest.volume) || "volume not published"}` : "Not published yet"}</span>
  </div>
  <div class="stat">
    <span class="label">Average imbalance price</span>
    <span class="value">${eurMwh(avgImbalance)}<small>/MWh</small></span>
    <span class="sub">${rows.length ? `${rows.length === 48 ? "All day" : "So far"} · range ${eurMwh(lowest.price)} – ${eurMwh(highest.price)}` : "No half-hours yet"}</span>
  </div>
  <div class="stat">
    <span class="label">Against day-ahead</span>
    <span class="value ${spread >= 0 ? "up" : "down"}">${paired.length ? `${spread >= 0 ? "+" : "−"}${eurMwh(Math.abs(spread))}` : "–"}<small>/MWh</small></span>
    <span class="sub">${paired.length ? `Day-ahead averaged ${eurMwh(avgDayAhead)} over the same ${paired.length} half-hours` : "Day-ahead prices not in yet"}</span>
  </div>
  <div class="stat">
    <span class="label">System short</span>
    <span class="value">${rows.length ? shortCount : "–"}<small>of ${rows.length} half-hours</small></span>
    <span class="sub">Short: EirGrid had to add energy, and the price usually rises</span>
  </div>
</div>

<div class="card">
  <div class="card-head"><span class="label"><span>${key(COLOURS.price)}Imbalance price, half-hourly</span> <span>${key("var(--ink-faint)")}Day-ahead price (${daySource})</span></span><span class="label">€/MWh · Irish time</span></div>
  ${rows.length ? resize((width) =>
    Plot.plot({ariaLabel: "Step chart: half-hourly imbalance price and day-ahead price for the trading day",
      width,
      height: 280,
      marginLeft: 46,
      style: plotStyle,
      x: {type: "utc", label: null, domain: [domainStart, domainEnd], ticks: d3.utcHour.every(width < 600 ? 6 : 3), tickFormat: irishClock},
      y: {label: null, grid: true},
      marks: [
        Plot.ruleY([0], {stroke: "var(--line-strong)"}),
        Plot.lineY(closed(rows.filter((d) => d.dayAhead != null), "dayAhead"), {x: "start", y: "dayAhead", stroke: "var(--ink-faint)", strokeWidth: 1.5, curve: "step-after"}),
        Plot.lineY(closed(rows, "price"), {x: "start", y: "price", stroke: COLOURS.price, strokeWidth: 2, curve: "step-after"}),
        Plot.tip(rows, Plot.pointerX({x: (d) => new Date((+d.start + +d.end) / 2), y: "price", title: (d) => `${irishClock(d.start)}–${irishClock(d.end)}
Imbalance ${eurMwh(d.price)}/MWh${d.dayAhead != null ? `\nDay-ahead ${eurMwh(d.dayAhead)}/MWh` : ""}
${stateLine(d.volume)}`}))
      ]
    })
  ) : html`<p class="muted">${halves == null ? "SEMO's reports can't be reached just now." : "No half-hours published yet for this trading day. The first appears soon after 23:30."}</p>`}
</div>

<div class="grid grid-cols-2" style="margin-top: 0.75rem;">
  <div class="card">
    <div class="card-head"><span class="label">Net imbalance volume</span><span class="label">MWh per half-hour · up: short, down: long</span></div>
    ${rows.length ? resize((width) =>
      Plot.plot({ariaLabel: "Bar chart: net imbalance volume each half-hour, above zero when the system was short",
        width,
        height: 220,
        marginLeft: 40,
        style: plotStyle,
        x: {type: "utc", label: null, domain: [domainStart, domainEnd], ticks: d3.utcHour.every(width < 500 ? 6 : 3), tickFormat: irishClock},
        y: {label: null, grid: true},
        marks: [
          Plot.rectY(rows, {x1: "start", x2: "end", y: "volume", fill: (d) => (d.volume > 0 ? "var(--up)" : "var(--down)"), inset: 0.5}),
          Plot.ruleY([0], {stroke: "var(--line-strong)"}),
          Plot.tip(rows, Plot.pointerX({x: (d) => new Date((+d.start + +d.end) / 2), y: "volume", title: (d) => `${irishClock(d.start)}–${irishClock(d.end)}\n${stateLine(d.volume)}\nImbalance ${eurMwh(d.price)}/MWh`}))
        ]
      })
    ) : html`<p class="muted">Waiting for the first half-hour.</p>`}
  </div>
  <div class="card">
    <div class="card-head"><span class="label">The last hour, five minutes at a time</span><span class="label">€/MWh · Irish time</span></div>
    ${fives?.length ? resize((width) =>
      Plot.plot({ariaLabel: "Step chart: the latest five-minute imbalance prices",
        width,
        height: 220,
        marginLeft: 46,
        style: plotStyle,
        x: {type: "utc", label: null, ticks: 4, tickFormat: irishClock},
        y: {label: null, grid: true},
        marks: [
          Plot.ruleY([0], {stroke: "var(--line-strong)"}),
          Plot.lineY(closed(fives, "price"), {x: "start", y: "price", stroke: COLOURS.price, strokeWidth: 2, curve: "step-after"}),
          Plot.dot(fives, {x: (d) => new Date((+d.start + +d.end) / 2), y: "price", r: 2.5, fill: COLOURS.price}),
          Plot.tip(fives, Plot.pointerX({x: (d) => new Date((+d.start + +d.end) / 2), y: "price", title: (d) => `${irishClock(d.start)}–${irishClock(d.end)}\n${eurMwh(d.price)}/MWh\n${stateLine(d.volume)}`}))
        ]
      })
    ) : html`<p class="muted">${fives == null ? "SEMO's reports can't be reached just now." : "No five-minute prices yet today."}</p>`}
  </div>
</div>

```js
// A step line drawn to the end of its last period, not stopping at its start.
function closed(rows, field) {
  return rows.length ? [...rows, {...rows.at(-1), start: rows.at(-1).end, [field]: rows.at(-1)[field]}] : rows;
}
```

<div class="section">
  <div class="section-head"><h2>How the imbalance price works</h2></div>
  <div class="grid grid-cols-2">
    <div class="card">
      <p><strong>Positions, then reality.</strong> Generators and suppliers trade their expected output and demand in the day-ahead and intraday markets. Whatever actually happens differs a little: a wind farm makes less than forecast, demand runs higher. That difference, the imbalance, is settled at the imbalance price.</p>
      <p><strong>Set by balancing.</strong> EirGrid keeps the system in balance by turning units up or down in real time. Every five minutes SEMO prices the energy it needed from those actions. Half-hours are settled at the average of their six five-minute prices.</p>
    </div>
    <div class="card">
      <p><strong>Short or long.</strong> When the system is short, EirGrid has to buy extra energy and the price usually sits above day-ahead. When it is long, it pays units to turn down, and the price can fall to zero or below.</p>
      <p><strong>Why it matters in Ireland.</strong> With so much wind, forecast errors are large, and much of what isn't traded intraday ends up here. A gap between imbalance and day-ahead prices is a direct measure of what a forecast error cost.</p>
    </div>
  </div>
  <p class="muted" style="margin-top: 0.6rem;">Source: SEMO's imbalance price reports BM-025 (five-minute) and BM-026 (half-hourly), read live from reports.sem-o.com. Net imbalance volume is positive when the system was short. Day-ahead prices from SEMO: its half-hourly results once the day is over, before that its hourly reference prices (EA-025), published the afternoon before.</p>
</div>
