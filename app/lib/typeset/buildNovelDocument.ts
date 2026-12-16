/**
 * 作品を minitype の文書（文庫判・縦組・明朝）へ変換する。
 *
 * minitype 本体はバンドルせず実行時に読み込むため（typeset.worker.ts 参照）、
 * ヘルパ関数はモジュールオブジェクトとして引数で受け取る。ここでは型だけを import する。
 */
import type { DocumentStyle, Group, InlineOrExtender } from "@minitype/minitype";
import { parseNovelText, type NovelInline } from "./parseNovelText";

export type MinitypeModule = typeof import("@minitype/minitype");

/** 本文に使う書体。ブラウザではこのキーと同名のフォントファイルを渡す。 */
export const NOVEL_FONT_KEY = "SourceHanSerifJP-Regular";

const PAGE_SIZE = "A6" as const; // 文庫判 105 × 148 mm
const PAGE_WIDTH_MM = 105;
const PAGE_HEIGHT_MM = 148;
const CHARS_PER_LINE = 34;
const LINES_PER_PAGE = 14;

export type NovelSource = {
  title: string;
  author: string;
  body: string;
};

export function buildNovelDocument(
  mt: MinitypeModule,
  { title, author, body }: NovelSource,
): {
  groups: Group[];
  style: Partial<DocumentStyle>;
} {
  const { Q, calculatePhysicalPadding, em, kenten, p, page, ruby, vspace } = mt;
  const BODY_SIZE = Q(13);
  const BODY_LINE_HEIGHT = em(1.75);

  const toMinitypeInlines = (inlines: NovelInline[]): InlineOrExtender[] =>
    inlines.flatMap((inline): InlineOrExtender[] => {
      switch (inline.type) {
        case "text":
          return [inline.text];
        case "ruby":
          return [ruby(inline.base, inline.ruby)];
        case "kenten":
          return [kenten(toMinitypeInlines(inline.body), "sesame")];
      }
    });

  const textBase = {
    font: NOVEL_FONT_KEY,
    rubyFont: NOVEL_FONT_KEY,
    size: BODY_SIZE,
    lineHeight: BODY_LINE_HEIGHT,
    align: "justify" as const,
    tatechuyoko: 2,
  };

  const paragraphs = parseNovelText(body).map((para) => {
    if (para.type === "blank") {
      // 空行は全角空白 1 文字の段落として 1 行分の空きを作る
      return p([["　"]], { ...textBase, firstIndent: 0 });
    }
    // 字下げは原文の行頭空白に任せる
    return p([toMinitypeInlines(para.inlines)], { ...textBase, firstIndent: 0 });
  });

  const titleBlocks = [
    p([[title || "無題"]], {
      ...textBase,
      size: Q(20),
      lineHeight: em(1.5),
      align: "left",
      indent: em(2),
      firstIndent: 0,
    }),
    ...(author
      ? [
          p([[author]], {
            ...textBase,
            align: "right" as const,
            indent: 0,
            firstIndent: 0,
          }),
        ]
      : []),
    vspace(12),
  ];

  const groups: Group[] = [
    {
      body: [
        // ノンブル：版面の外、ページ下端の中央（縦組でも数字は横書き）
        {
          type: "flow",
          position: "page",
          writingMode: "horizontal",
          inlineOffset: 0,
          blockOffset: PAGE_HEIGHT_MM - 9,
          inlineSize: PAGE_WIDTH_MM,
          blocks: [
            p([[page]], {
              font: NOVEL_FONT_KEY,
              size: Q(9),
              align: "center",
              firstIndent: 0,
            }),
          ],
        },
        ...titleBlocks,
        ...paragraphs,
      ],
    },
  ];

  const style: Partial<DocumentStyle> = {
    size: PAGE_SIZE,
    writingMode: "vertical",
    padding: calculatePhysicalPadding(
      PAGE_SIZE,
      CHARS_PER_LINE,
      LINES_PER_PAGE,
      BODY_SIZE,
      BODY_LINE_HEIGHT,
      "vertical",
    ),
    gaps: [["paragraph", "paragraph", 0]],
  };

  return { groups, style };
}
