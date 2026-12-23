"use client";

import { useEffect, useState } from "react";
import type { TypesetRequest, TypesetResponse } from "@/app/lib/typeset/typeset.worker";

/** scripts/copy-minitype-assets.mjs が public/ へ配置するフォント */
const FONT_URL = "/fonts/minitype/SourceHanSerifJP-Regular.otf";
const FONT_CACHE_NAME = "minitype-fonts-v1";

export type TypesetState =
  | { status: "idle" }
  | { status: "loading-font"; loadedBytes: number; totalBytes: number | null }
  | { status: "typesetting" }
  | { status: "done"; pdf: Uint8Array }
  | { status: "error"; message: string };

type Source = { title: string; author: string; body: string };

/**
 * フォント（約 6MB）を取得する。2 回目以降は Cache Storage から読む。
 */
async function loadFont(
  onProgress: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(FONT_CACHE_NAME);
    const cached = await cache.match(FONT_URL);
    if (cached) return await cached.arrayBuffer();
  } catch {
    // Cache Storage が使えない環境（プライベートブラウズ等）ではそのまま取得する
  }

  const response = await fetch(FONT_URL, { signal });
  if (!response.ok || !response.body) {
    throw new Error("組版用フォントの取得に失敗しました");
  }

  const totalHeader = Number(response.headers.get("Content-Length"));
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(loaded, total);
  }

  const data = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (cache) {
    cache
      .put(FONT_URL, new Response(data.slice(), { headers: { "Content-Type": "font/otf" } }))
      .catch(() => {});
  }
  return data.buffer;
}

/**
 * 作品を minitype で組版し、PDF のバイト列を返す。
 * source が null の間は何もしない。
 */
export function useTypesetPdf(source: Source | null): TypesetState {
  const [state, setState] = useState<TypesetState>({ status: "idle" });
  const title = source?.title;
  const author = source?.author;
  const body = source?.body;

  useEffect(() => {
    if (title === undefined || author === undefined || body === undefined) return;

    const controller = new AbortController();
    let worker: Worker | null = null;

    (async () => {
      try {
        setState({ status: "loading-font", loadedBytes: 0, totalBytes: null });
        const fontData = await loadFont(
          (loadedBytes, totalBytes) =>
            setState({ status: "loading-font", loadedBytes, totalBytes }),
          controller.signal,
        );
        if (controller.signal.aborted) return;

        setState({ status: "typesetting" });
        worker = new Worker(new URL("../lib/typeset/typeset.worker.ts", import.meta.url), {
          type: "module",
        });
        const result = await new Promise<TypesetResponse>((resolve, reject) => {
          worker!.onmessage = (event: MessageEvent<TypesetResponse>) => resolve(event.data);
          worker!.onerror = (event) => reject(new Error(event.message || "組版処理でエラーが発生しました"));
          const request: TypesetRequest = { title, author, body, fontData };
          worker!.postMessage(request, [fontData]);
        });
        if (controller.signal.aborted) return;

        setState(
          result.ok
            ? { status: "done", pdf: result.pdf }
            : { status: "error", message: result.message },
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "組版に失敗しました",
        });
      } finally {
        worker?.terminate();
      }
    })();

    return () => {
      controller.abort();
      worker?.terminate();
    };
  }, [title, author, body]);

  return state;
}
