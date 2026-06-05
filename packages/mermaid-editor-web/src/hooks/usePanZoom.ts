import { useCallback, useEffect, useRef, useState } from 'react';

const MIN_SCALE = 0.15;
const MAX_SCALE = 6;
const WHEEL_ZOOM_FACTOR = 1.08;

export type PanZoomTransform = {
  x: number;
  y: number;
  scale: number;
};

type PointerCapture = {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
};

type PinchCapture = {
  startDistance: number;
  startScale: number;
  originX: number;
  originY: number;
  centerX: number;
  centerY: number;
};

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

function distance(a: { clientX: number; clientY: number }, b: { clientX: number; clientY: number }): number {
  const dx = a.clientX - b.clientX;
  const dy = a.clientY - b.clientY;
  return Math.hypot(dx, dy);
}

function midpoint(
  a: { clientX: number; clientY: number },
  b: { clientX: number; clientY: number }
): { x: number; y: number } {
  return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
}

export function usePanZoom(resetKey?: string) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState<PanZoomTransform>({ x: 0, y: 0, scale: 1 });
  const transformRef = useRef(transform);
  transformRef.current = transform;

  const panRef = useRef<PointerCapture | null>(null);
  const pinchRef = useRef<PinchCapture | null>(null);
  const activeTouches = useRef<Map<number, { clientX: number; clientY: number }>>(new Map());

  const fitToContent = useCallback(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) {
      return;
    }
    const svg = content.querySelector('svg');
    if (!svg) {
      setTransform({ x: 0, y: 0, scale: 1 });
      return;
    }

    const vp = viewport.getBoundingClientRect();
    const pad = 24;
    const availableW = Math.max(1, vp.width - pad * 2);
    const availableH = Math.max(1, vp.height - pad * 2);

    let contentW = 0;
    let contentH = 0;
    try {
      const box = svg.getBBox();
      contentW = box.width;
      contentH = box.height;
    } catch {
      const r = svg.getBoundingClientRect();
      contentW = r.width;
      contentH = r.height;
    }

    if (contentW <= 0 || contentH <= 0) {
      setTransform({ x: pad, y: pad, scale: 1 });
      return;
    }

    const scale = clampScale(Math.min(availableW / contentW, availableH / contentH, 1));
    const x = pad + (availableW - contentW * scale) / 2;
    const y = pad + (availableH - contentH * scale) / 2;
    setTransform({ x, y, scale });
  }, []);

  useEffect(() => {
    fitToContent();
  }, [resetKey, fitToContent]);

  const zoomAt = useCallback((clientX: number, clientY: number, factor: number) => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const rect = viewport.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const { x, y, scale } = transformRef.current;
    const nextScale = clampScale(scale * factor);
    if (nextScale === scale) {
      return;
    }
    const ratio = nextScale / scale;
    setTransform({
      x: mx - (mx - x) * ratio,
      y: my - (my - y) * ratio,
      scale: nextScale,
    });
  }, []);

  const onWheelNative = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? WHEEL_ZOOM_FACTOR : 1 / WHEEL_ZOOM_FACTOR;
      zoomAt(e.clientX, e.clientY, factor);
    },
    [zoomAt]
  );

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    viewport.addEventListener('wheel', onWheelNative, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheelNative);
  }, [onWheelNative, resetKey]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) {
      return;
    }
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }

    activeTouches.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });

    if (activeTouches.current.size === 2) {
      const touches = [...activeTouches.current.values()];
      const center = midpoint(touches[0], touches[1]);
      const rect = viewport.getBoundingClientRect();
      const { scale, x, y } = transformRef.current;
      pinchRef.current = {
        startDistance: distance(touches[0], touches[1]),
        startScale: scale,
        originX: x,
        originY: y,
        centerX: center.x - rect.left,
        centerY: center.y - rect.top,
      };
      panRef.current = null;
      viewport.setPointerCapture(e.pointerId);
      return;
    }

    if (activeTouches.current.size > 2) {
      return;
    }

    pinchRef.current = null;
    const { x, y } = transformRef.current;
    panRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: x,
      originY: y,
    };
    viewport.setPointerCapture(e.pointerId);
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!activeTouches.current.has(e.pointerId)) {
      return;
    }
    activeTouches.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });

    const pinch = pinchRef.current;
    if (pinch && activeTouches.current.size >= 2) {
      const touches = [...activeTouches.current.values()];
      if (touches.length < 2) {
        return;
      }
      const dist = distance(touches[0], touches[1]);
      if (pinch.startDistance <= 0) {
        return;
      }
      const nextScale = clampScale(pinch.startScale * (dist / pinch.startDistance));
      const ratio = nextScale / pinch.startScale;
      setTransform({
        x: pinch.centerX - (pinch.centerX - pinch.originX) * ratio,
        y: pinch.centerY - (pinch.centerY - pinch.originY) * ratio,
        scale: nextScale,
      });
      return;
    }

    const pan = panRef.current;
    if (!pan || pan.pointerId !== e.pointerId) {
      return;
    }
    setTransform({
      ...transformRef.current,
      x: pan.originX + (e.clientX - pan.startX),
      y: pan.originY + (e.clientY - pan.startY),
    });
  }, []);

  const endPointer = useCallback((e: React.PointerEvent) => {
    activeTouches.current.delete(e.pointerId);
    if (panRef.current?.pointerId === e.pointerId) {
      panRef.current = null;
    }
    if (activeTouches.current.size < 2) {
      pinchRef.current = null;
    }
    const viewport = viewportRef.current;
    if (viewport?.hasPointerCapture(e.pointerId)) {
      viewport.releasePointerCapture(e.pointerId);
    }
  }, []);

  const onDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      fitToContent();
    },
    [fitToContent]
  );

  const viewportProps = {
    ref: viewportRef,
    className: 'pan-zoom-viewport',
    onPointerDown,
    onPointerMove,
    onPointerUp: endPointer,
    onPointerCancel: endPointer,
    onDoubleClick,
    style: { touchAction: 'none' as const },
  };

  const layerStyle: React.CSSProperties = {
    transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
    transformOrigin: '0 0',
  };

  return {
    viewportProps,
    contentRef,
    layerStyle,
    transform,
    fitToContent,
  };
}
