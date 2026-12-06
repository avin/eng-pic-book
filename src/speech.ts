import { useCallback, useEffect, useState } from "react";

export interface Settings {
  /** Read the English word aloud when its answer is revealed. */
  speakOnReveal: boolean;
  /** `voiceURI` of the chosen speech-synthesis voice; null picks a default English one. */
  voiceURI: string | null;
}

const STORAGE_KEY = "eng-pic-book:settings";
const DEFAULT_SETTINGS: Settings = { speakOnReveal: false, voiceURI: null };

function loadSettings(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Settings kept in localStorage across visits. */
export function useSettings() {
  const [settings, setSettings] = useState(loadSettings);

  const updateSettings = useCallback((change: Partial<Settings>) => {
    setSettings((previous) => {
      const next = { ...previous, ...change };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return [settings, updateSettings] as const;
}

const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;

export const speechSupported = Boolean(synth);

function isEnglish(voice: SpeechSynthesisVoice) {
  return voice.lang.toLowerCase().startsWith("en");
}

/**
 * English voices, British ones first since the book's transcriptions are British.
 * Browsers load voices asynchronously, so the list fills in after `voiceschanged`.
 */
export function useEnglishVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!synth) return;
    function update() {
      const english = synth!.getVoices().filter(isEnglish);
      english.sort((a, b) => Number(b.lang === "en-GB") - Number(a.lang === "en-GB")
        || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
      setVoices(english);
    }
    update();
    synth.addEventListener("voiceschanged", update);
    return () => synth.removeEventListener("voiceschanged", update);
  }, []);

  return voices;
}

function findVoice(voiceURI: string | null) {
  const voices = synth?.getVoices() ?? [];
  return voices.find((voice) => voice.voiceURI === voiceURI)
    ?? voices.find((voice) => voice.lang === "en-GB")
    ?? voices.find(isEnglish);
}

/** Drops grammar notes such as "(v)" that should not be read aloud. */
function spokenText(english: string) {
  return english.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
}

/** Reads an English word aloud, interrupting whatever is being read. */
export function speak(english: string, voiceURI: string | null) {
  if (!synth) return;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(spokenText(english));
  const voice = findVoice(voiceURI);
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? "en-GB";
  synth.speak(utterance);
}
