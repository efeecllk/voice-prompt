// Graphemes, because that is what one press of Backspace deletes
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const split = (text: string) => Array.from(graphemes.segment(text), (s) => s.segment);

// What to press to turn the text already typed into the next version of it
export function diffText(typed: string, next: string): { backspaces: number; text: string } {
  const from = split(typed);
  const to = split(next);
  let same = 0;
  while (same < from.length && same < to.length && from[same] === to[same]) same++;
  return { backspaces: from.length - same, text: to.slice(same).join('') };
}

// A typed newline would submit the prompt in a terminal, and a tab would trigger completion
export function singleLine(text: string): string {
  return text.replace(/\s*[\r\n\t\u2028\u2029]\s*/g, ' ');
}
