import { spawn } from "node:child_process";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const firebaseDir = fileURLToPath(new URL("../../firebase/", import.meta.url));

function selectHost(requested) {
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((entry) => entry?.family === "IPv4" && !entry.internal)
    .map((entry) => entry.address)
    .filter((address) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address));
  const hosts = [...new Set(addresses)];
  if (requested === "127.0.0.1" || hosts.includes(requested)) return requested;
  if (!requested && hosts.length === 1) return hosts[0];
  const choices = hosts.length
    ? ` Available LAN addresses: ${hosts.join(", ")}.`
    : " Join a trusted Wi-Fi network first.";
  throw new Error(`Run npm run demo:android -- <this computer’s private LAN IP>.${choices}`);
}

function runNode(script, args, options = {}) {
  const child = spawn(process.execPath, [script, ...args], {
    cwd: firebaseDir,
    stdio: "inherit",
    ...options,
  });
  const interrupt = () => child.kill("SIGINT");
  const terminate = () => child.kill("SIGTERM");
  process.once("SIGINT", interrupt);
  process.once("SIGTERM", terminate);
  return new Promise((resolveExit, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => {
      if (code === 0 || signal === "SIGINT" || code === 130) resolveExit();
      else reject(new Error(`${script} exited with ${code ?? signal}`));
    });
  }).finally(() => {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", terminate);
  });
}

async function main() {
  const host = selectHost(process.argv[2]);
  const port = Number(process.argv[3] ?? "8081");
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error("Use a Metro port between 1024 and 65535.");
  }
  const configPath = resolve(firebaseDir, `.demo-${process.pid}.local.json`);
  const config = JSON.parse(await readFile(resolve(firebaseDir, "firebase.json"), "utf8"));
  config.emulators.auth.host = host;
  config.emulators.storage.host = host;
  config.emulators.firestore.host = host;
  config.emulators.functions.host = host;
  config.emulators.ui.enabled = false;

  await runNode("functions/node_modules/typescript/bin/tsc", ["-p", "functions/tsconfig.build.json"]);
  await writeFile(configPath, JSON.stringify(config), { flag: "wx" });
  try {
    console.log(`Starting the demo on ${host}. Open Settings → Developer tools → Ping backend on the phone.`);
    await runNode(
      "node_modules/firebase-tools/lib/bin/firebase.js",
      [
        "emulators:exec",
        "--only",
        "auth,firestore,functions,storage",
        "--project",
        "demo-lumio",
        "--config",
        configPath,
        `npm --prefix ../mobile start -- --lan --port ${port}`,
      ],
      {
        env: {
          ...process.env,
          APP_ENV: "dev",
          EXPO_PUBLIC_USE_EMULATOR: "1",
          EXPO_PUBLIC_EMULATOR_HOST: host,
          REACT_NATIVE_PACKAGER_HOSTNAME: host,
        },
      },
    );
  } finally {
    await unlink(configPath);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
