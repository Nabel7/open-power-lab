// The share card: the picture shown when a page's link is shared (LinkedIn, X, messages).
// The same look as the LinkedIn banner: white, the site's name, and one thin line (the past
// year's day-ahead price, as a 7-day average). Writes brand/share-card.html (1200 x 630, the
// size LinkedIn and X expect) and renders it to static/share-card.png with Chrome; the
// build copies static/ into the site, and every page's head points to it.
//
//   node scripts/brand/share-card.mjs [path/to/prices_hh.csv]

import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";

const W = 1200;
const H = 630;
const LINE = {left: 0, right: 1170, top: 320, bottom: 540}; // where the price line sits
const TAGLINE = "Market intelligence for the I-SEM";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const source = process.argv[2] ?? "src/data/markets/prices_hh.csv";

// Average price for each Irish day.
const dublinDay = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit"});
const sums = new Map(); // day -> [total, count]
for (const line of readFileSync(source, "utf8").trim().split("\n").slice(1)) {
  const [timestamp, price] = line.split(",");
  const day = dublinDay.format(new Date(timestamp.replace("Z", ":00Z")));
  const [total, count] = sums.get(day) ?? [0, 0];
  sums.set(day, [total + Number(price), count + 1]);
}
const days = [...sums.keys()].sort().slice(-365);
const daily = days.map((d) => sums.get(d)[0] / sums.get(d)[1]);

// A 7-day average, so the line reads calmly.
const smooth = daily.map((_, i) => {
  const week = daily.slice(Math.max(0, i - 6), i + 1);
  return week.reduce((a, b) => a + b, 0) / week.length;
});

const lo = Math.min(...smooth);
const hi = Math.max(...smooth);
const x = (i) => LINE.left + ((LINE.right - LINE.left) * i) / (smooth.length - 1);
const y = (v) => LINE.bottom - ((LINE.bottom - LINE.top) * (v - lo)) / (hi - lo);
const path = smooth.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
const last = smooth.length - 1;

const monthName = (d) => new Date(`${d}T12:00:00Z`).toLocaleString("en-GB", {month: "short", year: "numeric", timeZone: "UTC"});
const span = `${monthName(days[0])} to ${monthName(days.at(-1))}`;
const WAVE = "M4.5 14c2 0 2.3-6 4.3-6s2.2 8 4.4 8 2.3-6 4.3-6h2";

const html = `<!doctype html>
<html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;650&display=block" rel="stylesheet">
<style>
  html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: #fff; }
  body { font-family: Inter, sans-serif; -webkit-font-smoothing: antialiased; }
  svg.line { position: absolute; inset: 0; }
  .text { position: absolute; left: 80px; top: 110px; color: #101418; }
  .name { display: flex; align-items: center; gap: 18px; font-size: 64px; font-weight: 650; letter-spacing: -0.02em; }
  .name svg { width: 72px; height: 72px; flex: none; }
  .tagline { margin: 18px 0 0 90px; font-size: 30px; color: #4f5964; }
  .note { position: absolute; left: ${LINE.right - 480}px; width: 450px; text-align: right; top: ${LINE.bottom + 40}px; font-size: 16px; color: #9aa2ab; }
</style></head>
<body>
<svg class="line" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <path d="${path}" fill="none" stroke="#1d4ed8" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" opacity="0.85"/>
  <circle cx="${x(last).toFixed(1)}" cy="${y(smooth[last]).toFixed(1)}" r="4" fill="#1d4ed8"/>
</svg>
<div class="text">
  <div class="name"><svg viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" rx="6" fill="#1d4ed8"/><path d="${WAVE}" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>Open Power Lab</div>
  <div class="tagline">${TAGLINE}</div>
</div>
<div class="note">Day-ahead price, 7-day average, ${span}</div>
</body></html>`;

mkdirSync("brand", {recursive: true});
writeFileSync("brand/share-card.html", html);
execFileSync(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  "--force-device-scale-factor=1",
  `--window-size=${W},${H}`,
  "--virtual-time-budget=5000",
  `--screenshot=${resolve("static/share-card.png")}`,
  `file://${resolve("brand/share-card.html")}`
], {stdio: "ignore"});
console.log(`static/share-card.png: ${days.length} days, ${span}`);
