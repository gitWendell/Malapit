// Derive small public search files from the already-reviewed bundled PSGC data.
import { readFile, mkdir, writeFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { barangaySearchPrefixes } from "../lib/rental-location-search.ts";

const root = new URL("../public/locations/", import.meta.url);
const index = JSON.parse(await readFile(new URL("index.json", root), "utf8"));
const areas = new Map();
for (const file of (await readdir(new URL("areas/", root))).filter(file => file.endsWith(".json")).sort()) {
  const area = JSON.parse(await readFile(new URL(`areas/${file}`, root), "utf8"));
  for (const [city, barangays] of Object.entries(area.cities)) areas.set(city, barangays);
}
const shards = new Map();
let count = 0;
for (const city of index.cities) {
  for (const barangay of areas.get(city.code) || []) {
    count++;
    for (const prefix of barangaySearchPrefixes(barangay.name)) {
      if (!shards.has(prefix)) shards.set(prefix, []);
      shards.get(prefix).push([city.code, barangay]);
    }
  }
}
if (count !== 42010) throw new Error(`Expected 42010 barangays, found ${count}`);
const entries = [...shards].sort(([a], [b]) => a.localeCompare(b));
const version = createHash("sha256").update(JSON.stringify(entries)).digest("hex").slice(0, 12);
const output = new URL(`search/${version}/`, root);
await mkdir(output, { recursive: true });
for (const [prefix, rows] of entries) await writeFile(new URL(`${prefix}.json`, output), JSON.stringify(rows) + "\n");
await writeFile(new URL("search/index.json", root), JSON.stringify({ version, prefixes: entries.map(([prefix]) => prefix) }) + "\n");
console.log(`Built ${entries.length} search files for ${count} barangays (${version}).`);
