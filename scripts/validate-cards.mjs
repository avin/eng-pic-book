// Checks public/cards/*.json against the WordCard format in src/card.ts.
// Usage: node scripts/validate-cards.mjs [wordId ...]       (no ids: every card)
//        node scripts/validate-cards.mjs --batch <file.jsonl> (the wordIds of a JSON-lines task file)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const cardsDir = join(root, "public", "cards");
const words = JSON.parse(readFileSync(join(root, "src", "data", "words.json"), "utf8"));
const PARTS_OF_SPEECH = ["noun", "verb", "adjective", "adverb", "pronoun", "preposition",
  "conjunction", "interjection", "phrase"];

const cyrillic = /[а-яё]/i;
const latin = /[a-z]/i;
const args = process.argv.slice(2);
const ids = args[0] === "--batch"
  ? readFileSync(args[1], "utf8").split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line).wordId)
  : args.length
    ? args
    : readdirSync(cardsDir).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5));

let errorCount = 0;
let warningCount = 0;

for (const id of ids) {
  const errors = [];
  const warnings = [];
  const check = (condition, message) => { if (!condition) errors.push(message); };
  const keys = (object, allowed, where) => {
    for (const key of Object.keys(object)) check(allowed.includes(key), `${where}: unknown key "${key}"`);
  };
  const example = (item, where) => {
    check(item && typeof item === "object", `${where}: not an object`);
    if (!item || typeof item !== "object") return;
    keys(item, ["en", "ru"], where);
    check(typeof item.en === "string" && latin.test(item.en) && !cyrillic.test(item.en), `${where}.en: English text expected`);
    check(typeof item.ru === "string" && cyrillic.test(item.ru), `${where}.ru: Russian text expected`);
  };

  let card;
  try {
    card = JSON.parse(readFileSync(join(cardsDir, `${id}.json`), "utf8"));
  } catch (error) {
    errors.push(`cannot read: ${error.message}`);
  }

  if (card) {
    const word = words[id];
    keys(card, ["schemaVersion", "wordId", "english", "senses", "phrases", "note"], "card");
    check(word, "wordId is not in words.json");
    check(card.schemaVersion === 1, "schemaVersion must be 1");
    check(card.wordId === id, `wordId "${card.wordId}" does not match the file name`);
    check(!word || card.english === word.english, `english "${card.english}" differs from words.json`);
    check(Array.isArray(card.senses) && card.senses.length > 0, "senses must be a non-empty array");

    const senses = Array.isArray(card.senses) ? card.senses : [];
    check(senses.filter((sense) => sense?.inBook).length === 1, "exactly one sense must have inBook: true");
    check(senses[0]?.inBook === true, "the inBook sense must come first");
    senses.forEach((sense, index) => {
      const where = `senses[${index}]`;
      keys(sense, ["partOfSpeech", "translations", "meaning", "inBook", "examples"], where);
      check(PARTS_OF_SPEECH.includes(sense.partOfSpeech), `${where}.partOfSpeech "${sense.partOfSpeech}" is unknown`);
      check(Array.isArray(sense.translations) && sense.translations.length > 0
        && sense.translations.every((text) => typeof text === "string" && cyrillic.test(text)),
        `${where}.translations must be Russian strings`);
      check(typeof sense.meaning === "string" && cyrillic.test(sense.meaning), `${where}.meaning must be Russian text`);
      check(sense.inBook === undefined || typeof sense.inBook === "boolean", `${where}.inBook must be a boolean`);
      check(Array.isArray(sense.examples) && sense.examples.length >= 2 && sense.examples.length <= 4,
        `${where}.examples must have 2–4 items`);
      (sense.examples ?? []).forEach((item, exampleIndex) => example(item, `${where}.examples[${exampleIndex}]`));
    });

    if (card.phrases !== undefined) {
      check(Array.isArray(card.phrases), "phrases must be an array");
      (card.phrases ?? []).forEach((item, index) => example(item, `phrases[${index}]`));
    }
    if (card.note !== undefined) check(typeof card.note === "string" && cyrillic.test(card.note), "note must be Russian text");

    // Soft check: every example should contain the headword (or its first word).
    const stem = (word?.english ?? card.english ?? "").replace(/\([^)]*\)/g, "").trim().split(/\s+/)[0]
      ?.toLowerCase().slice(0, Math.max(3, Math.min(5, (card.english ?? "").length - 1)));
    senses.forEach((sense, index) => (sense.examples ?? []).forEach((item, exampleIndex) => {
      if (stem && typeof item?.en === "string" && !item.en.toLowerCase().includes(stem)) {
        warnings.push(`senses[${index}].examples[${exampleIndex}] may not use the word: "${item.en}"`);
      }
    }));
  }

  errorCount += errors.length;
  warningCount += warnings.length;
  for (const message of errors) console.log(`ERROR ${id}: ${message}`);
  for (const message of warnings) console.log(`warn  ${id}: ${message}`);
}

console.log(`${ids.length} cards, ${errorCount} errors, ${warningCount} warnings`);
process.exit(errorCount ? 1 : 0);
