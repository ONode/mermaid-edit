import { MermaidInlineChart } from './MermaidInlineChart';

export type MermaidSourcePanelProps = {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  textEditMode: boolean;
  previewText: string;
  onDraftChange: (next: string) => void;
  parseError: string | null;
  sourceMermaidPreview: boolean;
  onToggleSourceMermaidPreview: () => void;
  onCopyMermaid: () => void;
  onDownloadMermaid: () => void;
  onEnterTextMode: () => void;
  onApplyTextMode: () => void;
  onCancelTextMode: () => void;
};

export function MermaidSourcePanel({
  collapsed,
  onToggleCollapsed,
  textEditMode,
  previewText,
  onDraftChange,
  parseError,
  sourceMermaidPreview,
  onToggleSourceMermaidPreview,
  onCopyMermaid,
  onDownloadMermaid,
  onEnterTextMode,
  onApplyTextMode,
  onCancelTextMode,
}: MermaidSourcePanelProps) {
  return (
    <section
      className={`panel panel--source ${collapsed ? 'panel--source-collapsed' : ''} ${sourceMermaidPreview ? 'panel--source--chart-preview' : ''}`}
    >
      <div className="panel--source__header">
        <button
          type="button"
          className="panel--source__titlebar"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          aria-controls="mermaid-source-body"
          id="mermaid-source-titlebar"
          aria-label="Toggle Mermaid source panel"
        >
          <span className="panel--source__title" role="presentation">
            {sourceMermaidPreview ? '// Mermaid preview' : '// Mermaid source'}
          </span>
        </button>
      </div>
      <div
        id="mermaid-source-body"
        className="panel--source__body"
        hidden={collapsed}
      >
        {sourceMermaidPreview ? (
          <MermaidInlineChart source={previewText} />
        ) : (
          <>
            <p className="panel__hint">
              {textEditMode
                ? 'Edit text, then Apply. Supports flowchart TD/LR/…, nodes, edges, subgraph blocks, style fills, and classDef/class colors. Apply updates the canvas, then the text shown here is re-generated (same meaning; quotes/indent may differ).'
                : 'Generated from the canvas. Shapes and fills round-trip via Mermaid; use “Edit Mermaid text” to paste or edit, then Apply.'}
            </p>
            <textarea
              className="source-input"
              spellCheck={false}
              readOnly={!textEditMode}
              value={previewText}
              onChange={textEditMode ? (e) => onDraftChange(e.target.value) : undefined}
              aria-label="Mermaid diagram source"
            />
            {parseError ? <p className="error">{parseError}</p> : null}
          </>
        )}
      </div>
      {!collapsed ? (
        <div
          className="panel--source__footer"
          role="toolbar"
          aria-label="Mermaid source actions"
        >
          <button type="button" className="panel--source__btn-accent" onClick={onCopyMermaid}>
            Copy Mermaid
          </button>
          <button
            type="button"
            className="panel--source__btn-accent"
            onClick={onDownloadMermaid}
          >
            Download .mmd
          </button>
          <button
            type="button"
            className={sourceMermaidPreview ? 'panel--source__btn-accent' : undefined}
            aria-pressed={sourceMermaidPreview}
            disabled={textEditMode}
            aria-label={
              sourceMermaidPreview
                ? 'Show Mermaid source text'
                : 'Show rendered Mermaid chart'
            }
            title={
              sourceMermaidPreview
                ? 'Show Mermaid source text'
                : 'Show rendered Mermaid chart'
            }
            onClick={onToggleSourceMermaidPreview}
          >
            {sourceMermaidPreview ? 'Mermaid source' : 'Mermaid preview'}
          </button>
          {!textEditMode ? (
            <button type="button" onClick={onEnterTextMode}>
              Edit Mermaid text
            </button>
          ) : (
            <>
              <button type="button" className="panel--source__btn-accent" onClick={onApplyTextMode}>
                Apply
              </button>
              <button type="button" onClick={onCancelTextMode}>
                Cancel
              </button>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
