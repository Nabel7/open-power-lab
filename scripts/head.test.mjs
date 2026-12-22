import assert from "node:assert/strict";
import {test} from "node:test";
import {farmNames, finish, withoutComments} from "./head.mjs";

const page = (title) =>
  `<!DOCTYPE html>\n<html>\n<head>\n<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">\n<title>${title}</title>\n<meta property="og:title" content="Open Power Lab">\n<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,x">\n</head><body></body></html>`;

test("sets the language, allows zoom and adds the share card", () => {
  const html = finish(page("Day-ahead prices | Open Power Lab"), "markets/day-ahead.html", new Map(), "https://x.test/");
  assert.match(html, /<html lang="en-IE">/);
  assert.doesNotMatch(html, /maximum-scale/);
  assert.match(html, /og:title" content="Day-ahead prices \| Open Power Lab"/);
  assert.match(html, /og:url" content="https:\/\/x.test\/markets\/day-ahead"/);
  assert.match(html, /og:image" content="https:\/\/x.test\/share-card.png"/);
  assert.match(html, /twitter:card/);
});

test("titles a farm page with the farm's name", () => {
  const farms = farmNames('unit,farm_id,farm_name,technology\nGU_1,knock-solar,"Knock, Solar",solar\nGU_2,gu-2,,wind\n');
  const solar = finish(page("Wind farm | Open Power Lab"), "generation/dispatch-down/farms/knock-solar.html", farms);
  assert.match(solar, /<title>Knock, Solar \| Dispatch down \| Open Power Lab<\/title>/);
  assert.match(solar, /og:title" content="Knock, Solar \| Dispatch down/);
  const unnamed = finish(page("Wind farm | Open Power Lab"), "generation/dispatch-down/farms/gu-2.html", farms);
  assert.match(unnamed, /<title>GU_2 \| Dispatch down/);
});

test("leaves the farms list's own title alone", () => {
  const html = finish(page("Farms | Open Power Lab"), "generation/dispatch-down/farms/index.html", new Map([["index", {name: "x"}]]));
  assert.match(html, /<title>Farms \| Open Power Lab<\/title>/);
});

test("takes the comments out of a page's scripts, and changes nothing else", () => {
  const html = '<p>// kept</p><script type="module">\n// a note\ndefine({id: "a", outputs: ["total"], body: () => {\n  const total = "http://x.test"; /* why */\n  return {total};\n}});\n</script>';
  const out = withoutComments(html);
  assert.match(out, /<p>\/\/ kept<\/p>/);
  assert.doesNotMatch(out, /a note|why/);
  assert.match(out, /const total="http:\/\/x\.test";return\{total\}/);
});
