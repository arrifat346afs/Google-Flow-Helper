export function parsePrompts(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n');

  const chunks = normalized.split(/\n[ \t]*\n/);

  return chunks
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
}
