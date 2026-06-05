import mermaid from 'mermaid';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppTheme } from '../context/AppThemeContext';
import { serializeFlowchart } from '../flow/serializeFlowchart';
import type { FlowchartDirection, FlowEdge, FlowNode } from '../flow/types';
import loadingIcon from '../theme/loading.svg';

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

type ChartThumbnailProps = {
  nodes: FlowNode[];
  edges: FlowEdge[];
  flowDirection?: FlowchartDirection;
  /** When set, renders this Mermaid text instead of serializing nodes/edges. */
  mermaidSource?: string;
};

export function ChartThumbnail({
  nodes,
  edges,
  flowDirection = 'TD',
  mermaidSource,
}: ChartThumbnailProps) {
  const { theme } = useAppTheme();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const renderSeq = useRef(0);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) {
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        const hit = entries.some((e) => e.isIntersecting);
        if (hit) {
          setVisible(true);
        }
      },
      { root: null, rootMargin: '80px', threshold: 0.01 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const runRender = useCallback(async (): Promise<void> => {
    const el = previewRef.current;
    if (!el) {
      return;
    }
    const text = mermaidSource ?? serializeFlowchart(nodes, edges, flowDirection);
    const seq = ++renderSeq.current;
    el.removeAttribute('data-processed');
    el.textContent = text;
    el.classList.add('mermaid');

    try {
      await mermaid.run({ nodes: [el], suppressErrors: true });
    } catch (err) {
      if (seq === renderSeq.current) {
        el.removeAttribute('data-processed');
        el.replaceChildren();
        const p = document.createElement('p');
        p.className = 'chart-thumb__error';
        p.textContent = formatMermaidError(err);
        el.appendChild(p);
      }
    }
  }, [nodes, edges, flowDirection, mermaidSource]);

  useEffect(() => {
    if (!visible) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = window.setTimeout(() => {
      void runRender().finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
      renderSeq.current += 1;
    };
  }, [visible, runRender, theme]);

  return (
    <div ref={rootRef} className="chart-thumb" aria-hidden="true">
      {loading ? (
        <div className="chart-thumb__loading" aria-hidden="true">
          <img className="chart-thumb__loading-icon" src={loadingIcon} alt="" width={28} height={28} />
        </div>
      ) : null}
      <div
        className={['chart-thumb__inner', loading ? 'chart-thumb__inner--hidden' : '']
          .filter(Boolean)
          .join(' ')}
      >
        <div ref={previewRef} className="chart-thumb__mermaid" />
      </div>
    </div>
  );
}
