import { useEffect, useState } from "react";
import type { Word } from "./book";
import type { Example, WordCard } from "./card";
import { loadCard, PARTS_OF_SPEECH } from "./card";
import { Modal } from "./Modal";
import { speak } from "./speech";

type CardState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; card: WordCard };

function SpeakerIcon() {
  return (
    <svg aria-hidden="true" className="card__speaker" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11" />
    </svg>
  );
}

/** An English sentence with its translation; a click reads the English aloud. */
function Spoken({ example, voiceURI }: { example: Example; voiceURI: string | null }) {
  return (
    <li>
      <button type="button" className="card__example" title="Озвучить"
        onClick={() => speak(example.en, voiceURI)}>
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
  voiceURI,
  onClose,
}: {
  wordId: string | null;
  word: Word | undefined;
  voiceURI: string | null;
  onClose: () => void;
}) {
  const [state, setState] = useState<CardState>({ status: "loading" });

  useEffect(() => {
    if (!wordId) return;
    let current = true;
    setState({ status: "loading" });
    loadCard(wordId)
      .then((card) => { if (current) setState(card ? { status: "ready", card } : { status: "missing" }); })
      .catch(() => { if (current) setState({ status: "missing" }); });
    return () => { current = false; };
  }, [wordId]);

  const ipa = word?.ipa ? `[${word.ipa}]` : null;

  return (
    <Modal open={wordId !== null && word !== undefined} onClose={onClose} className="card"
      title={word && (
        <button type="button" lang="en" className="card__word" title="Озвучить"
          onClick={() => speak(word.english, voiceURI)}>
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

      {state.status === "loading" && <p className="card__status">Загрузка…</p>}
      {state.status === "missing" && <p className="card__status">Карточка для этого слова ещё не готова.</p>}

      {state.status === "ready" && (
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
                    <Spoken key={exampleIndex} example={example} voiceURI={voiceURI} />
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
                  <Spoken key={index} example={phrase} voiceURI={voiceURI} />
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
