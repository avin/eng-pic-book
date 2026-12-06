import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { Label, Page, Region, Word } from "./book";

type IconName = "book" | "previous" | "next" | "reset" | "chevron";

const iconPaths: Record<IconName, string> = {
  book: "M12 7c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V6c-3-1-6-1-9 1Zm0 0v13",
  previous: "m14 6-6 6 6 6",
  next: "m10 6 6 6-6 6",
  reset: "M3 11a9 9 0 1 1 2.7 6.4M3 5v6h6",
  chevron: "m6 9 6 6 6-6",
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={iconPaths[name]} />
    </svg>
  );
}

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

function Answer({
  label,
  pageAspect,
  word,
  revealed,
  reveal,
}: {
  label: Label;
  pageAspect: number;
  word: Word;
  revealed: boolean;
  reveal: () => void;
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
  const fontSize = separateIpa ? separateSize : inlineSize;
  const promptHeight = 100 * prompt.height;
  const promptLines = Math.max(1, Math.round(promptHeight / 2.3));
  const promptFontSize = Math.min(
    0.88 * promptHeight / promptLines,
    155 * prompt.width * promptLines / word.russian.length,
  );

  return (
    <>
      <span className="prompt" style={{
        ...position(label.prompt),
        fontSize: `${promptFontSize}cqw`,
        whiteSpace: promptLines === 1 ? "nowrap" : undefined,
      }}>
        <span className="caption-content" style={prompt.style}>{word.russian}</span>
      </span>
      <button
        type="button"
        className={revealed ? "answer answer--revealed" : "answer answer--masked"}
        style={{ ...position(label), fontSize: `${fontSize}cqw` }}
        aria-label={revealed ? undefined : `Показать перевод «${word.russian}»`}
        aria-disabled={revealed}
        tabIndex={revealed ? -1 : undefined}
        onClick={revealed ? undefined : reveal}
      >
        {revealed && (
          <span className="caption-content" style={answer.style}>
            <span>
              <strong lang="en">{word.english}</strong>
              {ipa && !separateIpa && <> <span lang="und-fonipa">{ipa}</span></>}
            </span>
            {separateIpa && <span lang="und-fonipa">{ipa}</span>}
            {word.pronunciationRu && <span className="answer__pronunciation">{word.pronunciationRu}</span>}
          </span>
        )}
      </button>
    </>
  );
}

interface ReaderProps {
  pages: Page[];
  words: Record<string, Word>;
}

export function Reader({ pages, words }: ReaderProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set());
  const page = pages[pageIndex];
  const hasPrevious = pageIndex > 0;
  const hasNext = pageIndex < pages.length - 1;

  function openPage(index: number) {
    setPageIndex(index);
    setRevealed(new Set());
    window.scrollTo(0, 0);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      if (event.target instanceof HTMLElement &&
        event.target.closest("input, select, textarea, [contenteditable]")) {
        return;
      }

      if (event.key === "ArrowLeft" && hasPrevious) {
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
    <>
      <header className="masthead">
        <div className="masthead__inner">
          <div className="brand-icon"><Icon name="book" /></div>
          <h1>Английский в картинках</h1>
        </div>
      </header>

      <main className="reader">
        <nav className="toolbar" aria-label="Навигация по книге">
          <div className="pagination">
            <button type="button" className="icon-button" disabled={!hasPrevious}
              onClick={() => openPage(pageIndex - 1)} aria-label="Предыдущая страница" title="Предыдущая страница (←)">
              <Icon name="previous" />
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
                <Icon name="chevron" />
              </span>
            </label>
            <button type="button" className="icon-button" disabled={!hasNext}
              onClick={() => openPage(pageIndex + 1)} aria-label="Следующая страница" title="Следующая страница (→)">
              <Icon name="next" />
            </button>
          </div>
          <button type="button" className="reset-button" disabled={revealed.size === 0}
            onClick={() => setRevealed(new Set())}>
            <Icon name="reset" /> Скрыть ответы
          </button>
        </nav>

        <div className="page-heading" aria-live="polite">
          <h2>{page.title || `Страница ${page.number}`}</h2>
          {page.labels.length > 0 && (
            <span className="page-heading__progress">
              Открыто {revealed.size} из {page.labels.length}
            </span>
          )}
        </div>

        {page.labels.length > 0 && (
          <p className="hint"><span aria-hidden="true" />Нажмите на красную плашку, чтобы увидеть перевод.</p>
        )}

        <div className="page-frame">
          <div className="page-sheet" key={page.number}>
            <img className="page-sheet__image" src={`${import.meta.env.BASE_URL}${page.image}`}
              width={page.width} height={page.height} alt={`Иллюстрация на странице ${page.number}`} />
            {page.labels.map((label, index) => (
              <Answer
                key={index}
                label={label}
                pageAspect={page.height / page.width}
                word={words[label.wordId]}
                revealed={revealed.has(index)}
                reveal={() => setRevealed((previous) => new Set(previous).add(index))}
              />
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
