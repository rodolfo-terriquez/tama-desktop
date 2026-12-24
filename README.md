# Tama Desktop

![Tama Desktop screenshot](./tama-screen-01.png)

Tama Desktop is a Japanese speaking and listening practice app for people who want more than flashcards, but still need structure.

It helps you practice real conversations, repeat useful lines out loud, review vocabulary, get feedback on your mistakes, and keep your study history in one place.

## Optional Managed Beta

Prefer not to configure API keys or a local model? [Join the proposed $8/month managed beta](https://madebyrodolfo.com/tama/?utm_source=github&utm_medium=readme&utm_campaign=managed-beta). Tama's free local and bring-your-own-key options remain available, and joining the beta list is a reservation signal—not a charge.

## Start Here

If you just want to use the app, this is the section to read.

### What Tama Is Good For

Tama is built for practical Japanese practice. You can use it to:

- practice everyday situations like restaurants, convenience stores, hotels, train stations, phone calls, and self-introductions
- speak out loud instead of only reading or typing
- get a simple daily plan when you are not sure what to study next
- save useful vocabulary from your sessions and review it later
- ask for explanations, drills, and quizzes without leaving the app
- keep long-term practice going with ongoing persona chats

### What You Can Do In The App

#### 1. Practice Real-World Scenarios

Choose a guided situation and talk through it by voice or text.

Examples:

- ordering at a restaurant
- asking for directions
- checking into a hotel
- talking about hobbies
- handling a phone call
- free practice on any topic

Each scenario gives you a setting, a role for the AI, and a few goals so you know what to aim for.

#### 2. Use Voice Or Text

You can practice by:

- speaking naturally with microphone input
- typing in Japanese if you want a quieter or slower session

If you use voice mode, Tama can transcribe what you say and read responses out loud when a voice engine is set up.

#### 3. Do Shadowing Practice

Shadow mode gives you a fixed dialogue to repeat line by line.

This is useful when you want to:

- copy natural pronunciation and rhythm
- practice set phrases before a trip or conversation
- build confidence before open-ended speaking

The app can show:

- hiragana readings for the lines
- optional translations
- your result for each attempt, so you can see whether you were close or need more work

#### 4. Keep Ongoing Persona Chats

You can create persistent chat partners instead of starting from zero every time.

For example, you can make:

- a friendly university student
- a coworker
- a travel buddy
- your own custom character

These chats keep their conversation history and can be resumed later, so they feel more like an ongoing relationship than a one-off roleplay.

#### 5. Get Feedback After A Session

After a scenario conversation, Tama can generate a feedback screen with:

- grammar fixes
- vocabulary worth learning
- fluency notes
- a simple performance rating
- a suggestion for what to work on next

You can save suggested vocabulary directly into your flashcards.

#### 6. Review Flashcards

Tama includes built-in spaced repetition review.

You can:

- review due vocabulary
- see whether cards are new, learning, or mature
- edit or delete cards
- export your deck to Anki

This is helpful if you want your speaking practice and your vocab review to stay connected.

#### 7. Take Saved Quizzes

Tama can save quizzes that were created through Sensei.

Quizzes support:

- multiple choice
- fill-in-the-blank
- dropdown-style answers
- saved scores for later review
- hiragana readings for Japanese text when needed

#### 8. Use Sensei As Your In-App Study Helper

Sensei is the built-in assistant you can open from anywhere in the app.

You can ask it to:

- explain a grammar point
- make a short drill for today
- create a quiz
- help you understand your current screen
- create a custom scenario
- create a new persona chat
- add a flashcard for a word you want to remember
- mark tasks in your daily plan as done

Sensei also uses your app context, so it can respond based on what you are currently studying instead of acting like a generic chatbot.

#### 9. Follow A Daily Plan

The home screen can generate a short study plan for the day using things like:

- flashcards that are due
- your recent performance
- recommended scenarios
- recent trouble spots

This is especially useful on days when you want to study but do not want to decide what to do first.

#### 10. Track Your Progress

Tama keeps your study history and progress in the app.

You can review:

- completed scenario sessions
- persona chat activity
- flashcard review sessions
- quiz attempts
- monthly activity
- new flashcards added over time

### A Typical Study Session

One simple way to use Tama:

1. Open the home screen and follow today’s plan.
2. Do one scenario or one shadowing session.
3. Read the feedback and save useful vocabulary.
4. Review your due flashcards.
5. Ask Sensei for a short drill or quiz on anything that still feels weak.

### Language And Voice Support

Current app capabilities include:

- app interface in English or Spanish
- Japanese conversation practice
- message translation buttons when you need help
- voice input with local Whisper or OpenAI Whisper API
- Japanese text-to-speech with built-in Chibi, VOICEVOX, Style-Bert-VITS2 or local Irodori

### What You Need Before First Launch

For the main conversation features, configure one of these AI providers:

- Anthropic API key, or
- OpenRouter API key, or
- a local OpenAI-compatible server such as Ollama, LM Studio, or llama.cpp

Optional:

- OpenAI API key if you want to use OpenAI Whisper for speech transcription

The default local-model configuration expects Ollama at `http://127.0.0.1:11434/v1` with the `llama3.2` model. See [Use A Local AI Model](#use-a-local-ai-model) for setup instructions and other supported servers.

## Download And Install

Download the latest build from [Releases](https://github.com/rodolfo-terriquez/tama-desktop/releases).

Choose the file for your system:

- macOS (Apple Silicon): [Tama_aarch64.app.tar.gz](https://github.com/rodolfo-terriquez/tama-desktop/releases/latest/download/Tama_aarch64.app.tar.gz)
- Windows (x64): `*_x64-setup.exe` or `*_x64_en-US.msi`
- Linux (x64): `*_amd64.AppImage`, `*_amd64.deb`, or `*.x86_64.rpm`

### macOS

Already have Tama? Accept the update prompt in the app and restart when installation finishes.

For a first installation on Apple Silicon, use the app archive above. The app inside is signed and notarized. macOS may block the separate disk image because the disk image itself has no notarization ticket.

1. Double-click `Tama_aarch64.app.tar.gz` in Finder to extract `Tama.app`.
2. Move `Tama.app` to Applications and open it there.
3. If macOS blocks the app, stop and [report the exact warning](https://github.com/rodolfo-terriquez/tama-desktop/issues).

### Windows

**Code signing status:** Current Windows installers are not Authenticode-signed.
The project's free SignPath Foundation application was not approved at its
current level of public adoption. See the full
[Code Signing Policy](./CODE_SIGNING_POLICY.md).

1. Run the installer.
2. Windows may show an unknown-publisher warning because the installer is
   unsigned. If Defender reports a malware detection, do not bypass it; stop
   and report the exact detection on the repository's Issues page.
3. Open Tama Desktop from the Start Menu.

### Linux

Use the package format that matches your distro.

AppImage:

```bash
chmod +x Tama_*_amd64.AppImage
./Tama_*_amd64.AppImage
```

Debian or Ubuntu:

```bash
sudo apt install ./Tama_*_amd64.deb
```

Fedora or RHEL:

```bash
sudo dnf install ./Tama-*.x86_64.rpm
```

## First-Time Setup

When you open Tama for the first time:

1. Choose your interface language.
2. Choose Anthropic, OpenRouter, or a local model server for conversation AI.
3. Japanese playback uses the built-in **Tama** voice. Change it in **Settings**.
4. For optional microphone input, download Local Whisper in **Settings** or configure an OpenAI key there for API transcription.

## Use A Local AI Model

Tama can connect to any server that implements the OpenAI-compatible `/v1/chat/completions` API. Every request includes the selected `model` and the conversation `messages`. This keeps conversation generation on your own computer when the server and model are local.

In Tama:

1. Open `Settings`.
2. Under `LLM Provider`, choose `Local`.
3. Enter the server endpoint. You can use either the base `/v1` URL or the full `/v1/chat/completions` URL.
4. Refresh the model list and select the model Tama should use. You can also enter an exact model identifier manually.
5. Leave the API key empty unless your server requires authentication.
6. Click `Save`, then start a conversation to confirm the connection.

### Ollama

Install [Ollama](https://ollama.com/download), then download the default model:

```bash
ollama pull llama3.2
```

Ollama normally starts its server automatically. If it is not running, start it with:

```bash
ollama serve
```

Use these Tama settings:

```text
Server endpoint: http://127.0.0.1:11434/v1
Model: llama3.2
API key: leave empty
```

Ollama documents its OpenAI-compatible endpoint and supported request fields in its [OpenAI compatibility guide](https://docs.ollama.com/api/openai-compatibility).

### LM Studio

1. Download and load a chat model in [LM Studio](https://lmstudio.ai/).
2. Open LM Studio's `Developer` tab and switch on `Start server`.
3. In Tama, refresh the model list and choose the loaded LM Studio model.

You can also start the server from LM Studio's CLI:

```bash
lms server start
```

Use these Tama settings:

```text
Server endpoint: http://127.0.0.1:1234/v1
Model: the loaded model identifier from LM Studio
API key: leave empty unless authentication is enabled
```

See LM Studio's [local server documentation](https://lmstudio.ai/docs/developer/core/server) for model loading, authentication, and local-network options.

### llama.cpp

Start `llama-server` with a chat-compatible GGUF model. The `--jinja` option enables template-based tool calling for models that support it:

```bash
llama-server -m /path/to/model.gguf --port 8080 --jinja
```

Use these Tama settings:

```text
Server endpoint: http://127.0.0.1:8080/v1
Model: the model identifier returned by http://127.0.0.1:8080/v1/models
API key: leave empty
```

More server options are available in the official [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md).

### Troubleshooting

- `Network request failed`: make sure the local server is running and that the endpoint and port are correct.
- `404 Not Found`: use the server's OpenAI-compatible `/v1` endpoint, not its native API endpoint.
- `Model not found`: use the exact identifier returned by the server's `/v1/models` endpoint.
- Slow or incomplete responses: try a smaller model or increase the server's context size.
- Missing Sensei actions: choose a model with tool-calling support. Tama retries ordinary conversation without tools when a local model rejects them, but tool-driven app actions still require a capable model.
- Connecting to another computer: use that computer's LAN address, configure the server to listen on the network, and enable authentication. Do not expose an unauthenticated local-model server directly to the internet.

Selecting a local LLM does not automatically make speech features local. Choose Local Whisper for speech recognition and a local TTS engine if you want the full voice pipeline to remain on-device.

## Data, Privacy, And Backups

Tama stores your study data locally on your device.

That includes things like:

- sessions
- quizzes
- flashcards
- persona chats
- custom scenarios
- study plans
- non-secret settings

You can export a backup of your account data and restore it later.

Important:

- API keys are currently stored in local storage, not in the OS keychain
- account backups do not include secret API keys

Tama does not include analytics or a developer-operated backend. Configured AI
providers, optional downloads, and update checks make the network requests
described in the full [Privacy Policy](./PRIVACY.md).

## Current User-Facing Capabilities

As of July 2026, the app includes:

- guided scenario conversations with voice or text
- shadow speaking practice with line-by-line scoring
- custom scenarios you can create yourself or generate with AI help
- persistent persona chats with saved history
- Sensei chat with quiz creation and in-app actions
- saved quizzes with answer review and hiragana readings
- vocabulary feedback after scenario sessions
- spaced repetition flashcards with Anki export
- daily study plans on the home screen
- study history and monthly activity tracking
- account backup and restore
- local conversation AI through OpenAI-compatible model servers
- optional in-app update checks for production builds

## Build From Source

This section is only for development.

### Tech Stack

| Layer | Choice |
| --- | --- |
| Desktop shell | Tauri v2 |
| Frontend | React 19 + TypeScript + Vite 7 |
| UI | Tailwind CSS 4 + shadcn/ui |
| Local storage | SQLite + localStorage |
| LLM providers | Anthropic API or OpenRouter |
| Speech recognition | Local Whisper or OpenAI Whisper API |
| TTS | Chibi, VOICEVOX, Style-Bert-VITS2 or Irodori |

### Prerequisites

- Node.js 22.18+
- npm
- Rust toolchain

Optional local components:

- `7z` for in-app VOICEVOX download and extraction
- Python 3 if you want to run Style-Bert-VITS2 locally
- SBV2 model files in `sbv2-models/` if using SBV2

### Quick Start

```bash
npm install
npm run tauri dev
```

### Built-in Japanese speech

The default is **Tama**. In **Settings**, select **Chibi**, choose **Tama**, **Mio** or **Yamato**, then try **Test Voice**.
All three work offline from the first launch on WebViews with WebAssembly SIMD.
No separate model, runtime or API key is needed for speech. Speech speed applies to practice and replay.

Tama bundles [chibi-runtime 0.4.0](https://github.com/simulacra-inc/chibi-runtime),
[Chibi-TTS INT4](https://huggingface.co/simulacra-inc/chibi-tts/tree/f1d97065f3bd87586e2af41aef24e9acc8569c95)
and [Chibi-Yomi INT4 and dictionary](https://huggingface.co/simulacra-inc/chibi-yomi/tree/d76d99c3c193db5bdd3086cb1723e80fb70749fd)
by simulacra-inc under [Apache 2.0](public/chibi/LICENSE). Mio and Yamato use the original weights.
The additional [Tama INT4 model](public/chibi/tama-int4.gguf) is a modified Chibi-TTS checkpoint
with a synthetic D3 voice added through 1,250 fine-tuning steps using Irodori v5 teacher audio.
See the [speech model notices](public/chibi/NOTICE). The offline test verifies all four asset hashes.

### Optional Local Voice Setup

#### VOICEVOX

VOICEVOX can be managed from the app settings.

Default endpoint:

```text
http://localhost:50021
```

#### Irodori v5 PDD4

Select **Install Irodori** in Settings.
Allow 2.2 GB of free space for a download of about 1.8 GB. Tama fetches
the [speech.cpp v0.19.0 runtime](https://github.com/nyosegawa/speech.cpp/releases/tag/v0.19.0)
from GitHub and the [Q8_0 model](https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF/tree/555e378bc9b97d75ea17888bfc2c03dcd256d479)
from Hugging Face only after you request installation. The installer
checks both sizes and SHA-256 digests, extracts a fixed list of files into
a new folder and runs a silent local voice test. Only a successful test
switches your engine. Cancel or retry without replacing your current setup.
Speech synthesis stays on your device.

Automatic setup uses Metal on Apple Silicon, Vulkan with CPU fallback on
Windows x64 and CPU on Linux x64 (AVX2, FMA, F16C and glibc 2.34+).
Installing Irodori switches playback to it after a successful test. You can switch engines in Settings.

**Manual setup** is also available. Use a trusted local
[speech.cpp release](https://github.com/nyosegawa/speech.cpp/releases) with
PDD4 and the 48 kHz decoder (v0.19.0 or later). Review the [upstream installation guide](https://github.com/nyosegawa/speech.cpp/blob/main/docs/install.md)
and verify the archive against that release's SHA256SUMS.

| Tama platform | Unpack this build into a dedicated folder |
| --- | --- |
| Apple Silicon macOS | macos-arm64-metal, with the executable named `speech` |
| Windows x64 | windows-x64-vulkan, keeping `speech.exe` and its DLLs together. CPU fallback is available. |
| Linux x64 | linux-x64-vulkan or linux-x64-cpu, with executable `speech` and its libraries. Check the release's CPU and glibc requirements. |

1. Download [Irodori-TTS-1.3B-PDD-4step-v5-Q8_0.gguf](https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF/tree/main) (about 1.76 GB) into a `models` subfolder next to the executable. Review the model card. An existing copy with this filename also works. Keep the program and libraries in place.
2. In Settings, expand **Manual setup, sources and terms** if shown. Use **Choose runtime folder** to select the folder containing the executable and `models`. This grants permission to execute that local program with your text. Use trusted files only. Alternatively put this layout in `engines/irodori` under Tama's app data directory. A selected folder takes priority and stays local to this device.
3. Choose **Test Voice**. Irodori uses a fixed bright Japanese caption, seed 42 and the w384-48k decoder. Speech speed follows the conversation setting. Each request starts a local process and sends text on stdin. The player waits for its WAV. Stop cancels the current render. On slower machines a render can exceed the 30-second speech timeout.

If setup fails, check the exact filename, executable permissions, architecture,
GPU driver and adjacent libraries. Pick the folder again. You can switch to
VOICEVOX or Style-Bert-VITS2 without losing the last selected voice.

#### Style-Bert-VITS2

Create a virtual environment and install dependencies:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install style-bert-vits2 fastapi uvicorn
```

Put model folders in `sbv2-models/`, then run:

```bash
python server/sbv2_api.py --port 5001 --models sbv2-models
```

### Available Scripts

```bash
npm run dev
npm run tauri dev
npm run build
npm run tauri build
npm run lint
npm run preview
```

### Project Structure

```text
src/                 React app
src-tauri/           Rust backend
server/sbv2_api.py   Optional SBV2 bridge
```

## Release Notes

For release and updater signing steps, see [RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md).

Windows releases follow the project's [Code Signing Policy](./CODE_SIGNING_POLICY.md).

## Third-party credits

### Irodori

Optional downloads come from the upstream publishers. Tama does not
bundle or mirror the runtime or weights. See the [speech.cpp MIT license](https://github.com/nyosegawa/speech.cpp/blob/v0.19.0/LICENSE)
(© 2026 Sakasegawa), the Irodori model's [MIT license](https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF/blob/555e378bc9b97d75ea17888bfc2c03dcd256d479/LICENSE-MIT)
(© 2026 Aratako) and the [Apache 2.0 terms](https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF/blob/555e378bc9b97d75ea17888bfc2c03dcd256d479/LICENSE-APACHE-2.0).
Respect consent and avoid impersonation or misleading others about synthetic speech.

### VOICEVOX

Tama supports local speech synthesis with
[VOICEVOX](https://voicevox.hiroshiba.jp/). The optional in-app installer
downloads the engine directly from official VOICEVOX GitHub releases; Tama
does not bundle or mirror the engine.

VOICEVOX voices have voice-specific terms in addition to the software terms.
Tama displays the selected voice's required attribution and, while the local
engine is running, its policy in **Settings → Third-party credits**. The
default voice attribution is:

```text
VOICEVOX:四国めたん
```

- [VOICEVOX software terms](https://voicevox.hiroshiba.jp/term/)
- [VOICEVOX characters and voice terms](https://voicevox.hiroshiba.jp/)
- [VOICEVOX engine source and license](https://github.com/VOICEVOX/voicevox_engine)

## License And Trademarks

Copyright © 2026 Rodolfo Alberto Lopez Terriquez and Tama contributors.

The source code is licensed under the GNU General Public License v3.0 only
(`GPL-3.0-only`). If you distribute the app or a modified version, you must
also make the corresponding source available under the same license. See
[LICENSE](./LICENSE).

The Tama name, wordmark, pixel logo, and official app icon are brand
identifiers and are not licensed for use as the identity of a modified or
unrelated product. Forks remain welcome under the GPL, but public modified
versions must use their own name and branding. See [Tama Trademark
Policy](./TRADEMARKS.md).
