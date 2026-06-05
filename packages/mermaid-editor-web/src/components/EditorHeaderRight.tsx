import { useCallback, useEffect, useState } from 'react';
import type { FlowShape } from '../flow/types';

export type EditorHeaderRightProps = {
  textEditMode: boolean;
  addNodeMenuOpen: boolean;
  setAddNodeMenuOpen: (open: boolean | ((open: boolean) => boolean)) => void;
  addNodeMenuRef: React.RefObject<HTMLDivElement | null>;
  onAddNode: (shape: FlowShape) => void;
  onReset: () => void;
  sourceMermaidPreview: boolean;
  onToggleSourceMermaidPreview: () => void;
};

const NODE_SHAPES: { shape: FlowShape; label: string }[] = [
  { shape: 'rect', label: 'Rectangle' },
  { shape: 'stadium', label: 'Stadium' },
  { shape: 'cylinder', label: 'Cylinder' },
  { shape: 'diamond', label: 'Decision (diamond)' },
  { shape: 'circle', label: 'Circle' },
];

function EditorHeaderActions({
  layout,
  textEditMode,
  addNodeMenuOpen,
  setAddNodeMenuOpen,
  addNodeMenuRef,
  onAddNode,
  onReset,
  sourceMermaidPreview,
  onToggleSourceMermaidPreview,
  onMenuAction,
}: EditorHeaderRightProps & {
  layout: 'inline' | 'drawer';
  onMenuAction?: () => void;
}) {
  const handleAddNode = useCallback(
    (shape: FlowShape) => {
      onAddNode(shape);
      setAddNodeMenuOpen(false);
      onMenuAction?.();
    },
    [onAddNode, onMenuAction, setAddNodeMenuOpen]
  );

  const handleReset = useCallback(() => {
    onReset();
    onMenuAction?.();
  }, [onMenuAction, onReset]);

  const handleToggleMermaidPreview = useCallback(() => {
    onToggleSourceMermaidPreview();
    onMenuAction?.();
  }, [onMenuAction, onToggleSourceMermaidPreview]);

  return (
    <div className={`editor-header-actions editor-header-actions--${layout}`}>
      <div className="app-header__actions">
        <div className="app-header__add-node" ref={layout === 'inline' ? addNodeMenuRef : undefined}>
          <button
            type="button"
            className={`app-header__add-node-toggle${addNodeMenuOpen ? ' app-header__add-node-toggle--open' : ''}`}
            aria-expanded={addNodeMenuOpen}
            aria-haspopup="menu"
            aria-controls={layout === 'inline' ? 'add-node-menu' : 'add-node-menu-drawer'}
            disabled={textEditMode}
            onClick={() => setAddNodeMenuOpen((open) => !open)}
          >
            Add node <span aria-hidden="true">▾</span>
          </button>
          {addNodeMenuOpen ? (
            <div
              id={layout === 'inline' ? 'add-node-menu' : 'add-node-menu-drawer'}
              className="app-header__add-node-menu"
              role="menu"
              aria-label="Node shape"
            >
              {NODE_SHAPES.map(({ shape, label }) => (
                <button
                  key={shape}
                  type="button"
                  className="app-header__add-node-menuitem"
                  role="menuitem"
                  onClick={() => handleAddNode(shape)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" onClick={handleReset}>
          Reset
        </button>
        <button
          type="button"
          className={sourceMermaidPreview ? 'app-header__btn-accent' : undefined}
          aria-pressed={sourceMermaidPreview}
          disabled={textEditMode}
          aria-label={
            sourceMermaidPreview ? 'Show Mermaid source text' : 'Show rendered Mermaid chart'
          }
          title={sourceMermaidPreview ? 'Show Mermaid source text' : 'Show rendered Mermaid chart'}
          onClick={handleToggleMermaidPreview}
        >
          {sourceMermaidPreview ? 'Mermaid source' : 'Mermaid preview'}
        </button>
      </div>
    </div>
  );
}

export function EditorHeaderRight({
  textEditMode,
  addNodeMenuOpen,
  setAddNodeMenuOpen,
  addNodeMenuRef,
  onAddNode,
  onReset,
  sourceMermaidPreview,
  onToggleSourceMermaidPreview,
}: EditorHeaderRightProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setAddNodeMenuOpen(false);
  }, [setAddNodeMenuOpen]);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [closeDrawer, drawerOpen]);

  return (
    <>
      <div className="app-header__right app-header__right--inline">
        <EditorHeaderActions
          textEditMode={textEditMode}
          addNodeMenuOpen={addNodeMenuOpen}
          setAddNodeMenuOpen={setAddNodeMenuOpen}
          addNodeMenuRef={addNodeMenuRef}
          onAddNode={onAddNode}
          onReset={onReset}
          sourceMermaidPreview={sourceMermaidPreview}
          onToggleSourceMermaidPreview={onToggleSourceMermaidPreview}
          layout="inline"
        />
      </div>

      <button
        type="button"
        className="app-header__menu-toggle"
        aria-expanded={drawerOpen}
        aria-controls="editor-header-drawer"
        aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
        onClick={() => setDrawerOpen((open) => !open)}
      >
        <span className="app-header__menu-toggle-icon" aria-hidden="true">
          {drawerOpen ? '✕' : '☰'}
        </span>
      </button>

      <div
        id="editor-header-drawer"
        className={`app-header-drawer${drawerOpen ? ' app-header-drawer--open' : ''}`}
        aria-hidden={!drawerOpen}
      >
        <button
          type="button"
          className="app-header-drawer__backdrop"
          aria-label="Close menu"
          tabIndex={drawerOpen ? 0 : -1}
          onClick={closeDrawer}
        />
        <aside
          className="app-header-drawer__panel"
          role="dialog"
          aria-modal="true"
          aria-label="Editor menu"
        >
          <div className="app-header-drawer__header">
            <span className="app-header-drawer__title">Menu</span>
            <button type="button" className="app-header-drawer__close" onClick={closeDrawer}>
              Close
            </button>
          </div>
          <EditorHeaderActions
            textEditMode={textEditMode}
            addNodeMenuOpen={addNodeMenuOpen}
            setAddNodeMenuOpen={setAddNodeMenuOpen}
            addNodeMenuRef={addNodeMenuRef}
            onAddNode={onAddNode}
            onReset={onReset}
            sourceMermaidPreview={sourceMermaidPreview}
            onToggleSourceMermaidPreview={onToggleSourceMermaidPreview}
            layout="drawer"
            onMenuAction={closeDrawer}
          />
        </aside>
      </div>
    </>
  );
}
