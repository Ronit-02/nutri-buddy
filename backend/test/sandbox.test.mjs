import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { createAnalysisServer } from "../src/server.mjs";

const token = "private-testing-only-0123456789abcdef";
const image = { mimeType: "image/jpeg", imageBase64: Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64") };
const authorization = { Authorization: `Bearer ${token}` };

async function fixture(t, options = {}) {
  const server = createAnalysisServer({ accessMode: "sandbox", accessToken: token, analyze: async () => ({ mealName: "Test meal" }), ...options });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  return `http://127.0.0.1:${server.address().port}`;
}

const post = (url, headers = {}, body = image) => fetch(`${url}/analyze`, {
  method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
});

test("sandbox configuration fails closed without a strong token or valid origin list", () => {
  for (const accessToken of ["", "short", "x".repeat(129), "private token with spaces".repeat(2)]) {
    assert.throws(() => createAnalysisServer({ accessMode: "sandbox", accessToken }), /requires an ANALYSIS_ACCESS_TOKEN/);
  }
  assert.throws(() => createAnalysisServer({ accessMode: "public" }), /Invalid analysis access mode/);
  assert.throws(() => createAnalysisServer({ allowedOrigins: ["*"] }), /exact HTTP or HTTPS origins/);
  assert.throws(() => createAnalysisServer({ allowedOrigins: ["https://example.com/path"] }), /exact HTTP or HTTPS origins/);
  assert.throws(() => createAnalysisServer({ limitPerHour: 101 }), /request limit/);
});

test("health is public, but sandbox food and analysis endpoints require the bearer token", async t => {
  let calls = 0;
  const url = await fixture(t, { analyze: async () => { calls++; return { mealName: "Test meal" }; } });
  const health = await fetch(`${url}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).accessMode, "sandbox");
  assert.equal((await fetch(`${url}/foods`)).status, 401);
  for (const header of [undefined, "Basic abc", "Bearer wrong", `Bearer ${token}x`]) {
    const response = await post(url, header ? { Authorization: header } : {});
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("www-authenticate"), "Bearer");
    const body = await response.text();
    assert.equal(body.includes(token), false);
    assert.equal(JSON.parse(body).code, "SANDBOX_ACCESS_REQUIRED");
  }
  assert.equal(calls, 0);
  assert.equal((await fetch(`${url}/foods`, { headers: authorization })).status, 200);
  assert.equal(calls, 0, "Health and food search do not consume Gemini calls");
  assert.equal((await post(url, authorization)).status, 200);
  assert.equal(calls, 1);
});

test("unauthorized and invalid uploads do not consume the sandbox provider budget", async t => {
  let now = 0; let calls = 0;
  const url = await fixture(t, { now: () => now, limitPerHour: 1, analyze: async () => { calls++; return {}; } });
  assert.equal((await post(url)).status, 401);
  assert.equal((await post(url, authorization, { mimeType: "image/jpeg", imageBase64: "invalid" })).status, 400);
  assert.equal((await post(url, authorization)).status, 200);
  const limited = await post(url, authorization);
  assert.equal(limited.status, 429);
  assert.equal(calls, 1);
  now += 3600000;
  assert.equal((await post(url, authorization)).status, 200);
  assert.equal(calls, 2);
});

test("sandbox CORS accepts exact configured browser origins and the authorization preflight", async t => {
  const origin = "http://localhost:8081";
  const url = await fixture(t, { allowedOrigins: [origin] });
  const preflight = await fetch(`${url}/analyze`, { method: "OPTIONS", headers: {
    Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type",
  } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
  assert.match(preflight.headers.get("access-control-allow-headers"), /Authorization/);
  assert.equal((await post(url, { ...authorization, Origin: origin })).status, 200);
  for (const Origin of ["http://localhost:8082", "http://localhost:8081.evil.example", "https://foreign.example", "null"]) {
    const response = await post(url, { ...authorization, Origin });
    assert.equal(response.status, 403);
    assert.equal(response.headers.has("access-control-allow-origin"), false);
  }
});

test("sandbox is closed to browser origins by default while native requests remain available", async t => {
  const url = await fixture(t);
  assert.equal((await post(url, { ...authorization, Origin: "http://localhost:8081" })).status, 403);
  assert.equal((await post(url, authorization)).status, 200);
});
