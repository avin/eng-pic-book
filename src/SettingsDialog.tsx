import { Modal } from "./Modal";
import type { Settings } from "./speech";
import { speak, speechSupported, useEnglishVoices } from "./speech";

const SAMPLE_WORD = "chimney";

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
            onClick={() => speak(SAMPLE_WORD, settings.voiceURI)}>
            Прослушать
          </button>
        </div>
        <p className="settings__note">
          Клик по английскому слову на странице всегда зачитывает его этим голосом.
        </p>
      </div>
    </Modal>
  );
}
