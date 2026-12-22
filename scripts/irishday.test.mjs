// Run with: node --test scripts/
import assert from "node:assert/strict";
import test from "node:test";
import {irishDay} from "../src/components/days.js";

test("tomorrow is by the date in Ireland", () => {
  assert.equal(irishDay(1, new Date("2026-11-22T07:30Z")), "2026-11-23");
  assert.equal(irishDay(0, new Date("2026-07-31T23:30Z")), "2026-08-01"); // 00:30 in Ireland
  assert.equal(irishDay(1, new Date("2026-03-28T12:00Z")), "2026-03-29"); // the clocks go forward
});
