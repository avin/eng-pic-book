import { useCallback, useEffect, useState } from "react";

export interface Settings {
  /** Open every page with all answers masked; when off, a page opens with them all revealed. */
  maskOnOpen: boolean;
  /** Read the English word aloud when its answer is revealed. */
  speakOnReveal: boolean;
  /** Show a "…" button beside a revealed word on hover that opens its card. */
  showCardButton: boolean;
  /** `voiceURI` of the chosen speech-synthesis voice; null picks a default English one. */
  voiceURI: string | null;
  /** Speaking rate: 1 is normal; the browser accepts 0.1–10. */
  rate: number;
  /** Voice pitch: 1 is normal; the browser accepts 0–2. */
  pitch: number;
}

/** How a word is spoken: the parts of Settings that speak() needs. */
export type Voice = Pick<Settings, "voiceURI" | "rate" | "pitch">;

export const DEFAULT_VOICE: Voice = { voiceURI: null, rate: 1, pitch: 1 };

const STORAGE_KEY = "eng-pic-book:settings";
const DEFAULT_SETTINGS: Settings = { maskOnOpen: true, speakOnReveal: true, showCardButton: true, ...DEFAULT_VOICE };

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

/**
 * English voices, best first (see voiceRank): the book's transcriptions are British.
 * Browsers load voices asynchronously, so the list fills in after `voiceschanged`.
 */
export function useEnglishVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!synth) return;
    function update() {
      const english = synth!.getVoices().filter(isEnglish);
      english.sort(byPreference);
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
    ?? voices.filter(isEnglish).sort(byPreference)[0];
}

/** Drops grammar notes such as "(v)" that should not be read aloud. */
function spokenText(english: string) {
  return english.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
}

/** Reads an English word aloud, interrupting whatever is being read. */
export function speak(english: string, { voiceURI, rate, pitch }: Voice) {
  if (!synth) return;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(spokenText(english));
  const voice = findVoice(voiceURI);
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? "en-GB";
  utterance.rate = rate;
  utterance.pitch = pitch;
  synth.speak(utterance);
}
