const { spawn } = require("node:child_process");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const children = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
function run(file, args, cwd, env = {}) {
  const child = spawn(process.execPath, [file, ...args], { cwd, stdio: "inherit", windowsHide: true, env: { ...process.env, NODE_USE_SYSTEM_CA: process.env.NODE_USE_SYSTEM_CA || "1", ...env } });
  children.push(child);
  child.on("error", () => { console.error("A development service could not start."); stop(1); });
  child.on("exit", (code) => { if (!stopping) stop(code ?? 1); });
}
async function main() {
  let running = false;
  try {
    const response = await fetch("http://127.0.0.1:3001/health", { signal: AbortSignal.timeout(1500) });
    const health = await response.json();
    if (health.service !== "nutri-buddy-analysis") throw new Error("Unexpected service");
    running = true;
  } catch { /* Start the analysis service if no compatible service is already running. */ }
  const phone = process.argv.includes("--phone");
  if (!running) run(path.join(root, "backend/src/server.mjs"), [], path.join(root, "backend"));
  else console.log("Using the running local meal analysis service on port 3001.");
  run(path.join(root, "mobile-v2/node_modules/expo/bin/cli"), ["start", "--offline", "--port", "8082", ...(phone ? [] : ["--web"])], path.join(root, "mobile-v2"));
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
main().catch(() => { console.error("The app development services could not start."); stop(1); });
