// Run with: node --test scripts/
import assert from "node:assert/strict";
import test from "node:test";
import {tradingDay, dayBefore, parseReport, halfHours, parseDayAhead} from "../src/components/imbalance.js";

test("a trading day starts at 23:00 Irish time", () => {
  assert.equal(tradingDay(new Date("2026-12-19T22:59Z")), "2026-12-19");
  assert.equal(tradingDay(new Date("2026-12-19T23:00Z")), "2026-12-20");
  assert.equal(tradingDay(new Date("2026-07-01T22:00Z")), "2026-07-02"); // 23:00 Irish summer time
  assert.equal(dayBefore("2027-01-01"), "2026-12-31");
});

const HALF = `<?xml version = '1.0'?>
<OutboundData DatasetName="PUB_30MinAvgImbalPrc">
  <PUB_30MinAvgImbalPrc ROW="1" TradeDate="2026-12-20" StartTime="2026-12-19T23:30:00" EndTime="2026-12-20T00:00:00" NetImbalanceVolume="-45.875" ImbalanceSettlementPrice="36.18"/>
</OutboundData>`;
const FIVE = `<OutboundData><PUB_5MinImbalPrc ROW="1" StartTime="2026-12-19T22:55:00" EndTime="2026-12-19T23:00:00" NetImbalanceVolume="-79.918" ImbalancePrice="0" MarketBackupPrice="140"/></OutboundData>`;

test("report files become one period each, in UTC", () => {
  assert.deepEqual(parseReport(HALF), {start: new Date("2026-12-19T23:30Z"), end: new Date("2026-12-20T00:00Z"), price: 36.18, volume: -45.875});
  assert.equal(parseReport(FIVE).price, 0);
  assert.equal(parseReport("<OutboundData/>"), null);
});

test("a day's files are listed, fetched and put in time order", async () => {
  const files = {"b.xml": HALF.replace("23:30:00\" End", "23:00:00\" End"), "a.xml": HALF};
  const get = async (url) => {
    if (url.includes("static-reports")) return {ok: true, json: async () => ({items: [{ResourceName: "a.xml"}, {ResourceName: "b.xml"}]})};
    const name = url.split("/").pop();
    return {ok: true, text: async () => files[name]};
  };
  const rows = await halfHours("2026-12-20", get);
  assert.deepEqual(rows.map((d) => d.start.toISOString()), ["2026-12-19T23:00:00.000Z", "2026-12-19T23:30:00.000Z"]);
});

const DAY_AHEAD = `<HarmonisedPriceDocument>
  <DocumentTimeInterval v="2026-12-19T23:00Z/2026-12-20T23:00Z" />
  <BiddingAreaTimeSeries>
    <BiddingArea v="10Y1001A1001A016" codingScheme="A01" />
    <Period><TimeInterval v="2026-12-19T23:00Z/2026-12-20T23:00Z" /><Resolution v="PT60M" />
      <Interval><StartTime v="23:00" /><MarketPriceRoundedAmount v="999" /></Interval>
    </Period>
  </BiddingAreaTimeSeries>
  <BiddingAreaTimeSeries>
    <BiddingArea v="10YIE-1001A00010" codingScheme="A01" />
    <Period><TimeInterval v="2026-12-19T23:00Z/2026-12-20T23:00Z" /><Resolution v="PT60M" />
      <Interval><StartTime v="23:00" /><MarketPriceRoundedAmount v="151.57" /></Interval>
      <Interval><StartTime v="00:00" /><MarketPriceRoundedAmount v="155.32" /></Interval>
    </Period>
  </BiddingAreaTimeSeries>
</HarmonisedPriceDocument>`;

test("SEMO's hourly day-ahead file gives Ireland's prices, hour by hour", () => {
  assert.deepEqual(parseDayAhead(DAY_AHEAD), [
    {start: new Date("2026-12-19T23:00Z"), price: 151.57},
    {start: new Date("2026-12-20T00:00Z"), price: 155.32}
  ]);
  assert.deepEqual(parseDayAhead("<HarmonisedPriceDocument/>"), []);
});
