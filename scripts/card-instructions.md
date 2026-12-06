# Writing word cards

A word card is a short, self-contained dictionary entry for one word of an English picture
dictionary for Russian speakers. The reader opens it from the book page to learn what the word
means, which other meanings it has, and how it is used. Everything in the card is written by you;
nothing else is shown next to it, so the card must make sense on its own.

## Input

For each word you get one JSON line:

```json
{"wordId":"p021-13-nail","english":"nail","russian":"гвоздь","pronunciationRu":"нэйл","ipa":"neɪl",
 "pageTitle":"ИНСТРУМЕНТЫ","neighbours":["chisel","file","hacksaw"]}
```

- `english` is the word as the book prints it. `(v)` marks a verb: `plane (v)` is the verb "to plane".
- `russian` is the book's translation: the meaning the picture shows.
- `pageTitle` and `neighbours` (other words on the same page) tell you the topic of the picture.

## Output

Write one file per word: `public/cards/<wordId>.json`, UTF-8, pretty-printed with 2 spaces.
The format is exactly this (TypeScript, from `src/card.ts`); add no other keys:

```ts
interface WordCard {
  schemaVersion: 1;
  wordId: string;        // copied from the input
  english: string;       // copied from the input exactly, "(v)" included
  senses: Sense[];       // the book's meaning first
  phrases?: Example[];   // optional: 2–4 common set phrases or collocations
  note?: string;         // optional: one short usage note in Russian
}

interface Sense {
  partOfSpeech: "noun" | "verb" | "adjective" | "adverb" | "pronoun" | "preposition"
    | "conjunction" | "interjection" | "phrase";
  translations: string[];  // Russian translations of this meaning, the most common first
  meaning: string;         // 1–2 sentences in Russian: what it is and when it is used
  inBook?: true;           // only on the meaning the book shows (the first sense)
  examples: Example[];     // 2–3 sentences
}

interface Example {
  en: string;  // a natural English sentence using the word in this meaning
  ru: string;  // its natural Russian translation
}
```

## Rules

- **The first sense is the book's meaning**, with `"inBook": true`, and its `translations` start
  with the book's `russian` (or its closest dictionary form). Exactly one sense has `inBook`.
- **Add other common meanings** as further senses: other meanings of the same word (`nail`:
  гвоздь and ноготь) and the same word as another part of speech (`plane (v)` → also the noun
  "самолёт"; `nail` → also the verb "прибивать"). Give 1–4 senses in all, most common first after
  the book's one. Skip rare, archaic or slang meanings. A word with one real meaning gets one sense.
- **Examples**: 2–3 per sense, short (5–14 words), everyday, British English (the book is
  British: "flat", "colour", "mum"). Each must use the word in that sense, in a natural form
  (plural or past tense is fine). Vary them: different situations and grammar.
- **Russian** is natural, not word-for-word; the translation of an example must be faithful.
- `meaning` explains the sense for a learner in plain Russian, without repeating the translation
  word alone.
- `phrases`: only well-known collocations or idioms with the word ("hit the nail on the head" →
  "попасть в точку"). Leave the key out if there are none worth learning.
- `note`: only when it really helps: a British/American difference, an unusual plural, a common
  confusion. Leave it out otherwise.
- For multi-word entries ("front door", "bath towel"), the senses are of the whole phrase; usually one.
- Write valid JSON: double quotes, no comments, no trailing commas. Use typographic quotes «» and
  the em dash — in Russian text where they belong; the apostrophe in English may be ' or ’.

## Example

`public/cards/p021-13-nail.json` might begin:

```json
{
  "schemaVersion": 1,
  "wordId": "p021-13-nail",
  "english": "nail",
  "senses": [
    {
      "partOfSpeech": "noun",
      "translations": ["гвоздь"],
      "meaning": "Тонкий металлический стержень с острым концом и шляпкой; его забивают молотком, чтобы соединить детали.",
      "inBook": true,
      "examples": [
        { "en": "He hammered a nail into the wall to hang the picture.", "ru": "Он вбил в стену гвоздь, чтобы повесить картину." }
      ]
    }
  ]
}
```

(A real card gives 2–3 examples per sense and the other senses too.)
