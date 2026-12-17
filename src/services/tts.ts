/**
 * TTS Engine abstraction layer.
 * All conversation/UI code imports from here — never directly from engine files.
 */

import { irodoriEngine } from "./tts-irodori";
import { voicevoxEngine } from "./tts-voicevox";
import { sbv2Engine } from "./tts-sbv2";

// ── Types ──────────────────────────────────────────────

import { initialEngine, savedEngine, type TTSEngineType } from "./tts-default";
export type { TTSEngineType } from "./tts-default";

export interface TTSSpeaker {
  name: string;
  id: string;
  styles: { name: string; id: string }[];
}

export interface TTSEngine {
  readonly name: string;
  readonly type: TTSEngineType;
  checkStatus(): Promise<boolean>;
  getSpeakers(): Promise<TTSSpeaker[]>;
  getSpeakerPolicy?(speakerId: string): Promise<string | null>;
  synthesize(
    text: string,
    voiceId?: string,
    options?: TTSynthesisOptions
  ): Promise<ArrayBuffer>;
}

export interface TTSynthesisOptions {
  signal?: AbortSignal;
  speechRate?: number;
}

export interface SpeakOptions {
  voiceId?: string;
  speechRate?: number;
  onAmplitude?: (amplitude: number) => void;
  onStart?: () => void;
  amplitudeSampleRate?: number;
}

interface PlayAudioOptions {
  onAmplitude?: (amplitude: number) => void;
  onStart?: () => void;
  amplitudeSampleRate?: number;
  interruptionToken?: number;
}

export interface VoiceOption {
  id: string;
  name: string;
  speakerId: string;
  speakerName: string;
  styleName: string;
}

const SPEAKER_ENGLISH_NAMES: Record<string, string> = {
  "四国めたん": "Shikoku Metan",
  "ずんだもん": "Zundamon",
  "春日部つむぎ": "Kasukabe Tsumugi",
  "雨晴はう": "Amehare Hau",
  "波音リツ": "Namine Ritsu",
  "玄野武宏": "Kurono Takehiro",
  "白上虎太郎": "Shirakami Kotaro",
  "青山龍星": "Aoyama Ryusei",
  "冥鳴ひまり": "Meimei Himari",
  "九州そら": "Kyushu Sora",
  "もち子さん": "Mochiko-san",
  "剣崎雌雄": "Kenzaki Mesuo",
  "WhiteCUL": "WhiteCUL",
  "後鬼": "Goki",
  "No.7": "No.7",
  "ちび式じい": "Chibishiki Jii",
  "櫻歌ミコ": "Ohka Miko",
  "小夜/SAYO": "Sayo",
  "ナースロボ＿タイプＴ": "Nurse Robot Type T",
  "†聖騎士 紅桜†": "Holy Knight Benisakura",
  "雀松朱司": "Suzumatsu Akashi",
  "麒ヶ島宗麟": "Kigashima Sourin",
  "猫使アル": "Nekotsukai Aru",
  "猫使ビィ": "Nekotsukai Bii",
  "琴詠ニア": "Kotoyomi Nia",
};

const STYLE_ENGLISH_NAMES: Record<string, string> = {
  "ノーマル": "Normal",
  "あまあま": "Sweet",
  "ツンツン": "Tsundere",
  "セクシー": "Sexy",
  "ささやき": "Whisper",
  "ヒソヒソ": "Hushed",
  "怒り": "Angry",
  "悲しみ": "Sad",
  "やさしい": "Gentle",
  "かなしい": "Sad",
  "びえーん": "Crying",
  "ヘロヘロ": "Exhausted",
  "なみだめ": "Teary",
};

export function getEnglishVoiceDisplayName(name: string): string {
  const match = name.match(/^(.*?)(?:\s*\((.*)\))?$/);
  if (!match) return name;

  const [, rawSpeaker, rawStyle] = match;
  const speaker = rawSpeaker.trim();
  const style = rawStyle?.trim();
  const englishSpeaker = SPEAKER_ENGLISH_NAMES[speaker] ?? speaker;

  if (!style) return englishSpeaker;

  const englishStyle = STYLE_ENGLISH_NAMES[style] ?? style;
  return `${englishSpeaker} (${englishStyle})`;
}

// ── Storage keys ───────────────────────────────────────

const STORAGE_KEY_ENGINE = "tama_tts_engine";
const STORAGE_KEY_VOICE = "tama_tts_voice_id";
const STORAGE_KEY_SBV2_URL = "tama_sbv2_url";
const STORAGE_KEY_SPEECH_RATE = "tama_tts_speech_rate";

export const DEFAULT_VOICEVOX_SPEAKER_NAME = "琴詠ニア";
export const DEFAULT_VOICEVOX_STYLE_NAME = "ノーマル";

export const MIN_SPEECH_RATE = 0.5;
export const MAX_SPEECH_RATE = 2;
export const SPEECH_RATE_STEP = 0.1;
export const DEFAULT_SPEECH_RATE = 1;

export function clampSpeechRate(rate: number): number {
  if (!Number.isFinite(rate)) return DEFAULT_SPEECH_RATE;
  const clamped = Math.min(MAX_SPEECH_RATE, Math.max(MIN_SPEECH_RATE, rate));
  return Math.round(clamped * 10) / 10;
}

export function getStoredSpeechRate(): number {
  const stored = localStorage.getItem(STORAGE_KEY_SPEECH_RATE);
  return stored === null ? DEFAULT_SPEECH_RATE : clampSpeechRate(Number(stored));
}

export function setStoredSpeechRate(rate: number): number {
  const clamped = clampSpeechRate(rate);
  localStorage.setItem(STORAGE_KEY_SPEECH_RATE, String(clamped));
  window.dispatchEvent(new Event("tts-speech-rate-changed"));
  return clamped;
}

let sessionEngine: TTSEngineType = "voicevox";

export function hasSavedSpeechChoice(): boolean {
  return !!savedEngine(localStorage.getItem(STORAGE_KEY_ENGINE)) || !!getStoredVoiceId();
}

export async function discoverSpeechEngine(): Promise<void> {
  sessionEngine = await initialEngine(localStorage.getItem(STORAGE_KEY_ENGINE), () => irodoriEngine.checkStatus());
}

export function getStoredEngineType(): TTSEngineType {
  return savedEngine(localStorage.getItem(STORAGE_KEY_ENGINE)) ?? sessionEngine;
}

export function setStoredEngineType(type: TTSEngineType): void {
  if (getStoredEngineType() !== type) stopCurrentAudio();
  localStorage.setItem(STORAGE_KEY_ENGINE, type);
  window.dispatchEvent(new Event("tts-engine-changed"));
}

function voiceKey(engine: TTSEngineType) {
  return engine === "voicevox" ? STORAGE_KEY_VOICE : STORAGE_KEY_VOICE + "_" + engine;
}

export function getStoredVoiceId(engine = getStoredEngineType()): string | null {
  return localStorage.getItem(voiceKey(engine));
}

export function setStoredVoiceId(id: string, engine = getStoredEngineType()): void {
  localStorage.setItem(voiceKey(engine), id);
}

export function clearStoredVoiceId(): void {
  localStorage.removeItem(voiceKey(getStoredEngineType()));
}

export function getSBV2BaseUrl(): string {
  return localStorage.getItem(STORAGE_KEY_SBV2_URL) || "http://localhost:5001";
}

export function setSBV2BaseUrl(url: string): void {
  localStorage.setItem(STORAGE_KEY_SBV2_URL, url);
}

// ── Engine registry ────────────────────────────────────

const engines = new Map<TTSEngineType, TTSEngine>();

export function registerEngine(engine: TTSEngine): void {
  engines.set(engine.type, engine);
}

export function getEngine(type?: TTSEngineType): TTSEngine {
  const t = type ?? getStoredEngineType();
  const engine = engines.get(t);
  if (!engine) throw new Error(`TTS engine "${t}" not registered`);
  return engine;
}

// Auto-register built-in engines
registerEngine(voicevoxEngine);
registerEngine(sbv2Engine);
registerEngine(irodoriEngine);

// Migrate legacy VOICEVOX speaker ID to new storage key
(function migrateLegacyVoiceId() {
  // Older versions used the same key for both engines.
  const previous = localStorage.getItem(STORAGE_KEY_VOICE);
  if (getStoredEngineType() === "sbv2" && previous && !getStoredVoiceId("sbv2")) {
    setStoredVoiceId(previous, "sbv2");
    localStorage.removeItem(STORAGE_KEY_VOICE);
  }
  const LEGACY_KEY = "tama_voicevox_speaker_id";
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (legacy && !localStorage.getItem(STORAGE_KEY_VOICE)) {
    localStorage.setItem(STORAGE_KEY_VOICE, legacy);
  }
})();

// ── Shared audio playback (Web Audio API) ──────────────

let sharedAudioContext: AudioContext | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let isCurrentlyPlaying = false;
let cancelledToken = 0;
let synthesis: AbortController | null = null;

function cancelActivePlayback(): number {
  cancelledToken += 1;
  synthesis?.abort();
  synthesis = null;

  if (currentSource && isCurrentlyPlaying) {
    try {
      currentSource.stop();
    } catch {
      // Source was already stopped.
    }
  }

  currentSource = null;
  isCurrentlyPlaying = false;
  return cancelledToken;
}

function getAudioContext(): AudioContext {
  if (!sharedAudioContext || sharedAudioContext.state === "closed") {
    sharedAudioContext = new AudioContext();
  }
  return sharedAudioContext;
}

export async function playAudio(
  audioData: ArrayBuffer,
  options?: PlayAudioOptions
): Promise<void> {
  if (options?.interruptionToken !== undefined && cancelledToken !== options.interruptionToken) {
    return;
  }

  const ctx = getAudioContext();
  if (ctx.state === "suspended") await ctx.resume();

  if (options?.interruptionToken !== undefined && cancelledToken !== options.interruptionToken) {
    return;
  }

  const audioBuffer = await ctx.decodeAudioData(audioData.slice(0));
  if (options?.interruptionToken !== undefined && cancelledToken !== options.interruptionToken) {
    return;
  }

  const source = ctx.createBufferSource();
  source.buffer = audioBuffer;

  currentSource = source;
  isCurrentlyPlaying = true;

  let analyser: AnalyserNode | null = null;
  let amplitudeInterval: ReturnType<typeof setInterval> | null = null;

  if (options?.onAmplitude) {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;
    source.connect(analyser);
    analyser.connect(ctx.destination);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    const rate = options.amplitudeSampleRate ?? 50;

    amplitudeInterval = setInterval(() => {
      if (analyser) {
        analyser.getByteFrequencyData(dataArray);
        const sum = dataArray.reduce((a, b) => a + b, 0);
        const normalized = Math.min(sum / dataArray.length / 128, 1);
        options.onAmplitude!(normalized);
      }
    }, rate);
  } else {
    source.connect(ctx.destination);
  }

  return new Promise((resolve) => {
    source.onended = () => {
      if (amplitudeInterval) {
        clearInterval(amplitudeInterval);
        options?.onAmplitude?.(0);
      }
      if (currentSource === source) {
        currentSource = null;
        isCurrentlyPlaying = false;
      }
      resolve();
    };

    if (options?.interruptionToken !== undefined && cancelledToken !== options.interruptionToken) {
      if (amplitudeInterval) {
        clearInterval(amplitudeInterval);
        options?.onAmplitude?.(0);
      }
      if (currentSource === source) {
        currentSource = null;
        isCurrentlyPlaying = false;
      }
      resolve();
      return;
    }

    try {
      source.start();
    } catch (error) {
      if (amplitudeInterval) clearInterval(amplitudeInterval);
      currentSource = null;
      isCurrentlyPlaying = false;
      throw error;
    }
    options?.onStart?.();
  });
}

export function stopCurrentAudio(): void {
  cancelActivePlayback();
}

export function isPlaying(): boolean {
  return isCurrentlyPlaying;
}

// ── Text cleaning ────────────────────────────────────────

const EMOJI_RE =
  /\p{Emoji_Presentation}|\p{Extended_Pictographic}|\u200D|\uFE0F/gu;

const CJK_SPACE_RE =
  /([\u3000-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF])\s+([\u3000-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF])/g;

const JAPANESE_READING_ANNOTATION_RE =
  /([\p{Script=Han}々〆ヵヶ][\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ヵヶー]*)\s*[（(]([\p{Script=Hiragana}\p{Script=Katakana}ー・\s]+)[）)]/gu;

function stripSpacesBetweenJapanese(text: string): string {
  let prev = "";
  while (prev !== text) {
    prev = text;
    text = text.replace(CJK_SPACE_RE, "$1$2");
  }
  return text;
}

function stripEmoji(text: string): string {
  return text.replace(EMOJI_RE, "").replace(/\s{2,}/g, " ").trim();
}

/**
 * Remove inline kana readings from synthesized speech so a model response such
 * as "散歩（さんぽ）" is spoken once rather than as both the word and its reading.
 * The displayed and stored response remains untouched.
 */
export function stripJapaneseReadingAnnotations(text: string): string {
  return text.replace(JAPANESE_READING_ANNOTATION_RE, "$1");
}

// ── Sentence splitting for pipelined playback ───────────

function splitIntoSentences(text: string): string[] {
  // Split on Japanese/standard sentence endings, keeping delimiters attached
  const parts = text.split(/(?<=[。！？!?])\s*/);
  return parts
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// ── Public API (delegates to active engine) ────────────

/**
 * Initialize TTS: check active engine, find stored voice or default.
 */
export async function initializeTTS(engineType?: TTSEngineType): Promise<{
  available: boolean;
  speakerId: string;
  speakerName: string;
}> {
  const engine = getEngine(engineType);

  const available = await engine.checkStatus();
  if (!available) {
    return { available: false, speakerId: "", speakerName: "Not available" };
  }

  const speakers = await engine.getSpeakers();
  const storedId = getStoredVoiceId(engine.type);

  // Try to find stored voice
  if (storedId) {
    for (const speaker of speakers) {
      for (const style of speaker.styles) {
        if (style.id === storedId) {
          return {
            available: true,
            speakerId: storedId,
            speakerName: `${speaker.name} (${style.name})`,
          };
        }
      }
    }
  }

  // Prefer Tama's intended first-run VOICEVOX voice without replacing a
  // valid voice that the user has already selected.
  if (engine.type === "voicevox") {
    const defaultSpeaker = speakers.find(
      (speaker) => speaker.name === DEFAULT_VOICEVOX_SPEAKER_NAME
    );
    const defaultStyle = defaultSpeaker?.styles.find(
      (style) => style.name === DEFAULT_VOICEVOX_STYLE_NAME
    );

    if (defaultSpeaker && defaultStyle) {
      setStoredVoiceId(defaultStyle.id, engine.type);
      return {
        available: true,
        speakerId: defaultStyle.id,
        speakerName: `${defaultSpeaker.name} (${defaultStyle.name})`,
      };
    }
  }

  // Fall back to first available
  if (speakers.length > 0 && speakers[0].styles.length > 0) {
    const id = speakers[0].styles[0].id;
    setStoredVoiceId(id, engine.type);
    return {
      available: true,
      speakerId: id,
      speakerName: `${speakers[0].name} (${speakers[0].styles[0].name})`,
    };
  }

  return { available: false, speakerId: "", speakerName: "No voices" };
}

/**
 * Synthesize and play text using the active engine.
 * Give the first sentence exclusive access to the local engine. Prepare
 * only the next sentence while this one plays, and observe errors immediately
 * even when playback is interrupted before we consume the next result.
 */
export async function speak(text: string, options?: SpeakOptions): Promise<void> {
  const engine = getEngine();
  const voiceId = options?.voiceId ?? getStoredVoiceId() ?? undefined;
  const speechRate = clampSpeechRate(options?.speechRate ?? getStoredSpeechRate());
  const interruptionToken = cancelActivePlayback();
  const cleaned = (
    stripSpacesBetweenJapanese(stripJapaneseReadingAnnotations(stripEmoji(text)))
  );
  const sentences = engine.type === "irodori" && cleaned.trim() && cleaned.length <= 200
    ? [cleaned] : splitIntoSentences(cleaned);
  if (!sentences.length) return;

  const controller = new AbortController();
  synthesis = controller;
  const prepare = async (sentence: string) => {
    const request = new AbortController();
    const abort = () => request.abort();
    controller.signal.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(abort, 30000);
    try {
      const data = await engine.synthesize(sentence, voiceId, {
        speechRate,
        signal: request.signal,
      });
      return { data };
    } catch (error) {
      return { error };
    } finally {
      clearTimeout(timeout);
      controller.signal.removeEventListener("abort", abort);
    }
  };

  try {
    let pending = prepare(sentences[0]);
    for (let i = 0; i < sentences.length; i++) {
      const result = await pending;
      if (controller.signal.aborted) return;
      if ("error" in result) throw result.error;
      await playAudio(result.data, {
        ...options,
        interruptionToken,
        onStart: () => {
          if (i === 0) options?.onStart?.();
          if (i + 1 < sentences.length) pending = prepare(sentences[i + 1]);
        },
      });
      if (controller.signal.aborted) return;
    }
  } finally {
    controller.abort();
    if (synthesis === controller) synthesis = null;
  }
}

/**
 * Get all voice options for the active engine, flattened for UI selection.
 */
export async function getAllVoiceOptions(): Promise<VoiceOption[]> {
  const engine = getEngine();
  const speakers = await engine.getSpeakers();
  const options: VoiceOption[] = [];

  for (const speaker of speakers) {
    for (const style of speaker.styles) {
      options.push({
        id: style.id,
        name: `${speaker.name} (${style.name})`,
        speakerId: speaker.id,
        speakerName: speaker.name,
        styleName: style.name,
      });
    }
  }

  return options;
}

export function getDefaultVoiceId(): string {
  return getStoredVoiceId() || "";
}

/**
 * Load the active engine's voice-library policy when the engine exposes one.
 */
export async function getVoicePolicy(
  engineType: TTSEngineType,
  speakerId: string
): Promise<string | null> {
  const engine = getEngine(engineType);
  if (!engine.getSpeakerPolicy) return null;
  return engine.getSpeakerPolicy(speakerId);
}

export function setDefaultVoiceId(id: string): void {
  setStoredEngineType(getStoredEngineType());
  setStoredVoiceId(id);
}
