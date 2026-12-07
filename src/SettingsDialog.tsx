import { Modal } from "./Modal";
import type { Settings, SpeechLanguage, Voice } from "./speech";
import { speak, speechSupported, useVoices } from "./speech";
import { SpeakerIcon } from "./WordCardDialog";

const VOICE_LABELS = {
  en: { title: "Английская речь", sample: "chimney", defaultVoice: "По умолчанию (британский)" },
  ru: { title: "Русская речь", sample: "В доме открыто окно.", defaultVoice: "По умолчанию" },
};

type Tuning = "rate" | "pitch";

/** Ranges kept to what sounds usable; the browser itself allows a wider rate range. */
const TUNINGS: { key: Tuning; label: string; min: number; max: number; step: number; format: (value: number) => string }[] = [
  { key: "rate", label: "Скорость", min: 0.5, max: 2, step: 0.05, format: (value) => `×${value.toFixed(2)}` },
  { key: "pitch", label: "Высота тона", min: 0, max: 2, step: 0.05, format: (value) => value.toFixed(2) },
];

function VoiceSettings({ language, voice, updateVoice }: {
  language: SpeechLanguage;
  voice: Voice;
  updateVoice: (change: Partial<Voice>) => void;
}) {
  const voices = useVoices(language);
  const { title, sample, defaultVoice } = VOICE_LABELS[language];
  const voiceId = `settings-${language}-voice`;

  return (
    <fieldset className="settings__group">
      <legend>{title}</legend>
      <div className="settings__field">
        <label htmlFor={voiceId}>Голос</label>
        <div className="settings__voice">
          <select
            id={voiceId}
            value={voice.voiceURI ?? ""}
            disabled={!speechSupported}
            onChange={(event) => updateVoice({ voiceURI: event.target.value || null })}
          >
            <option value="">{defaultVoice}</option>
            {voices.map((voice) => (
              <option key={voice.voiceURI} value={voice.voiceURI}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
          <button type="button" className="settings__listen" disabled={!speechSupported}
            title="Прослушать" aria-label="Прослушать"
            onClick={() => speak(sample, voice, language)}>
            <SpeakerIcon className="settings__listen-icon" />
          </button>
        </div>
      </div>

      <div className="settings__sliders">
        {TUNINGS.map(({ key, label, min, max, step, format }) => {
          const sliderId = `settings-${language}-${key}`;
          return (
            <div key={key} className="settings__field">
              <div className="settings__slider-label">
                <label htmlFor={sliderId}>{label}</label>
                <output htmlFor={sliderId}>{format(voice[key])}</output>
              </div>
              <input
                id={sliderId}
                type="range"
                className="settings__slider"
                min={min}
                max={max}
                step={step}
                value={voice[key]}
                disabled={!speechSupported}
                onChange={(event) => updateVoice({ [key]: Number(event.target.value) })}
              />
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export function SettingsDialog({
  open,
  onClose,
  settings,
  updateSettings,
}: {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  updateSettings: (change: Partial<Settings>) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Настройки" className="settings">
      {!speechSupported && (
        <p className="settings__note">Этот браузер не умеет озвучивать текст.</p>
      )}

      <label className="settings__row">
        <span>Скрывать ответы при открытии страницы</span>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          checked={settings.maskOnOpen}
          onChange={(event) => updateSettings({ maskOnOpen: event.target.checked })}
        />
      </label>

      <label className="settings__row">
        <span>Зачитывать слово при раскрытии</span>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          checked={settings.speakOnReveal}
          disabled={!speechSupported}
          onChange={(event) => updateSettings({ speakOnReveal: event.target.checked })}
        />
      </label>

      <div className="settings__field">
        <label className="settings__row">
          <span>Кнопка «…» у слова для открытия карточки</span>
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={settings.showCardButton}
            onChange={(event) => updateSettings({ showCardButton: event.target.checked })}
          />
        </label>
        <p className="settings__note">Карточку также открывает долгое нажатие на английское слово.</p>
      </div>

      <fieldset className="settings__group">
        <legend>Цвета</legend>
        <label className="settings__row">
          <span>Цвет маскировки</span>
          <input type="color" className="settings__color" value={settings.maskColor}
            onChange={(event) => updateSettings({ maskColor: event.target.value })} />
        </label>
        <label className="settings__row">
          <span>Цвет перевода в тренировке</span>
          <input type="color" className="settings__color" value={settings.practiceAnswerColor}
            onChange={(event) => updateSettings({ practiceAnswerColor: event.target.value })} />
        </label>
      </fieldset>

      <VoiceSettings language="en" voice={settings} updateVoice={updateSettings} />
      <VoiceSettings language="ru" voice={settings.russianVoice}
        updateVoice={(change) => updateSettings({ russianVoice: { ...settings.russianVoice, ...change } })} />
    </Modal>
  );
}
