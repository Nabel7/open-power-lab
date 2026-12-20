// Imbalance prices, fetched by the visitor's browser straight from SEMO's public report
// service (reports.sem-o.com), which needs no login and allows any website to read it.
// Used by the Imbalance prices page. No imports, so scripts/imbalance.test.mjs can run it in Node.
//
// SEMO publishes two imbalance price reports, one small XML file per period:
//   BM-025, every 5 minutes (the imbalance pricing period), about 5 minutes after it ends;
//   BM-026, every half-hour (the imbalance settlement period): the average of its six
//           5-minute prices, which is what imbalances are actually settled at.
// The day-ahead price comes from a third small file, EA-025 (DAM 60Min Harmonised Reference
// Price): the auction's prices averaged to the hour, out about midday the day before. SEMO's
// full half-hourly results only reach this service after the day is over.
// The imbalance reports carry the net imbalance volume: positive when the system was short (EirGrid had to
// add energy), negative when it was long. SEMO keeps these files online for about two weeks.

const LIST = "https://reports.sem-o.com/api/v1/documents/static-reports";
const FILES = "https://reports.sem-o.com/documents/";

// The trading day a moment belongs to, as "YYYY-MM-DD". A trading day runs from 23:00 to
// 23:00 Irish time, so 23:00 onwards belongs to the next day's date.
export function tradingDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Dublin"}).format(new Date(+now + 3600e3));
}

// The day before a "YYYY-MM-DD" day.
export const dayBefore = (day) => new Date(Date.parse(`${day}T00:00Z`) - 864e5).toISOString().slice(0, 10);

// One period from a report file's text: {start, end, price, volume}, or null if the file
// has no row. Times in these files are UTC.
export function parseReport(text) {
  const row = text.match(/<PUB_(?:30MinAvgImbalPrc|5MinImbalPrc)\b([^>]*)\/?>/);
  if (!row) return null;
  const attrs = Object.fromEntries([...row[1].matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  const price = attrs.ImbalanceSettlementPrice ?? attrs.ImbalancePrice;
  if (price == null || price === "" || !attrs.StartTime) return null;
  return {
    start: new Date(`${attrs.StartTime}Z`),
    end: new Date(`${attrs.EndTime}Z`),
    price: +price,
    volume: attrs.NetImbalanceVolume === "" || attrs.NetImbalanceVolume == null ? null : +attrs.NetImbalanceVolume
  };
}

// Files never change once published, so each is kept for the visit (sessionStorage) and
// fetched only once, however often the page refreshes.
const memory = new Map();
const store = typeof sessionStorage === "undefined" ? null : sessionStorage;
function remembered(name) {
  if (memory.has(name)) return memory.get(name);
  try {
    const kept = store?.getItem(`imbalance:${name}`);
    if (kept) return revive(JSON.parse(kept));
  } catch {}
  return undefined;
}
function remember(name, row) {
  memory.set(name, row);
  try {
    store?.setItem(`imbalance:${name}`, JSON.stringify(row));
  } catch {}
}
const revive = (row) => row && {...row, start: new Date(row.start), end: new Date(row.end)};

// The names of a report's files for a trading day, oldest first.
async function list(report, day, get) {
  const url = `${LIST}?DPuG_ID=${report}&Date=${day}&page_size=500&sort_by=PublishTime&order_by=ASC`;
  const answer = await get(url);
  if (!answer.ok) throw new Error(`SEMO answered ${answer.status}`);
  return (await answer.json()).items.map((item) => item.ResourceName);
}

// A few files at a time, so a day's 48 small files don't all go at once.
async function fetchAll(names, get, atOnce = 6) {
  const rows = [];
  for (let i = 0; i < names.length; i += atOnce) {
    const batch = names.slice(i, i + atOnce);
    rows.push(
      ...(await Promise.all(
        batch.map(async (name) => {
          const kept = remembered(name);
          if (kept !== undefined) return kept;
          const answer = await get(FILES + name);
          if (!answer.ok) return null; // try again on the next refresh
          const row = parseReport(await answer.text());
          remember(name, row);
          return row;
        })
      ))
    );
  }
  return rows;
}

// A trading day's half-hourly imbalance prices published so far, in time order.
export async function halfHours(day, get = fetch) {
  const rows = await fetchAll(await list("BM-026", day, get), get);
  return dedupe(rows);
}

// The latest 5-minute imbalance prices for a trading day (up to the last `count`).
export async function fiveMinutes(day, count = 12, get = fetch) {
  const names = (await list("BM-025", day, get)).slice(-count);
  return dedupe(await fetchAll(names, get));
}

// One row per period (a period republished keeps its last version), in time order.
function dedupe(rows) {
  const byStart = new Map();
  for (const row of rows) if (row) byStart.set(+row.start, row);
  return [...byStart.values()].sort((a, b) => a.start - b.start);
}

// EA-025's hourly day-ahead prices as [{start, price}], from Ireland's series (Northern
// Ireland's is the same price: one coupled market). Hours run on from the period's start.
const IRELAND = "10YIE-1001A00010";
export function parseDayAhead(text) {
  const series = text.split("<BiddingAreaTimeSeries>").slice(1);
  const block = series.find((part) => part.includes(IRELAND)) ?? series[0];
  const first = block?.match(/<TimeInterval v="([^"/]+)\//);
  if (!first) return [];
  const start = Date.parse(first[1]);
  return [...block.matchAll(/MarketPriceRoundedAmount v="([^"]*)"/g)]
    .map((match, i) => ({start: new Date(start + i * 3600e3), price: match[1] === "" ? null : +match[1]}))
    .filter((row) => row.price != null && Number.isFinite(row.price));
}

// A trading day's hourly day-ahead prices from SEMO, or [] if not published yet.
const dayAheadKept = new Map();
export async function dayAheadHourly(day, get = fetch) {
  const names = await list("EA-025", day, get);
  const name = names.at(-1); // the newest, if the file was ever reissued
  if (!name) return [];
  if (!dayAheadKept.has(name)) {
    const answer = await get(FILES + name);
    if (!answer.ok) return [];
    dayAheadKept.set(name, parseDayAhead(await answer.text()));
  }
  return dayAheadKept.get(name);
}
