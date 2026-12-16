// The site's icon as files, drawn from brand/logo.svg. Google only shows a logo beside a
// search result if the icon is a file it can fetch, not one written into the page. Writes:
//   static/favicon.svg           browser tabs
//   static/favicon-192.png       search engines, and browsers without SVG icons
//   static/favicon.ico           16, 32 and 48 px, for anything that asks for /favicon.ico
//   static/apple-touch-icon.png  180 px, for a phone's home screen (no transparent corners:
//                                iPhones round the corners themselves)
// The build copies static/ into the site, and scripts/head.mjs links every page to them.
// Keep the file names the same: search engines expect an icon's address not to change.
//
//   node scripts/brand/icons.mjs     (needs Chrome, which draws the pictures)

import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ICO_SIZES = [16, 32, 48];

// A slightly thicker line than the logo's, so it still reads at 16 px.
const svg = readFileSync("brand/logo.svg", "utf8").trim().replace('stroke-width="2.1"', 'stroke-width="2.4"');
const square = svg.replace('<rect x="1" y="1" width="22" height="22" rx="6"', '<rect width="24" height="24"');
if (!svg.includes('stroke-width="2.4"') || square === svg) throw new Error("brand/logo.svg has changed: update the replacements above");

const wanted = [
  ...ICO_SIZES.map((size) => ({name: `ico-${size}`, size, svg})),
  {name: "favicon-192", size: 192, svg},
  {name: "apple-touch-icon", size: 180, svg: square}
];

// Chrome draws each one on a canvas of the exact size, and hands back the PNGs as text.
const page = `<!doctype html><meta charset="utf-8"><body><script type="module">
for (const {name, size, svg} of ${JSON.stringify(wanted).replace(/</g, "\\u003c")}) {
  const image = new Image(size, size);
  image.src = "data:image/svg+xml," + encodeURIComponent(svg.replace("<svg ", \`<svg width="\${size}" height="\${size}" \`));
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), {width: size, height: size});
  canvas.getContext("2d").drawImage(image, 0, 0, size, size);
  const out = document.createElement("pre");
  out.textContent = name + "=" + canvas.toDataURL("image/png");
  document.body.append(out);
}
</script></body>`;

const dir = mkdtempSync(join(tmpdir(), "icons-"));
const pngs = new Map();
try {
  writeFileSync(join(dir, "icons.html"), page);
  const dom = execFileSync(
    CHROME,
    ["--headless=new", "--disable-gpu", `--user-data-dir=${join(dir, "profile")}`, "--virtual-time-budget=5000", "--dump-dom", `file://${join(dir, "icons.html")}`],
    {encoding: "utf8", maxBuffer: 1e8, stdio: ["ignore", "pipe", "ignore"]}
  );
  for (const [, name, data] of dom.matchAll(/<pre>([\w-]+)=data:image\/png;base64,([^<]+)<\/pre>/g)) pngs.set(name, Buffer.from(data, "base64"));
} finally {
  rmSync(dir, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
}
for (const {name} of wanted) if (!pngs.has(name)) throw new Error(`Chrome didn't draw ${name}`);

// An .ico file: a header, one 16-byte entry per picture, then the PNGs themselves.
function ico(sizes) {
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2); // an icon
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, i) => {
    const png = pngs.get(`ico-${size}`);
    const at = 6 + 16 * i;
    header.writeUInt8(size, at);
    header.writeUInt8(size, at + 1);
    header.writeUInt16LE(1, at + 4); // colour planes
    header.writeUInt16LE(32, at + 6); // bits per pixel
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...sizes.map((size) => pngs.get(`ico-${size}`))]);
}

writeFileSync("static/favicon.svg", `${svg}\n`);
writeFileSync("static/favicon-192.png", pngs.get("favicon-192"));
writeFileSync("static/apple-touch-icon.png", pngs.get("apple-touch-icon"));
writeFileSync("static/favicon.ico", ico(ICO_SIZES));
console.log("static/: favicon.svg, favicon-192.png, favicon.ico, apple-touch-icon.png");
