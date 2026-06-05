const BR_TAG = /<br\s*\/?>/gi;

/** Body of a Mermaid double-quoted string (supports embedded newlines). */
export const MERMAID_QUOTED_CONTENT = '(?:\\\\.|[^"\\\\]|[\\n\\r])*';

/** Decode common Mermaid quoted-string escapes. */
export function unquoteMermaidString(s: string): string {
  return s
    .replace(/\\\\/g, '\u0000')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\u0000/g, '\\');
}

/** True when quotes/brackets on a flowchart line are balanced (statement is complete). */
export function isCompleteFlowchartLine(line: string): boolean {
  let inQuote = false;
  let escape = false;
  const stack: string[] = [];
  const pairs: Record<string, string> = { '[': ']', '(': ')', '{': '}' };

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inQuote = !inQuote;
      continue;
    }
    if (inQuote) {
      continue;
    }
    if (ch === '[' || ch === '(' || ch === '{') {
      stack.push(ch);
    } else if (ch === ']' || ch === ')' || ch === '}') {
      const open = stack.pop();
      if (!open || pairs[open] !== ch) {
        return false;
      }
    }
  }
  return !inQuote && stack.length === 0;
}

/** Line continues a prior statement with only an arrow (e.g. `A[…]` then `  --> B`). */
const EDGE_CONTINUATION = /^\s*(?:<-\.->|<-->|-\.->|==>|-->)\s+/;

export function isEdgeContinuationLine(line: string): boolean {
  return EDGE_CONTINUATION.test(line);
}

/**
 * Split `A & B` endpoint lists; `&` inside `[]`, `()`, `{}`, or quotes is literal (Mermaid-compatible).
 */
export function splitFlowEndpoints(part: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inQuote = false;
  let escape = false;
  const stack: string[] = [];

  for (let i = 0; i < part.length; i++) {
    const ch = part[i]!;
    if (escape) {
      escape = false;
      current += ch;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      current += ch;
      continue;
    }
    if (ch === '"') {
      inQuote = !inQuote;
      current += ch;
      continue;
    }
    if (!inQuote) {
      if (ch === '[' || ch === '(' || ch === '{') {
        stack.push(ch);
        current += ch;
        continue;
      }
      if (ch === ']' || ch === ')' || ch === '}') {
        stack.pop();
        current += ch;
        continue;
      }
      if (ch === '&' && stack.length === 0) {
        const t = current.trim();
        if (t) {
          tokens.push(t);
        }
        current = '';
        continue;
      }
    }
    current += ch;
  }
  const t = current.trim();
  if (t) {
    tokens.push(t);
  }
  return tokens;
}

/** Join physical lines that belong to one Mermaid statement (e.g. multi-line quoted labels). */
export function joinMultilineFlowchartLines(text: string): string[] {
  const rawLines = text.split(/\r?\n/);
  const joined: string[] = [];
  let buffer = '';

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!buffer && !trimmed) {
      continue;
    }
    buffer = buffer ? `${buffer}\n${rawLine}` : rawLine;
    if (isCompleteFlowchartLine(buffer)) {
      if (joined.length > 0 && isEdgeContinuationLine(buffer)) {
        joined[joined.length - 1] = `${joined[joined.length - 1]}\n${buffer}`;
      } else {
        joined.push(buffer);
      }
      buffer = '';
    }
  }
  if (buffer.trim()) {
    if (joined.length > 0 && isEdgeContinuationLine(buffer)) {
      joined[joined.length - 1] = `${joined[joined.length - 1]}\n${buffer}`;
    } else {
      joined.push(buffer);
    }
  }
  return joined;
}

/** Turn Mermaid/HTML line breaks into `\n` for canvas display. */
export function normalizeLabelLineBreaks(label: string): string {
  return label
    .replace(BR_TAG, '\n')
    .replace(/<\/?i>/gi, '')
    .replace(/\\n/g, '\n');
}
