import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { ArrowCounterClockwise, CaretLeft, CaretRight, DotsThree, ExclamationMark, MagnifyingGlass, SlidersHorizontal } from "@phosphor-icons/react";
import type { Label, Page, Region, Word } from "./book";
import { PagePractice } from "./PagePractice";
import { usePanZoom } from "./usePanZoom";
import { SettingsDialog } from "./SettingsDialog";
import { SearchDialog } from "./SearchDialog";
import type { WordPlace } from "./SearchDialog";
import { WordCardDialog } from "./WordCardDialog";
import { speak, useSettings } from "./speech";

// One size for every caption, scaled with the page width.
const CAPTION_FONT_SIZE = "2cqw";

function position(region: Region): CSSProperties {
  return {
    left: `${region.x * 100}%`,
    top: `${region.y * 100}%`,
    width: `${region.width * 100}%`,
    height: `${region.height * 100}%`,
  };
}

function captionLayout(region: Region, pageAspect: number, rotation?: number) {
  const width = region.width;
  const height = region.height * pageAspect;

  if (rotation === undefined) {
    return { width, height };
  }

  return {
    width: height,
    height: width,
    style: {
      left: "50%",
      top: "50%",
      width: `${100 * height / width}%`,
      height: `${100 * width / height}%`,
      transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
    },
  };
}

// Follow the Russian caption: if it hugs only the left or right edge of the
// label box, align the revealed answer the same way instead of centring it.
function captionAlignment(label: Label): CSSProperties | undefined {
  if (label.rotation !== undefined) return undefined;
  const tolerance = 0.006;
  const { prompt } = label;
  const left = Math.abs(prompt.x - label.x) < tolerance;
  const right = Math.abs(prompt.x + prompt.width - label.x - label.width) < tolerance;
  if (left === right) return undefined;
  return left
    ? { alignItems: "flex-start", textAlign: "left" }
    : { alignItems: "flex-end", textAlign: "right" };
}

function Answer({
  label,
  pageAspect,
  word,
  revealed,
  highlighted,
  reveal,
  say,
  openCard,
}: {
  label: Label;
  pageAspect: number;
  word: Word;
  revealed: boolean;
  /** Marks the word the search led to. */
  highlighted?: boolean;
  reveal: () => void;
  say: () => void;
  /** Opens the word's card from a button beside the word; without it only a long press does. */
  openCard?: () => void;
}) {
  const answer = captionLayout(label, pageAspect, label.rotation);
  const prompt = captionLayout(label.prompt, pageAspect, label.rotation);
  const englishWidth = word.english.length * 0.6;
  const ipa = word.ipa ? `[${word.ipa}]` : "";
  const ipaWidth = ipa.length * 0.55;
  const pronunciationWidth = (word.pronunciationRu?.length ?? 0) * 0.55;
  const availableHeight = 88 * answer.height;
  const lineCount = word.pronunciationRu ? 2 : 1;
  const inlineWidth = ipa ? englishWidth + 0.3 + ipaWidth : englishWidth;
  const inlineSize = Math.min(
    100 * answer.width / Math.max(inlineWidth, pronunciationWidth),
    availableHeight / lineCount,
  );
  const separateSize = Math.min(
    100 * answer.width / Math.max(englishWidth, ipaWidth, pronunciationWidth),
    availableHeight / (lineCount + 1),
  );
  const separateIpa = Boolean(ipa) && separateSize > inlineSize;
  const promptLines = Math.max(1, Math.round(100 * prompt.height / 2.3));

  return (
    <>
      <span className="prompt" style={{
        ...position(label.prompt),
        fontSize: CAPTION_FONT_SIZE,
        whiteSpace: promptLines === 1 ? "nowrap" : undefined,
      }}>
        <span className="caption-content" style={prompt.style}>{word.russian}</span>
      </span>
      {revealed ? (
        // Not a <button>: Chrome neither selects nor copies text inside a button.
        <div className={highlighted ? "answer answer--revealed answer--highlighted" : "answer answer--revealed"}
          data-search-target={highlighted || undefined} style={{ ...position(label), fontSize: CAPTION_FONT_SIZE }}>
          <span className="caption-content" style={answer.style ?? captionAlignment(label)}>
            <span>
              <span className="answer__word">
                <strong lang="en" className="answer__english"
                  data-hold data-word-id={label.wordId} onClick={say}>{word.english}</strong>
                {openCard && (
                  <button type="button" className="answer__more" onClick={openCard}
                    aria-label={`Карточка слова «${word.english}»`} aria-haspopup="dialog">
                    <DotsThree weight="bold" aria-hidden="true" />
                  </button>
                )}
              </span>
              {ipa && !separateIpa && <> <span lang="und-fonipa">{ipa}</span></>}
            </span>
            {separateIpa && <span lang="und-fonipa">{ipa}</span>}
            {word.pronunciationRu && <span className="answer__pronunciation">{word.pronunciationRu}</span>}
          </span>
        </div>
      ) : (
        <button
          type="button"
          className="answer answer--masked"
          style={{ ...position(label), fontSize: CAPTION_FONT_SIZE }}
          aria-label={`Показать перевод «${word.russian}»`}
          onClick={reveal}
        />
      )}
    </>
  );
}

interface ReaderProps {
  pages: Page[];
  words: Record<string, Word>;
}

/** Reads the page index from a URL hash such as `#15` (the reader's 1-based page number). */
function pageIndexFromHash(pageCount: number): number | null {
  const match = /^#(\d+)$/.exec(window.location.hash);
  if (!match) return null;
  const index = Number(match[1]) - 1;
  return index >= 0 && index < pageCount ? index : null;
}

function pageHash(index: number) {
  return `#${index + 1}`;
}

/** The answers a freshly opened page shows: none, or all of them when masking on open is off. */
function revealedOnOpen(page: Page, maskOnOpen: boolean) {
  return maskOnOpen ? new Set<number>() : new Set(page.labels.keys());
}

export function Reader({ pages, words }: ReaderProps) {
  const [settings, updateSettings] = useSettings();
  const [pageIndex, setPageIndex] = useState(() => pageIndexFromHash(pages.length) ?? 0);
  const [revealed, setRevealed] = useState(() => revealedOnOpen(pages[pageIndex], settings.maskOnOpen));
  // The hash listener below is set up once, so it reads the setting through a ref.
  const maskOnOpenRef = useRef(settings.maskOnOpen);
  maskOnOpenRef.current = settings.maskOnOpen;
  const page = pages[pageIndex];
  const hasPrevious = pageIndex > 0;
  const hasNext = pageIndex < pages.length - 1;
  const [cardWordId, setCardWordId] = useState<string | null>(null);
  // A long press on a revealed English word opens its card, as does the button beside it.
  const { viewportRef, contentRef, view, dragging, placeAtStart, bringIntoView } = usePanZoom((target) => {
    if (target.dataset.wordId) setCardWordId(target.dataset.wordId);
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // The word the search led to: shown revealed and marked until the page changes.
  const [highlight, setHighlight] = useState<(WordPlace & { seq: number }) | null>(null);
  const highlightSeq = useRef(0);
  // Set before a search changes the hash, read by the hash listener once the page opens.
  const pendingHighlightRef = useRef<WordPlace | null>(null);

  // A new page keeps the zoom level but starts from its top-left corner.
  useLayoutEffect(placeAtStart, [page.number, placeAtStart]);

  // Runs after placeAtStart, so the found word is brought into view on the new page.
  useLayoutEffect(() => {
    if (!highlight) return;
    const target = contentRef.current?.querySelector<HTMLElement>("[data-search-target]");
    if (target) bringIntoView(target);
  }, [highlight, bringIntoView, contentRef]);

  function showFound(place: WordPlace) {
    setSearchOpen(false);
    if (place.pageIndex === pageIndex) {
      setRevealed((previous) => new Set(previous).add(place.labelIndex));
      setHighlight({ ...place, seq: ++highlightSeq.current });
    } else {
      pendingHighlightRef.current = place;
      openPage(place.pageIndex);
    }
  }

  // The URL hash is the source of truth: openPage only changes the hash,
  // and this listener shows the page it names (also on Back/Forward).
  useEffect(() => {
    function showPageFromHash() {
      let index = pageIndexFromHash(pages.length);
      if (index === null) {
        history.replaceState(null, "", pageHash(0));
        index = 0;
      }
      const found = pendingHighlightRef.current;
      pendingHighlightRef.current = null;
      const shown = revealedOnOpen(pages[index], maskOnOpenRef.current);
      if (found?.pageIndex === index) shown.add(found.labelIndex);
      setPageIndex(index);
      setRevealed(shown);
      setHighlight(found?.pageIndex === index ? { ...found, seq: ++highlightSeq.current } : null);
    }

    if (pageIndexFromHash(pages.length) === null) {
      history.replaceState(null, "", pageHash(0));
    }
    window.addEventListener("hashchange", showPageFromHash);
    return () => window.removeEventListener("hashchange", showPageFromHash);
  }, [pages]);

  function openPage(index: number) {
    window.location.hash = pageHash(index);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      if (event.target instanceof HTMLElement &&
        event.target.closest("input, select, textarea, [contenteditable], dialog")) {
        return;
      }

      // By key position too, so it works in the Russian layout.
      if (event.key === "/" || event.code === "Slash") {
        event.preventDefault();
        setSearchOpen(true);
      } else if (event.key === "ArrowLeft" && hasPrevious) {
        event.preventDefault();
        openPage(pageIndex - 1);
      } else if (event.key === "ArrowRight" && hasNext) {
        event.preventDefault();
        openPage(pageIndex + 1);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasNext, hasPrevious, pageIndex]);

  return (
    <main className="reader" style={{
      "--mask-color": settings.maskColor,
      "--practice-answer-color": settings.practiceAnswerColor,
    } as CSSProperties}>
      <nav className="floating floating--left" aria-label="Навигация по книге">
        <button type="button" className="icon-button" disabled={!hasPrevious}
          onClick={() => openPage(pageIndex - 1)} aria-label="Предыдущая страница" title="Предыдущая страница (←)">
          <CaretLeft weight="bold" />
        </button>
        <label className="page-select">
          <select aria-label="Страница" value={pageIndex}
            onChange={(event) => openPage(Number(event.target.value))}>
            {pages.map((item, index) => (
              <option value={index} key={item.number}>
                {index + 1}. {item.title || "Страница"}
              </option>
            ))}
          </select>
          <span aria-hidden="true" className="page-select__value">
            <span>{pageIndex + 1} <span className="total">/ {pages.length}</span></span>
          </span>
        </label>
        <button type="button" className="icon-button" disabled={!hasNext}
          onClick={() => openPage(pageIndex + 1)} aria-label="Следующая страница" title="Следующая страница (→)">
          <CaretRight weight="bold" />
        </button>
      </nav>

      <div className="floating floating--right">
        {revealed.size === 0 ? (
          <button type="button" className="icon-button"
            onClick={() => setRevealed(new Set(page.labels.keys()))} aria-label="Показать ответы" title="Показать ответы">
            <ExclamationMark weight="bold" />
          </button>
        ) : (
          <button type="button" className="icon-button"
            onClick={() => setRevealed(new Set())} aria-label="Скрыть ответы" title="Скрыть ответы">
            <ArrowCounterClockwise weight="bold" />
          </button>
        )}
        <PagePractice key={page.number} page={page} words={words} settings={settings} updateSettings={updateSettings} />
        <button type="button" className="icon-button" onClick={() => setSearchOpen(true)}
          aria-label="Поиск слова" title="Поиск слова (/)" aria-haspopup="dialog">
          <MagnifyingGlass weight="bold" />
        </button>
        <button type="button" className="icon-button" onClick={() => setSettingsOpen(true)}
          aria-label="Настройки" title="Настройки" aria-haspopup="dialog">
          <SlidersHorizontal weight="bold" />
        </button>
      </div>

      <div ref={viewportRef} className={dragging ? "viewport viewport--dragging" : "viewport"}>
        <div ref={contentRef} className="page-sheet" key={page.number}
          style={{
            "--page-aspect": page.width / page.height,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          } as CSSProperties}>
          <img className="page-sheet__image" src={`${import.meta.env.BASE_URL}${page.image}`} draggable={false}
            width={page.width} height={page.height} alt={`Иллюстрация на странице ${page.number}`} />
          {page.labels.map((label, index) => (
            <Answer
              // A new key replays the highlight animation when the same word is found again.
              key={highlight?.pageIndex === pageIndex && highlight.labelIndex === index ? `${index}:${highlight.seq}` : index}
              label={label}
              pageAspect={page.height / page.width}
              word={words[label.wordId]}
              revealed={revealed.has(index)}
              highlighted={highlight?.pageIndex === pageIndex && highlight.labelIndex === index}
              reveal={() => {
                setRevealed((previous) => new Set(previous).add(index));
                if (settings.speakOnReveal) speak(words[label.wordId].english, settings);
              }}
              say={() => speak(words[label.wordId].english, settings)}
              openCard={settings.showCardButton ? () => setCardWordId(label.wordId) : undefined}
            />
          ))}
        </div>
      </div>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} pages={pages} words={words}
        openCard={setCardWordId} goTo={showFound} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)}
        settings={settings} updateSettings={updateSettings} />
      <WordCardDialog wordId={cardWordId} word={cardWordId ? words[cardWordId] : undefined}
        voice={settings} onClose={() => setCardWordId(null)} />
    </main>
  );
}
