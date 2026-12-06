import { useEffect, useMemo, useRef, useState } from "react";
import { DotsThree, X } from "@phosphor-icons/react";
import type { Page, Word } from "./book";
import { Modal } from "./Modal";

/** One place a word is printed: the page (index in the reader) and the label on it. */
export interface WordPlace {
  pageIndex: number;
  labelIndex: number;
}

interface Entry {
  wordId: string;
  word: Word;
  place: WordPlace;
  pageTitle: string;
  english: string;
  russian: string;
}

const MAX_RESULTS = 60;

/** Lower case, ё as е, stress marks and extra spaces dropped. */
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** How well `text` matches `query`: 0 exact, 1 prefix, 2 a word starts with it, 3 contains, null none. */
function rank(text: string, query: string): number | null {
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  const at = text.indexOf(query);
  if (at < 0) return null;
  return /[\s\-(/,]/.test(text[at - 1]) ? 2 : 3;
}

function buildIndex(pages: Page[], words: Record<string, Word>): Entry[] {
  const entries: Entry[] = [];
  pages.forEach((page, pageIndex) => {
    page.labels.forEach((label, labelIndex) => {
      const word = words[label.wordId];
      if (!word) return;
      entries.push({
        wordId: label.wordId,
        word,
        place: { pageIndex, labelIndex },
        pageTitle: page.title,
        english: normalize(word.english),
        russian: normalize(word.russian),
      });
    });
  });
  return entries;
}

/** Any opening and closing quote: straight, typographic, guillemets and backticks. */
const QUOTED = /^["'`«»„“”‘’‚‹›](.*)["'`«»„“”‘’‚‹›]$/s;

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Ranks a whole-word match: 0 exact, 2 the query is a whole word or words inside a phrase
 * ("угол" finds "угол улицы" but not "треугольник"), null none.
 */
function wholeWordMatcher(query: string) {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(query)}(?![\\p{L}\\p{N}])`, "u");
  return (text: string): number | null => text === query ? 0 : pattern.test(text) ? 2 : null;
}

/**
 * Picks how a query matches:
 * - in quotes, whole words only ("угол" finds "угол улицы", not "треугольник");
 * - `угол*`, the word or phrase starts with it; `*угол`, it ends with it;
 *   `*угол*` and plain `угол`, it occurs anywhere.
 * An unclosed quote is ignored while typing.
 */
function matcher(query: string): ((text: string) => number | null) | null {
  const trimmed = query.trim();
  const quoted = QUOTED.exec(trimmed);
  if (quoted) {
    const q = normalize(quoted[1]);
    return q ? wholeWordMatcher(q) : null;
  }
  const bare = trimmed.replace(/^["'`«»„“”‘’‚‹›]/, "");
  const starts = bare.endsWith("*") && !bare.startsWith("*");
  const ends = bare.startsWith("*") && !bare.endsWith("*");
  const q = normalize(bare.replace(/^\*+|\*+$/g, ""));
  if (!q) return null;
  if (starts) return (text) => text === q ? 0 : text.startsWith(q) ? 1 : null;
  if (ends) return (text) => text === q ? 0 : text.endsWith(q) ? 1 : null;
  return (text) => rank(text, q);
}

function search(entries: Entry[], query: string): Entry[] {
  const match = matcher(query);
  if (!match) return [];
  const found: { entry: Entry; score: number }[] = [];
  for (const entry of entries) {
    const english = match(entry.english);
    const russian = match(entry.russian);
    const best = Math.min(english ?? Infinity, russian ?? Infinity);
    if (best !== Infinity) found.push({ entry, score: best });
  }
  found.sort((a, b) =>
    a.score - b.score ||
    a.entry.english.length - b.entry.english.length ||
    a.entry.english.localeCompare(b.entry.english) ||
    a.entry.place.pageIndex - b.entry.place.pageIndex);
  return found.slice(0, MAX_RESULTS).map(({ entry }) => entry);
}

export function SearchDialog({
  open,
  onClose,
  pages,
  words,
  openCard,
  goTo,
}: {
  open: boolean;
  onClose: () => void;
  pages: Page[];
  words: Record<string, Word>;
  openCard: (wordId: string) => void;
  goTo: (place: WordPlace) => void;
}) {
  const index = useMemo(() => buildIndex(pages, words), [pages, words]);
  const [query, setQuery] = useState("");
  const results = useMemo(() => search(index, query), [index, query]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Reopening keeps the last query, selected so typing replaces it.
  useEffect(() => {
    if (open) inputRef.current?.select();
  }, [open]);

  function focusResult(offset: number) {
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>(".search__go") ?? [])];
    if (buttons.length === 0) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = current < 0 ? (offset > 0 ? 0 : buttons.length - 1) : current + offset;
    if (next < 0) inputRef.current?.focus();
    else buttons[Math.min(next, buttons.length - 1)].focus();
  }

  return (
    <Modal open={open} onClose={onClose} title="Поиск слова" className="search">
      <div className="search__field">
        <input
          ref={inputRef}
          type="search"
          className="search__input"
          placeholder="Слово по-английски или по-русски"
          aria-label="Слово по-английски или по-русски"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); focusResult(1); }
            if (event.key === "Enter" && results[0]) { event.preventDefault(); goTo(results[0].place); }
          }}
        />
        {query !== "" && (
          <button type="button" className="search__clear" aria-label="Очистить" title="Очистить"
            onClick={() => { setQuery(""); inputRef.current?.focus(); }}>
            <X weight="bold" aria-hidden="true" />
          </button>
        )}
      </div>

      {query.trim() !== "" && results.length === 0 && (
        <p className="search__status">Ничего не найдено.</p>
      )}

      {results.length > 0 && (
        <ul ref={listRef} className="search__results"
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); focusResult(1); }
            if (event.key === "ArrowUp") { event.preventDefault(); focusResult(-1); }
          }}>
          {results.map((entry) => (
            <li key={`${entry.place.pageIndex}:${entry.place.labelIndex}`} className="search__result">
              <button type="button" className="search__go" onClick={() => goTo(entry.place)}
                title="Перейти на страницу">
                <span className="search__words">
                  <strong lang="en">{entry.word.english}</strong>
                  <span className="search__russian">{entry.word.russian}</span>
                </span>
                <span className="search__page">
                  стр. {entry.place.pageIndex + 1}{entry.pageTitle && ` · ${entry.pageTitle}`}
                </span>
              </button>
              <button type="button" className="search__card" onClick={() => openCard(entry.wordId)}
                aria-label={`Карточка слова «${entry.word.english}»`} title="Карточка слова"
                aria-haspopup="dialog">
                <DotsThree weight="bold" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
