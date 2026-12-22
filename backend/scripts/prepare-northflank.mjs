import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export async function prepareNorthflank(workspaceRoot = fileURLToPath(new URL("../../", import.meta.url))) {
  const privateFile = join(workspaceRoot, ".deployment", "northflank-testing.env");
  await mkdir(dirname(privateFile), { recursive: true });
  const previous = await readFile(privateFile, "utf8").catch(error => { if (error.code === "ENOENT") return null; throw error; });
  const value = key => new RegExp(`^${key}=([^\\r\\n]+)\\r?$`, "m").exec(previous || "")?.[1];
  let token = value("ANALYSIS_ACCESS_TOKEN");
  if (previous !== null && !/^[A-Za-z0-9_-]{32,128}$/.test(token || "")) throw new Error("The existing private testing token is invalid. It was not overwritten.");
  token ||= randomBytes(32).toString("base64url");
  const values = { ANALYSIS_ACCESS_TOKEN: token, EXPO_PUBLIC_ANALYSIS_TEST_TOKEN: token };
  const retained = (previous || "# Private testing credentials. Never commit or upload this file.\n").split(/\r?\n/)
    .filter(line => !/^(ANALYSIS_ACCESS_TOKEN|EXPO_PUBLIC_ANALYSIS_TEST_TOKEN|WEB_TEST_USERNAME|WEB_TEST_PASSWORD)=/.test(line)).join("\n").trimEnd();
  await writeFile(privateFile, retained + "\n" + Object.entries(values).map(([key, content]) => `${key}=${content}`).join("\n") + "\n",
    { mode: 0o600, flag: previous === null ? "wx" : "w" });
  return { privateFile };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await prepareNorthflank();
    console.log(`Private credentials (DO NOT UPLOAD): ${result.privateFile}\nPush the original repository root, including backend/ and mobile/, to your private nutri-buddy repository.\nDo not use the old backend-only upload folder. Existing testing credentials were preserved.`);
  } catch { console.error("Could not prepare private testing credentials. Check .deployment/northflank-testing.env. Credentials were not printed."); process.exitCode = 1; }
}
