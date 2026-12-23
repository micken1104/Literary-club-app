"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PdfPage } from "./PdfPage";

/** 文庫判 A6 の縦横比（幅 / 高さ） */
const PAGE_ASPECT = 105 / 148;
const SWIPE_THRESHOLD_PX = 40;

interface NovelViewerProps {
  doc: PDFDocumentProxy;
}

/**
 * 縦組の本としてページをめくるビューア。
 * 右綴じのため、左へ進む（左側タップ / ← キー / 右方向へのスワイプで次ページ）。
 * 横長の画面では見開き（右に若いページ）で表示する。
 */
export function NovelViewer({ doc }: NovelViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  // 現在表示している先頭ページ（0 始まり）
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const pageCount = doc.numPages;
  const isSpread = box.width >= 768 && box.width > box.height * 1.15 && pageCount > 1;
  const step = isSpread ? 2 : 1;
  const pageWidth = Math.floor(
    Math.max(0, Math.min(box.width / step - (isSpread ? 4 : 0), box.height * PAGE_ASPECT)),
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setBox({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 見開きでは奇数ページ（1, 3, 5…）が右側に来るよう先頭を揃える
  const start = isSpread ? index - (index % 2) : index;

  const go = useCallback(
    (delta: number) => {
      setIndex((current) => {
        const aligned = isSpread ? current - (current % 2) : current;
        return Math.min(Math.max(aligned + delta * step, 0), pageCount - 1);
      });
    },
    [isSpread, step, pageCount],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "PageDown" || event.key === " ") {
        event.preventDefault();
        go(1);
      } else if (event.key === "ArrowRight" || event.key === "PageUp") {
        event.preventDefault();
        go(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const visiblePages = [start, start + 1].slice(0, step).filter((i) => i < pageCount);
  const lastVisible = visiblePages[visiblePages.length - 1] ?? 0;
  const pageLabel =
    visiblePages.length === 2
      ? `${visiblePages[0] + 1}–${visiblePages[1] + 1} / ${pageCount}`
      : `${start + 1} / ${pageCount}`;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div
        ref={containerRef}
        className="relative flex-1 min-h-0 select-none"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
          touchStartX.current = null;
          if (Math.abs(dx) < SWIPE_THRESHOLD_PX) return;
          go(dx > 0 ? 1 : -1);
        }}
      >
        <div className="absolute inset-0 flex items-center justify-center gap-1">
          {/* 右綴じ：flex-row-reverse で若いページを右に置く */}
          <div className="flex flex-row-reverse items-center gap-1">
            {pageWidth > 0 &&
              visiblePages.map((i) => (
                <PdfPage
                  key={i}
                  doc={doc}
                  pageNumber={i + 1}
                  width={pageWidth}
                  className="bg-white shadow-[0_4px_24px_rgba(0,0,0,0.45)]"
                />
              ))}
          </div>
        </div>

        {/* タップ領域：左半分で次へ、右半分で前へ */}
        <button
          type="button"
          aria-label="次のページ"
          className="absolute inset-y-0 left-0 w-1/2 cursor-w-resize focus-visible:outline-hidden"
          onClick={() => go(1)}
          disabled={lastVisible >= pageCount - 1}
        />
        <button
          type="button"
          aria-label="前のページ"
          className="absolute inset-y-0 right-0 w-1/2 cursor-e-resize focus-visible:outline-hidden"
          onClick={() => go(-1)}
          disabled={start <= 0}
        />
      </div>

      <div className="flex items-center gap-3 px-4 py-3 text-sm text-neutral-200">
        <button
          type="button"
          onClick={() => go(1)}
          disabled={lastVisible >= pageCount - 1}
          className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30"
          aria-label="次のページ"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        {/* 右から左へ進むスライダー */}
        <input
          type="range"
          dir="rtl"
          min={0}
          max={pageCount - 1}
          step={1}
          value={start}
          onChange={(e) => setIndex(Number(e.target.value))}
          className="flex-1 accent-neutral-300"
          aria-label="ページ位置"
        />
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={start <= 0}
          className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30"
          aria-label="前のページ"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
        <span className="tabular-nums whitespace-nowrap min-w-[5.5rem] text-right">{pageLabel}</span>
      </div>
    </div>
  );
}
