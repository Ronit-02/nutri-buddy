import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, basename, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { prepareNorthflank } from "../scripts/prepare-northflank.mjs";
import { configureMobile } from "../scripts/configure-northflank-mobile.mjs";

async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), "nutribuddy-northflank-"));
  t.after(async () => {
    const target = resolve(root);
    if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("nutribuddy-northflank-")) throw new Error("Unexpected test cleanup path.");
    await rm(target, { recursive: true, force: true });
  });
  await mkdir(join(root, "mobile"));
  return root;
}

test("monorepo preparation creates only local credentials and preserves them when rerun", async t => {
  const root = await workspace(t);
  const { privateFile } = await prepareNorthflank(root);
  assert.deepEqual(await readdir(join(root, ".deployment")), ["northflank-testing.env"]);
  const privateEnv = await readFile(privateFile, "utf8");
  assert.match(privateEnv, /^ANALYSIS_ACCESS_TOKEN=[A-Za-z0-9_-]{43}$/m);
  assert.equal(privateEnv.includes("WEB_TEST_"), false);
  assert.equal(privateEnv.includes("GEMINI_API_KEY"), false);
  await prepareNorthflank(root);
  assert.equal(await readFile(privateFile, "utf8"), privateEnv);
});

test("existing backend tokens are preserved when obsolete web hosting credentials are removed", async t => {
  const root = await workspace(t);
  await mkdir(join(root, ".deployment"));
  const privateFile = join(root, ".deployment", "northflank-testing.env");
  const token = "existing-private-testing-0123456789abcdef";
  await writeFile(privateFile, `ANALYSIS_ACCESS_TOKEN=${token}\r\nEXPO_PUBLIC_ANALYSIS_TEST_TOKEN=${token}\r\nWEB_TEST_USERNAME=obsolete\r\nWEB_TEST_PASSWORD=obsolete\r\n`);
  await prepareNorthflank(root);
  const content = await readFile(privateFile, "utf8");
  assert.ok(content.includes(`ANALYSIS_ACCESS_TOKEN=${token}\n`));
  assert.equal(content.includes("WEB_TEST_"), false);
});

test("invalid existing credentials are not silently overwritten", async t => {
  const root = await workspace(t);
  const { privateFile } = await prepareNorthflank(root);
  await writeFile(privateFile, "ANALYSIS_ACCESS_TOKEN=invalid\n");
  await assert.rejects(prepareNorthflank(root), /not overwritten/);
  assert.equal(await readFile(privateFile, "utf8"), "ANALYSIS_ACCESS_TOKEN=invalid\n");
});

test("native mobile configuration preserves other settings and rejects unsafe origins", async t => {
  const root = await workspace(t);
  await prepareNorthflank(root);
  const target = join(root, "mobile", ".env.local");
  await writeFile(target, "UNRELATED_SETTING=keep\nEXPO_PUBLIC_ANALYSIS_URL=https://old.example\nEXPO_PUBLIC_ANALYSIS_TEST_TOKEN=old\n");
  assert.equal(await configureMobile("https://testing.example/", root), "https://testing.example");
  const configured = await readFile(target, "utf8");
  assert.match(configured, /^UNRELATED_SETTING=keep$/m);
  assert.match(configured, /^EXPO_PUBLIC_ANALYSIS_URL=https:\/\/testing\.example$/m);
  assert.equal(configured.match(/^EXPO_PUBLIC_ANALYSIS_TEST_TOKEN=/gm).length, 1);
  for (const url of ["http://testing.example", "https://testing.example/path", "https://user:pass@testing.example", "https://testing.example/?secret=value"]) {
    await assert.rejects(configureMobile(url, root));
    assert.equal(await readFile(target, "utf8"), configured);
  }
});
