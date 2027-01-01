# Settings

**Get there:** the gear in the main view header, "Settings…" in the tray menu, or the gear on the
overlay after a dictation.

**Drive:** the language lists open from "Spoken language: …" in the main view and "App language" in
Settings. Type in the search field, then click the option.
The AI services are plain selects. Journeys: `settings-language-reaches-openai`, `cloud-services`,
`describe-a-template-on-device`, `leaving-a-description-stops-listening`,
`app-language-changes-everything`, `permission-names-the-new-setting`, `my-words-reach-the-engine`.

**Proof:** after a reload, the next transcription request uses the new language. The app
language also changes the tray menu, and Arabic, Hebrew, Persian, Pashto and Urdu mirror the window.

**Watch for**
- Everything applies at once. Only a key has a Save button, because it is checked first.
- "My words" under Speech engine are hints for the on-device engine (`phrases` of `start_dictation`), also
  when voice commands are off. They make a word likelier, not certain, and Apple's second recogniser (Bengali, Urdu,
  Tamil and others) ignores them. The cloud does not get them, so the list is hidden there.
- Keys live in the native store, never in `localStorage`.
- macOS 27.3 moved the typing permission to System & App Protection Override. Every place that asks for
  it names both; the journey sets `accessibility: false` to see them.
