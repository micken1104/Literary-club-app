/// <reference lib="webworker" />
/**
 * minitype による組版を Web Worker 上で実行する。
 * 組版は数秒かかることがあるため、メインスレッド（UI）を止めないよう分離している。
 *
 * minitype のブラウザ版（約 7MB の単一 ES モジュール）は Turbopack でバンドルできない
 * （内部の AMD 形式の define が解決できない）ため、scripts/copy-minitype-fonts.mjs で
 * public/ へ配置したファイルを実行時に読み込む。
 */
import {
  buildNovelDocument,
  NOVEL_FONT_KEY,
  type MinitypeModule,
  type NovelSource,
} from "./buildNovelDocument";

export const MINITYPE_SCRIPT_URL = "/vendor/minitype/minitype.browser.js";

export type TypesetRequest = NovelSource & { fontData: ArrayBuffer };
export type TypesetResponse =
  | { ok: true; pdf: Uint8Array }
  | { ok: false; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

let minitypePromise: Promise<MinitypeModule> | null = null;
function loadMinitype(): Promise<MinitypeModule> {
  // minitype は `typeof window !== "undefined"` でブラウザ環境を判定し、
  // そうでなければ Node.js 向けのファイルシステムからフォントを探してしまう。
  // Worker には window が無いため、読み込み前に self を window として見せる。
  const g = globalThis as unknown as { window?: unknown };
  g.window ??= globalThis;
  minitypePromise ??= import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ `${ctx.location.origin}${MINITYPE_SCRIPT_URL}`
  ) as Promise<MinitypeModule>;
  return minitypePromise;
}

ctx.onmessage = async (event: MessageEvent<TypesetRequest>) => {
  const { fontData, ...source } = event.data;
  try {
    const mt = await loadMinitype();
    const { groups, style } = buildNovelDocument(mt, source);
    const pdf = await mt
      .minitype(groups, style, {
        fonts: [{ fontKey: NOVEL_FONT_KEY, data: fontData }],
        metadata: { title: source.title, author: source.author },
      })
      .toPdf();
    ctx.postMessage({ ok: true, pdf } satisfies TypesetResponse, [pdf.buffer]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    ctx.postMessage({ ok: false, message } satisfies TypesetResponse);
  }
};
