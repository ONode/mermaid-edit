import { applyFlowEdgeStyle } from './edgeStyle';
import { unquoteMermaidString, MERMAID_QUOTED_CONTENT, splitFlowEndpoints } from './mermaidText';
import type { FlowEdge, FlowEdgeLineStyle, FlowEdgeStrokeWeight, FlowNode, FlowShape } from './types';

type ArrowToken = '-.->' | '==>' | '-->' | '<-->' | '<-.->';

type ArrowStyle = {
  token: ArrowToken;
  lineStyle: FlowEdgeLineStyle;
  strokeWeight: FlowEdgeStrokeWeight;
  bidirectional?: boolean;
};

const ARROW_STYLES: Record<ArrowToken, Omit<ArrowStyle, 'token'>> = {
  '<-.->': { lineStyle: 'dashed', strokeWeight: 'normal', bidirectional: true },
  '<-->': { lineStyle: 'solid', strokeWeight: 'normal', bidirectional: true },
  '-.->': { lineStyle: 'dashed', strokeWeight: 'normal' },
  '==>': { lineStyle: 'solid', strokeWeight: 'thick' },
  '-->': { lineStyle: 'solid', strokeWeight: 'normal' },
};

const EDGE_SPLIT = /^(.+?)\s*(<-\.->|<-->|-\.->|==>|-->)\s*(.+)$/;

/** Mermaid dashed link with a space-separated label: `A -. text .-> B`. */
const DASHED_SPACE_LABEL_EDGE = /^(.+?)\s*-\.\s+(.+?)\s+\.->\s*(.+)$/;

const ARROW_TOKEN_PATTERN = '(?:<-\\.->|<-->|-\\.->|==>|-->)';
const CHAIN_SPLIT = new RegExp(`\\s*(${ARROW_TOKEN_PATTERN})\\s*`);

function unquoteEdgeLabel(raw: string): string {
  const t = raw.trim();
  if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) {
    return unquoteMermaidString(t.slice(1, -1));
  }
  return t;
}

function edgeStyleData(lineStyle: FlowEdgeLineStyle, strokeWeight: FlowEdgeStrokeWeight) {
  const data: { lineStyle?: FlowEdgeLineStyle; strokeWeight?: FlowEdgeStrokeWeight } = {};
  if (lineStyle === 'dashed') {
    data.lineStyle = 'dashed';
  }
  if (strokeWeight === 'thick') {
    data.strokeWeight = 'thick';
  }
  return Object.keys(data).length > 0 ? data : undefined;
}

/** Inline node definition; patterns mirror standalone node lines. */
export function parseInlineNodeDef(s: string): { id: string; label: string; shape: FlowShape } | null {
  const t = s.trim();
  let m = new RegExp(`^(\\w+)\\[\\(\\s*"(${MERMAID_QUOTED_CONTENT})"\\s*\\)\\]\\s*$`).exec(t);
  if (m) {
    return { id: m[1], label: unquoteMermaidString(m[2]), shape: 'cylinder' };
  }
  m = /^(\w+)\[\(([^)\n]*)\)\]\s*$/.exec(t);
  if (m) {
    return { id: m[1], label: m[2], shape: 'cylinder' };
  }
  m = new RegExp(`^(\\w+)\\[\\[\\s*"(${MERMAID_QUOTED_CONTENT})"\\s*\\]\\]\\s*$`).exec(t);
  if (m) {
    return { id: m[1], label: unquoteMermaidString(m[2]), shape: 'subroutine' };
  }
  m = /^(\w+)\[\[([^\]]+)\]\]\s*$/.exec(t);
  if (m) {
    return { id: m[1], label: m[2], shape: 'subroutine' };
  }
  m = new RegExp(`^(\\w+)\\["(${MERMAID_QUOTED_CONTENT})"\\]\\s*$`).exec(t);
  if (m) {
    return { id: m[1], label: unquoteMermaidString(m[2]), shape: 'rect' };
  }
  m = /^(\w+)\[([^\]\n]+)\]\s*$/.exec(t);
  if (m) {
    return { id: m[1], label: m[2], shape: 'rect' };
  }
  m = new RegExp(`^(\\w+)\\(\\[\\s*"(${MERMAID_QUOTED_CONTENT})"\\s*\\]\\)\\s*$`).exec(t);
  if (m) {
    return { id: m[1], label: unquoteMermaidString(m[2]), shape: 'stadium' };
  }
  m = /^(\w+)\(\[([^\]\n]+)\]\)\s*$/.exec(t);
  if (m) {
    return { id: m[1], label: m[2], shape: 'stadium' };
  }
  m = new RegExp(`^(\\w+)\\(\\(\\s*"(${MERMAID_QUOTED_CONTENT})"\\s*\\)\\)\\s*$`).exec(t);
  if (m) {
    return { id: m[1], label: unquoteMermaidString(m[2]), shape: 'circle' };
  }
  m = /^(\w+)\(\(([^)\n]*)\)\)\s*$/.exec(t);
  if (m) {
    return { id: m[1], label: m[2], shape: 'circle' };
  }
  m = new RegExp(`^(\\w+)\\{"(${MERMAID_QUOTED_CONTENT})"\\}\\s*$`).exec(t);
  if (m) {
    return { id: m[1], label: unquoteMermaidString(m[2]), shape: 'diamond' };
  }
  m = /^(\w+)\{([^}\n]*)\}\s*$/.exec(t);
  if (m) {
    return { id: m[1], label: m[2], shape: 'diamond' };
  }
  return null;
}

function splitEndpoints(part: string): string[] {
  return splitFlowEndpoints(part);
}

function parseEdgeRemainder(rest: string): { label?: string; targetsPart: string } | null {
  const trimmed = rest.trim();
  const labeled = /^\|([^|]*)\|\s*(.+)$/.exec(trimmed);
  if (labeled) {
    return {
      label: unquoteEdgeLabel(labeled[1]),
      targetsPart: labeled[2].trim(),
    };
  }
  return { targetsPart: trimmed };
}

function splitEdgeArrow(trimmed: string): { left: string; arrow: ArrowStyle; right: string } | null {
  const m = EDGE_SPLIT.exec(trimmed);
  if (!m) {
    return null;
  }
  const token = m[2] as ArrowToken;
  const style = ARROW_STYLES[token];
  return {
    left: m[1].trim(),
    arrow: { token, ...style },
    right: m[3].trim(),
  };
}

function hasDashedSpaceLabelArrow(line: string): boolean {
  return /\s-\.\s+.+?\s+\.->\s/.test(line);
}

/** Split `A --> B --> C` into consecutive single-arrow segments (Mermaid vertex chaining). */
function splitEdgeChain(trimmed: string): { left: string; arrow: ArrowStyle; right: string }[] | null {
  if (hasDashedSpaceLabelArrow(trimmed)) {
    return null;
  }
  const parts = trimmed.split(CHAIN_SPLIT);
  if (parts.length < 5) {
    return null;
  }
  const segments: { left: string; arrow: ArrowStyle; right: string }[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const token = parts[i] as ArrowToken;
    const style = ARROW_STYLES[token];
    if (!style) {
      return null;
    }
    const left = parts[i - 1]?.trim() ?? '';
    const right = parts[i + 1]?.trim() ?? '';
    if (!left || !right || left.includes('|') || right.includes('|')) {
      return null;
    }
    segments.push({ left, arrow: { token, ...style }, right });
  }
  return segments.length > 1 ? segments : null;
}

function splitDashedSpaceLabelEdge(
  trimmed: string
): { left: string; arrow: ArrowStyle; right: string; label: string } | null {
  const m = DASHED_SPACE_LABEL_EDGE.exec(trimmed);
  if (!m) {
    return null;
  }
  return {
    left: m[1].trim(),
    arrow: { token: '-.->', ...ARROW_STYLES['-.->'] },
    right: m[3].trim(),
    label: unquoteEdgeLabel(m[2].trim()),
  };
}

export type UpsertNodeFn = (
  nodes: Map<string, FlowNode>,
  id: string,
  label: string,
  shape: FlowShape,
  parentId?: string
) => void;

export type EnsureStubNodeFn = (
  nodes: Map<string, FlowNode>,
  id: string,
  parentId?: string
) => void;

function resolveEndpoint(
  token: string,
  nodes: Map<string, FlowNode>,
  upsertNode: UpsertNodeFn,
  ensureStubNode: EnsureStubNodeFn,
  parentId?: string
): string | null {
  const inline = parseInlineNodeDef(token);
  if (inline) {
    upsertNode(nodes, inline.id, inline.label, inline.shape, parentId);
    return inline.id;
  }
  if (/^\w+$/.test(token)) {
    ensureStubNode(nodes, token, parentId);
    return token;
  }
  return null;
}

function pushResolvedEdge(
  sourceIds: string[],
  targetIds: string[],
  arrow: ArrowStyle,
  label: string | undefined,
  edges: FlowEdge[]
): void {
  const styleData = {
    ...edgeStyleData(arrow.lineStyle, arrow.strokeWeight),
    ...(arrow.bidirectional ? { arrowStart: true, arrowEnd: true } : {}),
  };

  for (const source of sourceIds) {
    for (const target of targetIds) {
      const id = `e-${source}-${target}-${edges.length}`;
      edges.push(
        applyFlowEdgeStyle({
          id,
          source,
          target,
          ...(label !== undefined ? { label } : {}),
          data: Object.keys(styleData).length > 0 ? styleData : undefined,
        })
      );
    }
  }
}

function pushSingleEdgeSplit(
  split: { left: string; arrow: ArrowStyle; right: string },
  fixedLabel: string | undefined,
  nodes: Map<string, FlowNode>,
  edges: FlowEdge[],
  upsertNode: UpsertNodeFn,
  ensureStubNode: EnsureStubNodeFn,
  parentId?: string
): boolean {
  const remainder = parseEdgeRemainder(split.right);
  if (!remainder || !remainder.targetsPart) {
    return false;
  }

  const label = fixedLabel ?? remainder.label;

  const sourceTokens = splitEndpoints(split.left);
  const targetTokens = splitEndpoints(remainder.targetsPart);
  if (sourceTokens.length === 0 || targetTokens.length === 0) {
    return false;
  }

  const sourceIds: string[] = [];
  for (const token of sourceTokens) {
    const id = resolveEndpoint(token, nodes, upsertNode, ensureStubNode, parentId);
    if (!id) {
      return false;
    }
    sourceIds.push(id);
  }

  const targetIds: string[] = [];
  for (const token of targetTokens) {
    const id = resolveEndpoint(token, nodes, upsertNode, ensureStubNode, parentId);
    if (!id) {
      return false;
    }
    targetIds.push(id);
  }

  pushResolvedEdge(sourceIds, targetIds, split.arrow, label, edges);
  return true;
}

/**
 * Parse one edge line: supports `A & B --> C & D`, inline nodes on either side, labelled and thick/dashed arrows,
 * vertex chaining (`A --> B --> C`), and dashed links with space labels (`A -. text .-> B`).
 */
export function parseAndPushEdgeLine(
  trimmed: string,
  nodes: Map<string, FlowNode>,
  edges: FlowEdge[],
  upsertNode: UpsertNodeFn,
  ensureStubNode: EnsureStubNodeFn,
  parentId?: string
): boolean {
  const dashedSpace = splitDashedSpaceLabelEdge(trimmed);
  if (dashedSpace) {
    return pushSingleEdgeSplit(dashedSpace, dashedSpace.label, nodes, edges, upsertNode, ensureStubNode, parentId);
  }

  const chain = splitEdgeChain(trimmed);
  if (chain) {
    for (const segment of chain) {
      if (!pushSingleEdgeSplit(segment, undefined, nodes, edges, upsertNode, ensureStubNode, parentId)) {
        return false;
      }
    }
    return true;
  }

  const split = splitEdgeArrow(trimmed);
  if (!split) {
    return false;
  }

  return pushSingleEdgeSplit(split, undefined, nodes, edges, upsertNode, ensureStubNode, parentId);
}
