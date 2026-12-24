import test from "node:test";
import assert from "node:assert/strict";
import { initialEngine } from "../src/services/tts-default.ts";

test("fresh profiles and obsolete engines default to built-in Chibi", () => {
  for (const saved of [null, "obsolete"]) {
    assert.equal(initialEngine(saved, () => null), "chibi");
  }
});

test("saved engine choices and legacy voice-only profiles survive upgrades", () => {
  for (const engine of ["voicevox", "sbv2", "irodori", "chibi"]) {
    assert.equal(initialEngine(engine, () => assert.fail("unnecessary voice lookup")), engine);
    assert.equal(initialEngine(null, e => e === engine ? "selected" : null), engine);
  }
});
