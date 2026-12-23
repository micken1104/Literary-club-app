/**
 * 小説投稿サイトで一般的な記法を解釈し、組版用の中間表現へ変換する。
 * minitype に依存しないため、サーバー・クライアントどちらからでも使える。
 *
 * 対応記法:
 * - ルビ（親文字明示）: ｜親文字《るび》 または |親文字《るび》
 * - ルビ（親文字自動）: 漢字《かんじ》 … 直前の連続した漢字を親文字とする
 * - 傍点: 《《強調したい語》》
 */

export type NovelInline =
  | { type: "text"; text: string }
  | { type: "ruby"; base: string; ruby: string }
  | { type: "kenten"; body: NovelInline[] };

export type NovelParagraph =
  | { type: "blank" }
  | { type: "paragraph"; inlines: NovelInline[] };

const RUBY_PIPE = /[|｜]/;
// 親文字の自動判定に使う「漢字」。々〆ヶ〇 などの記号も含める。
const KANJI = /[㐀-䶿一-鿿豈-﫿\u{20000}-\u{2FA1F}々〆〇ヶヵ]/u;

/**
 * 1 段落分のテキストをインライン列へ変換する。
 */
export function parseInlines(source: string): NovelInline[] {
  const result: NovelInline[] = [];
  let buffer = "";

  const flush = () => {
    if (buffer) {
      result.push({ type: "text", text: buffer });
      buffer = "";
    }
  };

  let i = 0;
  while (i < source.length) {
    // 傍点 《《...》》
    if (source.startsWith("《《", i)) {
      const end = source.indexOf("》》", i + 2);
      if (end > i + 2) {
        flush();
        result.push({ type: "kenten", body: parseInlines(source.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    // 親文字明示ルビ ｜親文字《るび》
    if (RUBY_PIPE.test(source[i])) {
      const open = source.indexOf("《", i + 1);
      const close = open >= 0 ? source.indexOf("》", open + 1) : -1;
      const base = open >= 0 ? source.slice(i + 1, open) : "";
      const ruby = close >= 0 ? source.slice(open + 1, close) : "";
      if (base && ruby && !/[\n《》|｜]/.test(base) && !/[\n《]/.test(ruby)) {
        flush();
        result.push({ type: "ruby", base, ruby });
        i = close + 1;
        continue;
      }
      // 「｜《」のように記法として成立しない場合、｜《...》 は《》をそのまま表示する慣習に従う
      if (source[i + 1] === "《") {
        buffer += "《";
        i += 2;
        continue;
      }
    }

    // 親文字自動ルビ 漢字《かんじ》
    if (source[i] === "《") {
      const close = source.indexOf("》", i + 1);
      const ruby = close > i + 1 ? source.slice(i + 1, close) : "";
      if (ruby && !/[\n《]/.test(ruby)) {
        // バッファ末尾から連続する漢字を親文字とする（サロゲートペア対応）
        const chars = Array.from(buffer);
        let start = chars.length;
        while (start > 0 && KANJI.test(chars[start - 1])) start--;
        if (start < chars.length) {
          const base = chars.slice(start).join("");
          buffer = chars.slice(0, start).join("");
          flush();
          result.push({ type: "ruby", base, ruby });
          i = close + 1;
          continue;
        }
      }
    }

    buffer += source[i];
    i++;
  }

  flush();
  return result;
}

/**
 * 本文全体を段落列へ変換する。
 * 改行 1 つを 1 段落、空行を 1 行分の空きとして扱う。
 * 字下げは原文どおり（行頭の空白をそのまま残し、自動では付けない）。
 */
export function parseNovelText(body: string): NovelParagraph[] {
  const lines = String(body ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");

  // 先頭・末尾の空行は除去する
  while (lines.length && lines[0].trim() === "") lines.shift();
  while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();

  return lines.map((raw): NovelParagraph => {
    // 行末の空白だけを除き、行頭の空白（作者による字下げ）はそのまま残す
    const line = raw.replace(/\s+$/, "");
    if (line === "") return { type: "blank" };
    return { type: "paragraph", inlines: parseInlines(line) };
  });
}
