import { parseFlowchartMinimal } from './parseFlowchartMinimal';
import {
  chartFlowDirection,
  persistedToFlowEdges,
  persistedToFlowNodes,
  type ChartRecord,
} from '../storage/chartLibrary';
import type { FlowchartDirection, FlowEdge, FlowNode } from './types';

export type ResolvedChartFlowState = {
  nodes: FlowNode[];
  edges: FlowEdge[];
  direction: FlowchartDirection;
  fromMermaidSource: boolean;
};

/** Prefer parsed `mermaidSource` for imported charts; otherwise use persisted nodes/edges. */
export function resolveChartFlowState(chart: ChartRecord): ResolvedChartFlowState {
  const source = chart.mermaidSource?.trim();
  if (source) {
    const parsed = parseFlowchartMinimal(source);
    if (parsed.ok) {
      return {
        nodes: parsed.nodes,
        edges: parsed.edges,
        direction: parsed.direction,
        fromMermaidSource: true,
      };
    }
    // Keep raw source for preview/export; don't show stale placeholder nodes on canvas.
    return {
      nodes: [],
      edges: [],
      direction: chartFlowDirection(chart),
      fromMermaidSource: false,
    };
  }
  return {
    nodes: persistedToFlowNodes(chart.nodes),
    edges: persistedToFlowEdges(chart.edges),
    direction: chartFlowDirection(chart),
    fromMermaidSource: false,
  };
}
