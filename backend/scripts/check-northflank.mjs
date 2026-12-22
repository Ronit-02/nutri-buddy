import { readFile } from "node:fs/promises";

try {
  const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error();
  const content = await readFile(new URL("../../.deployment/northflank-testing.env", import.meta.url), "utf8");
  const token = /^ANALYSIS_ACCESS_TOKEN=([A-Za-z0-9_-]{32,128})$/m.exec(content)?.[1];
  if (!token) throw new Error();
  const request = (path, options = {}) => fetch(url.origin + path, { ...options, redirect: "error", signal: AbortSignal.timeout(15000) });
  const healthResponse = await request("/health");
  const health = await healthResponse.json();
  if (!healthResponse.ok || health.service !== "nutri-buddy-analysis" || health.accessMode !== "sandbox" || health.configured !== true) throw new Error();
  if ((await request("/foods")).status !== 401) throw new Error();
  if ((await request("/analyze", { method: "POST" })).status !== 401) throw new Error();
  const foodsResponse = await request("/foods", { headers: { Authorization: `Bearer ${token}` } });
  const foods = await foodsResponse.json();
  if (!foodsResponse.ok || !Array.isArray(foods.catalog) || foods.catalog.length !== 56) throw new Error();
  console.log("PASS: HTTPS health, sandbox mode, Gemini key presence, protected endpoints and authenticated food catalogue. No Gemini request was made.");
} catch {
  console.error("Deployment check failed. Check the HTTPS origin, running container, runtime variables and testing token. No provider analysis was requested.");
  process.exitCode = 1;
}
