# Onboarding

Shown on the first run only: no saved key and onboarding never finished.

**Get there:** start with an empty profile. Steps: language and engine, permissions, try it.

**Drive:** everything by button name. The key field shows for the Cloud engine, and when
Apple's is not available. Journeys: `onboarding-first-run`, `onboarding-choose-tinyasr`,
`onboarding-off-the-mac`, `onboarding-on-an-older-mac`,
`onboarding-names-the-new-setting`.

**Proof:** after "Start using it" and a reload, the main view shows "Start dictation".

**Watch for**
- The journey sets `accessibility: false` and an unsupported engine to see every control.
- A rejected key and an unreachable network show different messages.
- Apple's engine is offered on a Mac only, and recommended where it works. Everywhere else TinyASR is.
- The journey fakes the macOS microphone prompt.
