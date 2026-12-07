import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, TouchEvent } from "react";
import { CaretLeft, CaretRight, GraduationCap, SpeakerHigh, SpeakerSlash } from "@phosphor-icons/react";
import type { Page, Word } from "./book";
import { loadCard } from "./card";
import type { Example } from "./card";
import { Modal } from "./Modal";
import { speak, speechSupported, stopSpeaking } from "./speech";
import type { Settings, SpeechLanguage } from "./speech";

type Deck = Example[] | "loading" | "error";

const ROUND_PAUSE = 1800;

function shuffle(pairs: Example[]) {
  const shuffled = [...pairs];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

async function loadExamples(wordIds: string[]) {
  const cards = await Promise.all(wordIds.map(loadCard));
  const examples = cards.flatMap((card) => card?.senses.find((sense) => sense.inBook)?.examples ?? []);
  return [...new Map(examples.map((example) => [JSON.stringify([example.ru, example.en]), example])).values()];
}

function playRoundSound(audio: AudioContext) {
  const start = audio.currentTime + 0.02;
  const notes = [
    { frequency: 523.25, offset: 0, duration: 0.14 },
    { frequency: 659.25, offset: 0.18, duration: 0.14 },
    { frequency: 783.99, offset: 0.36, duration: 0.14 },
    { frequency: 659.25, offset: 0.54, duration: 0.13 },
    { frequency: 783.99, offset: 0.72, duration: 0.26 },
    { frequency: 1046.5, offset: 1.08, duration: 0.57 },
  ];
  for (const { frequency, offset, duration } of notes) {
    const noteStart = start + offset;
    const noteEnd = noteStart + duration;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, noteStart);
    gain.gain.linearRampToValueAtTime(0.32, noteStart + 0.015);
    gain.gain.setValueAtTime(0.32, noteStart + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, noteEnd);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(noteStart);
    oscillator.stop(noteEnd);
  }
}

export function PagePractice({ page, words, settings, updateSettings }: {
  page: Page;
  words: Record<string, Word>;
  settings: Settings;
  updateSettings: (change: Partial<Settings>) => void;
}) {
  const wordIds = useMemo(() => [...new Set(page.labels.map((label) => label.wordId))], [page]);
  const [open, setOpen] = useState(false);
  const mode = settings.practiceMode;
  const [deck, setDeck] = useState<Deck>([]);
  const [index, setIndex] = useState(0);
  const [roundPending, setRoundPending] = useState(false);
  const [soundFailed, setSoundFailed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const cardArea = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const roundTimer = useRef<number | undefined>(undefined);
  const lastSpoken = useRef<{ text: string; language: SpeechLanguage } | null>(null);
  const card = Array.isArray(deck) ? deck[index] : undefined;

  const say = useCallback((text: string, language: SpeechLanguage) => {
    if (!speechSupported) return;
    speak(text, language === "ru" ? settings.russianVoice : settings, language);
    lastSpoken.current = { text, language };
  }, [settings]);

  useEffect(() => {
    if (!open) return;
    cardArea.current?.focus();
    return () => {
      window.clearTimeout(roundTimer.current);
      stopSpeaking();
      void audioContext.current?.close();
      audioContext.current = null;
      touchStart.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open || mode !== "sentences") return;
    let active = true;
    loadExamples(wordIds).then((examples) => {
      if (active) setDeck(shuffle(examples));
    }).catch(() => {
      if (active) setDeck("error");
    });
    return () => { active = false; };
  }, [open, mode, wordIds]);

  useEffect(() => {
    if (open && card && !roundPending && settings.practiceAutoSpeak) {
      if (revealed) say(card.en, "en");
      else say(card.ru, "ru");
    }
  }, [open, card, revealed, roundPending, say, settings.practiceAutoSpeak]);

  function showCard(nextIndex: number, showAnswer = false) {
    stopSpeaking();
    lastSpoken.current = null;
    setIndex(nextIndex);
    setRevealed(showAnswer);
    cardArea.current?.scrollTo(0, 0);
  }

  function start(nextMode: Settings["practiceMode"]) {
    if (nextMode !== mode) updateSettings({ practiceMode: nextMode });
    setDeck(nextMode === "sentences" ? "loading" : shuffle(wordIds.map((id) => ({
      ru: words[id].russian, en: words[id].english,
    }))));
    setRoundPending(false);
    showCard(0);
  }

  function move(direction: -1 | 1, showAnswer = false) {
    if (!Array.isArray(deck) || !card || roundPending || index + direction < 0) return;
    cardArea.current?.focus({ preventScroll: true });
    const nextIndex = index + direction;
    if (nextIndex < deck.length) {
      showCard(nextIndex, showAnswer);
      return;
    }

    setDeck(shuffle(deck));
    showCard(0);
    setRoundPending(true);
    setSoundFailed(false);
    try {
      const audio = (audioContext.current ??= new AudioContext());
      void audio.resume().catch(() => {
        if (audioContext.current === audio) setSoundFailed(true);
      });
      playRoundSound(audio);
    } catch {
      setSoundFailed(true);
    }
    roundTimer.current = window.setTimeout(() => setRoundPending(false), ROUND_PAUSE);
  }

  function reveal(manual = false) {
    if (!card || roundPending) return;
    if (revealed || (manual && !settings.practiceAutoSpeak)) say(card.en, "en");
    setRevealed(true);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !card || roundPending ||
      event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return;

    switch (event.key) {
      case "ArrowRight":
        event.preventDefault();
        if (revealed) move(1);
        else reveal();
        break;
      case "ArrowLeft":
        event.preventDefault();
        if (revealed) {
          cardArea.current?.focus({ preventScroll: true });
          showCard(index);
        } else move(-1, true);
        break;
      case "ArrowUp":
        event.preventDefault();
        say(card.ru, "ru");
        break;
      case "ArrowDown":
        event.preventDefault();
        reveal(true);
        break;
      case " ":
      case "Enter":
        if (event.target === cardArea.current && lastSpoken.current) {
          event.preventDefault();
          const { text, language } = lastSpoken.current;
          say(text, language);
        }
        break;
    }
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || !card || roundPending) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) {
      event.preventDefault();
      if (dx < 0 && !revealed) reveal();
      else move(dx < 0 ? 1 : -1);
    } else if (Math.hypot(dx, dy) <= 10 &&
      event.currentTarget.contains(document.elementFromPoint(end.clientX, end.clientY))) {
      event.preventDefault();
      reveal();
    }
  }

  let status = "На этой странице пока нет предложений.";
  if (deck === "loading") status = "Загружаем предложения…";
  if (deck === "error") status = "Не удалось загрузить предложения.";
  if (roundPending) status = soundFailed ? "Круг завершён. Не удалось проиграть сигнал." : "Круг завершён";

  return (
    <>
      <button type="button" className="icon-button" aria-label="Тренировка перевода" title="Тренировка перевода"
        aria-haspopup="dialog" disabled={wordIds.length === 0} onClick={() => { start(mode); setOpen(true); }}>
        <GraduationCap weight="bold" aria-hidden="true" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} onKeyDown={onKeyDown}
        title="Тренировка перевода" className="practice" headerContent={(
          <div className="practice__toolbar">
            <select aria-label="Режим тренировки" value={mode} disabled={roundPending}
              onChange={(event) => start(event.target.value === "sentences" ? "sentences" : "words")}>
              <option value="words">Слова</option>
              <option value="sentences">Предложения</option>
            </select>
            <button type="button" className="icon-button" aria-label="Автоозвучка"
              aria-pressed={settings.practiceAutoSpeak} disabled={!speechSupported || roundPending}
              title={settings.practiceAutoSpeak ? "Выключить автоозвучку" : "Включить автоозвучку"}
              onClick={() => {
                const enabled = !settings.practiceAutoSpeak;
                if (!enabled) stopSpeaking();
                updateSettings({ practiceAutoSpeak: enabled });
              }}>
              {settings.practiceAutoSpeak ? <SpeakerHigh weight="bold" aria-hidden="true" />
                : <SpeakerSlash weight="bold" aria-hidden="true" />}
            </button>
            {Array.isArray(deck) && deck.length > 0 && (
              <span className="practice__progress">{index + 1} / {deck.length}</span>
            )}
          </div>
        )}>
        <div className="practice__exercise">
          <button type="button" className="icon-button practice__arrow" aria-label="Предыдущая карточка"
            disabled={!card || index === 0 || roundPending} onClick={() => move(-1)}>
            <CaretLeft weight="bold" aria-hidden="true" />
          </button>
          <div className="practice__card" ref={cardArea} tabIndex={-1}
            onTouchStart={(event) => {
              const touch = event.touches[0];
              touchStart.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
            }}
            onTouchEnd={onTouchEnd} onTouchCancel={() => { touchStart.current = null; }}>
            {card && !roundPending ? (
              <>
                <p className="practice__prompt" lang="ru">{card.ru}</p>
                <button type="button" className={`practice__answer${revealed ? "" : " practice__answer--masked"}`}
                  aria-label={revealed ? undefined : "Показать перевод"} lang={revealed ? "en" : "ru"}
                  onClick={() => reveal()}>
                  <span aria-hidden={!revealed}>{card.en}</span>
                </button>
              </>
            ) : (
              <p className="practice__status" role="status">{status}</p>
            )}
          </div>
          <button type="button" className="icon-button practice__arrow" aria-label="Следующая карточка"
            disabled={!card || roundPending} onClick={() => move(1)}>
            <CaretRight weight="bold" aria-hidden="true" />
          </button>
        </div>
      </Modal>
    </>
  );
}
