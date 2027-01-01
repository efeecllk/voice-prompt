# Voice Prompt

Speak your own language, and an English prompt appears at the cursor in whatever app you are using. Voice Prompt lives in the menu bar, runs speech recognition on your Mac without an API key, and turns spoken phrases into Claude Code commands.

<div align="center">
<a href="docs/demo.mp4"><img width="820" alt="Speaking Turkish while English is typed into Claude Code, a spoken phrase becoming a command, and a past result inserted into a message" src="docs/images/demo.gif" /></a>

<sub>A staged scene around the app's own interface, with made-up text. Click for the sharper <a href="docs/demo.mp4">video</a> (35 seconds, no sound).</sub>
</div>

![macOS](https://img.shields.io/badge/macOS-10.15+-blue?logo=apple)
![Windows](https://img.shields.io/badge/Windows-10+-0078D6?logo=windows)
![Linux](https://img.shields.io/badge/Linux-Ubuntu_22.04+-E95420?logo=linux&logoColor=white)
![Tauri](https://img.shields.io/badge/Tauri-2-orange?logo=tauri)
![License](https://img.shields.io/badge/license-MIT-green)

---

## Installation

### macOS (Recommended)

**We strongly recommend using Homebrew for macOS.** It handles installation, updates, and uninstallation automatically.

```bash
brew tap efeecllk/voice-prompt
brew install --cask voice-prompt
```

Works on both **Apple Silicon** (M1/M2/M3) and **Intel** Macs automatically.

**Why Homebrew?**
- Automatic architecture detection (Apple Silicon vs Intel)
- Easy updates with `brew upgrade`
- Clean uninstall with `brew uninstall`
- No manual DMG mounting needed

> **Note**: Signed and notarized DMGs are also available in [Releases](https://github.com/efeecllk/voice-prompt/releases).

### Windows

Download from [Releases](https://github.com/efeecllk/voice-prompt/releases):
- `Voice.Prompt_x.x.x_x64.msi` - Windows Installer (recommended)
- `Voice.Prompt_x.x.x_x64-setup.exe` - NSIS Installer

**Note**: You may see a SmartScreen warning on first run. Click "More info" → "Run anyway".

### Linux

Download from [Releases](https://github.com/efeecllk/voice-prompt/releases):

- **`.deb` package** (Ubuntu/Debian):
  ```bash
  sudo dpkg -i voice-prompt_*.deb
  ```
- **`.AppImage`** (any distro):
  ```bash
  chmod +x Voice_Prompt_*.AppImage && ./Voice_Prompt_*.AppImage
  ```

### Update

Voice Prompt checks for a new version on launch and offers **Update & restart**. Updates are
signed, and the app verifies the signature before installing.

Homebrew users can also run `brew upgrade --cask voice-prompt`.

---

## Features

### Dictate anywhere

1. Put the cursor where you want the text: a Claude Code prompt, a chat box, an editor.
2. Press `Cmd/Ctrl + Shift + Space` and talk.
3. Press it again to stop, or press `Esc` to throw the dictation away.

With the on-device engine the text is typed **while you speak** and corrected in place as the recogniser changes its mind. An overlay at the top of the screen, also over full-screen apps, shows what the app is doing and everything you have said. It is light in dark mode and dark in light mode, so it stands out. It grows with the text and scrolls once it is full:

<img width="380" alt="In dark mode the overlay is white" src="docs/images/overlay-dark-mode.png" />
<img width="380" alt="In light mode the overlay is dark" src="docs/images/overlay-light-mode.png" />

- **It never presses Enter while typing at the cursor**, so nothing is submitted until you do it.
- **It gets out of your way.** Type, click or switch to another app while it is typing and it stops, then copies the full text to the clipboard.
- The result is always copied as well.
- **`Esc` cancels while you speak.** Nothing is copied, saved or sent to an AI service. On a Mac the text it typed is erased, unless you typed, clicked or switched apps in between; on Windows and Linux it stays. Until you stop, `Esc` does not reach other apps.

Prefer it in one go? Turn on **Settings → Typing → Paste when I finish**. Nothing is typed while you speak; when you stop, the full text is copied and pasted wherever your cursor is at that moment.

**Translate to English** is the default: speak your own language and watch the English appear as you talk. It is typed sentence by sentence. Pick **Dictate** to type what you say as it is.

<div align="center">
<img width="380" alt="The popover while dictating: live text, waveform and the Translate / Dictate switch" src="docs/images/dictation.png" />
&nbsp;
<img width="380" alt="The list of voice commands" src="docs/images/voice-commands.png" />
</div>

### Three speech engines

The app picks the one that fits your computer and language, so there is nothing to choose. That is Apple's where it works, and TinyASR on Windows, Linux and older Macs. You can change it in Settings.

| | Apple | TinyASR | Cloud |
|---|---|---|---|
| Works on | macOS 26 or newer | macOS, Windows, Linux | macOS, Windows, Linux |
| Languages | What Apple offers, about 40 | About 70 | About 100 |
| API key | Not needed | Not needed | Your own key |
| Your voice | Stays on your Mac | Stays on your computer | Is sent to OpenAI or Groq |
| Text appears | While you speak | While you speak | After you stop |
| Translates to English | Yes | On macOS 26 or newer | Yes |
| Cost | Free | Free | See [API keys](#api-keys) |

The Apple engine uses the speech models built into macOS. [TinyASR](https://github.com/dkaraush/tinyasr) is an open-source engine by Telegram (Apache 2.0), with a model of 30 to 40 MB per language group. If the model for your language is missing, Voice Prompt offers to download it. Neither switches to the cloud on its own.

Translating on-device needs Apple's language pack. Voice Prompt offers the download during setup and in Settings; it is a few hundred megabytes and only needed once.

The engine keeps mishearing a name or a term? Add it under **Settings → Speech engine → My words**. Both on-device engines then listen for it, which makes it likelier, not certain. Apple's engine takes no such hints for a few languages, among them Bengali, Tamil and Urdu. The list stays on your computer and is not used in the cloud.

Everything is configured in the app: click the menu bar icon and then the gear, or right-click the icon and choose **Settings…**. If the icon is hidden, open Voice Prompt again from Spotlight.

### Voice commands for Claude Code

Start with one of these phrases and it becomes the command:

| Say | Get |
|---|---|
| "by the way, why is this called twice" | `/btw why is this called twice` |
| "计划模式 重新设计登录页面" | `/plan 重新设计登录页面` |
| "plan modu giriş sayfasını yeniden tasarla" | `/plan giriş sayfasını yeniden tasarla` |
| "muestra el uso" | `/usage` |
| "ultra think find the race condition" | `ultrathink find the race condition` |
| "kod incelemesi yap" / "code review" | `/code-review` |
| "bağlamı sıkıştır" / "compact the conversation" | `/compact` |

There are 20 commands, with phrases in 83 languages and variants. Those of the language you speak and the English ones work side by side. You can say "slash" and the command name too.

Open **Voice commands** in the app to make them yours:

- **Phrases in** sets their language apart from the one you speak: speak Turkish and give commands in English, for example.
- Select a command to add your own phrase, or to remove one you do not want.
- **Say it** records the phrase and keeps what the recogniser heard. That helps when it keeps mishearing you.

Phrases count only at the start of what you say. Commands that take no text need to be the only thing you say, so ordinary sentences are left alone.

### And also

- **History and favorites**: the last 20 results, plus every favorite
- **Insert at your cursor**: the button next to Copy goes back to the app you were in and pastes a past result there
- **Send to terminal** (macOS and Linux): have every result pasted into Ghostty, Warp, iTerm2, Terminal.app or a common Linux terminal, optionally followed by Enter
- **Prompt templates** (Settings → Advanced): have an AI model rewrite what you say. With the on-device engine only the text is sent, never the recording. Includes the Ralph loop template, and you can write your own or describe one out loud
- **My prompts** (Settings → Advanced): a library for results worth keeping
- **Light and dark**, launch at login, signed automatic updates

---

## Permissions (macOS)

| Permission | Why |
|---|---|
| Microphone | To hear you |
| Accessibility (macOS 27.3 or later: System & App Protection Override) | To type at the cursor and send to a terminal. While you dictate it also notices that you pressed a key or clicked, never which one, so it can stop typing |

Setup asks for both. You can change them later under System Settings → Privacy & Security.

**Linux** needs `xdotool` (X11) or `wtype` (Wayland) to type:

```bash
sudo apt install xdotool   # X11
sudo apt install wtype     # Wayland
```

Wayland does not tell apps which window is in front, so there the text goes to whatever has focus when it is ready.

---

## API keys

Only needed for the cloud engine and for prompt templates. Choose the services under **Settings → AI services**, follow **Get a key** and paste it. Voice Prompt checks a key before saving it.

| Service | Speech to text | Translation and templates | Get a key |
|---|---|---|---|
| OpenAI | `gpt-transcribe`, about $0.27 per hour | `gpt-6-luna` | [platform.openai.com](https://platform.openai.com/api-keys) |
| Groq | `whisper-large-v3-turbo`, about $0.04 per hour | `openai/gpt-oss-20b` | [console.groq.com](https://console.groq.com/keys) |
| Claude | Not available | `claude-haiku-5-5` | [platform.claude.com](https://platform.claude.com/keys/api-keys) |
| Gemini | Not available | `gemini-3.5-flash-lite` | [aistudio.google.com](https://aistudio.google.com/apikey) |

You can mix them, such as Groq for speech and Claude for text. Translating one dictation costs a small fraction of a cent. Prices are from December 2026, so check the service's own page. Groq bills at least 10 seconds per recording. Google may use what you send on Gemini's free tier to improve its products.

Keys are stored in the app's settings file on your computer, and each one is only sent to its own service.

---

## Supported languages

**Spoken:** about 100 languages, listed with regional variants under the language name in the app. The cloud engine takes all of them, though the service may do poorly in the smaller ones. The Apple engine offers the ones Apple has a speech model for, TinyASR its own. Translating to English on-device needs Apple's translation model as well, which some of them lack (Greek and Czech, for example). The app says so and offers the cloud or plain dictation.

**Interface:** 82 languages and variants, right-to-left ones included. It follows your system, or choose one under **Settings → App language**.

The interface texts and command phrases were written by AI and no native speaker has reviewed them yet. Corrections are welcome: each language is one file in [`src/i18n/ui`](src/i18n/ui) and one in [`src/i18n/voice`](src/i18n/voice).

---

## Build from source

- [Node.js](https://nodejs.org/) 24+ and [pnpm](https://pnpm.io/) 9+
- [Rust](https://rustup.rs/) stable
- **macOS**: Xcode 26 or newer, for the speech engine
- **Windows**: Visual Studio Build Tools with the C++ workload
- **Linux**: `build-essential`, `libwebkit2gtk-4.1-dev`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libasound2-dev`

```bash
git clone https://github.com/efeecllk/voice-prompt.git
cd voice-prompt
pnpm install
pnpm tauri dev      # run in development
pnpm test           # frontend tests
pnpm tauri build    # production build
```

| Layer | Technology |
|-------|------------|
| App | Tauri 2, Rust |
| Interface | React 18, TypeScript, Tailwind CSS, Zustand |
| On-device speech | Swift sidecar using Apple's SpeechAnalyzer and Translation |
| Cloud speech and text | OpenAI, Groq, Claude, Gemini |

---

## Troubleshooting

**Nothing is typed (macOS).** Allow Voice Prompt under System Settings → Privacy & Security → Accessibility. On macOS 27.3 or later, open System & App Protection Override there instead, click + and add Voice Prompt. The text is still copied, so you can paste it.

**Typing stopped halfway.** You typed, clicked or switched apps while it was typing. The full text is on the clipboard.

**There is no punctuation.** Apple's recogniser does not add any for some languages, Turkish included. Claude understands it fine without.

**The Apple engine is not available.** It needs macOS 26 or newer and a language Apple supports. Use TinyASR or the cloud engine otherwise.

**No sound is recorded.** Check the microphone permission: System Settings → Privacy & Security → Microphone on macOS, Settings → Privacy → Microphone on Windows. On Linux, check the default input device.

**Windows shows a SmartScreen warning.** Click "More info" → "Run anyway". The Windows app is not code-signed.

---

## Contributing

Pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Changes are listed in the [changelog](CHANGELOG.md).

## License

MIT, see [LICENSE](LICENSE).
