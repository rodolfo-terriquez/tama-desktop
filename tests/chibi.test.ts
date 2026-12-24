import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { load as loadVoice } from "chibi-runtime/tts";
import { load as loadReader } from "chibi-runtime/yomi";
import { float32PCMToWavBlob } from "../src/services/audio-utils.ts";

// SHA-256 values from chibi-runtime 0.4.0 and the approved step 1,250 export.
function bundled(file: string, hash: string) {
  const bytes = readFileSync(new URL(`../public/chibi/${file}`, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash);
  return bytes;
}

test("bundled Chibi voices read Japanese offline at the selected speed", async (t) => {
  t.mock.method(globalThis, "fetch", () => { throw Error("Unexpected network request"); });
  const reader = await loadReader(
    bundled("chibi-yomi-int4.gguf", "a3257c28c7c8666c9918bcd59e9865098d94382af58bb515198816bade85a873"),
    { words: bundled("words.tsv", "81fe65501b38d1428b8b23b721163d4cd80a2add9789f30fa1b66f799c0e5c3e").toString() },
  );
  const model = await loadVoice(
    bundled("chibi-tts-int4.gguf", "1679d028b8a70e3fe5838b1b96be94ec3f97dd375dfd7122b038b9cdd1004fe2"),
    { reader },
  );
  const tama = await loadVoice(
    bundled("tama-int4.gguf", "4ae5a64cf6be65578b8c4eb8b84b910c0bf4877b1659b565cf02bafe64c474ca"),
    { reader },
  );
  const line = "明日の朝、七時に駅で会いましょう。";
  const lengths = [];
  for (const voice of ["d3", "mio", "yamato"]) {
    const speaker = voice === "d3" ? tama : model;
    const { audio, sampleRate } = speaker.speak(line, { voice });
    assert.equal(sampleRate, 24000);
    assert.ok(audio.length > sampleRate && audio.some(x => Math.abs(x) > 0.01));
    assert.ok(audio.every(Number.isFinite));
    const wav = await float32PCMToWavBlob(audio, sampleRate).arrayBuffer();
    assert.equal(new DataView(wav).getUint32(24, true), sampleRate);
    lengths.push(audio.length);
    assert.ok(speaker.speak(line, { voice, speed: 0.8 }).audio.length > audio.length);
  }
  assert.equal(new Set(lengths).size, 3);
});
