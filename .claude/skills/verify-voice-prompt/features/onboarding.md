# Onboarding

Shown on the first run only: no saved key and onboarding never finished.

**Get there:** start with an empty profile. Steps: language and engine, permissions, try it.

**Drive:** everything by button name. The app picks the engine; the list is closed behind the
"Speech engine" row. The key field shows for the Cloud engine, and when no on-device engine has
the language. Journeys: `onboarding-first-run`, `onboarding-choose-tinyasr`,
`onboarding-off-the-mac`, `onboarding-on-an-older-mac`, `onboarding-engine-follows-the-language`,
`a-saved-key-keeps-the-engine`,
`onboarding-names-the-new-setting`.

**Proof:** after "Start using it" and a reload, the main view shows "Start dictation".

**Watch for**
- The journey sets `accessibility: false` and an unsupported engine to see every control.
- A rejected key and an unreachable network show different messages.
- Apple's engine is offered on a Mac only, and recommended where it works. Everywhere else TinyASR is.
- During setup the engine follows the recommendation, also when the language changes, until the
  user picks one. Outside setup it never changes on its own, also for someone whose saved key
  made the app skip setup.
- No engine is named unless the list is opened. The main view says "On-device" for both.
- The journey fakes the macOS microphone prompt.
