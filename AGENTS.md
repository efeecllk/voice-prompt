# Voice Prompt: notes for agents

Tauri v2 tray app: React/TypeScript frontend in `src/`, Rust backend in `src-tauri/`.
Types what you say at the cursor, using an on-device speech engine (macOS 26+) or a
cloud API, and turns spoken phrases into Claude Code commands.

## Commands

- `pnpm install`, `pnpm build` (type-check + frontend build)
- `pnpm test` (frontend, Node 24+), `cargo test --lib` in `src-tauri/`
- `src-tauri/engine/test.sh` checks the speech engine end to end (macOS 26+, ffmpeg)
- `pnpm tauri dev` to run the app
- `pnpm tauri build --debug --no-bundle` compiles everything, as CI does
- `pnpm lint` enforces the rules below that a machine can check
- `pnpm verify` drives every user journey (`.claude/skills/verify-voice-prompt/SKILL.md`)

Use pnpm, never npm.

## Rules

- **Conventional Commits** (`feat:`, `fix:`, `docs:`, `ci:`, `refactor:`, `chore:`).
  release-please derives the next version and the changelog from them: `feat` bumps
  minor, `fix` bumps patch.
- **Never bump versions, edit CHANGELOG.md, or push tags by hand.** Merging the release
  PR that release-please opens is the only way to release, and it is a human decision:
  agents do not merge it.
- The version lives in `package.json` (`tauri.conf.json` reads it from there) and
  `src-tauri/Cargo.toml`; release-please updates both.
- Tauri Rust crates and their `@tauri-apps/*` npm packages must share major.minor
  (the tauri CLI refuses to build otherwise; CI builds through it). Upgrade them together.
- Verify before claiming something works: run the build and `pnpm verify`, and for what it
  cannot reach (microphone, tray, typing into a terminal) run the app.
- Changes land as `.claude/skills/land-pr/SKILL.md` describes: a second agent verifies, then
  `node scripts/land-pr.mjs <number>` merges. Nothing else merges to main,
  except `land-dependencies.yml`, which lands Dependabot's updates once every check is green.
- In `src/`, CI rejects new effects, new comments, network calls outside `src/lib/cloud.ts`,
  and imports that point up a layer. `eslint-suppressions.json` holds the violations from before
  the rules. It only shrinks: after removing some, run `pnpm lint --prune-suppressions`.

- On-device means on-device: that engine must never fall back to a network service.
- Text typed at the cursor must never contain a line break or be followed by Enter.
- On macOS the activation policy is set before `run()`. Windows created earlier than that
  never appear over another app's full-screen space.

## Where things are

- `src/lib/providers.ts`: the AI services, their models and key pages
- `src/lib/cloud.ts`: transcription and chat calls to those services
- `src/hooks/useDictation.ts`: runs a dictation; its logic is in `src/lib/dictationSession.ts`
- `src/lib/voiceCommands.ts`: the voice commands and how a phrase is matched
- `src/lib/languages.ts`: the languages people can speak
- `src/i18n/ui/<code>.json`, `src/i18n/voice/<code>.json`: interface texts and command phrases.
  `en.json` is the source: a new key goes into every language, and `packs.test.ts` checks it
- `src-tauri/engine/main.swift`: speech engine sidecar, compiled by `build.rs`
- `src-tauri/src/tinyasr_engine.rs`: the TinyASR engine, run as a second process of the app; its
  library is in `src-tauri/vendor/tinyasr`
- `src-tauri/src/dictation.rs`, `recorder.rs`, `typing.rs`: sidecar, microphone, typing
- `src-tauri/src/lib.rs`: tray, window placement, the `TERMINALS` table, and
  send-to-terminal (CGEvent on macOS, xdotool/wtype on Linux)
- `.github/workflows/release.yml`: release-please, then signed builds for all platforms
  and the Homebrew tap update
- `.claude/skills/verify-voice-prompt/features/`: what each feature is and how to reach it
