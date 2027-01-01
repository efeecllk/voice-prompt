# Dictation

Speech in, text at the cursor and on the clipboard.

**Get there:** three ways in, all toggles: the round button, Space with nothing focused, and the
global shortcut (`CommandOrControl+Shift+Space` by default), which works with the window hidden.
Esc cancels, from any app, while it records.

**Drive:** the button is "Start dictation" and "Stop dictation". `dictation` events stand in for
the on-device engine. Journeys: `dictate-on-device`, `dictate-with-button`,
`dictate-with-shortcut-and-space`, `dictation-failures-recover`, `no-key-blocks-recording`,
`template-on-device-sends-only-text`, `overlay-is-the-opposite-of-the-theme`,
`cloud-never-loses-the-words`, `lost-microphone-keeps-the-words`,
`a-cut-off-answer-is-not-delivered`, `failed-terminal-send-is-an-error`,
`live-words-are-not-saved`, `cancel-with-esc`, `a-cancelled-dictation-is-not-sent`,
`overlay-loads-only-what-it-shows`,
`engine-failure-says-the-words-were-copied`, `automatic-language-names-the-system-language`.

**Proof:** the "Latest result" card shows the text, `copy_text` was called with it once, and
`type_text` typed it when the window was not in front. In the cloud the request carried the
recorded audio and the chosen language. On-device made no request at all.

**Watch for**
- Nothing is typed when the dictation starts from our own window.
- `copy_text` runs before the done sound, so pasting works as soon as it plays.
- English input skips the translation request.
- Esc is registered only while recording, because no other app receives it then. A cancelled dictation
  leaves no trace in the clipboard, the history or an AI service. Typed text is erased on macOS only:
  elsewhere the app cannot tell whether the user typed in between.
- After any failure the next recording must work and the old error must be gone.
- Typed text never holds a line break.
- Live words are only shown. Settings and history are saved when something in them changes, not at
  every word.
- "Send automatically" says Done only after the terminal got the text. A failure is an error, and the
  text stays on the clipboard.
- An AI answer that hit its length limit is not delivered as if it were whole. The words as spoken
  are copied instead, with an error.
- A microphone that disappears ends an on-device dictation with an error, and the words so far are
  copied. In the cloud the screen keeps listening until you stop; the audio so far is transcribed.
- An engine that crashes or hangs also leaves the words so far on the clipboard, and the error says so.
- Without a chosen language, the on-device engines use the system language and cannot detect another one, so
  the picker and the messages name it. Only the cloud says "Detect automatically".
