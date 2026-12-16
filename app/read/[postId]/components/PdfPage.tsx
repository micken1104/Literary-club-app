"use client";

import { useEffect, useRef } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

interface PdfPageProps {
  doc: PDFDocumentProxy;
  /** 1 始まりのページ番号 */
  pageNumber: number;
  /** 表示幅（CSS px） */
  width: number;
  className?: string;
}

/**
 * 組版済み PDF の 1 ページを、表示サイズ × devicePixelRatio の解像度で canvas に描画する。
 */
export function PdfPage({ doc, pageNumber, width, className }: PdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0) return;

    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;

      const base = page.getViewport({ scale: 1 });
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const viewport = page.getViewport({ scale: (width / base.width) * dpr });

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${(width * base.height) / base.width}px`;

      renderTask = page.render({ canvas, viewport });
      try {
        await renderTask.promise;
      } catch {
        // ページ送りで描画が中断された場合は無視する
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc, pageNumber, width]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-label={`${pageNumber} ページ`}
      role="img"
    />
  );
}
