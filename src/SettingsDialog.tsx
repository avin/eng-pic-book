import { Modal } from "./Modal";
import type { Settings } from "./speech";
import { speak, speechSupported, useEnglishVoices } from "./speech";
import { SpeakerIcon } from "./WordCardDialog";

const SAMPLE_WORD = "chimney";

type Tuning = "rate" | "pitch";

/** Ranges kept to what sounds usable; the browser itself allows a wider rate range. */
const TUNINGS: { key: Tuning; label: string; min: number; max: number; step: number; format: (value: number) => string }[] = [
  { key: "rate", label: "Скорость", min: 0.5, max: 2, step: 0.05, format: (value) => `×${value.toFixed(2)}` },
  { key: "pitch", label: "Высота тона", min: 0, max: 2, step: 0.05, format: (value) => value.toFixed(2) },
];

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
  const voices = useEnglishVoices();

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

      <div className="settings__field">
        <label htmlFor="settings-voice">Голос</label>
        <div className="settings__voice">
          <select
            id="settings-voice"
            value={settings.voiceURI ?? ""}
            disabled={!speechSupported}
            onChange={(event) => updateSettings({ voiceURI: event.target.value || null })}
          >
            <option value="">По умолчанию (британский)</option>
            {voices.map((voice) => (
              <option key={voice.voiceURI} value={voice.voiceURI}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
          <button type="button" className="settings__listen" disabled={!speechSupported}
            title="Прослушать" aria-label="Прослушать"
            onClick={() => speak(SAMPLE_WORD, settings)}>
            <SpeakerIcon className="settings__listen-icon" />
          </button>
        </div>
      </div>

      <div className="settings__sliders">
        {TUNINGS.map(({ key, label, min, max, step, format }) => (
          <div key={key} className="settings__field">
            <div className="settings__slider-label">
              <label htmlFor={`settings-${key}`}>{label}</label>
              <output htmlFor={`settings-${key}`}>{format(settings[key])}</output>
            </div>
            <input
              id={`settings-${key}`}
              type="range"
              className="settings__slider"
              min={min}
              max={max}
              step={step}
              value={settings[key]}
              disabled={!speechSupported}
              onChange={(event) => updateSettings({ [key]: Number(event.target.value) })}
            />
          </div>
        ))}
      </div>
    </Modal>
  );
}
