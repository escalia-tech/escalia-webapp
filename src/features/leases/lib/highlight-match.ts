export type HighlightPart = { text: string; match: boolean };

function normalized(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

/** Maps accent-insensitive matches back to the original text so screen readers and copied text stay unchanged. */
export function highlightMatches(text: string, query: string): HighlightPart[] {
  const needle = normalized(query.trim());
  if (!needle) return [{ text, match: false }];

  let folded = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let offset = 0;
  for (const character of text) {
    const part = normalized(character);
    folded += part;
    for (let index = 0; index < part.length; index += 1) {
      starts.push(offset);
      ends.push(offset + character.length);
    }
    offset += character.length;
  }

  const parts: HighlightPart[] = [];
  let cursor = 0;
  while (cursor < folded.length) {
    const index = folded.indexOf(needle, cursor);
    if (index < 0) break;
    const start = starts[index];
    const end = ends[index + needle.length - 1];
    if (start === undefined || end === undefined) break;
    const previousEnd = ends[cursor - 1] ?? 0;
    if (start > previousEnd) parts.push({ text: text.slice(previousEnd, start), match: false });
    parts.push({ text: text.slice(start, end), match: true });
    cursor = index + needle.length;
    starts[cursor - 1] = end;
    ends[cursor - 1] = end;
  }
  const consumed = ends[cursor - 1] ?? 0;
  if (consumed < text.length) parts.push({ text: text.slice(consumed), match: false });
  return parts.length === 0 ? [{ text, match: false }] : parts;
}
