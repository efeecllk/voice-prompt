---
name: land-pr
description: Take a voice-prompt change from request to merged without a human reviewing the code. Use when asked to fix, build or change something here and open or land the pull request.
---

# Land a pull request

One agent writes, another verifies, a script decides. Green CI alone never lands anything.

1. **Isolate.** `git fetch origin`, then a worktree and branch from `origin/main`. One concern per
   pull request, so it can be reverted alone.
2. **Prove it is broken, then fix it.** Follow the `verify-voice-prompt` skill. For behaviour, the
   journey comes before the code.
3. **Check locally:** `pnpm lint && pnpm build && pnpm verify`, and `cargo test --lib` in
   `src-tauri/` for Rust.
4. **Commit and open.** Conventional Commits, one concern each, body says why. Fill in the pull
   request template with what was really run and what was not. Open it ready, not as a draft.
5. **Verify independently,** while CI runs. Start the `pr-verifier` agent with the number only. Do
   not tell it what you expect it to find.
6. **Wait for CI:** `gh pr checks <n> --watch`. Fix real failures. Rerun a flake once.
7. **Any new commit cancels the verdict.** Run the verifier again.
8. **Land,** from an up-to-date checkout of main: `node scripts/land-pr.mjs <n>`. It prints every reason it refuses. Fix the reason, never
   the script. A hook stops the usual ways around it (`gh pr merge`, a push to main), but not every
   spelling. Do not look for one it misses.
9. **After landing,** watch the runs on main. If they fail, open a revert first and investigate second.
   Nothing lands until main's required checks are green. If a job died without testing the code, for
   example because no runner was free, rerun it. If the code is broken, `land-pr.mjs` refuses the
   revert or fix too, whatever approval it has: get it green and verified, then ask the owner to
   merge it by hand.

## What needs the owner

- **Releases.** The release-please pull request is always merged by the owner, by hand.
- **Anything outside the product.** Source in `src/`, `src-tauri/src/` and `src-tauri/engine/`, the
  feature map, the README and a newly added journey are free. Everything else can change what a
  check does: dependencies, configs, workflows, app permissions, `AGENTS.md`, these skills, an
  existing journey, and any new entry in `eslint-suppressions.json`. Stop and ask. Only when the owner has said yes to this change, land
  it with `--owner-approved "<their words>"`, which records them on the pull request.

## What lands by itself

Dependabot opens one pull request a week with the minor and patch updates of both npm and cargo.
`land-dependencies.yml` runs hourly, brings it up to date with main, tests it and merges it when
every check and main are green. A check that GitHub cancelled for lack of a runner it starts again.
It refuses anything else: another author's commit, or a file that is
not a manifest or lockfile. Major versions and GitHub Actions updates wait for the owner.
`node scripts/land-deps.mjs` shows what it would do and changes nothing.

The job itself fails when GitHub refuses the update from main, which it may do after a workflow file
changed there. The owner then comments `@dependabot recreate` on it once.

If an update stays red, fix it on a branch of your own. A commit on Dependabot's branch stops it from landing.

## When the same mistake happens twice

Do not write it down as advice. Make it fail: a lint rule in `eslint.config.js`, a journey, or a
check in `gates.yml`.
