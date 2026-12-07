import { useCallback, useEffect, useState } from "react";

export type SpeechLanguage = "en" | "ru";

export interface Voice {
  /** `voiceURI` of the chosen speech-synthesis voice; null uses the language default. */
  voiceURI: string | null;
  /** Speaking rate: 1 is normal; the browser accepts 0.1–10. */
  rate: number;
  /** Voice pitch: 1 is normal; the browser accepts 0–2. */
  pitch: number;
}

/** The top-level voice fields store the English voice settings. */
export interface Settings extends Voice {
  /** Open every page with all answers masked; when off, a page opens with them all revealed. */
  maskOnOpen: boolean;
  /** Read the English word aloud when its answer is revealed. */
  speakOnReveal: boolean;
  /** Read the visible side of a practice card automatically. */
  practiceAutoSpeak: boolean;
  practiceMode: "words" | "sentences";
  /** Show a "…" button beside a revealed word on hover that opens its card. */
  showCardButton: boolean;
  maskColor: string;
  practiceAnswerColor: string;
  russianVoice: Voice;
}

export const DEFAULT_VOICE: Voice = { voiceURI: null, rate: 1, pitch: 1 };

const STORAGE_KEY = "eng-pic-book:settings";
const DEFAULT_SETTINGS: Settings = {
  maskOnOpen: true, speakOnReveal: true, practiceAutoSpeak: true, practiceMode: "words", showCardButton: true,
  maskColor: "#c73e3a", practiceAnswerColor: "#ad3e3a",
  ...DEFAULT_VOICE, russianVoice: DEFAULT_VOICE,
};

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

function isBritish(voice: SpeechSynthesisVoice) {
  return voice.lang.replace("_", "-").toLowerCase() === "en-gb";
}

/** Google voices (Chrome) and Microsoft online "Natural" voices (Edge) sound better than local ones. */
function isHighQuality(voice: SpeechSynthesisVoice) {
  return /google/i.test(voice.name) || (/microsoft/i.test(voice.name) && /online/i.test(voice.name));
}

/**
 * Lower is better: British high-quality voices, then other British voices,
 * then other high-quality English voices, then the rest.
 */
function voiceRank(voice: SpeechSynthesisVoice) {
  return (isBritish(voice) ? 0 : 2) + (isHighQuality(voice) ? 0 : 1);
}

function byPreference(a: SpeechSynthesisVoice, b: SpeechSynthesisVoice) {
  // Within a rank the browser's own order stands: "first" means the browser's first.
  return voiceRank(a) - voiceRank(b) || a.lang.localeCompare(b.lang);
}

function voicesFor(language: SpeechLanguage) {
  const voices = synth?.getVoices() ?? [];
  if (language === "en") return voices.filter(isEnglish).sort(byPreference);
  return voices.filter((voice) => /^ru(?:[-_]|$)/i.test(voice.lang));
}

/** Browsers load voices asynchronously, so the list fills in after `voiceschanged`. */
export function useVoices(language: SpeechLanguage) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!synth) return;
    function update() {
      setVoices(voicesFor(language));
    }
    update();
    synth.addEventListener("voiceschanged", update);
    return () => synth.removeEventListener("voiceschanged", update);
  }, [language]);

  return voices;
}

/** Drops grammar notes such as "(v)" that should not be read aloud. */
function spokenText(english: string) {
  return english.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
}

export function stopSpeaking() {
  synth?.cancel();
}

/** Reads text aloud, interrupting whatever is being read. */
export function speak(text: string, { voiceURI, rate, pitch }: Voice, language: SpeechLanguage = "en") {
  if (!synth) return;
  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(language === "en" ? spokenText(text) : text);
  const voices = voicesFor(language);
  const voice = voices.find((item) => item.voiceURI === voiceURI) ?? voices[0];
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? (language === "en" ? "en-GB" : "ru-RU");
  utterance.rate = rate;
  utterance.pitch = pitch;
  synth.speak(utterance);
}
