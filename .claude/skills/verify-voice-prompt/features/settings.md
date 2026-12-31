# Settings

**Get there:** the gear in the main view header, "Settings…" in the tray menu, or the gear on the
overlay after a dictation.

**Drive:** the language lists open from "Spoken language: …" in the main view and "App language" in
Settings. Type in the search field, then click the option.
The AI services are plain selects. Journeys: `settings-language-reaches-openai`, `cloud-services`,
`describe-a-template-on-device`, `leaving-a-description-stops-listening`,
`app-language-changes-everything`, `permission-names-the-new-setting`.

**Proof:** after a reload, the next transcription request uses the new language. The app
language also changes the tray menu, and Arabic, Hebrew, Persian, Pashto and Urdu mirror the window.

**Watch for**
- Everything applies at once. Only a key has a Save button, because it is checked first.
- Keys live in the native store, never in `localStorage`.
- macOS 27.3 moved the typing permission to System & App Protection Override. Every place that asks for
  it names both; the journey sets `accessibility: false` to see them.
