// open: låser upp sparade data före en körning.
// save: låser det som ska sparas på grenen data, i mappen .tmp/save.
// site: lämnar bara det som webbplatsen får innehålla i public/data.
import { copyFile, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import type { ListingsFile, Settings } from "../shared/types.ts";
import { open, parseKeys, seal, type Sealed } from "../shared/vault.ts";
import { DATA, readJson, readText } from "./site.ts";

const STATE = ["history.json", "listings.json", "diagnostics.json", "feed.xml"];
const SAVE = ".tmp/save";
const isPrivate = (await readJson<Settings>("config/settings.json"))!.private;
const { keys, invalidRows } = parseKeys(process.env.SITE_KEYS ?? "");
if (invalidRows.length > 0) {
  throw new Error(`SITE_KEYS: rad ${invalidRows.join(", ")} är fel. Skriv namn, mellanslag och en nyckel på minst 16 tecken med bara a-z, A-Z, 0-9, _ och -.`);
}

const commands: Record<string, () => Promise<void>> = {
  async open() {
    const sealed = await readJson<Sealed>(`${DATA}/state.enc`);
    if (!sealed) return;
    for (const key of keys) {
      const files = await open<Record<string, string>>(sealed, key);
      if (!files) continue;
      for (const [name, text] of Object.entries(files)) if (STATE.includes(name)) await writeFile(`${DATA}/${name}`, text);
      return console.log("Sparade data är upplåsta.");
    }
    console.log("::warning::Ingen nyckel i SITE_KEYS passar de sparade uppgifterna, så historiken börjar om. Behåll minst en gammal nyckel när du byter.");
  },

  async save() {
    await rm(SAVE, { recursive: true, force: true });
    await mkdir(SAVE, { recursive: true });
    const files: Record<string, string> = {};
    for (const name of STATE) {
      const text = await readText(`${DATA}/${name}`);
      if (text !== null) files[name] = text;
    }
    const { updatedAt } = JSON.parse(files["listings.json"]!) as ListingsFile;
    // Tidpunkten behövs innan något är installerat, för att avgöra om det är dags.
    await writeFile(`${SAVE}/meta.json`, JSON.stringify({ updatedAt }));
    if (isPrivate) await writeFile(`${SAVE}/state.enc`, JSON.stringify(await seal(files, keys)));
    else for (const [name, text] of Object.entries(files)) await writeFile(`${SAVE}/${name}`, text);
    if ((await readText(`${DATA}/subscriptions.enc`)) !== null) await copyFile(`${DATA}/subscriptions.enc`, `${SAVE}/subscriptions.enc`);
  },

  async site() {
    const allowed = isPrivate ? ["listings.enc"] : ["listings.json", "feed.xml"];
    if (isPrivate) await writeFile(`${DATA}/listings.enc`, JSON.stringify(await seal(await readJson(`${DATA}/listings.json`), keys)));
    for (const name of await readdir(DATA)) if (!allowed.includes(name)) await rm(`${DATA}/${name}`, { recursive: true });
    console.log(`Webbplatsen får innehålla: ${(await readdir(DATA)).join(", ")}`);
  },
};

const command = commands[process.argv[2] ?? ""];
if (!command) throw new Error("Ange open, save eller site");
await command();
