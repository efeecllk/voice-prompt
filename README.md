# Voice Prompt

Talk, and your words appear at the cursor in whatever app you are using. Voice Prompt lives in the menu bar, runs speech recognition on your Mac without an API key, and turns spoken phrases into Claude Code commands.

<div align="center">
<img width="380" alt="The popover while dictating: live text, waveform and the Translate / Dictate switch" src="docs/images/dictation.png" />
&nbsp;
<img width="380" alt="The list of voice commands" src="docs/images/voice-commands.png" />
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
3. Press it again to stop.

With the on-device engine the text is typed **while you speak** and corrected in place as the recogniser changes its mind. An overlay at the top of the screen, also over full-screen apps, shows everything you have said. It grows with the text and scrolls once it is full:

<img width="440" alt="Overlay with a waveform and the words being spoken" src="docs/images/overlay.png" />

- **It never presses Enter while typing at the cursor**, so nothing is submitted until you do it.
- **It gets out of your way.** Type, click or switch to another app while it is typing and it stops, then copies the full text to the clipboard.
- The result is always copied as well.

Prefer it in one go? Turn on **Settings → Typing → Paste when I finish**. Nothing is typed while you speak; when you stop, the full text is copied and pasted wherever your cursor is at that moment.

**Translate to English** is the default: speak your own language and watch the English appear as you talk. It is typed sentence by sentence. Pick **Dictate** to type what you say as it is.

### Two speech engines

| | On-device | OpenAI |
|---|---|---|
| Works on | macOS 26 or newer | macOS, Windows, Linux |
| API key | Not needed | Your own key |
| Your voice | Stays on your Mac | Is sent to OpenAI |
| Text appears | While you speak | After you stop |
| Cost | Free | See [API costs](#api-costs) |

The on-device engine uses the speech models built into macOS. If the model for your language is missing, Voice Prompt offers to download it. It never switches to OpenAI on its own.

Translating on-device needs Apple's language pack. Voice Prompt offers the download during setup and in Settings; it is a few hundred megabytes and only needed once.

Everything is configured in the app: click the menu bar icon and then the gear, or right-click the icon and choose **Settings…**. If the icon is hidden, open Voice Prompt again from Spotlight.

### Voice commands for Claude Code

Start with one of these phrases and it becomes the command:

| Say | Get |
|---|---|
| "by the way, why is this called twice" | `/btw why is this called twice` |
| "plan modu giriş sayfasını yeniden tasarla" | `/plan giriş sayfasını yeniden tasarla` |
| "hedef koy bütün testler geçsin" | `/goal bütün testler geçsin` |
| "ultra think find the race condition" | `ultrathink find the race condition` |
| "kod incelemesi yap" / "code review" | `/code-review` |
| "bağlamı sıkıştır" / "compact the conversation" | `/compact` |

There are 20 commands with Turkish and English phrases. The full list is in the app under **Voice commands**, where you can also turn them off. You can say "slash" and the command name too.

Phrases count only at the start of what you say. Commands that take no text need to be the only thing you say, so ordinary sentences are left alone.

### And also

- **History and favorites**: the last 20 results, with copy and star
- **Send to terminal** (macOS and Linux): paste a result into Ghostty, Warp, iTerm2, Terminal.app and common Linux terminals, optionally on its own and followed by Enter
- **Prompt templates** (Settings → Advanced): have OpenAI rewrite what you say. Includes the Ralph loop template, and you can write your own or describe one out loud
- **My prompts** (Settings → Advanced): a library for results worth keeping
- **Light and dark**, launch at login, signed automatic updates

---

## Permissions (macOS)

| Permission | Why |
|---|---|
| Microphone | To hear you |
| Accessibility | To type at the cursor and send to a terminal. While you dictate it also notices that you pressed a key or clicked, never which one, so it can stop typing |

Setup asks for both. You can change them later under System Settings → Privacy & Security.

**Linux** needs `xdotool` (X11) or `wtype` (Wayland) to type:

```bash
sudo apt install xdotool   # X11
sudo apt install wtype     # Wayland
```

Wayland does not tell apps which window is in front, so there the text goes to whatever has focus when it is ready.

---

## OpenAI

Only needed for the OpenAI engine and for prompt templates.

1. Get a key from [platform.openai.com](https://platform.openai.com/api-keys)
2. Paste it under Settings → Advanced

The key is stored in the app's settings file on your computer and is only sent to OpenAI.

### API costs

| Service | Cost |
|---------|------|
| gpt-transcribe (speech to text) | ~$0.0045/minute |
| GPT-4.1-nano (translation and templates) | ~$0.0001/request |

---

## Supported languages

On-device availability depends on what Apple offers for your version of macOS. OpenAI supports all of these.

| Language | Code | Language | Code |
|----------|------|----------|------|
| Auto-detect (OpenAI only) | auto | Korean | ko |
| Turkish | tr | Chinese | zh |
| English | en | Arabic | ar |
| Spanish | es | Hindi | hi |
| French | fr | Dutch | nl |
| German | de | Polish | pl |
| Italian | it | Swedish | sv |
| Portuguese | pt | Danish | da |
| Russian | ru | Norwegian | no |
| Japanese | ja | Finnish | fi |
| Greek | el | | |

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
| Cloud speech and text | OpenAI gpt-transcribe, GPT-4.1-nano |

---

## Troubleshooting

**Nothing is typed (macOS).** Allow Voice Prompt under System Settings → Privacy & Security → Accessibility. The text is still copied, so you can paste it.

**Typing stopped halfway.** You typed, clicked or switched apps while it was typing. The full text is on the clipboard.

**There is no punctuation.** Apple's recogniser does not add any for some languages, Turkish included. Claude understands it fine without.

**On-device is not available.** It needs macOS 26 or newer and a language Apple supports. Use the OpenAI engine otherwise.

**No sound is recorded.** Check the microphone permission: System Settings → Privacy & Security → Microphone on macOS, Settings → Privacy → Microphone on Windows. On Linux, check the default input device.

**Windows shows a SmartScreen warning.** Click "More info" → "Run anyway". The Windows app is not code-signed.

---

## Contributing

Pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Changes are listed in the [changelog](CHANGELOG.md).

## License

MIT, see [LICENSE](LICENSE).
