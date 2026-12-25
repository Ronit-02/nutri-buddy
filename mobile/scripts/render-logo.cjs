// Renders every app icon from src/components/logo-mark.json (the same geometry BrandMark draws in the app).
// Usage, from mobile-v2:  node scripts/render-logo.cjs . assets   (needs Microsoft Edge for Playwright)
const path = require("path"), fs = require("fs");
const [root = ".", out = "assets"] = process.argv.slice(2);
const { chromium } = require(path.resolve(root, "node_modules", "playwright-core"));
const logo = require(path.resolve(root, "src", "components", "logo-mark.json"));
const PEACH = "#FFB58A", INK = "#242424";

const glyph = (fg) => `<g transform="${logo.transform}"><path d="${logo.n}" fill="none" stroke="${fg}" stroke-width="${logo.stroke}" stroke-linecap="round" stroke-linejoin="round"/><path d="${logo.leaf}" fill="${fg}"/></g>`;
// Scale the 100-unit mark about the centre: used to keep Android art inside its safe zone.
const scaled = (s, body) => `<g transform="translate(${50 - 50 * s} ${50 - 50 * s}) scale(${s})">${body}</g>`;
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`;
const tile = (rx = 0) => `<rect width="100" height="100" rx="${rx}" fill="${PEACH}"/>`;
// Small renders (favicon) use the tighter header padding, as approved.
const glyphSmall = (fg) => glyph(fg).replace(logo.transform, logo.transformSmall);

const assets = [
  { file: "icon.png", size: 1024, opaque: true, svg: svg(tile() + glyph(INK)) },                 // iOS masks the corners itself
  { file: "android-icon-background.png", size: 1024, opaque: true, svg: svg(tile()) },
  { file: "android-icon-foreground.png", size: 1024, svg: svg(scaled(0.69, glyph(INK))) },      // within the 66/108 safe zone
  { file: "android-icon-monochrome.png", size: 1024, svg: svg(scaled(0.69, glyph("#FFFFFF"))) },
  { file: "splash-icon.png", size: 1024, svg: svg(scaled(0.6, tile(logo.tileRadius) + glyph(INK))) },
  { file: "favicon.png", size: 64, svg: svg(tile(logo.tileRadiusSmall) + glyphSmall(INK)) },
];

(async () => {
  const browser = await chromium.launch({ channel: "msedge" }), page = await browser.newPage();
  for (const a of assets) {
    await page.setViewportSize({ width: a.size, height: a.size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${a.svg.replace("<svg ", `<svg width="${a.size}" height="${a.size}" `)}</body></html>`);
    await page.screenshot({ path: path.resolve(out, a.file), omitBackground: !a.opaque });
  }
  fs.writeFileSync(path.resolve(out, "logo.svg"), svg(tile(logo.tileRadius) + glyph(INK)) + "\n");
  await browser.close();
  console.log(`Rendered ${assets.length} icons and logo.svg into ${out}`);
})().catch(error => { console.error(error); process.exit(1); });
