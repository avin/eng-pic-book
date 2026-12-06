import { useEffect, useRef } from "react";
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const voices = useEnglishVoices();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="settings"
      aria-labelledby="settings-title"
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="settings__body">
        <header className="settings__header">
          <h2 id="settings-title">Настройки</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Закрыть">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.7" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>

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
      </div>
    </dialog>
  );
}
