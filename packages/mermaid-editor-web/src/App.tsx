import { useCallback, useEffect, useRef, useState } from 'react';
import { AppThemeProvider } from './context/AppThemeContext';
import { useChartLibrary } from './hooks/useChartLibrary';
import { createInitialEdges, createInitialNodes } from './flow/defaultGraph';
import { resolveChartFlowState } from './flow/resolveChartFlowState';
import { serializeFlowchart } from './flow/serializeFlowchart';
import {
  decodeMermaidImportPathSegment,
  mermaidImportPathSegment,
} from './utils/mermaidImportUrl';
import {
  chartFlowDirection,
  generateChartId,
  persistedToFlowEdges,
  persistedToFlowNodes,
  stripEdgeForPersist,
  stripNodeForPersist,
  type ChartRecord,
} from './storage/chartLibrary';
import { DashboardPage } from './pages/DashboardPage';
import { EditorPage } from './pages/EditorPage';
import { MermaidPreviewPage } from './pages/MermaidPreviewPage';
import type { FlowchartDirection, FlowEdge, FlowNode } from './flow/types';

const DEFAULT_IMPORT_NAME = 'Imported diagram';

function createEphemeralImportChart(): ChartRecord {
  const now = Date.now();
  return {
    id: generateChartId(),
    name: DEFAULT_IMPORT_NAME,
    updatedAt: now,
    flowDirection: 'TD',
    nodes: createInitialNodes().map(stripNodeForPersist),
    edges: createInitialEdges().map(stripEdgeForPersist),
  };
}

export default function App() {
  return (
    <AppThemeProvider>
      <AppShell />
    </AppThemeProvider>
  );
}

function AppShell() {
  const {
    charts,
    createChart,
    updateChartGraph,
    renameChart,
    deleteChart,
    getChart,
  } = useChartLibrary();

  const [view, setView] = useState<'dashboard' | 'editor' | 'mermaidPreview'>('dashboard');
  const [activeChartId, setActiveChartId] = useState<string | null>(null);
  const [mermaidPreviewSource, setMermaidPreviewSource] = useState<string | null>(null);
  const [previewReturnView, setPreviewReturnView] = useState<'dashboard' | 'editor'>('editor');
  const [pendingImport, setPendingImport] = useState<{ source: string; chart: ChartRecord } | null>(
    null
  );
  const [importSaveDialogOpen, setImportSaveDialogOpen] = useState(false);
  const [importNameDraft, setImportNameDraft] = useState(DEFAULT_IMPORT_NAME);
  const importHandledRef = useRef(false);
  const importDialogShownRef = useRef(false);

  const persistedChart = activeChartId ? getChart(activeChartId) : undefined;
  const activeChart =
    pendingImport?.chart.id === activeChartId ? pendingImport.chart : persistedChart;

  const clearPendingImport = useCallback(() => {
    setPendingImport(null);
    setImportSaveDialogOpen(false);
    importDialogShownRef.current = false;
  }, []);

  useEffect(() => {
    if (importHandledRef.current) {
      return;
    }
    const segment = mermaidImportPathSegment(window.location.pathname);
    if (!segment) {
      return;
    }
    importHandledRef.current = true;

    void decodeMermaidImportPathSegment(segment)
      .then((source) => {
        const chart = createEphemeralImportChart();
        setPendingImport({ source, chart });
        setImportNameDraft(DEFAULT_IMPORT_NAME);
        setImportSaveDialogOpen(false);
        importDialogShownRef.current = false;
        setActiveChartId(chart.id);
        setMermaidPreviewSource(source);
        setPreviewReturnView('dashboard');
        setView('mermaidPreview');
        window.history.replaceState(null, '', '/');
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        window.alert(`Invalid import link: ${message}`);
        window.history.replaceState(null, '', '/');
      });
  }, []);

  useEffect(() => {
    if (view !== 'editor' && view !== 'mermaidPreview') {
      return;
    }
    if (!activeChartId) {
      return;
    }
    if (pendingImport?.chart.id === activeChartId) {
      return;
    }
    if (!getChart(activeChartId)) {
      setView('dashboard');
      setActiveChartId(null);
      setMermaidPreviewSource(null);
    }
  }, [view, activeChartId, charts, getChart, pendingImport]);

  const handleImportSaveCancel = useCallback(() => {
    clearPendingImport();
    setMermaidPreviewSource(null);
    setActiveChartId(null);
    setView('dashboard');
  }, [clearPendingImport]);

  const handleImportSaveConfirm = useCallback(() => {
    if (!pendingImport) {
      return;
    }
    const trimmed = importNameDraft.trim();
    if (!trimmed) {
      return;
    }
    const { source } = pendingImport;
    const resolved = resolveChartFlowState({
      id: '',
      name: trimmed,
      updatedAt: Date.now(),
      nodes: [],
      edges: [],
      mermaidSource: source,
    });
    const record = createChart({
      name: trimmed,
      nodes: resolved.nodes,
      edges: resolved.edges,
      flowDirection: resolved.direction,
      mermaidSource: source,
    });
    clearPendingImport();
    setActiveChartId(record.id);
    setMermaidPreviewSource(source);
  }, [clearPendingImport, createChart, importNameDraft, pendingImport]);

  const handleImportRenderSuccess = useCallback(() => {
    if (!pendingImport || importDialogShownRef.current) {
      return;
    }
    importDialogShownRef.current = true;
    setImportSaveDialogOpen(true);
  }, [pendingImport]);

  const onSaveGraph = useCallback(
    (nodes: FlowNode[], edges: FlowEdge[], flowDirection: FlowchartDirection) => {
      if (activeChartId) {
        updateChartGraph(activeChartId, nodes, edges, flowDirection);
      }
    },
    [activeChartId, updateChartGraph]
  );

  const handleCreateChart = useCallback(() => {
    const record = createChart({
      name: 'Untitled diagram',
      nodes: createInitialNodes(),
      edges: createInitialEdges(),
    });
    setActiveChartId(record.id);
    setView('editor');
  }, [createChart]);

  const handleOpenChart = useCallback(
    (id: string) => {
      const chart = getChart(id);
      if (!chart) {
        return;
      }
      setActiveChartId(id);
      setMermaidPreviewSource(
        chart.mermaidSource ??
          serializeFlowchart(
            persistedToFlowNodes(chart.nodes),
            persistedToFlowEdges(chart.edges),
            chartFlowDirection(chart)
          )
      );
      setPreviewReturnView('dashboard');
      setView('mermaidPreview');
    },
    [getChart]
  );

  const handleEditChart = useCallback((id: string) => {
    setActiveChartId(id);
    setMermaidPreviewSource(null);
    setView('editor');
  }, []);

  const handleBackFromEditor = useCallback(() => {
    setMermaidPreviewSource(null);
    setView('dashboard');
    setActiveChartId(null);
  }, []);

  const handleBackFromMermaidPreview = useCallback(() => {
    if (pendingImport) {
      handleImportSaveCancel();
      return;
    }
    setMermaidPreviewSource(null);
    setView(previewReturnView);
    if (previewReturnView === 'dashboard') {
      setActiveChartId(null);
    }
  }, [handleImportSaveCancel, pendingImport, previewReturnView]);

  if (view === 'mermaidPreview' && activeChart) {
    const previewSource =
      mermaidPreviewSource ??
      activeChart.mermaidSource ??
      serializeFlowchart(
        persistedToFlowNodes(activeChart.nodes),
        persistedToFlowEdges(activeChart.edges),
        chartFlowDirection(activeChart)
      );
    const isPendingImport = pendingImport?.chart.id === activeChart.id;
    return (
      <MermaidPreviewPage
        key={`preview-${activeChart.id}`}
        chart={activeChart}
        source={previewSource}
        backLabel={previewReturnView === 'dashboard' ? '← Charts' : '← Editor'}
        onBack={handleBackFromMermaidPreview}
        importSaveDialogOpen={isPendingImport ? importSaveDialogOpen : false}
        importNameDraft={importNameDraft}
        onImportNameDraftChange={setImportNameDraft}
        onImportSaveConfirm={handleImportSaveConfirm}
        onImportSaveCancel={handleImportSaveCancel}
        onImportRenderSuccess={isPendingImport ? handleImportRenderSuccess : undefined}
      />
    );
  }

  if (view === 'editor' && activeChart) {
    return (
      <EditorPage
        key={activeChart.id}
        chart={activeChart}
        onBack={handleBackFromEditor}
        onSaveGraph={onSaveGraph}
      />
    );
  }

  return (
    <DashboardPage
      charts={charts}
      onCreateChart={handleCreateChart}
      onOpenChart={handleOpenChart}
      onEditChart={handleEditChart}
      onRenameChart={renameChart}
      onDeleteChart={(id) => {
        deleteChart(id);
        if (activeChartId === id) {
          setActiveChartId(null);
          setMermaidPreviewSource(null);
          setView('dashboard');
        }
      }}
    />
  );
}
