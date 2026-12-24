import { readFile } from "node:fs/promises";

export const DATA = "public/data";
export const REPO = process.env.GITHUB_REPOSITORY ?? "lindqvistandre/hyresradar-stockholm";
const [owner, name] = REPO.split("/");
export const SITE_URL = process.env.SITE_URL || `https://${owner}.github.io/${name}/`;

export async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function readJson<T>(path: string): Promise<T | null> {
  const text = await readText(path);
  return text === null ? null : (JSON.parse(text) as T);
}
