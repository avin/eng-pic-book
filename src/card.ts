/**
 * A word card: a self-contained dictionary entry written by a model for one book word.
 * Stored as `public/cards/<wordId>.json` and loaded when the card is opened.
 */
export interface WordCard {
  schemaVersion: 1;
  /** Key of the word in src/data/words.json. */
  wordId: string;
  /** The English word or phrase as the book prints it, e.g. "plane (v)". */
  english: string;
  /** Meanings, the one the book's picture shows first (with `inBook: true`). */
  senses: Sense[];
  /** Set phrases and collocations with the word, across all its meanings. */
  phrases?: Phrase[];
  /** A short usage note in Russian: British vs American use, plural forms, register. */
  note?: string;
}

export interface Sense {
  partOfSpeech: PartOfSpeech;
  /** Russian translations for this meaning, the most common first. */
  translations: string[];
  /** One or two sentences in Russian explaining the meaning and when it is used. */
  meaning: string;
  /** True for the one meaning the book's picture shows. */
  inBook?: boolean;
  /** Two or three typical English sentences using the word in this meaning. */
  examples: Example[];
}

export interface Example {
  /** An English sentence; read aloud on click. */
  en: string;
  /** Its Russian translation. */
  ru: string;
}

export type Phrase = Example;

export const PARTS_OF_SPEECH = {
  noun: "сущ.",
  verb: "гл.",
  adjective: "прил.",
  adverb: "нареч.",
  pronoun: "мест.",
  preposition: "предл.",
  conjunction: "союз",
  interjection: "межд.",
  phrase: "фраза",
} as const;

export type PartOfSpeech = keyof typeof PARTS_OF_SPEECH;

/** Loads a word's card; null when it has not been written yet. */
export async function loadCard(wordId: string): Promise<WordCard | null> {
  const response = await fetch(`${import.meta.env.BASE_URL}cards/${encodeURIComponent(wordId)}.json`);
  if (!response.ok || !response.headers.get("content-type")?.includes("json")) return null;
  return response.json();
}
