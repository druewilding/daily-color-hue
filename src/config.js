import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

// Kept outside the repo, because the app key lets anyone on the network control the lights
export const CONFIG_FILE = join(
  process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
  "daily-color-hue",
  "config.json"
);

export async function loadConfig() {
  try {
    return JSON.parse(await readFile(CONFIG_FILE, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function saveConfig(config) {
  await mkdir(dirname(CONFIG_FILE), { recursive: true });
  await writeFile(CONFIG_FILE, JSON.stringify(config, null, 2) + "\n");
  await chmod(CONFIG_FILE, 0o600);
}
