---
title: Redesign preview C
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
const farmList = FileAttachment("generation/dispatch-down/data/farms.csv").csv({typed: true});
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
  // Coloured by speed: pale in calm air, through teal, to deep blue in strong wind (m/s at 100 m).
  const stop = startStreaks(streakCanvas, vectors, {bySpeed: [[0, "#bcdde8"], [4, "#7cc3d8"], [8, "#2aa3c4"], [12, "#0e7fb0"], [16, "#1d4ed8"], [21, "#3b1c8c"]]});
  invalidation.then(stop);
}
```


```js
// Wind turned down over the last 12 months, in energy, and the farms to search.
const lost12 = d3.sum(history.slice(-12), (d) => d.lost_gwh);
const farmsById = [...d3.group(farmList.filter((d) => d.technology !== "solar" && d.farm_name), (d) => d.farm_id)]
  .map(([id, rows]) => ({id, name: rows[0].farm_name}))
  .sort((a, b) => a.name.localeCompare(b.name));
const farmSearch = html`<form class="farm-search" onsubmit="return false">
  <input list="farm-names" placeholder="Find your wind farm…" aria-label="Find your wind farm">
  <datalist id="farm-names">${farmsById.map((f) => html`<option value=${f.name}>`)}</datalist>
</form>`;
farmSearch.querySelector("input").addEventListener("change", (event) => {
  const farm = farmsById.find((f) => f.name === event.target.value);
  if (farm) location.href = `./generation/dispatch-down/farms/${encodeURIComponent(farm.id)}`;
});
```

```js
// News beside the introduction: the newest items, or marked samples until there are any.
const SAMPLES = [
  {topic: "Grid", date: "2026-11-27", headline: "Sample: EirGrid publishes its winter outlook", source: "Sample"},
  {topic: "Storage", date: "2026-11-26", headline: "Sample: new battery project gets a grid connection offer", source: "Sample"},
  {topic: "Policy", date: "2026-11-25", headline: "Sample: regulator consults on network tariffs for 2027", source: "Sample"},
  {topic: "Interconnectors", date: "2026-11-24", headline: "Sample: Celtic Interconnector construction update", source: "Sample"}
];
const heroNews = newest(news.items).slice(0, 4);
const shownNews = heroNews.length ? heroNews : SAMPLES;
const newsDay = (k) => new Date(`${k}T00:00Z`).toLocaleDateString("en-IE", {day: "numeric", month: "short", timeZone: "UTC"});
```

<div class="hero-intro hero-grid">
  <div class="streaks" aria-hidden="true">${streakCanvas}</div>
  <div class="page-head">
    <h1>Market intelligence for the all-island electricity market</h1>
    <p class="lede">We track how much wind the grid turns down, what storage earns and where prices are heading across Ireland and Northern Ireland, so owners, developers and traders can act on it.</p>
    <p class="trust">Sources: SEMO, SEMOpx and EirGrid · reconciled against official figures · refreshed daily</p>
    <div class="meta">${streakNote}</div>
  </div>
  <aside class="hero-news">
    <div class="hero-news-head"><span class="label">Latest news${heroNews.length ? "" : " · samples for layout"}</span><a href="./news/">All news →</a></div>
    ${shownNews.map((d) => html`<a class="hero-news-item" href=${d.url ?? "./news/"}>
      <span class="label">${d.topic} · ${newsDay(d.date)}</span>
      <b>${d.headline}</b>
    </a>`)}
    <a class="hero-news-sub" href="#note">Get the weekly I-SEM market note →</a>
  </aside>
</div>

<div class="paths">
  <a href="#dispatch-down"><span class="label">Wind farm owners</span><b>How much of my output is turned down, and why?</b><span class="go">Dispatch down, farm by farm →</span></a>
  <a href="./generation/batteries"><span class="label">Battery developers</span><b>What could storage earn here, and when?</b><span class="go">Batteries and the simulator →</span></a>
  <a href="#forecast"><span class="label">Traders and suppliers</span><b>Where is tomorrow's price heading?</b><span class="go">Our forecast, scored daily →</span></a>
  <a href="./markets/day-ahead"><span class="label">New to Ireland</span><b>What is this market like, and who's in it?</b><span class="go">Prices, wind and news →</span></a>
</div>

<div class="story" id="dispatch-down">
  <div class="story-text">
    <span class="label">Dispatch down · last 12 months</span>
    <h2>The grid turned away <span class="hl">${percent(last12.reported)}</span> of Irish wind: about ${d3.format(",.0f")(lost12)} GWh.</h2>
    <p>That's wind that was there to be generated but was held back, because the local grid was full or the island couldn't take more. With normal weather it would have been ${percent(last12.adjusted)}: most of the recent rise is the wind, not the grid. Every farm has its own page.</p>
    ${farmSearch}
    <p class="story-links"><a href="./generation/dispatch-down/">This month</a> · <a href="./generation/dispatch-down/history">Ten years</a> · <a href="./generation/dispatch-down/map">Farm map</a> · <a href="./generation/dispatch-down/methods">How we measure it</a></p>
  </div>
  <div class="story-chart">
    ${resize((width) => Plot.plot({
      width, height: 240, marginLeft: 0, marginRight: 36, marginBottom: 24, style: plotStyle,
      x: {type: "utc", label: null, ticks: 6},
      y: {label: null, axis: "right", grid: true, ticks: 4, tickFormat: (v) => `${v}%`},
      marks: [
        Plot.areaY(rolling, {x: "month", y: "reported", fill: COLOURS.constraint, fillOpacity: 0.08}),
        Plot.lineY(rolling, {x: "month", y: "reported", stroke: COLOURS.constraint, strokeWidth: 2}),
        Plot.lineY(rolling, {x: "month", y: "adjusted", stroke: "var(--ink-muted)", strokeWidth: 1.25, strokeDasharray: "3 3"}),
        Plot.tip(rolling, Plot.pointerX({x: "month", y: "reported", title: (d) => `${d3.utcFormat("%B %Y")(d.month)}\nReported ${percent(d.reported)}\nWith normal wind ${percent(d.adjusted)}`}))
      ]
    }))}
    <span class="label"><span>${key(COLOURS.constraint)}Share turned down, 12-month average</span> <span>${key("var(--ink-muted)")}With normal wind</span></span>
  </div>
</div>

<div id="forecast" class="proof-head">
  <h2>We forecast every day-ahead auction, and publish the score</h2>
  <p>Each forecast is saved before the auction closes and marked against the result the next morning.</p>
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


<div class="section first">
  <div class="grid grid-cols-2 featured">
    <a class="card feature" href="./generation/batteries">
      <span class="label">Battery developers</span>
      <strong>${batteryMeta.batteries} batteries, ${d3.format(",.0f")(batteryMeta.size_mw)} MW, buying cheap and selling at the peak</strong>
      <p>When the island's grid batteries charge and discharge, hour by hour, and what that's worth at day-ahead prices.</p>
      ${resize((width) => Plot.plot({width, height: 110, marginLeft: 30, marginBottom: 20, style: plotStyle,
        x: {label: null, ticks: [0, 6, 12, 18], tickFormat: (h) => `${String(h).padStart(2, "0")}:00`},
        y: {label: null, grid: true, ticks: 3},
        marks: [Plot.rectY(byHour, {x1: "hour", x2: (d) => d.hour + 1, y: "net", fill: (d) => (d.net >= 0 ? COLOURS.discharge : COLOURS.charge), inset: 0.5}), Plot.ruleY([0], {stroke: "var(--line-strong)"})]}))}
      <span class="label"><span>${key(COLOURS.discharge)}Discharging</span> <span>${key(COLOURS.charge)}Charging</span> <span>MW, average by hour</span></span>
    </a>
    <a class="card feature" href="./tools/battery-simulator">
      <span class="label">Battery developers</span>
      <strong>What could a battery have earned?</strong>
      <p>Choose a size, hours of storage and efficiency, and see the most it could have made on a year of real day-ahead prices, against what the island's real batteries did.</p>
    </a>
  </div>
</div>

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


<div class="contact" id="note">
  <div><b>The I-SEM market note</b><p>A short weekly read on Irish electricity: prices, wind turned down, batteries and the news that moved the market.</p></div>
  <div><b>Need data for your farm or project?</b><p>We prepare custom figures, historical data and briefings for owners, developers and investors. <a href="mailto:hello@example.com">Talk to us →</a></p></div>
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

.hero-grid { position: relative; display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 3rem; align-items: start; padding: 2.5rem 0 2rem; }
.hero-grid .page-head { padding: 0; }
.hero-grid > :not(.streaks) { position: relative; }
.hero-news { background: rgb(255 255 255 / 0.82); backdrop-filter: blur(6px); border-left: 1px solid var(--line); padding: 0 0 0 1.5rem; }
.hero-news-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 0.3rem; }
.hero-news-head a { font-size: 12.5px; color: var(--brand); }
.hero-news-item { display: block; padding: 0.6rem 0; border-bottom: 1px solid var(--line); color: inherit; text-decoration: none; }
.hero-news-item b { display: block; color: var(--ink); font-size: 14px; font-weight: 500; line-height: 1.35; margin-top: 0.15rem; }
.hero-news-item:hover b { color: var(--brand); }
.hero-news-sub { display: inline-block; margin-top: 0.7rem; font-size: 13px; color: var(--brand); }
@media (max-width: 900px) { .hero-grid { grid-template-columns: minmax(0, 1fr); gap: 1.5rem; } .hero-news { border-left: 0; padding-left: 0; } }
.hero-intro .trust { color: var(--ink-faint); font-size: 13px; margin: 0.6rem 0 0; }
.paths { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0 2rem; margin: 0.5rem 0 2.5rem; border-top: 1px solid var(--line); }
.paths a { display: flex; flex-direction: column; gap: 0.35rem; padding: 1.1rem 0 0.4rem; color: inherit; text-decoration: none; border-top: 2px solid transparent; margin-top: -1px; transition: border-color .2s ease; }
.paths a:hover { border-top-color: var(--brand); text-decoration: none; }
.paths b { font-size: 15.5px; line-height: 1.35; font-weight: 600; }
.paths .go { color: var(--brand); font-size: 13px; margin-top: auto; }
.story { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 2.5rem; align-items: center; padding: 2rem 0; border-top: 1px solid var(--line); scroll-margin-top: 7rem; }
.story h2 { font-size: clamp(1.4rem, 2.4vw, 1.9rem); line-height: 1.2; letter-spacing: -0.01em; margin: 0.5rem 0 0.8rem; }
.story .hl { color: var(--constraint); }
.story p { color: var(--ink-muted); margin: 0 0 1rem; }
.story .story-links { font-size: 13.5px; }
.farm-search input { width: min(100%, 22rem); padding: 0.6rem 0.8rem; border: 1px solid var(--line-strong); border-radius: 8px; font: 14px var(--sans-serif); background: var(--surface); }
.farm-search input:focus { outline: 2px solid var(--brand-soft); border-color: var(--brand); }
.farm-search { margin: 0 0 1rem; }
.proof-head { padding-top: 2rem; border-top: 1px solid var(--line); scroll-margin-top: 7rem; }
.proof-head h2 { font-size: 1.35rem; margin: 0 0 0.3rem; }
.proof-head p { color: var(--ink-muted); margin: 0 0 0.5rem; }
.proof-head + .tomorrow { border-top: 0; padding-top: 0.5rem; }
.contact { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2rem; padding: 1.5rem 0; margin: 2.5rem 0 1rem; border-block: 1px solid var(--line); }
.contact b { font-size: 15px; }
.contact p { color: var(--ink-muted); margin: 0.25rem 0 0; font-size: 14px; }
@media (max-width: 900px) {
  .paths { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .story, .contact { grid-template-columns: minmax(0, 1fr); }
}
</style>