---
title: Sources and licences
---

```js
import "./components/shell.js";
import {irishTime} from "./components/format.js";

const latest = FileAttachment("data/markets/latest.json").json();
const meta = FileAttachment("generation/dispatch-down/data/meta.json").json();

// The farm positions are a database derived from OpenStreetMap, so the Open Database Licence
// asks us to offer it: it stays downloadable. Nothing else is offered for download.
const positions = FileAttachment("generation/dispatch-down/data/farm_locations.csv");
```

<div class="page-head">
  <h1>Sources and licences</h1>
  <p class="lede">Where the figures on this site come from, how often they're updated, and the credits each source asks for.</p>
  <div class="meta">
    <span>Market data to ${irishTime(new Date(latest.system_last_utc))}</span>
    <span>Dispatch down data ${meta.first_day} to ${meta.last_day}</span>
  </div>
</div>

<div class="section">
  <div class="section-head"><h2>Sources</h2></div>
  <div class="card table-scroll" style="padding: 0.4rem 0.9rem;">

| Data | Source | Resolution | History here | Updated |
|---|---|---|---|---|
| Day-ahead prices and volumes | SEMOpx auction results, published by SEMO | 30 min | 1 year | Daily |
| Today's and tomorrow's day-ahead prices | [ENTSO-E Transparency Platform](https://transparency.entsoe.eu), until SEMO's results arrive | 60 min | Until SEMO publishes | Daily |
| Wind output, EirGrid wind forecast, demand | EirGrid [Smart Grid Dashboard](https://www.smartgriddashboard.com) | 15 min | 1 year | Daily |
| Wind farm dispatch instructions, availability, metered output, unit list | SEMO balancing market reports BM-037, BM-101, BM-086, BM-091 | Per instruction, 30 min | About 2 months | Daily |
| Battery availability and metered output | The same SEMO reports, for units listed as battery storage | 30 min | About 2 months | Daily |
| Battery day-ahead orders | Each unit's cleared orders in SEMOpx's day-ahead results | 30 min | 1 year | Daily |
| Farm names | SEMO's published lists of registered units | Per unit | Current | Now and then |
| Farm positions | [OpenStreetMap](https://www.openstreetmap.org) | Per farm | Current | Now and then |
| Island outline (maps) | [Natural Earth](https://www.naturalearthdata.com) 1:10m land, simplified (public domain) | About 400 m | Current | Rarely |
| Dispatch down since 2016 | EirGrid's [dispatch down summary report](https://www.eirgrid.ie/sites/default/files/publications/DD-Summary-Report-V24.xlsx) (V24) | Monthly | Since January 2016 | When EirGrid publishes, about six weeks after each month |
| Wind index for the weather adjustment | ERA5 reanalysis (Copernicus Climate Change Service) via [Open-Meteo](https://open-meteo.com) (CC BY 4.0) | Hourly, 12 points | Since 2000 | With each new EirGrid report |
| EirGrid's wind forecast, every version (EirGrid's wind forecast, Price forecasts) | SEMO report BM-012, per-farm forecasts, about four versions a day, added up for the island | 15 min | Since August 2026 | Daily |
| Price forecasts | [Chronos-2](https://huggingface.co/amazon/chronos-2) (Amazon, Apache 2.0) and LightGBM, run with [isem-forecast](https://github.com/Nabel7/isem-forecast) on the data above | 30 min | Since November 2025 | Back-tests periodically; the [live record](https://github.com/Nabel7/isem-live-forecasts) daily |
| Measured wind (Wind map) | [Met Éireann](https://www.met.ie/) weather stations, fetched by your browser; Met Éireann data are published under CC BY 4.0 | Hourly, 10 m above ground | Latest reading | Every 10 minutes |
| Wind forecast (Wind map) | [Open-Meteo](https://open-meteo.com), fetched by your browser; "Weather data by Open-Meteo.com" (CC BY 4.0) | Hourly, about 30 km grid | Next 3 days | Each visit |

  </div>
  <p class="muted" style="margin-top: 0.6rem;">Data is refreshed twice a day, as each source publishes.</p>
</div>

<div class="section">
  <div class="section-head"><h2>Data access</h2></div>

We keep a cleaned, reconciled archive behind these pages: half-hourly prices and volumes, wind and demand, every wind farm's dispatch down by half-hour, battery flows and orders, every version of EirGrid's wind forecast, and our price forecasts. For historical data, custom extracts or a regular feed for your farm, portfolio or model, [write to us](mailto:hello@theopenpowerlab.com?subject=Data%20access).

</div>

<div class="section">
  <div class="section-head"><h2>Licences and attribution</h2></div>

Supported by EirGrid Group Data, used under the [EirGrid Group Open Data Licence](https://www.smartgriddashboard.com/ni/open-data-license). Open Power Lab is not affiliated with or endorsed by EirGrid, SONI, SEMO or SEMOpx. The data is provided as is, and figures here are estimates; for official figures, use EirGrid's and SEMO's own publications.

Today's and tomorrow's prices are from the [ENTSO-E Transparency Platform](https://transparency.entsoe.eu). ENTSO-E is not responsible for this site or its use of the data.

Farm positions and map backgrounds are © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. The farm positions file, ${html`<a href=${positions.href} download="farm_locations.csv">farm_locations.csv</a>`}, is available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/).

</div>
