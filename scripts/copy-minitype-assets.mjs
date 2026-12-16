// minitype のブラウザ版とフォントを public/ へコピーする（ブラウザでの組版に使用）。
// npm run dev / npm run build の前に自動で実行される。
//
// - minitype のブラウザ版は Turbopack でバンドルできないため、静的ファイルとして配信し
//   Web Worker から実行時に読み込む（app/lib/typeset/typeset.worker.ts）。
//   @minitype/minitype は PolyForm Noncommercial License 1.0.0（非商用利用のみ）。
// - フォント（源ノ明朝）は SIL Open Font License 1.1。
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const packageDir = join(root, "node_modules", "@minitype", "minitype");

const ASSETS = [
  ["fonts/SourceHanSerifJP-Regular.otf", "public/fonts/minitype/SourceHanSerifJP-Regular.otf"],
  ["dist/index.browser.js", "public/vendor/minitype/minitype.browser.js"],
  ["LICENSE", "public/vendor/minitype/LICENSE.txt"],
  ["THIRD_PARTY_LICENSES.txt", "public/vendor/minitype/THIRD_PARTY_LICENSES.txt"],
];

for (const [from, to] of ASSETS) {
  const src = join(packageDir, from);
  const dest = join(root, to);
  mkdirSync(dirname(dest), { recursive: true });
  if (existsSync(dest) && statSync(dest).size === statSync(src).size) continue;
  copyFileSync(src, dest);
  console.log(`[minitype] copied ${from} -> ${to}`);
}
