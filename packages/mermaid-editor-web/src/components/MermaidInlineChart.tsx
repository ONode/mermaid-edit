import mermaid from 'mermaid';
import { useEffect, useRef, useState } from 'react';
import { useAppTheme } from '../context/AppThemeContext';
import { usePanZoom } from '../hooks/usePanZoom';

function formatMermaidError(err: unknown): string {
  if (typeof err === 'string') {
    return err;
  }
  if (err instanceof Error) {
    return err.message;
  }
  if (
    err &&
    typeof err === 'object' &&
    'str' in err &&
    typeof (err as { str: unknown }).str === 'string'
  ) {
    return (err as { str: string }).str;
  }
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export type MermaidInlineChartProps = {
  source: string;
  className?: string;
};

export function MermaidInlineChart({ source, className }: MermaidInlineChartProps) {
  const { theme } = useAppTheme();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const renderSeq = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const { viewportProps, contentRef, layerStyle, fitToContent } = usePanZoom(source);
  const rootClass = ['panel--source__chart-preview', className].filter(Boolean).join(' ');

  const setContentRef = (el: HTMLDivElement | null) => {
    contentRef.current = el;
    hostRef.current = el;
  };

  useEffect(() => {
    const el = hostRef.current;
    if (!el) {
      return;
    }

    const seq = ++renderSeq.current;
    el.removeAttribute('data-processed');
    el.textContent = source;
    el.classList.add('mermaid');

    void (async () => {
      try {
        await mermaid.run({ nodes: [el], suppressErrors: false });
        if (seq === renderSeq.current) {
          setError(null);
          requestAnimationFrame(() => {
            if (seq === renderSeq.current) {
              fitToContent();
            }
          });
        }
      } catch (err) {
        if (seq === renderSeq.current) {
          setError(formatMermaidError(err));
          el.removeAttribute('data-processed');
          el.replaceChildren();
        }
      }
    })();

    return () => {
      renderSeq.current += 1;
    };
  }, [source, theme, fitToContent]);

  return (
    <div className={rootClass}>
      {error ? <p className="error panel--source__chart-preview__error">{error}</p> : null}
      <div className="panel--source__chart-preview__scroll">
        <div {...viewportProps}>
          <div className="pan-zoom-layer" style={layerStyle}>
            <div ref={setContentRef} className="panel--source__chart-preview__host" />
          </div>
        </div>
      </div>
      <p className="panel--source__chart-preview__hint">Drag to pan · Scroll to zoom · Double-click to reset</p>
    </div>
  );
}
