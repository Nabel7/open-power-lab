// Checks the two files the agents write: the market news and the dispatch down commentary.
// The site's build copies them without looking inside, so a mistake would only show on the page.
// These check the files' shape. Whether an item is true and worth publishing is for whoever merges it.
//
// Run: node --test scripts/content.test.mjs

import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const news = JSON.parse(read("news/items.json"));
const commentary = JSON.parse(read("generation/dispatch-down/commentary.json"));
const topics = JSON.parse(read("components/news.js").match(/TOPICS = (\[.*?\])/)[1]);

const isDay = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && new Date(`${text}T00:00Z`).toISOString().startsWith(text);
const DAY_MS = 24 * 60 * 60 * 1000;

test("every news item has what the page shows", () => {
  assert.ok(news.items.length > 0);
  for (const item of news.items) {
    for (const field of ["id", "headline", "summary", "source"])
      assert.ok(typeof item[field] === "string" && item[field].trim(), `${item.id}: no ${field}`);
    assert.ok(isDay(item.date), `${item.id}: "${item.date}" isn't a date`);
    assert.ok(Date.parse(item.date) <= Date.now() + DAY_MS, `${item.id}: dated in the future`);
    assert.ok(topics.includes(item.topic), `${item.id}: "${item.topic}" isn't one of the page's topics`);
    assert.match(item.url, /^https:\/\/\S+$/, `${item.id}: the link isn't https`);
  }
});

test("no news item is there twice", () => {
  for (const field of ["id", "url"]) {
    const values = news.items.map((item) => item[field]);
    assert.deepEqual(values.filter((v, i) => values.indexOf(v) !== i), [], `repeated ${field}`);
  }
});

test("the dispatch down commentary covers one week and has text", () => {
  const {week_start, week_end, paragraphs} = commentary;
  assert.ok(isDay(week_start) && isDay(week_end), "the week's dates");
  assert.equal((Date.parse(week_end) - Date.parse(week_start)) / DAY_MS, 6, "a week is seven days");
  assert.ok(Array.isArray(paragraphs) && paragraphs.length > 0);
  for (const text of paragraphs) assert.ok(typeof text === "string" && text.trim());
});
