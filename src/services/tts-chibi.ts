import { getStoredVoiceId, type TTSEngine } from "./tts";

// Keep a single warm speaker. Queue status probes behind synthesis so replies
// always belong to the current request, including after a stop or timeout.
let worker: Worker | undefined;
let queue = Promise.resolve();
function request(text?: string, voice?: string, speed?: number, signal?: AbortSignal) {
  const result = queue.then(() => new Promise<ArrayBuffer>((resolve, reject) => {
    signal?.throwIfAborted();
    const active = worker ??= new Worker(new URL("./chibi-worker.ts", import.meta.url), { type: "module" });
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      active.onmessage = active.onerror = active.onmessageerror = null;
    };
    const fail = (error: unknown) => {
      cleanup();
      active.terminate();
      worker = undefined;
      reject(error);
    };
    const abort = () => fail(signal?.reason);
    const timer = setTimeout(() => fail(new Error("Chibi timed out")), 30000);
    signal?.addEventListener("abort", abort, { once: true });
    active.onerror = active.onmessageerror = () => fail(new Error("Chibi worker failed"));
    active.onmessage = ({ data }) => {
      if (data.error) return fail(new Error(data.error));
      cleanup();
      resolve(data.wav ?? new ArrayBuffer(0));
    };
    active.postMessage({ text, voice, speed });
  }));
  queue = result.then(() => {}, () => {});
  return result;
}

export const chibiEngine: TTSEngine = {
  type: "chibi",
  name: "Chibi",
  checkStatus: () => request(undefined, getStoredVoiceId("chibi") ?? "tama").then(() => true, () => false),
  async getSpeakers() {
    return ["Tama", "Mio", "Yamato"].map(name => ({
      name, id: name.toLowerCase(), styles: [{ id: name.toLowerCase(), name: "24 kHz" }],
    }));
  },
  synthesize(text, voice, options) {
    return request(text, voice ?? "tama", options?.speechRate ?? 1, options?.signal);
  },
};
