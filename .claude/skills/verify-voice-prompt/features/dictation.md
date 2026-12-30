# Dictation

Speech in, translated text on the clipboard.

**Get there:** three ways in, all toggles: the round button, Space with nothing focused, and the
global shortcut (`CommandOrControl+Shift+Space` by default), which works with the window hidden.

**Drive:** the button has no accessible name, so it is found through the status text under it.
Journeys: `dictate-with-button`, `dictate-with-shortcut-and-space`, `dictation-failures-recover`,
`no-key-blocks-recording`.

**Proof:** the result card shows both texts, `copy_text` was called with the translation (once, or twice with auto-paste on), and
the request carried the recorded audio and the chosen language.

**Watch for**
- `copy_text` runs before the done sound, so pasting works as soon as it plays.
- English input with the default template skips the second request.
- After any failure the next recording must work and the old error must be gone.
- Auto-paste failing is only logged. The text is still on the clipboard.
