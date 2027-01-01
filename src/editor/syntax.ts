export interface InlineToken {
  value: string;
  from: number;
  to: number;
}

const referencePattern = /(^|[^\p{L}\p{N}_])@([^\s.,!?;:()[\]{}<>](?:[^.,!?;:()[\]{}<>]*[^\s.,!?;:()[\]{}<>])?)/gu;
const hashtagPattern = /(^|[^\p{L}\p{N}_])#[\p{L}\p{N}_-]+/gu;

function scanLine(
  text: string,
  lineFrom: number,
  pattern: RegExp,
  captureGroup: number,
): InlineToken[] {
  const tokens: InlineToken[] = [];
  pattern.lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const value = match[captureGroup] ?? match[0].slice(match[1]?.length ?? 0);
    const prefixLength = match[0].length - value.length;
    const from = lineFrom + (match.index ?? 0) + prefixLength;
    tokens.push({ value, from, to: from + value.length });
  }

  return tokens;
}

export function scanReferences(text: string, lineFrom: number): InlineToken[] {
  return scanLine(text, lineFrom, referencePattern, 2);
}

export function scanHashtags(text: string, lineFrom: number): InlineToken[] {
  return scanLine(text, lineFrom, hashtagPattern, 0);
}
