import { load as loadVoice } from "chibi-runtime/tts";
import { load as loadReader } from "chibi-runtime/yomi";
import { float32PCMToWavBlob } from "./audio-utils";

async function asset(file: string) {
  const response = await fetch(`/chibi/${file}`);
  if (!response.ok) throw new Error(`Missing bundled file: ${file}`);
  return response;
}

// Supply bytes and dictionary explicitly so neither loader contacts the model hub.
async function createReader() {
  const [reading, words] = await Promise.all([
    asset("chibi-yomi-int4.gguf").then(r => r.arrayBuffer()),
    asset("words.tsv").then(r => r.text()),
  ]);
  return loadReader(reading, { words });
}

// Keep the original weights for Mio and Yamato. Load each model only on demand.
let reader: ReturnType<typeof createReader> | undefined;
async function createSpeaker(file: string) {
  const [bytes, sharedReader] = await Promise.all([
    asset(file).then(r => r.arrayBuffer()),
    reader ??= createReader(),
  ]);
  return loadVoice(bytes, { reader: sharedReader });
}

let tama: ReturnType<typeof createSpeaker> | undefined;
let original: ReturnType<typeof createSpeaker> | undefined;
self.onmessage = async ({ data: { text, voice, speed } }) => {
  try {
    const stock = voice === "mio" || voice === "yamato";
    const model = stock
      ? await (original ??= createSpeaker("chibi-tts-int4.gguf"))
      : await (tama ??= createSpeaker("tama-int4.gguf"));
    if (!text) return self.postMessage({ ready: true });
    const { audio, sampleRate } = model.speak(text, { voice: stock ? voice : "d3", speed });
    const wav = await float32PCMToWavBlob(audio, sampleRate).arrayBuffer();
    self.postMessage({ wav }, { transfer: [wav] });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
