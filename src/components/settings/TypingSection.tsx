import { useAppStore } from '../../stores/appStore';
import { VOICE_COMMANDS } from '../../lib/voiceCommands';
import { useAccessibility } from '../hooks';
import { Button, Row, Section, Toggle } from '../ui';

export default function TypingSection({ onCommandsClick }: { onCommandsClick: () => void }) {
  const { typeAtCursor, setTypeAtCursor, pasteWhenDone, setPasteWhenDone, voiceCommands, setVoiceCommands } = useAppStore();
  const accessibility = useAccessibility();

  return (
    <Section title="Typing">
      <Row title="Type at the cursor" hint="Puts your words into whichever app you're using">
        <Toggle label="Type at the cursor" checked={typeAtCursor} onChange={setTypeAtCursor} />
      </Row>
      {typeAtCursor && (
        <Row title="Paste when I finish" hint="Copies the full text, then pastes it wherever your cursor is. Off: types while you speak">
          <Toggle label="Paste when I finish" checked={pasteWhenDone} onChange={setPasteWhenDone} />
        </Row>
      )}
      <Row
        title="Accessibility permission"
        hint={accessibility.granted ? 'Voice Prompt can type for you' : 'macOS blocks typing until you allow this'}
      >
        {accessibility.granted ? (
          <span className="text-label font-medium text-good">Allowed</span>
        ) : (
          <Button variant="primary" onClick={accessibility.request}>Allow</Button>
        )}
      </Row>
      <Row
        title="Voice commands"
        hint={
          <>
            Say “{VOICE_COMMANDS[0].phrases[0]}” to type {VOICE_COMMANDS[0].command}.{' '}
            <button type="button" onClick={onCommandsClick} className="font-medium text-ink underline underline-offset-2">See all</button>
          </>
        }
      >
        <Toggle label="Voice commands" checked={voiceCommands} onChange={setVoiceCommands} />
      </Row>
    </Section>
  );
}
