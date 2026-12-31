# Voice commands

**Get there:** "Voice commands" in the main view, or "See all" under Typing in Settings.

**What it is:** phrases that become Claude Code commands. The phrases of the spoken language and the
English ones are active together. "Phrases in" picks another language for them; English there means
English only. Select a command to add a phrase, say one, or remove one.

**Drive:** journey `voice-phrases-follow-the-speaker`.

**Proof:** the text passed to `type_text` after a dictation, also after a reload.

**Watch for**
- Chinese, Japanese, Thai, Lao, Khmer and Burmese have no spaces between words.
- A phrase belongs to one command. Adding one that is taken names its owner.
- "Say it" keeps what the recogniser heard, which is what it will hear next time.
- The phrases go to the on-device engine as hints (`phrases` of `start_dictation`).
