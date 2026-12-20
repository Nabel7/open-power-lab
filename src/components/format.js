// Shared number formats and colours, so every page says things the same way.

import * as d3 from "npm:d3";
import {html} from "npm:htl";

// One colour per thing, always the same thing (defined in style.css).
export const COLOURS = {
  constraint: "var(--constraint)",
  curtailment: "var(--curtailment)",
  ROI: "var(--roi)",
  NI: "var(--ni)",
  price: "var(--price)",
  wind: "var(--wind)",
  charge: "var(--charge)",
  discharge: "var(--discharge)",
  demand: "var(--ink-muted)",
  forecast: "var(--ink-faint)"
};

// The same axes and type on every chart.
export const plotStyle = {
  fontFamily: "var(--sans-serif)",
  fontSize: "11.5px",
  color: "var(--ink-faint)",
  background: "transparent"
};

// A small square of colour for keys and legends.
export const key = (colour) => html`<span class="key" style="background: ${colour}"></span>`;

// Make text safe to put inside HTML. Farm and company names come from outside (SEMO's
// lists, OpenStreetMap, which anyone can edit), so any name written into HTML by hand,
// rather than through html`...`, goes through this first.
export const escapeHtml = (text) =>
  String(text ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);

// Prices and times, the same way everywhere.
export const eurMwh = (x) => (x == null || isNaN(x) ? "–" : `€${d3.format(",.2f")(x)}`);
export const mw = (x) => `${d3.format(",.0f")(x)} MW`;
export const longDay = d3.utcFormat("%-d %B %Y");
export const shortDay = d3.utcFormat("%-d %b");
export const irishTime = (date) =>
  date.toLocaleString("en-IE", {timeZone: "Europe/Dublin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});

// Read a "YYYY-MM-DD" day as a date (midnight UTC), for charts by day.
export const asDay = (text) => new Date(`${text}T00:00Z`);

// "EirGrid wind data to 11 Dec (behind)" when the newest wind day (a "YYYY-MM-DD" text) is more
// than a day older than today in Ireland; nothing when the data is current.
export const windBehind = (newestDay, now = new Date()) => {
  const today = new Date(`${now.toLocaleDateString("en-CA", {timeZone: "Europe/Dublin"})}T00:00Z`);
  const age = (today - asDay(newestDay)) / 864e5;
  return age > 1 ? `EirGrid wind data to ${shortDay(asDay(newestDay))} (behind)` : "";
};

// The constraint / curtailment key, used next to most charts.
export const reasonKey = () =>
  html`<span class="label"><span>${key(COLOURS.constraint)}Constraint</span> <span>${key(COLOURS.curtailment)}Curtailment</span></span>`;

export const REGION_NAMES = {ALL: "All-island", ROI: "Ireland", NI: "Northern Ireland"};

export const monthName = d3.utcFormat("%B %Y");
export const shortMonth = d3.utcFormat("%b %Y");
export const dayName = d3.utcFormat("%-d %b");

// "–" when there is nothing to divide (e.g. a farm with no output yet).
export const percent = (x) => (x == null || !Number.isFinite(x) ? "–" : `${d3.format(".1f")(x)}%`);
export const gwh = (mwh) => `${d3.format(",.0f")(mwh / 1000)} GWh`;
export const euros = (eur) =>
  Math.abs(eur) >= 1e6
    ? `€${d3.format(".1f")(eur / 1e6)}m`
    : Math.abs(eur) >= 1e3
      ? `€${d3.format(".0f")(eur / 1e3)}k`
      : `€${d3.format(",.0f")(eur)}`;

// Energy for one farm: MWh when small, GWh from 1,000 MWh.
export const energy = (mwh) =>
  Math.abs(mwh) >= 1000
    ? `${d3.format(Math.abs(mwh) >= 100000 ? ",.0f" : ".1f")(mwh / 1000)} GWh`
    : `${d3.format(",.0f")(mwh)} MWh`;

// Share of available energy turned down, for any rows with produced and lost MWh.
export const shareDown = (rows) => {
  const lost = d3.sum(rows, (d) => d.lost_mwh);
  const available = lost + d3.sum(rows, (d) => d.produced_mwh);
  return available > 0 ? (100 * lost) / available : NaN;
};

// Today / tomorrow and Irish clock times (their own file, so they can be tested in Node).
export {relativeDay, irishClock, irishDay} from "./days.js";
