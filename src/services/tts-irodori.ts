import { invoke } from "@tauri-apps/api/core";
import type { TTSEngine } from "./tts";

export const chooseIrodoriFolder = () => invoke<boolean>("choose_irodori");

export const irodoriEngine: TTSEngine = {
  type: "irodori",
  name: "Irodori",
  checkStatus: () => invoke<boolean>("irodori_available").catch(() => false),
  async getSpeakers() {
    return [{ id: "irodori", name: "Irodori v5", styles: [{ id: "pdd4", name: "PDD4 · 48 kHz" }] }];
  },
  async synthesize(text, _voiceId, options) {
    const signal = options?.signal;
    signal?.throwIfAborted();
    const requestId = crypto.randomUUID();
    const cancel = () => { void invoke("cancel_irodori", { requestId }).catch(() => {}); };
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      const wav = await invoke<ArrayBuffer>("synthesize_irodori", {
        text, requestId, rate: options?.speechRate ?? 1,
      });
      signal?.throwIfAborted();
      return wav;
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
  },
};
