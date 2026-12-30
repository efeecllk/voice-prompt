# Onboarding

Shown on the first run only: no saved key and onboarding never finished.

**Get there:** start with an empty profile. Steps: key, microphone, accessibility, done.

**Drive:** the key field is found by its placeholder `sk-...`, everything else by button name.
Journey: `onboarding-first-run`.

**Proof:** after "Start using Voice Prompt" and a reload, the main view shows "Click to record".

**Watch for**
- The accessibility step skips itself when permission is already granted, and always outside macOS.
  The journey sets `accessibility: false` to see it.
- A rejected key and an unreachable network show different messages.
- The journey fakes the macOS microphone prompt.
