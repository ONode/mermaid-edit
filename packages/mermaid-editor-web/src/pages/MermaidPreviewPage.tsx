import { useCallback, useEffect, useRef, useState } from 'react';
import { ImportNameDialog } from '../components/ImportNameDialog';
import {
  MermaidPreviewPanel,
  type MermaidPreviewPanelHandle,
} from '../components/MermaidPreviewPanel';
import type { ChartRecord } from '../storage/chartLibrary';
import { copyMermaidImportUrl } from '../utils/mermaidImportUrl';
import {
  copyMermaidSource,
  exportMmdFile,
  exportPdfFile,
  exportPngFile,
  exportSvgFile,
  findRenderedSvg,
  previewExportBackground,
  sanitizeExportBaseName,
} from '../utils/mermaidPreviewExport';

export type MermaidPreviewPageProps = {
  chart: ChartRecord;
  /** Mermaid source to render (typically live from the editor). */
  source: string;
  backLabel?: string;
  onBack: () => void;
  importSaveDialogOpen?: boolean;
  importNameDraft?: string;
  onImportNameDraftChange?: (value: string) => void;
  onImportSaveConfirm?: () => void;
  onImportSaveCancel?: () => void;
  onImportRenderSuccess?: () => void;
};

/**
 * Full-page Mermaid render for the current chart.
 */
export function MermaidPreviewPage({
  chart,
  source,
  backLabel = '← Editor',
  onBack,
  importSaveDialogOpen = false,
  importNameDraft = '',
  onImportNameDraftChange,
  onImportSaveConfirm,
  onImportSaveCancel,
  onImportRenderSuccess,
}: MermaidPreviewPageProps) {
  const previewRef = useRef<MermaidPreviewPanelHandle | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);

  const exportBaseName = sanitizeExportBaseName(chart.name);

  const getRenderedSvg = useCallback(() => {
    const container = previewRef.current?.getPreviewContainer();
    if (!container) {
      return null;
    }
    return findRenderedSvg(container);
  }, []);

  useEffect(() => {
    if (!exportMenuOpen && !shareMenuOpen) {
      return;
    }
    const onDocPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (exportMenuOpen && exportMenuRef.current?.contains(target)) {
        return;
      }
      if (shareMenuOpen && shareMenuRef.current?.contains(target)) {
        return;
      }
      setExportMenuOpen(false);
      setShareMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onDocPointerDown);
    };
  }, [exportMenuOpen, shareMenuOpen]);

  useEffect(() => {
    if ((!exportMenuOpen && !shareMenuOpen) || importSaveDialogOpen) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false);
        setShareMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [exportMenuOpen, shareMenuOpen, importSaveDialogOpen]);

  const runSvgExport = useCallback(
    (action: (svg: SVGSVGElement, filename: string, bg: string) => void | Promise<void>) => {
      const svg = getRenderedSvg();
      if (!svg) {
        window.alert('Nothing to export yet. Fix any render errors and try again.');
        return;
      }
      const bg = previewExportBackground();
      void Promise.resolve(action(svg, `${exportBaseName}.svg`, bg)).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        window.alert(message);
      });
    },
    [exportBaseName, getRenderedSvg]
  );

  const onExportPdf = useCallback(() => {
    setExportMenuOpen(false);
    const svg = getRenderedSvg();
    if (!svg) {
      window.alert('Nothing to export yet. Fix any render errors and try again.');
      return;
    }
    const bg = previewExportBackground();
    void exportPdfFile(svg, `${exportBaseName}.pdf`, bg).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      window.alert(message);
    });
  }, [exportBaseName, getRenderedSvg]);

  const onExportSvg = useCallback(() => {
    setExportMenuOpen(false);
    runSvgExport((svg) => {
      exportSvgFile(svg, `${exportBaseName}.svg`);
    });
  }, [exportBaseName, runSvgExport]);

  const onExportPng = useCallback(() => {
    setExportMenuOpen(false);
    runSvgExport((svg, _filename, bg) => exportPngFile(svg, `${exportBaseName}.png`, bg));
  }, [exportBaseName, runSvgExport]);

  const onExportMmd = useCallback(() => {
    setExportMenuOpen(false);
    exportMmdFile(source, `${exportBaseName}.mmd`);
  }, [exportBaseName, source]);

  const onCopyCode = useCallback(() => {
    setShareMenuOpen(false);
    void copyMermaidSource(source);
  }, [source]);

  const onCopyImportUrl = useCallback(() => {
    setShareMenuOpen(false);
    void copyMermaidImportUrl(source).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      window.alert(message);
    });
  }, [source]);

  return (
    <div className="app-root app-root--mermaid-preview-page">
      <header className="app-header">
        <div className="app-header__brand">
          <button type="button" className="app-header__back" onClick={onBack}>
            {backLabel}
          </button>
          <span className="app-header__sep" aria-hidden="true">
            |
          </span>
          <span className="app-header__wordmark">
            <span className="app-header__wordmark-accent">MERMAID</span>
            <span className="app-header__wordmark-rest">PREVIEW</span>
          </span>
          <span className="app-header__chart-name" title={chart.name}>
            {chart.name}
          </span>
        </div>
        <div className="app-header__right">
          <div className="app-header__actions">
            <div className="app-header__add-node" ref={shareMenuRef}>
              <button
                type="button"
                className={`app-header__add-node-toggle${shareMenuOpen ? ' app-header__add-node-toggle--open' : ''}`}
                aria-expanded={shareMenuOpen}
                aria-haspopup="menu"
                aria-controls="mermaid-preview-share-menu"
                onClick={() => {
                  setShareMenuOpen((o) => !o);
                  setExportMenuOpen(false);
                }}
              >
                Share <span aria-hidden="true">▾</span>
              </button>
              {shareMenuOpen ? (
                <div
                  id="mermaid-preview-share-menu"
                  className="app-header__add-node-menu app-header__add-node-menu--align-end"
                  role="menu"
                  aria-label="Share diagram"
                >
                  <button
                    type="button"
                    className="app-header__add-node-menuitem"
                    role="menuitem"
                    onClick={onCopyCode}
                  >
                    Copy code
                  </button>
                  <button
                    type="button"
                    className="app-header__add-node-menuitem"
                    role="menuitem"
                    onClick={onCopyImportUrl}
                  >
                    Copy import URL
                  </button>
                </div>
              ) : null}
            </div>
            <div className="app-header__add-node" ref={exportMenuRef}>
              <button
                type="button"
                className={`app-header__add-node-toggle${exportMenuOpen ? ' app-header__add-node-toggle--open' : ''}`}
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
                aria-controls="mermaid-preview-export-menu"
                onClick={() => {
                  setExportMenuOpen((o) => !o);
                  setShareMenuOpen(false);
                }}
              >
                Export <span aria-hidden="true">▾</span>
              </button>
              {exportMenuOpen ? (
                <div
                  id="mermaid-preview-export-menu"
                  className="app-header__add-node-menu app-header__add-node-menu--align-end"
                  role="menu"
                  aria-label="Export diagram"
                >
                  <button
                    type="button"
                    className="app-header__add-node-menuitem"
                    role="menuitem"
                    onClick={onExportPdf}
                  >
                    Export PDF
                  </button>
                  <button
                    type="button"
                    className="app-header__add-node-menuitem"
                    role="menuitem"
                    onClick={onExportSvg}
                  >
                    Export SVG
                  </button>
                  <button
                    type="button"
                    className="app-header__add-node-menuitem"
                    role="menuitem"
                    onClick={onExportPng}
                  >
                    Export PNG
                  </button>
                  <button
                    type="button"
                    className="app-header__add-node-menuitem"
                    role="menuitem"
                    onClick={onExportMmd}
                  >
                    Export MMD
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <main className="mermaid-preview-page">
        <MermaidPreviewPanel
          ref={previewRef}
          source={source}
          className="mermaid-preview-page__panel"
          onRenderSuccess={onImportRenderSuccess}
        />
      </main>

      {onImportSaveConfirm && onImportSaveCancel && onImportNameDraftChange ? (
        <ImportNameDialog
          open={importSaveDialogOpen}
          nameDraft={importNameDraft}
          onNameDraftChange={onImportNameDraftChange}
          onConfirm={onImportSaveConfirm}
          onCancel={onImportSaveCancel}
        />
      ) : null}

      <footer className="app-statusbar">
        <span>
          <span className="app-statusbar__dot" aria-hidden="true">
            ●
          </span>{' '}
          MERMAID_RENDER
        </span>
        <span className="tabular-nums">MODE: PREVIEW</span>
      </footer>
    </div>
  );
}
