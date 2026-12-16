"use client";

import { useEffect, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

let workerConfigured = false;

/**
 * PDF のバイト列を pdf.js で読み込む。
 */
export function usePdfDocument(pdf: Uint8Array | null) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        if (!workerConfigured) {
          pdfjs.GlobalWorkerOptions.workerPort = new Worker(
            new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
            { type: "module" },
          );
          workerConfigured = true;
        }
        // pdf.js は渡したバッファを移譲するため、ダウンロード用の元データを残すようコピーを渡す
        loaded = await pdfjs.getDocument({ data: pdf.slice() }).promise;
        if (cancelled) {
          loaded.destroy();
          return;
        }
        setDoc(loaded);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "PDF の読み込みに失敗しました");
      }
    })();

    return () => {
      cancelled = true;
      loaded?.destroy();
      setDoc(null);
    };
  }, [pdf]);

  return { doc, error };
}
