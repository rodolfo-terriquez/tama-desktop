/**
 * VOICEVOX TTS engine adapter.
 * Wraps the VOICEVOX REST API (localhost:50021) behind the TTSEngine interface.
 */

import type { TTSEngine, TTSSpeaker, TTSynthesisOptions } from "./tts";

const VOICEVOX_BASE_URL = "http://localhost:50021";

interface VoicevoxSpeakerInfo {
  policy?: string;
}

interface VoicevoxAudioQuery extends Record<string, unknown> {
  speedScale?: number;
}

async function createAudioQuery(
  text: string,
  speakerId: number,
  signal?: AbortSignal
): Promise<VoicevoxAudioQuery> {
  const params = new URLSearchParams({
    text,
    speaker: speakerId.toString(),
  });

  const response = await fetch(
    `${VOICEVOX_BASE_URL}/audio_query?${params.toString()}`,
    { method: "POST", signal }
  );

  if (!response.ok) {
    throw new Error(`VOICEVOX audio_query failed (${response.status})`);
  }

  return response.json() as Promise<VoicevoxAudioQuery>;
}

async function synthesizeFromQuery(
  query: VoicevoxAudioQuery,
  speakerId: number,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  const params = new URLSearchParams({
    speaker: speakerId.toString(),
  });

  const response = await fetch(
    `${VOICEVOX_BASE_URL}/synthesis?${params.toString()}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify(query),
    }
  );

  if (!response.ok) {
    throw new Error(`VOICEVOX synthesis failed (${response.status})`);
  }

  return response.arrayBuffer();
}

export const voicevoxEngine: TTSEngine = {
  name: "VOICEVOX",
  type: "voicevox",

  async checkStatus(): Promise<boolean> {
    try {
      const r = await fetch(`${VOICEVOX_BASE_URL}/version`, { method: "GET" });
      return r.ok;
    } catch {
      return false;
    }
  },

  async getSpeakers(): Promise<TTSSpeaker[]> {
    const r = await fetch(`${VOICEVOX_BASE_URL}/speakers`, { method: "GET" });
    if (!r.ok) throw new Error(`Failed to get VOICEVOX speakers (${r.status})`);

    const raw: { name: string; speaker_uuid: string; styles: { name: string; id: number }[] }[] =
      await r.json();

    return raw.map((s) => ({
      name: s.name,
      id: s.speaker_uuid,
      styles: s.styles.map((st) => ({
        name: st.name,
        id: String(st.id),
      })),
    }));
  },

  async getSpeakerPolicy(speakerId: string): Promise<string | null> {
    const params = new URLSearchParams({
      speaker_uuid: speakerId,
      resource_format: "url",
    });
    const response = await fetch(
      `${VOICEVOX_BASE_URL}/speaker_info?${params.toString()}`,
      { method: "GET" }
    );

    if (!response.ok) {
      throw new Error(`Failed to get VOICEVOX speaker policy (${response.status})`);
    }

    const info: VoicevoxSpeakerInfo = await response.json();
    return info.policy?.trim() || null;
  },

  async synthesize(
    text: string,
    voiceId?: string,
    options?: TTSynthesisOptions
  ): Promise<ArrayBuffer> {
    const speakerId = voiceId ? parseInt(voiceId, 10) : 2;
    const query = await createAudioQuery(text, speakerId, options?.signal);
    if (options?.speechRate !== undefined) {
      query.speedScale = options.speechRate;
    }
    return synthesizeFromQuery(query, speakerId, options?.signal);
  },
};
