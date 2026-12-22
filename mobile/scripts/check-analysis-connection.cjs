const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const exportsObject = {};
const code = ts.transpileModule(readFileSync(path.join(__dirname, "../src/services/analysis-connection.ts"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
vm.runInNewContext(code, { exports: exportsObject, URL, Error });
const { configuredAnalysisConnection: connection } = exportsObject;
const token = "private-testing-only-0123456789abcdef";

test("local development does not get cloud credentials", () => {
  assert.equal(connection(undefined, undefined, true), null);
  assert.equal(connection(" ", " ", true), null);
  assert.throws(() => connection(undefined, token, true), /Set the hosted analysis URL/);
});

test("installed builds use an explicit HTTPS backend connection", () => {
  assert.equal(connection(undefined, undefined, false), null);
  const configured = connection("https://api.nutri-buddy.example", token, false);
  assert.equal(configured.origin, "https://api.nutri-buddy.example");
  assert.equal(configured.headers.Authorization, `Bearer ${token}`);
});

test("private testing authorization is attached to the explicitly configured HTTPS origin", () => {
  const configured = connection("https://testing.example/", token, true);
  assert.equal(configured.origin, "https://testing.example");
  assert.equal(configured.headers.Authorization, `Bearer ${token}`);
  assert.equal(configured.headers["Content-Type"], "application/json");
});

test("testing credentials are never sent over HTTP, even in development", () => {
  assert.throws(() => connection("http://localhost:3001", token, true), /requires an HTTPS URL/);
  assert.throws(() => connection("https://testing.example", "invalid", true), /valid testing access token/);
  assert.throws(() => connection("https://username:password@testing.example", token, true), /secure connection/);
});

test("explicit local HTTP remains usable without a token only in development", () => {
  const configured = connection("http://localhost:3001", undefined, true);
  assert.equal(configured.origin, "http://localhost:3001");
  assert.equal(configured.headers.Authorization, undefined);
  assert.throws(() => connection("http://localhost:3001", undefined, false), /secure connection/);
  assert.throws(() => connection("not a URL", undefined, true), /could not be read/);
});
