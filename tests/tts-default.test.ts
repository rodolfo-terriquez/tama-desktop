import test from "node:test";
import assert from "node:assert/strict";
import { initialEngine } from "../src/services/tts-default.ts";

test("fresh profiles await discovery and prefer available Irodori", async () => {
  const result = await initialEngine(null, async () => {
    await Promise.resolve();
    return true;
  });
  assert.equal(result, "irodori");
});

test("missing, failed or stalled discovery leaves VOICEVOX setup usable", async () => {
  assert.equal(await initialEngine(null, async () => false), "voicevox");
  assert.equal(await initialEngine(null, async () => { throw Error("offline"); }), "voicevox");
  assert.equal(await initialEngine(null, () => new Promise(() => {}), 10), "voicevox");
  assert.equal(await initialEngine("obsolete", async () => true), "irodori");
});

test("explicit engine choices win without probing or writing a new preference", async () => {
  for (const engine of ["voicevox", "sbv2", "irodori"]) {
    let called = false;
    assert.equal(await initialEngine(engine, async () => { called = true; return true; }), engine);
    assert.equal(called, false);
  }
});
