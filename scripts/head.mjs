// Finishes every built page's <head> after `observable build`, for things Framework's
// config can't set per page:
// - the page's language (en-IE), for screen readers and translation;
// - pinch-zoom allowed (Framework's default viewport has maximum-scale=1, which blocks it);
// - each wind farm page titled with the farm's name, not the template's "Wind farm";
// - share-card tags: the page's own title, its address, and the picture
//   (static/share-card.png, made by scripts/brand/share-card.mjs);
// - the icon as files (static/, made by scripts/brand/icons.mjs) instead of the drawing written
//   into the page, which Google can't show beside a search result;
// - no code comments, in the pages or the shared components: Framework publishes them as written.
//
// Run with: node scripts/head.mjs   (the site build does this after building)

import {existsSync, readdirSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {transformSync} from "esbuild";
import {SITE_URL, pageUrl, pages} from "./sitemap.mjs";

const SITE = "Open Power Lab";
const FARMS = "src/generation/dispatch-down/data/farms.csv";

// farm_id -> {name, technology}, from the farms table (one row per unit).
export function farmNames(csv) {
  const [head, ...lines] = csv.trim().split("\n");
  const cols = head.split(",");
  const at = (name) => cols.indexOf(name);
  const farms = new Map();
  for (const line of lines) {
    const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
    const id = cells[at("farm_id")];
    if (!farms.has(id)) farms.set(id, {name: cells[at("farm_name")] || cells[at("unit")], technology: cells[at("technology")]});
  }
  return farms;
}

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The icon links. The SVG comes last: browsers that can show it prefer it.
const icons = (base) =>
  `<link rel="icon" href="${base}favicon.ico" sizes="48x48">` +
  `<link rel="icon" type="image/png" sizes="192x192" href="${base}favicon-192.png">` +
  `<link rel="icon" type="image/svg+xml" href="${base}favicon.svg">` +
  `<link rel="apple-touch-icon" href="${base}apple-touch-icon.png">`;

// The icon Framework draws into each page, which the files replace.
const drawn = /<link rel="icon" type="image\/svg\+xml" href="data:[^"]*">/;

// The not-found page, which pages() leaves out (it isn't in the sitemap): the same language,
// zoom and icon fixes, but no canonical or share card, as it isn't a page anyone should share.
// Framework already gives it <base href="/">, so its links resolve from the root at any address.
export function finishNotFound(html, base = SITE_URL) {
  return html
    .replace(drawn, icons(base))
    .replace(/<html>/, '<html lang="en-IE">')
    .replace(/, maximum-scale=1/, "");
}

// The page's scripts without comments or spare whitespace. Names are left alone, as Framework
// matches a block's inputs and outputs by name.
const compact = (code) =>
  transformSync(code, {minifyWhitespace: true, charset: "utf8", target: "esnext", format: "esm", legalComments: "none"}).code.trim();
export const withoutComments = (html) =>
  html.replace(/(<script type="module">)([\s\S]*?)(<\/script>)/g, (_, open, code, close) => open + compact(code) + close);

// The finished head for one page's HTML.
export function finish(html, file, farms = new Map(), base = SITE_URL) {
  const farm = file.match(/^generation\/dispatch-down\/farms\/([^/]+)\.html$/)?.[1];
  if (farm && farm !== "index" && farms.has(farm)) {
    // As the page itself sets it once loaded.
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${escape(`${farms.get(farm).name} | Dispatch down | ${SITE}`)}</title>`);
  }
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? SITE;
  const url = pageUrl(file, base);
  const card =
    `<meta property="og:url" content="${url}">` +
    `<meta property="og:image" content="${base}share-card.png">` +
    `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` +
    `<meta name="twitter:card" content="summary_large_image">` +
    `<link rel="canonical" href="${url}">`;
  if (!drawn.test(html)) throw new Error(`${file}: no icon link to replace (see FAVICON in observablehq.config.js)`);
  return html
    .replace(drawn, icons(base))
    .replace(/<html>/, '<html lang="en-IE">')
    .replace(/, maximum-scale=1/, "")
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${title}">`)
    .replace(/<\/head>/, `${card}\n</head>`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dist = "dist";
  const farms = farmNames(readFileSync(FARMS, "utf8"));
  const files = pages(dist);
  for (const file of files) {
    const path = join(dist, file);
    writeFileSync(path, withoutComments(finish(readFileSync(path, "utf8"), file, farms)));
  }
  for (const file of readdirSync(join(dist, "_import"), {recursive: true}).filter((f) => f.endsWith(".js"))) {
    const path = join(dist, "_import", file);
    writeFileSync(path, compact(readFileSync(path, "utf8")));
  }
  const notFound = join(dist, "404.html");
  if (existsSync(notFound)) writeFileSync(notFound, withoutComments(finishNotFound(readFileSync(notFound, "utf8"))));
  console.log(`Finished the head of ${files.length} pages`);
}
