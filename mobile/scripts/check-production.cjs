// Fails if a production export contains development-only tools: the Profile > Developer
// section or the sample data module (src/dev). Run after `expo export`:
//   node scripts/check-production.cjs [exportDir]   (default: dist)
// Scans web .js bundles and native .hbc/.js bundles; Hermes keeps string literals readable.
const fs = require("node:fs");
const path = require("node:path");

const dir = path.resolve(process.argv[2] || path.join(__dirname, "..", "dist"));
// Markers from the Developer section and from src/dev/sampleData.ts. Keep in sync if those strings change.
const markers = ["Load sample data", "Remove sample data", "Sample meal for local testing.", "Sample food missing from catalog"];

if (!fs.existsSync(dir)) {
  console.error(`No export found at ${dir}. Run expo export first.`);
  process.exit(1);
}
const bundles = [];
(function walk(folder) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(js|hbc)$/.test(entry.name)) bundles.push(full);
  }
})(dir);
if (!bundles.length) {
  console.error(`No JavaScript bundles found in ${dir}.`);
  process.exit(1);
}
const found = [];
for (const file of bundles) {
  const text = fs.readFileSync(file).toString("latin1");
  for (const marker of markers) if (text.includes(marker)) found.push(`${path.relative(dir, file)}: "${marker}"`);
}
if (found.length) {
  console.error("Development-only code is in the production export:\n  " + found.join("\n  "));
  console.error("Keep developer tools behind __DEV__ (see the sampleTools require in src/AppShell.tsx).");
  process.exit(1);
}
console.log(`PASS: no developer tools or sample data in ${bundles.length} production bundle(s) under ${path.relative(process.cwd(), dir) || dir}.`);
