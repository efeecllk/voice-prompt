---
name: verify-voice-prompt
description: Drive Voice Prompt the way a user does and capture proof. Use before claiming any change to src/ or src-tauri/ works, when reproducing a bug report or screenshot, and when verifying a pull request.
---

# Verify Voice Prompt

A passing build is not proof. Proof is the user's path, driven, with the state it ended in.

## Find the feature

Read [features/README.md](features/README.md) first. It turns "the star thing is broken" into a
screen, the controls on it and the journey that covers it.

## Drive

```
pnpm verify                       every journey
pnpm verify --list                names, with the feature file each one covers
pnpm verify dictate-with-button   one journey
VERIFY_BROWSER=chrome pnpm verify use the installed Chrome instead of downloading WebKit
```

First time with WebKit, the engine the app uses on macOS and Linux: `pnpm exec playwright install webkit`.

Each run picks a free port and a clean profile, so runs do not collide with each other, with
`pnpm tauri dev`, or with the installed app. It needs no API key and never calls an AI service.
Screenshots and every native call and request go to `.verify/<time>/`. Open the screenshots.

## What is real and what is not

| Part | In `pnpm verify` | In the `native-smoke` CI job |
|---|---|---|
| React, store, plugin packages | real | real |
| Rust commands, permissions, settings file | replaced in `app.mjs` | real, on Linux |
| AI services | replaced | not called |
| Microphone, typing into a terminal, tray, shortcut in the OS | not covered | not covered |

A command missing from `generate_handler!`, an unexpected host or an uncaught error fails the run.

For the last row, run `pnpm tauri dev` and try it by hand. If you cannot, say in the pull
request which path was not tried and why. Never report it as verified.

## Rules

- **Bug:** write the journey first and watch it fail for the reported reason. Then fix.
- **New behaviour:** add a file to `journeys/` and update the feature file in the same pull request.
- One convenient path is not enough. Cover each way in that the feature file lists, and the
  error, empty and after-reload states the change can affect.
- Do not weaken a journey to make it pass. If the app changed on purpose, say so in the commit.
- Do not test through store setters or by calling components. Click what the user clicks.
