import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { AnalysisError, catalog, createGeminiAnalyzer, validateAnalysis, validateImage } from "../src/analysis.mjs";
import { createAnalysisServer, privateHost } from "../src/server.mjs";

const image = { mimeType: "image/jpeg", imageBase64: readFileSync(new URL("../../mobile/assets/meals/breakfast.jpg", import.meta.url)).toString("base64") };
const suggestion = { mealName: "Rice and vegetables", notes: "Review the recipe.", items: [
  { name: "Rice", notes: "Confirm cooked weight.", ingredients: [{ name: "Cooked rice", grams: 150, inferred: false, assumption: "", perGram: { calories: 1.3, protein: 0.0269, carbs: 0.2817, fat: 0.0028, fiber: 0.004 } }] },
  { name: "Vegetable curry", notes: "Recipe estimated.", ingredients: [{ name: "Vegetable mixture", grams: 120, inferred: true, assumption: "Typical recipe proportions estimated.", perGram: { calories: 0.8, protein: 0.02, carbs: 0.09, fat: 0.04, fiber: null } }] },
] };
const payload = (value = suggestion) => ({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(value) }] } }] });

test("Gemini gets the key only in a header, and only validated food suggestions are returned", async () => {
  const key = "test-provider-secret";
  const analyze = createGeminiAnalyzer({ apiKey: key, fetchImpl: async (url, init) => {
    assert.equal(url.includes(key), false);
    assert.equal(init.headers["x-goog-api-key"], key);
    const body = JSON.parse(init.body);
    assert.equal(init.body.includes(key), false);
    assert.equal(body.contents[0].parts[1].inlineData.data, image.imageBase64);
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    return Response.json(payload({ ...suggestion, calories: 99999 }));
  } });
  const result = await analyze(validateImage(image));
  assert.equal(result.provider, "gemini");
  assert.equal(result.model, "gemini-3.5-flash-lite");
  assert.equal(result.items[1].foodId, null);
  assert.equal(result.items[1].recipe.model, result.model);
  assert.equal(result.items[0].nutrients.calories, 195);
  assert.equal(result.nutrients.calories, 291);
  assert.equal(result.schemaVersion, 2);
  assert.equal("calories" in result, false);
  assert.equal(JSON.stringify(result).includes(key), false);
});

test("invalid ingredient units, missing nutrients and impossible quantities are rejected", () => {
  const base = suggestion.items[0].ingredients[0];
  for (const ingredient of [
    { ...base, grams: -1 }, { ...base, grams: 2001 }, { ...base, grams: "150" },
    { ...base, perGram: { ...base.perGram, calories: 130 } },
    { ...base, perGram: { ...base.perGram, protein: undefined } },
    { ...base, perGram: { ...base.perGram, protein: 0.6, carbs: 0.7 } },
  ]) assert.throws(() => validateAnalysis({ ...suggestion, items: [{ ...suggestion.items[0], ingredients: [ingredient] }] }), /could not be read/);
  assert.throws(() => validateAnalysis({ ...suggestion, items: [] }), (error) => error.code === "NO_FOOD");
  assert.throws(() => validateImage({ mimeType: "image/jpeg", imageBase64: Buffer.from("not a JPEG").toString("base64") }));
  assert.throws(() => validateImage({ ...image, mimeType: "image/png" }));
  assert.throws(() => validateImage({ ...image, imageBase64: "a".repeat(7 * 1024 * 1024) }));
});

test("an unknown sandwich gets complete ingredient estimates and backend totals without any library match", () => {
  const raw = JSON.parse(readFileSync(new URL("./fixtures/ingredient-meal.json", import.meta.url), "utf8"));
  const result = validateAnalysis({ ...raw, nutrients: { calories: 999999 }, items: raw.items.map(item => ({ ...item, calories: 999999 })) });
  assert.equal(result.items[0].foodId, null);
  assert.equal(result.items[0].grams, 180);
  assert.deepEqual(result.nutrients, { calories: 722, protein: 30, carbs: 61, fat: 44, fiber: 12.4 });
  assert.equal(result.items[0].recipe.ingredients[1].inferred, true);
  raw.items[0].ingredients[1].perGram.fiber = null;
  assert.equal("fiber" in validateAnalysis(raw).nutrients, false);
});

test("Indian dal estimates include inferred ghee and water once without requiring a dish catalogue entry", () => {
  const result = validateAnalysis({ mealName: "Dal", notes: "Confirm ghee amount.", items: [{ name: "Dal", notes: "", ingredients: [
    { name: "Cooked lentils", grams: 150, inferred: false, assumption: "", perGram: { calories: 1.16, protein: 0.0902, carbs: 0.2013, fat: 0.0038, fiber: 0.079 } },
    { name: "Ghee", grams: 5, inferred: true, assumption: "Estimated tadka amount.", perGram: { calories: 8.76, protein: 0, carbs: 0, fat: 0.995, fiber: 0 } },
    { name: "Water", grams: 50, inferred: true, assumption: "Estimated recipe water.", perGram: { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 } },
  ] }] });
  assert.equal(result.items[0].grams, 205);
  assert.equal(result.nutrients.calories, 217.8);
  assert.equal(result.nutrients.protein, 13.53);
});

test("quota failures, refusals and errors are sanitized without automatic provider retries", async () => {
  let calls = 0;
  const quota = createGeminiAnalyzer({ apiKey: "secret", fetchImpl: async () => { calls++; return Response.json({ error: { message: "secret" } }, { status: 429 }); } });
  await assert.rejects(quota(image), (error) => error.code === "PROVIDER_QUOTA" && !error.message.includes("secret"));
  assert.equal(calls, 1);
  const refused = createGeminiAnalyzer({ apiKey: "secret", fetchImpl: async () => Response.json({ candidates: [{ finishReason: "SAFETY" }] }) });
  await assert.rejects(refused(image), (error) => error.code === "INVALID_RESULT");
  const offline = createGeminiAnalyzer({ apiKey: "secret", fetchImpl: async () => { throw new Error("secret"); } });
  await assert.rejects(offline(image), (error) => error.code === "CONNECTION_FAILED" && !error.message.includes("secret"));
});

test("Gemini overload is reported distinctly without exposing its response or retrying", async (t) => {
  let calls = 0;
  const analyze = createGeminiAnalyzer({ apiKey: "private-provider-key", fetchImpl: async () => {
    calls++;
    return Response.json({ error: { status: "UNAVAILABLE", message: "private-provider-key and private provider details" } }, { status: 503 });
  } });
  const url = await serverFixture(t, { analyze });
  const response = await post(url);
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.code, "PROVIDER_BUSY");
  assert.match(body.message, /Gemini is busy/);
  assert.equal(JSON.stringify(body).includes("private-provider"), false);
  assert.equal(calls, 1);
});

async function serverFixture(t, options = {}) {
  const server = createAnalysisServer({ analyze: async () => ({ ...suggestion, provider: "gemini" }), ...options });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  t.after(async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); });
  return `http://127.0.0.1:${server.address().port}`;
}
const post = (url, body = image, extra = {}) => fetch(`${url}/analyze`, { method: "POST", headers: { "Content-Type": "application/json", ...extra }, body: JSON.stringify(body) });

test("local HTTP endpoint validates uploads, returns sources, rejects foreign origins and enforces quota", async (t) => {
  let calls = 0;
  const url = await serverFixture(t, { limitPerHour: 1, analyze: async () => { calls++; return suggestion; } });
  assert.equal((await fetch(`${url}/health`)).status, 200);
  const library = await (await fetch(`${url}/foods`)).json();
  assert.equal(library.catalog.length, catalog.foods.length);
  assert.equal(calls, 0, "Manual food matching must not call Gemini");
  assert.equal((await post(url, image, { Origin: "https://foreign.example" })).status, 403);
  assert.equal((await post(url, { mimeType: "image/jpeg", imageBase64: "invalid" })).status, 400);
  assert.equal(calls, 0);
  const response = await post(url, image, { Origin: "http://localhost:8081" });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.catalog.length, catalog.foods.length);
  assert.equal(result.catalog.find((food) => food.id === "cooked_white_rice").source.fdcId, 168878);
  assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:8081");
  assert.equal((await post(url)).status, 429);
  assert.equal(calls, 1);
});

test("server errors never expose provider credentials or raw exception text", async (t) => {
  const url = await serverFixture(t, { analyze: async () => { throw new Error("private-key-value"); } });
  const response = await post(url);
  assert.equal(response.status, 500);
  assert.equal((await response.text()).includes("private-key-value"), false);
  assert.equal(privateHost("8.8.8.8"), false);
  assert.equal(privateHost("::ffff:192.168.1.3"), true);
  assert.equal(privateHost("172.32.1.1"), false);
});

test("concurrent requests cannot bypass the in-flight analysis limit", async (t) => {
  let release;
  let started;
  const startedPromise = new Promise((resolve) => { started = resolve; });
  const url = await serverFixture(t, { maxConcurrent: 1, analyze: async () => {
    started(); await new Promise((resolve) => { release = resolve; }); return suggestion;
  } });
  const first = post(url);
  await startedPromise;
  assert.equal((await post(url)).status, 429);
  release();
  assert.equal((await first).status, 200);
});

test("provider errors from the server keep a useful retry code", async (t) => {
  const url = await serverFixture(t, { analyze: async () => { throw new AnalysisError("PROVIDER_QUOTA", "Try later.", 429); } });
  const response = await post(url);
  assert.equal(response.status, 429);
  assert.equal((await response.json()).code, "PROVIDER_QUOTA");
});
