# Tama Project Status

Last updated: 2026-12-23

This is the handoff document for active work. Read it before investigating or
changing the project, and update it when the facts below change.

## Privacy boundary

- This repository is public. Treat every tracked note and GitHub-generated
  source archive as public material.
- Record external feedback anonymously. Do not include names, email addresses,
  direct message quotes, or other unnecessary identifying details.
- Project notes are not part of the compiled app. Tauri packages the generated
  `dist` frontend, native app binary and icons, and the explicitly configured
  `resources/silero_vad.onnx` file. Do not add handoff notes or correspondence
  to bundle resources or compile-time includes.

## v1.3.13 · built-in Chibi

Fresh profiles use Tama (Chibi-TTS + D3, step 1,250 INT4). Existing engine
and voice choices take priority. Mio and Yamato use their original weights.
The app bundles chibi-runtime 0.4.0, both models, Chibi-Yomi, words.tsv and
the Apache license. Playback requires WebAssembly SIMD. Optional Irodori
installation and Whisper transcription setup are in Settings. Onboarding
only configures conversation providers. Local Apple Silicon tests covered
the native Test Voice control and a separate physical microphone check
using the same Rust capture and transcription code. The conversation
microphone UI, Windows and Linux audio remain unverified.

## v1.3.12 changes

Home and Settings offer an optional Irodori installer. Verified upstream
downloads and a silent local test precede activation. An isolated Apple
Silicon run covered cancellation, cleanup and a fresh install. Windows and
Linux audio remain unverified. Manual setup and VOICEVOX remain available.

[v1.3.12](https://github.com/rodolfo-terriquez/tama-desktop/releases/tag/v1.3.12)
shipped from `49fdb5e`. All three [release jobs](https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/49986711187)
passed the installer tests. All 14 asset digests and nine updater entries
verified. The live feed matched. Both Mac packages passed Gatekeeper,
codesign and stapler checks and contained identical arm64 executables.

## v1.3.11 changes

Fresh profiles prefer local Irodori after startup discovery,
falling back to VOICEVOX setup without overwriting explicit choices.
Settings now supports a user-provided speech.cpp runtime and
Irodori v5 PDD4 Q8_0. No binary or model is bundled. Apple Silicon checks
covered local WAV generation, speed and cancellation. Desktop release jobs
include portable layout and child-process tests without model downloads.
Actual Windows and Linux synthesis and audible playback remain unverified.

[v1.3.11](https://github.com/rodolfo-terriquez/tama-desktop/releases/tag/v1.3.11) shipped from `2096414`.
[All three release jobs](https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/49982980204) passed.
All 14 asset digests matched. All nine updater entries verified against the
app key and the live manifest matched. Both macOS packages passed Developer
ID, Gatekeeper and stapler checks with identical arm64 executables.

## v1.3.10 changes

- Voice transcripts now wait for local playback, with text fallback and a
  stop control. Ongoing chat overlaps synthesis with saving the exchange.
  Local engines prepare one sentence ahead. Push-to-talk skips the automatic
  microphone cooldown in scenarios.
- Direct Anthropic uses Sonnet 5.5. OpenRouter defaults to DeepSeek V4.1
  Flash 1214 for unset models. Presets also include GLM 5.3 Flash, MiniMax
  M3.1 Flash, Muse Ember 1.1 (free) and GPT-6 Luna. Stored selections remain
  in effect. The release workflow uses macOS 26 and pins Rust 1.92.0
  for compatibility with ort-sys on Windows.
- Offline checks cover synthetic voice turns. Native playback, recognition,
  provider compatibility and real end-to-end latency still need validation.

## Current production state

- [v1.3.10](https://github.com/rodolfo-terriquez/tama-desktop/releases/tag/v1.3.10)
  shipped on 2026-12-15 from `3b4fa0d467108f601cade99bf190094f9113a84f`.
  [Linux](https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/49602602638/job/152749733283)
  completed in the original workflow.
  [Windows](https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/49604556429)
  and [macOS](https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/49604730546)
  completed from the same tag after a Cargo compatibility fix and an Apple
  Silicon runner capacity delay.
- All 14 asset digests matched GitHub. All nine updater entries verified
  against the public key. The live feed and public Apple Silicon download
  matched the checked files. The DMG and updater contained identical arm64
  executables. Both apps passed Developer ID, Gatekeeper and stapler checks.
- Settings includes discoverable VOICEVOX and selected voice-library credits,
  official terms and source links, and selected-speaker policy loading when the
  local VOICEVOX engine is running.
- Push-to-talk is available and avoids the aggressive silence detection that
  interrupted natural pauses.
- Current Windows releases are not Authenticode-signed. SignPath Foundation
  declined the project's free code-signing application on 2026-08-12 because
  Tama does not yet have enough external adoption and visibility signals.
- Microsoft Defender flagged the official `Tama_1.3.2_x64-setup.exe` as
  `Trojan:Win32/Wacatac.C!ml`. A false-positive submission was filed with
  Microsoft under submission ID `260c5851-4cc1-4813-ba05-16d785ab49fd` and was
  pending at the last check.

## v1.3.8 changes

- Scenario text mode now measures its floating composer and reserves matching
  scroll space, hides its scrollbar, and uses Tama's animated Braille loader
  while waiting for an assistant response.
- Assistant response action rows now include copy controls in text and voice
  transcript layouts.
- Frontend lint and the production build, Rust formatting, all six Rust tests,
  Cargo check, and diff checks pass as of 2026-08-23. A native visual smoke test
  is still pending because the browser-only preview cannot initialize Tauri's
  SQL plugin.

## v1.3.9 release

- Practice mode now holds on the reviewed learner line after speech detection
  and transcription instead of automatically moving forward after 500 ms. A
  primary Continue action advances when the learner is ready; the final turn's
  action still completes and saves the session.
- The separate pre-review action is labeled Skip This Turn and remains recorded
  as a skipped attempt. A reviewed attempt is no longer routed through that skip
  handler.
- Focused progression tests cover holding after review, explicit advancement,
  and final-turn completion. `npm test`, frontend lint, the production build,
  Rust formatting, all six Rust tests, Cargo check, and diff checks pass. The
  owner accepted this bounded practice-only fix for release without a separate
  native microphone session.
- The [production-equivalent preflight](https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/35551693916)
  and the production release workflow passed for the exact release commit on
  macOS, Windows, and Linux. All public updater signatures match the manifest;
  representative macOS, Windows, and Linux packages also passed detached
  signature verification against the embedded updater public key.
- The public Apple Silicon updater archive and DMG match GitHub's SHA-256
  digests. The DMG passed filesystem verification, its Tama app is validly
  Developer ID signed, Gatekeeper accepted it as a notarized Developer ID app,
  and its stapled notarization ticket is valid.
- An installed `v1.3.6` app discovered `v1.3.9` through Settings and displayed
  its install action. Installation and restart acceptance were not exercised
  because installing newly downloaded software requires separate action-time
  approval.

## Managed-access validation

- The full TAMA landing page is live at
  [`madebyrodolfo.com/tama/`](https://madebyrodolfo.com/tama/) using current app
  screenshots and the production `v1.3.9` release assets. The website code,
  analytics, and reservation plumbing live in the separate public
  `personal-page` repository; this desktop repository remains the source of
  truth for the free local/BYOK app and its releases.
- The working validation offer is optional managed AI access at $8/month while
  local models and user-provided API keys remain free. The first candidate is
  GPT-5.6 Luna, chosen after two blind model comparisons and one real in-app
  acceptance session.
- The landing page records first-party aggregate acquisition events and accepts
  price-confirming beta reservations. Reservation delivery is auditable and a
  notification failure does not discard the stored reservation.
- Launch verification recorded 3 testing page views and 0 reservations. These
  views are not qualified demand evidence.
- The GitHub README is the first attributable qualified-audience channel. Its
  managed-beta link uses `utm_source=github`, `utm_medium=readme`, and
  `utm_campaign=managed-beta`.
- Do not add billing, accounts, managed model routing, or managed service code
  to this repository before the demand test reaches at least 100 qualified
  unique visitors, 5 price-affirming signups, and 3 explicit paid-beta
  reservations.
- Before a managed beta is implemented, tighten the feedback contract so every
  detected learner correction appears in `grammar_points`.

## Licensing and brand

- Tama's source code remains `GPL-3.0-only`. The project README, npm package
  metadata, and Rust package metadata identify that exact license.
- The Tama/TAMA names, stylized wordmark, pixel logo, and official app icon are
  covered by the separate [`TRADEMARKS.md`](./TRADEMARKS.md) policy. They are
  described as claimed unregistered marks; no formal registration is claimed.
- Public modified distributions may use the GPL-covered code but must adopt a
  distinct product name and their own branding. Ordinary references, reviews,
  contributions, and clearly identified unmodified redistribution remain
  allowed under the policy.

## v1.3.6 release

The `v1.3.6` release includes changes that:

- save completed sessions before feedback generation and allow failed feedback
  requests to be retried without losing the conversation;
- serialize local transcription results and combine short pause-separated audio
  chunks before sending a learner turn;
- add persistent VOICEVOX speaking-rate controls in Settings and both voice
  conversation layouts;
- use 琴詠ニア's normal style as the first-run VOICEVOX default while keeping
  existing valid voice selections and attribution intact;
- explicitly prohibit furigana in conversation prompts and remove inline kana
  readings from synthesized speech if a model still returns them; and
- keep the voice visualizer behind transcript cards by removing the top-edge
  mask that made the cards themselves partially transparent.

The session recovery, pause handling, speaking-rate behavior, and conversation
flow were exercised in the local desktop app. The installed VOICEVOX engine was
also queried directly to confirm 琴詠ニア's normal talk style. Frontend lint and
build, Rust formatting, all six Rust tests, Cargo check, and diff checks pass as
of 2026-08-21.

## v1.3.7 release

- OpenRouter requests now look up and cache the selected model's reported
  reasoning, structured-output, and tool capabilities. The shared local-model
  path remains conservative because generic OpenAI-compatible `/models`
  endpoints normally expose identifiers rather than standardized capability
  metadata.
- Structured OpenRouter tasks use strict JSON schemas when the model reports
  support. Automatic reasoning uses `none` for those tasks when allowed, or the
  model's lowest reported effort when reasoning is mandatory.
- OpenAI-compatible requests can retry once after an empty response, invalid
  transport JSON, or a rejected optional compatibility parameter. The empty
  response retry reduces reasoning and increases final-answer headroom; errors
  now retain only safe metadata such as model, finish reason, and token counts.
- Settings exposes automatic/manual reasoning levels, one-retry recovery, and
  OpenRouter capability badges. These non-secret preferences are included in
  account backups while older backups remain valid.
- The live OpenRouter metadata shape was checked against
  `deepseek/deepseek-v4-flash-0731`. A real inference retry has not been sent
  because that would consume the configured user's provider credits.
- Frontend lint and production build, Rust formatting, all six Rust tests, and
  diff checks pass. The capability card, reasoning selector, and recovery toggle
  were also visually checked in the native desktop app with the selected
  DeepSeek model metadata loaded.
- The [production-equivalent preflight](https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/32615898248)
  and the production release workflow passed for the exact release commit on
  macOS, Windows, and Linux.

The exact v1.3.2 installer currently published on GitHub was downloaded and
verified on 2026-08-12:

```text
Size: 13,577,122 bytes
SHA-256: 1f1c24040bea5b640ec625b8c0effceb202d0e53097efa479e5dfbe84eecb051
```

One report is not enough to conclude either that the installer is malicious or
that the user's computer is infected. A different hash for the user's detected
file would support local modification or corruption, while a matching hash
would show that Defender evaluated the same bytes published by GitHub. Do not
ask the user to restore or run a quarantined file merely to obtain the hash.

## Windows Whisper v1.3.4 outcome

An external Windows 11 tester reported that local Whisper transcription takes
about 30 seconds after every recording while Tama uses exactly 25% CPU. The
machine has 16 logical processors and an AMD Radeon GPU. Silence detection was
also too aggressive, which led to the push-to-talk work released in `v1.3.3`.

The likely explanation for the 25% ceiling is that the current Windows
`whisper-rs` path is CPU-only and was using too few threads. AMD GPU offload is
not currently available in Tama's Windows Whisper build.

### Released implementation

- The tested `codex/windows-whisper-test` branch was fast-forwarded to `main`.
- Feature commit: `01b31c4` (`Improve local Whisper performance`)
- CI fix commit: `95a43cf` (`Fix Windows test artifact signing`)
- Portable voice fix: `d2d0e52` (`Fix Windows portable voice startup`)
- Release-preparation commit: `3318bff` (`Prepare Tama v1.3.4`)
- Preflight-signing fix: `4feea59` (`Fix release preflight signing`)

The branch changes local Whisper to use approximately 75% of logical CPUs,
capped at 12 threads. On the tester's 16-logical-processor machine this should
use 12 threads. It also adds a bounded in-memory diagnostics log at the bottom of
Settings. The log is collapsed by default and supports Refresh, Copy, and Clear.
It records backend, thread count, language, timing, outcome, and errors, but
never audio or transcript text.

Local validation completed before the stable release:

- `npm run build`
- `npm run lint`
- `cargo fmt --check`
- Rust tests (6 passed)
- `cargo check`
- visual verification in the desktop app

The production-equivalent three-platform preflight passed at
<https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/31730042736>:

- macOS Apple Silicon: 8m03s
- Linux x64: 10m27s
- Windows x64: 13m04s

The first manual preflight exposed that the encrypted updater key password was
not passed to the manual build step. Commit `4feea59` fixed that preflight-only
environment omission; the real release-upload step already passed the password.

### Windows test build

- Successful workflow run:
  <https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/31717431952>
- Run ID: `31717431952`
- Commit: `d2d0e521400d66104dd408f8d276ce7b588af73e`
- Artifact name:
  `tama-windows-whisper-test-d2d0e521400d66104dd408f8d276ce7b588af73e`
- GitHub retention deadline: 2026-08-20

The artifact contains a portable x64 ZIP and an NSIS installer. The corrected
portable ZIP was published as an unsigned GitHub pre-release:

- Pre-release page:
  <https://github.com/rodolfo-terriquez/tama-desktop/releases/tag/windows-whisper-test-2026-08-12>
- Direct ZIP download:
  <https://github.com/rodolfo-terriquez/tama-desktop/releases/download/windows-whisper-test-2026-08-12/Tama-Windows-Whisper-Test-d2d0e52.zip>
- ZIP SHA-256:
  `c625c571d19d7fe8a3fe8c8d32bd65bbf845a888bc72e1d6aa9e4cc20e656841`

The public download was verified without GitHub authentication on 2026-08-13;
it matched the CI package byte-for-byte, its checksum matched, and archive
integrity passed. It contains both `tama-desktop.exe` and
`resources/silero_vad.onnx` in the path expected by Windows.
This test build is unsigned and may still be blocked by Defender; testers must
not be instructed to disable or bypass security software. The pre-release does
not replace `v1.3.3` as the latest stable release and does not contain updater
artifacts.

The tester reported on 2026-08-13 that Defender did not flag the portable test,
but push-to-talk stayed disabled. The published ZIP was downloaded again and
found to contain only `tama-desktop.exe`. It is not a complete portable build:
Windows expects `resources/silero_vad.onnx` beside the executable, so native
voice-session startup fails. The frontend also swallowed that startup error and
continued into the session, which explains the disabled control and missing
error message.

The defective `Tama-Windows-Whisper-Test-95a43cf.zip` asset was removed only
after the corrected public asset was downloaded and verified. The release notes
now identify commit `d2d0e52`, the required folder layout, and the corrected
checksum. The code also returns voice-start failures to both conversation UIs
instead of entering a dead session.

The corrected `d2d0e52` ZIP was sent to the tester on 2026-08-13. No runtime
result had arrived at that point.

The tester then confirmed that push-to-talk worked. Three comparable Japanese
recordings all completed successfully with 12 of 16 logical processors and
about 74% peak CPU usage:

```text
audio=4.58s  processing=24.25s  processing/audio=5.30x
audio=5.06s  processing=24.34s  processing/audio=4.81x
audio=5.41s  processing=24.32s  processing/audio=4.50x
```

Average processing time was 24.30 seconds, about 19% faster than the original
approximate 30 seconds. There was no meaningful first-run warm-up difference,
and the tester reported that it felt faster while still leaving room for other
programs. This validates the adaptive 12-thread behavior for the reported
machine, though local CPU Whisper remains about 4.87 times slower than the
recorded audio duration.

The owner approved merging the experiment and publishing stable `v1.3.4` on
2026-08-13. The production release workflow passed at
<https://github.com/rodolfo-terriquez/tama-desktop/actions/runs/31731246787>
(macOS 7m06s, Linux 10m35s, Windows 13m08s) and uploaded 14 public assets.

Post-release delivery verification confirmed:

- GitHub reports `v1.3.4` as Latest, non-draft, and non-prerelease.
- `latest.json` reports version `1.3.4`, contains nine updater platform
  mappings, and points only to `v1.3.4` assets.
- Manifest signatures exactly match their public `.sig` files.
- Downloaded Windows NSIS, macOS app archive, and Linux RPM payloads all verify
  cryptographically against Tama's embedded updater public key.
- Representative Windows, macOS, and Linux downloads were fetched without
  GitHub authentication and matched the published byte sizes.
- The downloaded macOS DMG checksum is valid. The app inside is Developer
  ID-signed by Rodolfo Alberto Lopez Terriquez, Gatekeeper accepts it as a
  Notarized Developer ID app, and the app has a stapled notarization ticket.
- The launch-time updater UI was not exercised locally because no older Tama
  app is installed in `/Applications`; public metadata and cryptographic
  delivery were verified directly instead.

VoiceVox speaking-speed and pitch controls were requested for beginner
learners and were intentionally outside `v1.3.4`. Speaking rate shipped in
`v1.3.6`; pitch remains a possible future improvement.
Additional anonymous feedback after `v1.3.4` reinforced two future ideas:

- Add Tama-owned VoiceVox speech controls, starting with speaking rate and
  potentially including pitch and other synthesis parameters.
- Explore an optional Windows Whisper GPU experiment, with Vulkan as the most
  plausible cross-vendor route for AMD hardware. Benchmark it against the
  adaptive CPU path, detect unsupported hardware or drivers, and always retain
  CPU fallback. This is an experiment, not a committed next-release feature.

The external tester volunteered to help with future Windows test builds. Ask
for the exact GPU model only when a scoped GPU experiment is ready.

Verified artifact checksums:

```text
c625c571d19d7fe8a3fe8c8d32bd65bbf845a888bc72e1d6aa9e4cc20e656841  Tama-Windows-Whisper-Test-d2d0e52.zip
5821911a42a85b489d56fba872ce1d34668c461c4cdce3700403cbb45f63e549  tama-desktop.exe
a35ebf52fd3ce5f1469b2a36158dba761bc47b973ea3382b3186ca15b1f5af28  resources/silero_vad.onnx
5e4e0f78b6a5bfcbfa3e9297192430f0ee5d69f8d983a42fcaec8f88a486b6d1  Tama_1.3.3_x64-setup.exe
8addb9c5e556097cf01d2de43a409210871ecfd21c917f0cf6f0782ff594bab5  Tama_1.3.4_x64-setup.exe
e998f55a546d0da44e4670d5a0b4b088fa7ebf296a107d7bb91f3fa35acffeb5  Tama_1.3.4_aarch64.dmg
4c0d37be59e4ad6fa2707fafd1c9daf4b511d58d30ecb509810a392b5e516518  Tama-1.3.4-1.x86_64.rpm
```

The Windows test workflow disables Tauri updater-artifact creation only for its
private CI job so missing updater signing keys do not fail test builds. Stable
release artifacts use the production updater key and were verified above.

## What we are waiting for

1. Microsoft's determination on the Defender false-positive submission.
2. Qualified-audience results from the public $8 managed-access validation.

## Next decisions

1. Run the qualified-audience landing-page test before considering managed
   infrastructure. Do not treat page polish or backend construction as demand.
2. After `v1.3.8`, observe OpenRouter model compatibility, structured practice
   generation, and automatic recovery in normal use. Keep pitch outside that
   work unless it is explicitly brought into scope.
3. If Windows transcription needs a larger future improvement, evaluate the
   optional Vulkan GPU path described above with CPU fallback. Alternative
   backends or models such as Parakeet remain separate experiments.
4. If Defender blocks a future executable, collect the exact detection name
   and screenshot. Do not advise users to bypass Defender.
5. Update `actions/checkout` and `actions/setup-node` when suitable to remove
   GitHub's non-blocking Node.js 20 deprecation warning.

## Code-signing status

SignPath Foundation declined the free application on 2026-08-12. The reasons
given were insufficient public trust and visibility signals, including GitHub
stars, forks, contributors, independent references or discussions, and evidence
of sustained activity and engagement. This was not a technical or security
finding about Tama.

The available future paths are to reapply after Tama gains broader public
recognition or use a regular paid SignPath subscription. On 2026-08-12, the
project owner decided not to purchase paid code signing while Tama is free and
noncommercial. Reconsider paid signing only if the project's circumstances
change; otherwise, reapplication after broader adoption remains available. Do
not configure SignPath or change the release workflow without explicit
approval. Tauri updater signatures and Windows Authenticode signing remain
separate mechanisms.
