// Words with the same English text and Russian translation share one card. For every such
// group this copies an existing card to the group's words that have none, setting their wordId.
// Usage: node scripts/copy-duplicate-cards.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const cardsDir = join(root, "public", "cards");
const words = JSON.parse(readFileSync(join(root, "src", "data", "words.json"), "utf8"));

const groups = new Map();
for (const [id, word] of Object.entries(words)) {
  const key = `${word.english.trim().toLowerCase()}|${word.russian.trim().toLowerCase()}`;
  groups.set(key, [...(groups.get(key) ?? []), id]);
}

let copied = 0;
for (const ids of groups.values()) {
  const source = ids.find((id) => existsSync(join(cardsDir, `${id}.json`)));
  if (!source) continue;
  const card = JSON.parse(readFileSync(join(cardsDir, `${source}.json`), "utf8"));
  for (const id of ids) {
    const file = join(cardsDir, `${id}.json`);
    if (existsSync(file)) continue;
    writeFileSync(file, JSON.stringify({ ...card, wordId: id, english: words[id].english }, null, 2) + "\n");
    copied++;
  }
}
console.log(`copied ${copied} cards`);
