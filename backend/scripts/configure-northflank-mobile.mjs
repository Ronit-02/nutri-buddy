import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

export async function configureMobile(urlValue, workspaceRoot = fileURLToPath(new URL("../../", import.meta.url))) {
  let url;
  try { url = new URL(urlValue); } catch { throw new Error("Supply the Northflank HTTPS service URL with --url."); }
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Use an HTTPS service origin without a path, credentials, query or fragment.");
  }
  const privateEnv = await readFile(join(workspaceRoot, ".deployment", "northflank-testing.env"), "utf8");
  const token = /^ANALYSIS_ACCESS_TOKEN=([A-Za-z0-9_-]{32,128})$/m.exec(privateEnv)?.[1];
  if (!token) throw new Error("Run prepare:northflank first to create the private testing token.");
  const target = join(workspaceRoot, "mobile", ".env.local");
  const existing = await readFile(target, "utf8").catch(error => { if (error.code === "ENOENT") return ""; throw error; });
  const retained = existing.split(/\r?\n/).filter(line => !/^\s*(?:export\s+)?EXPO_PUBLIC_ANALYSIS_(?:URL|TEST_TOKEN)\s*=/.test(line)).join("\n").trimEnd();
  await writeFile(target, `${retained ? retained + "\n" : ""}EXPO_PUBLIC_ANALYSIS_URL=${url.origin}\nEXPO_PUBLIC_ANALYSIS_TEST_TOKEN=${token}\n`, { mode: 0o600 });
  return url.origin;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const origin = await configureMobile(process.argv[process.argv.indexOf("--url") + 1]);
    console.log(`Mobile testing backend set to ${origin}. Fully reload the Expo app. The testing token was not printed.`);
  } catch { console.error("Could not configure mobile testing. Run prepare:northflank, then provide the HTTPS origin with --url. Existing settings were not changed if validation failed."); process.exitCode = 1; }
}
