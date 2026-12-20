---
title: Methodology
---

<div class="page-head">
  <p class="eyebrow">Methodology</p>
  <h1>How we measure dispatch down</h1>
  <p class="lede">Farm-by-farm, half-hourly estimates built from the market operator's unit-level data, and validated against EirGrid's official monthly figures.</p>
</div>

```js
import "../../components/shell.js";
```

<div class="section">

<p class="label" style="margin-bottom: 0.8rem;">01</p>

## Definitions

Wind farms are sometimes instructed by the system operator to produce less than the wind allows. That lost output is **dispatch down**, and it has two causes:

- **Constraint:** the local grid can't carry the power, so farms in that area are held down.
- **Curtailment:** the island can't absorb more wind at that moment, for example to keep enough conventional generation online for system stability, so farms are held down everywhere.

</div>

<div class="section">

<p class="label" style="margin-bottom: 0.8rem;">02</p>

## Approach

For every wind farm and half-hour, we combine the market operator's dispatch instructions, each unit's available power and its metered output.

- **Energy lost** is the gap between available power and actual output while a constraint or curtailment instruction is in force, net of outages.
- **Dispatched down %** is energy lost ÷ (energy produced + energy lost): the share of the energy the wind allowed that wasn't produced.
- **Market value** is energy lost × the day-ahead price in each half-hour, in the farm's zone.

Days and months are Irish clock time.

SEMO publishes each day's meter readings twice: a next-day file, which sometimes shows a farm at zero for the whole day, and a corrected file five days later, which we use as soon as it is out. Where a farm read zero all day while it declared itself available and the corrected file isn't there to fix it (mostly 7 Sep to 16 Oct 2026, plus 6 Nov 2026), we flag the farm-day and leave it out of any figure about a single farm or a single day, such as farm pages, the farms list, the worst farms and the worst days, while island and regional totals stay as they are because the effect there is tiny.

</div>

<div class="section">

<p class="label" style="margin-bottom: 0.8rem;">03</p>

## Validation

Each month is checked against EirGrid's official dispatch down figures, published about six weeks after the month ends, over the same days.

| Same days | Open Power Lab | EirGrid |
|---|---|---|
| September 2026, all-island | 22.2% | 21.8% |
| September, Ireland | 20.2% | 19.8% |
| September, Northern Ireland | 29.3% | 29.1% |
| October 2026, all-island | 16.3% | 15.8% |
| October, Ireland | 15.1% | 14.5% |
| October, Northern Ireland | 21.7% | 21.0% |

Our figures track the official ones to within about half a percentage point, and are available weeks earlier and down to each farm and half-hour.

</div>

<div class="section">

<p class="label" style="margin-bottom: 0.8rem;">04</p>

## Data access

The figures behind these pages, by farm, day and half-hour, are part of our data archive. For historical data, custom extracts or a regular feed for your farm or portfolio, [write to us](mailto:hello@theopenpowerlab.com?subject=Dispatch%20down%20data).

</div>

<div class="section">

<p class="label" style="margin-bottom: 0.8rem;">05</p>

## Licence and attribution

Supported by EirGrid Group Data, used under the [EirGrid Group Open Data Licence](https://www.smartgriddashboard.com/ni/open-data-license). Open Power Lab is not affiliated with or endorsed by EirGrid, SONI or SEMO.

Farm positions and the map background are © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. The farm positions file, ${html`<a href=${FileAttachment("data/farm_locations.csv").href} download="farm_locations.csv">farm_locations.csv</a>`}, is available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/).

</div>
