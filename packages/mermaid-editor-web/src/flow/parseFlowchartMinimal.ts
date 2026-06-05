import { applyClassToNodes, parseClassAssignLine, parseClassDefLine, type ClassDefStyle } from './parseClass';
import { parseAndPushEdgeLine } from './parseEdgeLine';
import { parseSubgraphHeader, uniqueSubgraphId } from './parseSubgraphHeader';
import { unquoteMermaidString, MERMAID_QUOTED_CONTENT, joinMultilineFlowchartLines } from './mermaidText';
import { fitSubgraphBounds, placeChildNode, placeSubgraphNode } from './subgraphLayout';
import type { FlowchartDirection, FlowEdge, FlowNode, FlowShape } from './types';
import { isFlowSubgraphNode } from './types';

export type ParseResult =
  | { ok: true; nodes: FlowNode[]; edges: FlowEdge[]; direction: FlowchartDirection }
  | { ok: false; error: string };

/** First line: `flowchart` or legacy `graph` + direction (canvas layout is independent). */
const HEADER = /^\s*(?:flowchart|graph)\s+(TD|LR|RL|TB|BT)\s*$/i;

/** Full-line `%%` comments (not `%%{…}` directives). */
const COMMENT_LINE = /^\s*%%(?!\{)/;
const SUBGRAPH_OPEN = /^\s*subgraph\s+(.+)$/i;
const DIRECTION_LINE = /^\s*direction\s+(TD|BT|LR|RL|TB)\s*$/i;
const END_LINE = /^\s*end\s*$/i;
/** Cylinder: id[(label)] */
const NODE_CYLINDER = /^\s*(\w+)\[\(([^)\n]*)\)\]\s*$/;
const NODE_CYLINDER_QUOTED = new RegExp(`^\\s*(\\w+)\\[\\(\\s*"(${MERMAID_QUOTED_CONTENT})"\\s*\\)\\]\\s*$`);
/** Subroutine: id[[label]] */
const NODE_SUBROUTINE = /^\s*(\w+)\[\[([^\]]+)\]\]\s*$/;
const NODE_SUBROUTINE_QUOTED = new RegExp(`^\\s*(\\w+)\\[\\[\\s*"(${MERMAID_QUOTED_CONTENT})"\\s*\\]\\]\\s*$`);
/** Unquoted rect: id[label] */
const NODE_RECT = /^\s*(\w+)\[([^\]\n]+)\]\s*$/;
/** Quoted rect: id["label with \" "] */
const NODE_RECT_QUOTED = new RegExp(`^\\s*(\\w+)\\["(${MERMAID_QUOTED_CONTENT})"\\]\\s*$`);
/** Stadium: id([label]) */
const NODE_STADIUM = /^\s*(\w+)\(\[([^\]\n]+)\]\)\s*$/;
const NODE_STADIUM_QUOTED = new RegExp(`^\\s*(\\w+)\\(\\[\\s*"(${MERMAID_QUOTED_CONTENT})"\\s*\\]\\)\\s*$`);
/** Circle: id((label)) */
const NODE_CIRCLE = /^\s*(\w+)\(\(([^)\n]*)\)\)\s*$/;
const NODE_CIRCLE_QUOTED = new RegExp(`^\\s*(\\w+)\\(\\(\\s*"(${MERMAID_QUOTED_CONTENT})"\\s*\\)\\)\\s*$`);
/** Diamond: id{text} */
const NODE_DIA = /^\s*(\w+)\{([^}\n]*)\}\s*$/;
/** Quoted diamond */
const NODE_DIA_QUOTED = new RegExp(`^\\s*(\\w+)\\{"(${MERMAID_QUOTED_CONTENT})"\\}\\s*$`);
/** style id fill:…[,stroke:…][,stroke-width:…] */
const STYLE_LINE = /^\s*style\s+(\w+)\s+(.+)$/i;

function countChildren(nodes: Map<string, FlowNode>, parentId: string | undefined): number {
  return [...nodes.values()].filter((n) => n.parentId === parentId).length;
}

function currentParentId(stack: string[]): string | undefined {
  return stack.length > 0 ? stack[stack.length - 1] : undefined;
}

function upsertSubgraphNode(
  nodes: Map<string, FlowNode>,
  id: string,
  title: string,
  parentId?: string
): void {
  const existing = nodes.get(id);
  const siblingIndex = countChildren(nodes, parentId);
  nodes.set(id, {
    id,
    type: 'subgraph',
    position:
      existing?.position ??
      (parentId ? placeChildNode(siblingIndex) : placeSubgraphNode(nodes.size)),
    parentId,
    zIndex: -1,
    data: {
      title,
      ...(existing && isFlowSubgraphNode(existing) && existing.data.direction
        ? { direction: existing.data.direction }
        : {}),
    },
    style: existing?.style ?? { width: 280, height: 200 },
  });
}

function ensureStubNode(
  nodes: Map<string, FlowNode>,
  id: string,
  parentId?: string
): void {
  if (nodes.has(id)) {
    return;
  }
  upsertNode(nodes, id, id, 'rect', parentId);
}

function upsertNode(
  nodes: Map<string, FlowNode>,
  id: string,
  label: string,
  shape: FlowShape,
  parentId?: string
): void {
  const existing = nodes.get(id);
  const flowData: {
    label: string;
    shape: FlowShape;
    backgroundColor?: string;
    borderColor?: string;
  } = { label, shape };
  if (existing && existing.type === 'flow') {
    if (typeof existing.data.backgroundColor === 'string') {
      flowData.backgroundColor = existing.data.backgroundColor;
    }
    if (typeof existing.data.borderColor === 'string') {
      flowData.borderColor = existing.data.borderColor;
    }
  }
  const siblingIndex = countChildren(nodes, parentId);
  nodes.set(id, {
    id,
    type: 'flow',
    position:
      existing?.position ??
      (parentId ? placeChildNode(siblingIndex) : placeNode(id, nodes.size)),
    parentId,
    extent: parentId ? 'parent' : undefined,
    data: flowData,
  });
}

function parseStyleDeclarations(raw: string): { fill?: string; stroke?: string } {
  const out: { fill?: string; stroke?: string } = {};
  for (const part of raw.split(',')) {
    const piece = part.trim();
    const fill = /^fill:\s*(.+)$/i.exec(piece);
    if (fill) {
      out.fill = fill[1].trim();
      continue;
    }
    const stroke = /^stroke:\s*(.+)$/i.exec(piece);
    if (stroke && !/^stroke-width:/i.test(piece)) {
      out.stroke = stroke[1].trim();
    }
  }
  return out;
}

function applyNodeStyle(nodes: Map<string, FlowNode>, id: string, declarations: string): void {
  const node = nodes.get(id);
  if (!node || node.type !== 'flow') {
    return;
  }
  const parsed = parseStyleDeclarations(declarations);
  if (!parsed.fill && !parsed.stroke) {
    return;
  }
  nodes.set(id, {
    ...node,
    data: {
      ...node.data,
      ...(parsed.fill ? { backgroundColor: parsed.fill } : {}),
      ...(parsed.stroke ? { borderColor: parsed.stroke } : {}),
    },
  });
}

/**
 * Minimal parser: `flowchart` + direction (`TD`, `LR`, …), node lines `id[label]` / `id([...])` / `id((...))` / `id{"..."}` / `id{label}`,
 * edges, subgraph blocks, `style id fill:color`, and `classDef` / `class` fills. Skips `%%` comments.
 * Unknown lines are errors.
 */
export function parseFlowchartMinimal(text: string): ParseResult {
  const lines = joinMultilineFlowchartLines(text);
  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const unknown: string[] = [];
  let direction: FlowchartDirection = 'TD';
  let sawFlowchartHeader = false;
  const subgraphStack: string[] = [];
  const classDefs = new Map<string, ClassDefStyle>();
  const classAssignments: { nodeIds: string[]; className: string }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    if (COMMENT_LINE.test(trimmed)) {
      continue;
    }
    const classDef = parseClassDefLine(trimmed);
    if (classDef) {
      classDefs.set(classDef.name, classDef.style);
      continue;
    }

    const classAssign = parseClassAssignLine(trimmed);
    if (classAssign) {
      classAssignments.push(classAssign);
      continue;
    }

    if (END_LINE.test(trimmed)) {
      if (subgraphStack.length > 0) {
        subgraphStack.pop();
      }
      continue;
    }

    const subgraphOpen = SUBGRAPH_OPEN.exec(trimmed);
    if (subgraphOpen) {
      const parsed = parseSubgraphHeader(subgraphOpen[1]);
      const id = uniqueSubgraphId(parsed.id, new Set(nodes.keys()));
      upsertSubgraphNode(nodes, id, parsed.title, currentParentId(subgraphStack));
      subgraphStack.push(id);
      continue;
    }

    const directionInSubgraph = DIRECTION_LINE.exec(trimmed);
    if (directionInSubgraph && subgraphStack.length > 0) {
      const sgId = subgraphStack[subgraphStack.length - 1];
      const sg = nodes.get(sgId);
      if (sg && isFlowSubgraphNode(sg)) {
        nodes.set(sgId, {
          ...sg,
          data: {
            ...sg.data,
            direction: directionInSubgraph[1].toUpperCase() as FlowchartDirection,
          },
        });
      }
      continue;
    }

    const parentId = currentParentId(subgraphStack);

    const headerMatch = HEADER.exec(trimmed);
    if (headerMatch) {
      if (!sawFlowchartHeader) {
        direction = headerMatch[1].toUpperCase() as FlowchartDirection;
        sawFlowchartHeader = true;
      }
      continue;
    }

    let m = NODE_CYLINDER_QUOTED.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = unquoteMermaidString(m[2]);
      upsertNode(nodes, id, label, 'cylinder', parentId);
      continue;
    }

    m = NODE_CYLINDER.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = m[2];
      upsertNode(nodes, id, label, 'cylinder', parentId);
      continue;
    }

    m = NODE_SUBROUTINE_QUOTED.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = unquoteMermaidString(m[2]);
      upsertNode(nodes, id, label, 'subroutine', parentId);
      continue;
    }

    m = NODE_SUBROUTINE.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = m[2];
      upsertNode(nodes, id, label, 'subroutine', parentId);
      continue;
    }

    m = NODE_RECT_QUOTED.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = unquoteMermaidString(m[2]);
      upsertNode(nodes, id, label, 'rect', parentId);
      continue;
    }

    m = NODE_RECT.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = m[2];
      upsertNode(nodes, id, label, 'rect', parentId);
      continue;
    }

    m = NODE_STADIUM_QUOTED.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = unquoteMermaidString(m[2]);
      upsertNode(nodes, id, label, 'stadium', parentId);
      continue;
    }

    m = NODE_STADIUM.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = m[2];
      upsertNode(nodes, id, label, 'stadium', parentId);
      continue;
    }

    m = NODE_CIRCLE_QUOTED.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = unquoteMermaidString(m[2]);
      upsertNode(nodes, id, label, 'circle', parentId);
      continue;
    }

    m = NODE_CIRCLE.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = m[2];
      upsertNode(nodes, id, label, 'circle', parentId);
      continue;
    }

    m = NODE_DIA_QUOTED.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = unquoteMermaidString(m[2]);
      upsertNode(nodes, id, label, 'diamond', parentId);
      continue;
    }

    m = NODE_DIA.exec(trimmed);
    if (m) {
      const id = m[1];
      const label = m[2];
      upsertNode(nodes, id, label, 'diamond', parentId);
      continue;
    }

    if (parseAndPushEdgeLine(trimmed, nodes, edges, upsertNode, ensureStubNode, parentId)) {
      continue;
    }

    m = STYLE_LINE.exec(trimmed);
    if (m) {
      applyNodeStyle(nodes, m[1], m[2]);
      continue;
    }

    unknown.push(`Line ${i + 1}: ${trimmed}`);
  }

  if (unknown.length > 0) {
    return {
      ok: false,
      error: `Could not parse:\n${unknown.slice(0, 5).join('\n')}${unknown.length > 5 ? '\n…' : ''}`,
    };
  }

  for (const assignment of classAssignments) {
    applyClassToNodes(nodes, classDefs, assignment.nodeIds, assignment.className);
  }

  if (nodes.size === 0 && edges.length === 0) {
    return { ok: false, error: 'No nodes or edges found.' };
  }

  for (const e of edges) {
    if (!nodes.has(e.source) || !nodes.has(e.target)) {
      return {
        ok: false,
        error: `Edge references unknown node: ${e.source} --> ${e.target}`,
      };
    }
  }

  const laidOut = fitSubgraphBounds([...nodes.values()]);
  return { ok: true, nodes: laidOut, edges, direction };
}

function placeNode(id: string, index: number): { x: number; y: number } {
  const col = index % 3;
  const row = Math.floor(index / 3);
  const hash = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return { x: col * 220 + (hash % 40), y: row * 160 };
}
