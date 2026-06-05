/** Path prefix for shareable import links (`{origin}/r/{payload}`). */
export const MERMAID_IMPORT_ROUTE_PREFIX = '/r/';

type LzmaWorker = {
  compress: (
    data: string,
    mode: number,
    onFinish: (result: number[] | null, error?: Error) => void
  ) => void;
  decompress: (
    data: number[] | Uint8Array,
    onFinish: (result: string | null, error?: Error) => void
  ) => void;
};

declare global {
  interface Window {
    LZMA_WORKER?: LzmaWorker;
  }
}

let lzmaLoadPromise: Promise<LzmaWorker> | null = null;

function lzmaScriptUrl(): string {
  const base = new URL('.', window.location.href).pathname;
  return `${base.endsWith('/') ? base : `${base}/`}public/lzma_worker-min.js`;
}

function loadLzmaWorker(): Promise<LzmaWorker> {
  if (window.LZMA_WORKER) {
    return Promise.resolve(window.LZMA_WORKER);
  }
  if (!lzmaLoadPromise) {
    lzmaLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = lzmaScriptUrl();
      script.async = true;
      script.onload = () => {
        if (window.LZMA_WORKER) {
          resolve(window.LZMA_WORKER);
        } else {
          reject(new Error('LZMA worker failed to initialize'));
        }
      };
      script.onerror = () => reject(new Error('LZMA worker failed to load'));
      document.head.appendChild(script);
    });
  }
  return lzmaLoadPromise;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(encoded: string): Uint8Array {
  let b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4;
  if (pad) {
    b64 += '='.repeat(4 - pad);
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** LZMA-compressed UTF-8 Mermaid source (same algorithm family as 7z). */
export async function compressMermaidImportPayload(source: string): Promise<Uint8Array> {
  const lzma = await loadLzmaWorker();
  return new Promise((resolve, reject) => {
    lzma.compress(source, 9, (result, error) => {
      if (error || !result) {
        reject(error ?? new Error('Failed to compress diagram'));
        return;
      }
      resolve(new Uint8Array(result));
    });
  });
}

export async function decompressMermaidImportPayload(data: Uint8Array): Promise<string> {
  const lzma = await loadLzmaWorker();
  return new Promise((resolve, reject) => {
    lzma.decompress(Array.from(data), (result, error) => {
      if (error || result == null) {
        reject(error ?? new Error('Failed to decompress diagram'));
        return;
      }
      resolve(result);
    });
  });
}

export async function encodeMermaidImportPathSegment(source: string): Promise<string> {
  const compressed = await compressMermaidImportPayload(source);
  return bytesToBase64Url(compressed);
}

export async function decodeMermaidImportPathSegment(segment: string): Promise<string> {
  const bytes = base64UrlToBytes(segment);
  return decompressMermaidImportPayload(bytes);
}

export async function buildMermaidImportUrl(source: string): Promise<string> {
  const payload = await encodeMermaidImportPathSegment(source);
  const base = window.location.origin.replace(/\/$/, '');
  return `${base}${MERMAID_IMPORT_ROUTE_PREFIX}${payload}`;
}

/** Payload from `pathname` when it matches `/r/{segment}`. */
export function mermaidImportPathSegment(pathname: string): string | null {
  const match = new RegExp(`^${MERMAID_IMPORT_ROUTE_PREFIX.replace(/\//g, '\\/')}([^/?#]+)/?$`).exec(
    pathname
  );
  return match?.[1] ?? null;
}

export async function copyMermaidImportUrl(source: string): Promise<void> {
  const url = await buildMermaidImportUrl(source);
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    window.prompt('Copy import URL:', url);
  }
}
