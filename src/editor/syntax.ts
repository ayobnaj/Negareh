export interface InlineToken {
  value: string;
  from: number;
  to: number;
}

const referencePattern = /(^|[^\p{L}\p{N}_])@([^\s.,!?;:()[\]{}<>](?:[^.,!?;:()[\]{}<>]*[^\s.,!?;:()[\]{}<>])?)/gu;
const hashtagPattern = /(^|[^\p{L}\p{N}_])(#[\p{L}\p{N}_-]+)/gu;

function scanLine(
  text: string,
  lineFrom: number,
  pattern: RegExp,
  captureGroup: number,
): InlineToken[] {
  const tokens: InlineToken[] = [];
  pattern.lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const value = match[captureGroup];
    if (!value) continue;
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
  return scanLine(text, lineFrom, hashtagPattern, 2);
}

export interface StableDocumentLinkToken extends InlineToken {
  label: string;
  documentId: string;
}

const documentLinkPattern = /\\[([^\\]\\n]+)\\]\\(negareh:\\/\\/document\\/([a-zA-Z0-9-]+)\\)/gu;

export function scanDocumentLinks(text: string, lineFrom: number): StableDocumentLinkToken[] {
  const tokens: StableDocumentLinkToken[] = [];
  documentLinkPattern.lastIndex = 0;
  for (const match of text.matchAll(documentLinkPattern)) {
    const label = match[1];
    const documentId = match[2];
    if (!label || !documentId) continue;
    const from = lineFrom + (match.index ?? 0);
    tokens.push({ value: match[0], label, documentId, from, to: from + match[0].length });
  }
  return tokens;
}
