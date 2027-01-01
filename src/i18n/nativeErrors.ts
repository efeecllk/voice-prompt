import { t, type MessageKey } from '.';

const KNOWN: [RegExp, MessageKey][] = [
  [/^No (audio recorded|sound was captured)/, 'error.noSound'],
  [/^Speech recognition did not finish\.?$/, 'error.notFinished'],
  [/^The service did not answer in time\.$/, 'error.noAnswer'],
  [/^Already (dictating|recording)/, 'error.busy'],
  [/^The speech engine stopped unexpectedly\.?$/, 'error.engineStopped'],
  [/^The download stopped unexpectedly/, 'error.downloadStopped'],
  [/^The translation download has not finished/, 'error.downloadSlow'],
  [/^Failed to parse generated/, 'error.badAnswer'],
];

export function explain(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const known = KNOWN.find(([pattern]) => pattern.test(message));
  return known ? t(known[1]) : message;
}
