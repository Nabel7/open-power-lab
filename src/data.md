---
title: Sources and licences
---

```js
import "./components/shell.js";
import {irishTime, longDay, asDay} from "./components/format.js";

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
    <span>Dispatch down data ${longDay(asDay(meta.first_day))} to ${longDay(asDay(meta.last_day))}</span>
  </div>
</div>

<div class="section">
  <div class="section-head"><h2>Sources</h2></div>
  <div class="card table-scroll" style="padding: 0.4rem 0.9rem;">

| Data | Source | Updated |
|---|---|---|
| Day-ahead prices and volumes | SEMOpx auction results, published by SEMO | Daily |
| Today's and tomorrow's day-ahead prices | [ENTSO-E Transparency Platform](https://transparency.entsoe.eu), until SEMO's results arrive | Daily |
| Imbalance prices | SEMO, read live | Every five minutes |
| Wind output, EirGrid wind forecast, demand | EirGrid [Smart Grid Dashboard](https://www.smartgriddashboard.com) and SEMO | Daily |
| Dispatch down by farm | Open Power Lab estimates, from SEMO market data | Daily |
| Batteries | Open Power Lab analysis of SEMO and SEMOpx market data | Daily |
| Price forecasts | Open Power Lab | Daily |
| Dispatch down since 2016 | EirGrid's [dispatch down summary report](https://www.eirgrid.ie/sites/default/files/publications/DD-Summary-Report-V24.xlsx) (V24) | When EirGrid publishes |
| Weather adjustment | Open Power Lab, using ERA5 reanalysis (Copernicus Climate Change Service) via [Open-Meteo](https://open-meteo.com) (CC BY 4.0) | With each EirGrid report |
| Farm names | SEMO's published lists of registered units | Now and then |
| Farm positions | [OpenStreetMap](https://www.openstreetmap.org) | Now and then |
| Island outline (maps) | [Natural Earth](https://www.naturalearthdata.com) (public domain) | Rarely |
| Measured wind (Wind map) | [Met Éireann](https://www.met.ie/) weather stations, fetched by your browser; Met Éireann data are published under CC BY 4.0 | Every 10 minutes |
| Wind forecast (Wind map) | [Open-Meteo](https://open-meteo.com), fetched by your browser; "Weather data by Open-Meteo.com" (CC BY 4.0) | Each visit |

  </div>
  <p class="muted" style="margin-top: 0.6rem;">Refreshed as each source publishes.</p>
</div>

<div class="section">
  <div class="section-head"><h2>Data access</h2></div>

We keep a cleaned, reconciled archive behind these pages: half-hourly prices and volumes, wind and demand, every wind farm's dispatch down by half-hour, battery flows and orders, every version of EirGrid's wind forecast, and our price forecasts. For historical data, custom extracts or a regular feed for your farm, portfolio or model, [write to us](mailto:hello@theopenpowerlab.com?subject=Data%20access).

</div>

<div class="section">
  <div class="section-head"><h2>Licences and attribution</h2></div>

Supported by EirGrid Group Data, used under the [EirGrid Group Open Data Licence](https://www.smartgriddashboard.com/ni/open-data-license). Open Power Lab is not affiliated with or endorsed by EirGrid, SONI, SEMO or SEMOpx. The data is provided as is.

Today's and tomorrow's prices are from the [ENTSO-E Transparency Platform](https://transparency.entsoe.eu). ENTSO-E is not responsible for this site or its use of the data.

Farm positions and map backgrounds are © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. The farm positions file, ${html`<a href=${positions.href} download="farm_locations.csv">farm_locations.csv</a>`}, is available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/).

</div>
