---
title: Redesign preview B
---

```js
import "./components/shell.js";
import {COLOURS, eurMwh, percent, gwh, shortDay, irishTime, relativeDay, plotStyle, key} from "./components/format.js";
import {grid, windForecast} from "./components/weather.js";
import {startStreaks, windVectors} from "./components/streaks.js";
import {newest, newsItem} from "./components/news.js";

const pricesDaily = FileAttachment("data/markets/prices_daily.csv").csv({typed: true});
const systemDaily = FileAttachment("data/markets/system_daily.csv").csv({typed: true});
const latest = FileAttachment("data/markets/latest.json").json();
const historyRaw = FileAttachment("generation/dispatch-down/data/history_monthly.csv").csv({typed: true});
const fleet = FileAttachment("data/batteries/fleet_hh.csv").csv({typed: true});
const batteryMeta = FileAttachment("data/batteries/meta.json").json();
const news = FileAttachment("news/items.json").json();
const live = FileAttachment("forecasts/data/live/halfhours.csv").csv({typed: true});
const liveScores = FileAttachment("forecasts/data/live/scores.csv").csv({typed: true});
const liveMeta = FileAttachment("forecasts/data/live/meta.json").json();
const recent = FileAttachment("data/markets/prices_recent.csv").csv({typed: true});
const ahead = FileAttachment("data/markets/prices_ahead.csv").csv({typed: true});
```

```js
// The latest complete day of each kind, and the one before.
const priceDay = pricesDaily.at(-1);
const pricePrev = pricesDaily.at(-2);
const change = priceDay.avg - pricePrev.avg;
const systemDay = systemDaily.at(-1);
// The newest day ENTSO-E has that SEMO hasn't published yet (usually tomorrow), if any.
const aheadDay = (latest.ahead ?? []).at(-1);

// Ten years from EirGrid: 12-month averages, reported and weather-adjusted, all-island.
const asMonth = (m) => (m instanceof Date ? m : new Date(`${m}-01T00:00:00Z`));
const history = historyRaw.filter((d) => d.region === "ALL").map((d) => ({...d, month: asMonth(d.month)}));
const rolling = history.slice(11).map((d, i) => {
  const year = history.slice(i, i + 12);
  return {
    month: d.month,
    reported: (100 * d3.sum(year, (v) => v.lost_gwh)) / d3.sum(year, (v) => v.available_gwh),
    adjusted: d3.sum(year, (v) => v.adjusted_pct * v.available_normal_gwh) / d3.sum(year, (v) => v.available_normal_gwh)
  };
});
const last12 = rolling.at(-1);

// Batteries: the fleet's average charging (-) and discharging (+) by Irish hour.
const irishHour = (t) => +t.toLocaleString("en-IE", {timeZone: "Europe/Dublin", hour: "2-digit", hourCycle: "h23"});
const byHour = d3
  .rollups(fleet, (v) => d3.mean(v, (d) => d.discharging_mw - d.charging_mw), (d) => irishHour(d.timestamp_utc))
  .map(([hour, net]) => ({hour, net}))
  .sort((a, b) => a.hour - b.hour);

// The last 30 days, for the small lines in the figures.
const daily30 = pricesDaily.slice(-30);
const share30 = systemDaily.slice(-30);

// Tomorrow's forecast, and the cleared prices of the last four days leading into it.
const dayKey = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
const clock = (t) => t.toLocaleTimeString("en-IE", {timeZone: "Europe/Dublin", hour: "2-digit", minute: "2-digit"});
const target = dayKey(d3.max(live, (d) => d.day));
const tomorrow = live.filter((d) => dayKey(d.day) === target);
const fAvg = d3.mean(tomorrow, (d) => d.chronos2_wind);
const cheapest = d3.least(tomorrow, (d) => d.chronos2_wind);
const dearest = d3.greatest(tomorrow, (d) => d.chronos2_wind);
const from = d3.utcDay.offset(tomorrow[0].timestamp_utc, -4);
const lastSemo = d3.max(recent, (r) => r.timestamp_utc);
const past = [
  ...recent.filter((d) => d.timestamp_utc >= from).map((d) => ({t: d.timestamp_utc, price: d.price})),
  ...ahead.filter((d) => d.timestamp_utc > lastSemo && d.timestamp_utc < tomorrow[0].timestamp_utc).map((d) => ({t: d.timestamp_utc, price: d.price}))
];
const ours = liveScores.find((d) => d.method === "chronos2_wind");
const naive = liveScores.find((d) => d.method === "yesterday");
const targetLabel = new Date(`${target}T12:00Z`).toLocaleDateString("en-IE", {weekday: "long", day: "numeric", month: "long", timeZone: "UTC"});

// A small line in a stat tile.
const spark = (rows, x, y, colour) =>
  Plot.plot({
    width: 220,
    height: 34,
    margin: 2,
    axis: null,
    style: plotStyle,
    marks: [Plot.lineY(rows, {x, y, stroke: colour, strokeWidth: 1.5}), Plot.dot(rows.slice(-1), {x, y, fill: colour, r: 2.5})]
  });
```

```js
// Behind the introduction: streaks moving with this hour's forecast wind over Ireland,
// from the same forecast as the Wind map (kept in the browser for 30 minutes, so the two
// pages share one download). If the forecast can't be fetched, the intro stays plain.
const streakCanvas = document.createElement("canvas");
const wind = await windForecast(grid()).catch(() => null);
const nowHour = wind ? Math.max(0, d3.bisectLeft(wind.times, new Date()) - 1) : null;
const streakNote = wind
  ? html`<a href="./forecasts/wind-map" class="streak-note">Background: the forecast wind over Ireland this hour →</a>`
  : "";
```

```js
if (wind) {
  const vectors = windVectors(
    wind.speed.map((s) => s[nowHour]),
    wind.direction.map((d) => d[nowHour])
  );
  const stop = startStreaks(streakCanvas, vectors, {colour: "#0e8fb0"});
  invalidation.then(stop);
}
```

<div class="page-head hero-intro">
  <div class="streaks" aria-hidden="true">${streakCanvas}</div>
  <h1>Market intelligence for the all-island electricity market</h1>
  <p class="lede">Day-ahead prices, wind, storage and grid constraints across the I-SEM, with price forecasts scored against every auction.</p>
  <div class="meta">
    ${streakNote}
  </div>
</div>

<div class="tomorrow">
  <div class="tomorrow-head">
    <div>
      <span class="label">Day-ahead forecast · ${targetLabel}</span>
      <span class="value">${eurMwh(fAvg)}<small>/MWh average</small></span>
      <span class="sub">Lowest ${eurMwh(cheapest.chronos2_wind)} at ${clock(cheapest.timestamp_utc)} · highest ${eurMwh(dearest.chronos2_wind)} at ${clock(dearest.timestamp_utc)}</span>
    </div>
    <span class="label legend"><span>${key("var(--ink)")}Cleared price</span> <span>${key("var(--brand)")}Our forecast, likely range shaded</span> <a href="./forecasts/prices">Forecasts →</a></span>
  </div>
  ${resize((width) => Plot.plot({
    width, height: Math.min(340, Math.max(220, width * 0.24)), marginLeft: 0, marginRight: 46, marginTop: 18, marginBottom: 26,
    style: plotStyle,
    x: {type: "utc", label: null, ticks: d3.utcDay, tickFormat: (t) => t.toLocaleDateString("en-IE", {weekday: "short", day: "numeric", timeZone: "Europe/Dublin"})},
    y: {label: null, axis: "right", grid: true, ticks: 4, tickFormat: (v) => `€${v}`},
    marks: [
      Plot.ruleX([tomorrow[0].timestamp_utc], {stroke: "var(--line-strong)", strokeDasharray: "2 3"}),
      Plot.text([tomorrow[0].timestamp_utc], {x: (d) => d, frameAnchor: "top", dx: 6, text: () => "Forecast", textAnchor: "start", fill: "var(--brand)"}),
      Plot.areaY(tomorrow, {x: "timestamp_utc", y1: "chronos2_wind_low", y2: "chronos2_wind_high", fill: "var(--brand)", fillOpacity: 0.1, curve: "step-after"}),
      Plot.lineY(past, {x: "t", y: "price", stroke: "var(--ink)", strokeWidth: 1.3, curve: "step-after"}),
      Plot.lineY(tomorrow, {x: "timestamp_utc", y: "chronos2_wind", stroke: "var(--brand)", strokeWidth: 2, curve: "step-after"}),
      Plot.tip([...past.map((d) => ({...d, kind: "Cleared"})), ...tomorrow.map((d) => ({t: d.timestamp_utc, price: d.chronos2_wind, low: d.chronos2_wind_low, high: d.chronos2_wind_high, kind: "Forecast"}))],
        Plot.pointerX({x: "t", y: "price", title: (d) => `${d.t.toLocaleString("en-IE", {timeZone: "Europe/Dublin", weekday: "short", hour: "2-digit", minute: "2-digit"})}\n${d.kind} ${eurMwh(d.price)}${d.low != null ? `\nRange ${eurMwh(d.low)} – ${eurMwh(d.high)}` : ""}`}))
    ]
  }))}
</div>

<div class="ledger">
  <a class="line" href="./markets/day-ahead">
    <span class="what">Day-ahead average<small>${shortDay(priceDay.day)} · range ${eurMwh(priceDay.low)} – ${eurMwh(priceDay.high)}</small></span>
    <span class="v">${eurMwh(priceDay.avg)}</span>
    <span class="d ${change >= 0 ? "up" : "down"}">${change >= 0 ? "▲" : "▼"} ${eurMwh(Math.abs(change))}</span>
    <span class="spark">${spark(daily30, "day", "avg", COLOURS.price)}</span>
  </a>
  <a class="line" href="./generation/wind">
    <span class="what">Wind share of demand<small>${shortDay(systemDay.day)} · ${gwh(systemDay.wind_mwh)} of ${gwh(systemDay.demand_mwh)}</small></span>
    <span class="v">${systemDay.wind_share.toFixed(0)}%</span>
    <span class="d"></span>
    <span class="spark">${spark(share30, "day", "wind_share", COLOURS.wind)}</span>
  </a>
  <a class="line" href="./generation/dispatch-down/history">
    <span class="what">Wind turned down, last 12 months<small>${percent(last12.adjusted)} with normal wind · to ${d3.utcFormat("%b %Y")(last12.month)}</small></span>
    <span class="v">${percent(last12.reported)}</span>
    <span class="d"></span>
    <span class="spark">${spark(rolling.slice(-60), "month", "reported", "var(--ink-muted)")}</span>
  </a>
  <a class="line" href="./forecasts/prices">
    <span class="what">Forecast accuracy, live<small>Average miss over ${ours.days} days, against ${eurMwh(naive.MAE)} for "same as yesterday"</small></span>
    <span class="v">${eurMwh(ours.MAE)}</span>
    <span class="d down">▼ ${eurMwh(naive.MAE - ours.MAE)}</span>
    <span class="spark"></span>
  </a>
</div>

<style>
.tomorrow { margin: 0.5rem 0 0; padding-top: 1.25rem; border-top: 1px solid var(--line); }
.tomorrow-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 0.5rem 1.5rem; flex-wrap: wrap; margin-bottom: 0.25rem; }
.tomorrow-head > div { display: flex; flex-direction: column; gap: 0.3rem; }
.tomorrow-head .value { font-size: 1.65rem; font-weight: 640; font-variant-numeric: tabular-nums; }
.tomorrow-head .value small { font-size: 0.8rem; font-weight: 500; color: var(--ink-faint); margin-left: 0.2rem; }
.tomorrow-head .sub { color: var(--ink-muted); font-size: 13px; }
.tomorrow-head .legend a { color: var(--brand); }
.ledger { margin: 1.5rem 0 2rem; border-top: 1px solid var(--line); }
.ledger .line { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 0.8fr) minmax(0, 1.2fr); gap: 1rem; align-items: center; padding: 0.85rem 0; border-bottom: 1px solid var(--line); color: inherit; text-decoration: none; transition: background .15s ease; }
.ledger .line:hover { background: var(--raised); }
.ledger .what { font-weight: 500; }
.ledger .what small { display: block; color: var(--ink-faint); font-size: 12.5px; font-weight: 400; margin-top: 0.15rem; }
.ledger .v { font-size: 1.35rem; font-weight: 640; text-align: right; font-variant-numeric: tabular-nums; }
.ledger .d { text-align: right; font-size: 13px; font-variant-numeric: tabular-nums; }
.ledger .spark { justify-self: end; }
@media (max-width: 760px) { .ledger .line { grid-template-columns: minmax(0, 1fr) auto; } .ledger .d, .ledger .spark { display: none; } }
</style>

```js
// Market news, once there is any: the six newest items.
const latestNews = newest(news.items).slice(0, 6);
if (latestNews.length) {
  display(html`<div class="section first">
    <div class="section-head"><h2>Market news</h2><p><a href="./news/">All news →</a></p></div>
    <div class="news-list">${latestNews.map(newsItem)}</div>
  </div>`);
}
```

<div class="section${latestNews.length ? "" : " first"}">
  <div class="grid grid-cols-2 featured">
    <a class="card feature" href="./generation/dispatch-down/history">
      <span class="label">Dispatch down since 2016</span>
      <strong>Most of the recent rise is the weather</strong>
      <p>Over the last 12 months the grid turned down ${percent(last12.reported)} of the wind energy available. With normal wind it would have been about ${percent(last12.adjusted)}. Ten years of official figures, adjusted for how windy each month was.</p>
      ${resize((width) =>
        Plot.plot({
          width,
          height: 110,
          marginLeft: 30,
          marginBottom: 20,
          style: plotStyle,
          x: {type: "utc", label: null, ticks: 5},
          y: {label: null, grid: true, ticks: 3, tickFormat: (v) => `${v}%`},
          marks: [
            Plot.lineY(rolling, {x: "month", y: "reported", stroke: "var(--ink-muted)", strokeWidth: 1.5}),
            Plot.lineY(rolling, {x: "month", y: "adjusted", stroke: "var(--price)", strokeWidth: 1.75}),
            Plot.ruleY([0], {stroke: "var(--line-strong)"})
          ]
        })
      )}
      <span class="label"><span>${key("var(--ink-muted)")}Reported</span> <span>${key("var(--price)")}With normal wind</span> <span>12-month averages</span></span>
    </a>
    <a class="card feature" href="./generation/batteries">
      <span class="label">Batteries</span>
      <strong>${batteryMeta.batteries} batteries, ${d3.format(",.0f")(batteryMeta.size_mw)} MW</strong>
      <p>The island's grid batteries charge overnight and in the middle of the day, when power is cheap, and discharge into the evening peak. Average by hour of the day, Irish time, since ${d3.utcFormat("%-d %B")(new Date(batteryMeta.metered_first_utc))}.</p>
      ${resize((width) =>
        Plot.plot({
          width,
          height: 110,
          marginLeft: 30,
          marginBottom: 20,
          style: plotStyle,
          x: {label: null, ticks: [0, 6, 12, 18], tickFormat: (h) => `${String(h).padStart(2, "0")}:00`},
          y: {label: null, grid: true, ticks: 3},
          marks: [
            Plot.rectY(byHour, {x1: "hour", x2: (d) => d.hour + 1, y: "net", fill: (d) => (d.net >= 0 ? COLOURS.discharge : COLOURS.charge), inset: 0.5}),
            Plot.ruleY([0], {stroke: "var(--line-strong)"})
          ]
        })
      )}
      <span class="label"><span>${key(COLOURS.discharge)}Discharging</span> <span>${key(COLOURS.charge)}Charging</span> <span>MW</span></span>
    </a>
    <a class="card feature" href="./forecasts/wind-map">
      <span class="label">Wind map</span>
      <strong>Watch the wind cross the island</strong>
      <p>Forecast wind at turbine height for the next three days, hour by hour, with every wind farm on the map, and live readings from Met Éireann's weather stations.</p>
    </a>
    <a class="card feature" href="./tools/battery-simulator">
      <span class="label">Battery simulator</span>
      <strong>What could a battery have earned?</strong>
      <p>Choose a battery's size, hours of storage and efficiency, and see the most it could have made trading on a year of real day-ahead prices, against what the island's real batteries did.</p>
    </a>
  </div>
</div>

<div class="section">
  <div class="section-head"><h2>All pages</h2></div>
  <div class="sitemap">
    <div>
      <p class="label">Markets</p>
      <a href="./markets/day-ahead">Day-ahead prices</a>
      <a href="./generation/wind">Wind &amp; demand</a>
      <a href="./generation/batteries">Batteries</a>
      <a href="./news/">Market news</a>
    </div>
    <div>
      <p class="label">Dispatch down</p>
      <a href="./generation/dispatch-down/">Monthly</a>
      <a href="./generation/dispatch-down/history">Since 2016</a>
      <a href="./generation/dispatch-down/farms/">Wind farms</a>
      <a href="./generation/dispatch-down/map">Farm map</a>
      <a href="./generation/dispatch-down/methods">Methods</a>
    </div>
    <div>
      <p class="label">Forecasts and tools</p>
      <a href="./forecasts/prices">Price forecasts</a>
      <a href="./forecasts/wind-map">Wind map</a>
      <a href="./forecasts/wind-forecast">EirGrid's wind forecast</a>
      <a href="./tools/battery-simulator">Battery simulator</a>
    </div>
    <div>
      <p class="label">Data</p>
      <a href="./data">Datasets, sources and licences</a>
    </div>
  </div>
</div>
