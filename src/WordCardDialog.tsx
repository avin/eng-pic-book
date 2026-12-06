import { useEffect, useState } from "react";
import type { Word } from "./book";
import type { Example, WordCard } from "./card";
import { loadCard, PARTS_OF_SPEECH } from "./card";
import { Modal } from "./Modal";
import type { Voice } from "./speech";
import { speak } from "./speech";

/** The loaded card of one word; the dialog opens only once the open word's card is here. */
type CardState =
  | { wordId: string; status: "missing" }
  | { wordId: string; status: "ready"; card: WordCard };

export function SpeakerIcon({ className = "card__speaker" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11" />
    </svg>
  );
}

/** An English sentence with its translation; a click reads the English aloud. */
function Spoken({ example, voice }: { example: Example; voice: Voice }) {
  return (
    <li>
      <button type="button" className="card__example" title="Озвучить"
        onClick={() => speak(example.en, voice)}>
        <SpeakerIcon />
        <span lang="en" className="card__en">{example.en}</span>
        <span className="card__ru">{example.ru}</span>
      </button>
    </li>
  );
}

export function WordCardDialog({
  wordId,
  word,
  voice,
  onClose,
}: {
  wordId: string | null;
  word: Word | undefined;
  voice: Voice;
  onClose: () => void;
}) {
  const [state, setState] = useState<CardState | null>(null);

  useEffect(() => {
    if (!wordId) return;
    let current = true;
    loadCard(wordId)
      .then((card) => {
        if (current) setState(card ? { wordId, status: "ready", card } : { wordId, status: "missing" });
      })
      .catch(() => { if (current) setState({ wordId, status: "missing" }); });
    return () => { current = false; };
  }, [wordId]);

  const loaded = wordId !== null && state?.wordId === wordId;

  const ipa = word?.ipa ? `[${word.ipa}]` : null;

  return (
    <Modal open={loaded && word !== undefined} onClose={onClose} className="card"
      title={word && (
        <button type="button" lang="en" className="card__word" title="Озвучить"
          onClick={() => speak(word.english, voice)}>
          {word.english} <SpeakerIcon />
        </button>
      )}>
      {word && (
        <p className="card__summary">
          {ipa && <span lang="und-fonipa">{ipa}</span>}
          {word.pronunciationRu && <span className="card__pronunciation">{word.pronunciationRu}</span>}
          <span>— {word.russian}</span>
        </p>
      )}

      {state?.status === "missing" && <p className="card__status">Карточка для этого слова ещё не готова.</p>}

      {state?.status === "ready" && (
        <>
          <ol className="card__senses">
            {state.card.senses.map((sense, index) => (
              <li key={index} className="card__sense">
                <p className="card__sense-head">
                  <span className="card__pos">{PARTS_OF_SPEECH[sense.partOfSpeech] ?? sense.partOfSpeech}</span>
                  <strong>{sense.translations.join(", ")}</strong>
                  {sense.inBook && <span className="card__badge">на картинке</span>}
                </p>
                <p className="card__meaning">{sense.meaning}</p>
                <ul className="card__examples">
                  {sense.examples.map((example, exampleIndex) => (
                    <Spoken key={exampleIndex} example={example} voice={voice} />
                  ))}
                </ul>
              </li>
            ))}
          </ol>

          {state.card.phrases && state.card.phrases.length > 0 && (
            <section>
              <h3 className="card__heading">Выражения</h3>
              <ul className="card__examples">
                {state.card.phrases.map((phrase, index) => (
                  <Spoken key={index} example={phrase} voice={voice} />
                ))}
              </ul>
            </section>
          )}

          {state.card.note && <p className="card__note">{state.card.note}</p>}
        </>
      )}
    </Modal>
  );
}
