"use client";

import { useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { ArrowLeft, Download } from "lucide-react";
import type { Post } from "@/app/types/post";
import { fetcher, profilesFetcher } from "@/app/lib/fetchers";
import { useTypesetPdf, type TypesetState } from "@/app/hooks/useTypesetPdf";
import { usePdfDocument } from "@/app/hooks/usePdfDocument";
import { NovelViewer } from "./components/NovelViewer";

function formatMB(bytes: number) {
  return (bytes / 1024 / 1024).toFixed(1);
}

function ProgressMessage({ state }: { state: TypesetState }) {
  let label = "作品を読み込んでいます…";
  let ratio: number | null = null;

  if (state.status === "loading-font") {
    label = state.totalBytes
      ? `組版用フォントを読み込んでいます（${formatMB(state.loadedBytes)} / ${formatMB(state.totalBytes)} MB）`
      : "組版用フォントを読み込んでいます…";
    ratio = state.totalBytes ? state.loadedBytes / state.totalBytes : null;
  } else if (state.status === "typesetting") {
    label = "組版しています…";
  } else if (state.status === "done") {
    label = "ページを準備しています…";
  }

  return (
    <div className="flex flex-col items-center gap-4 text-neutral-200 px-6 text-center" role="status">
      <div className="w-56 h-1 rounded-full bg-white/15 overflow-hidden">
        {ratio === null ? (
          <div className="h-full w-1/3 bg-neutral-200 animate-[reader-indeterminate_1.2s_ease-in-out_infinite]" />
        ) : (
          <div className="h-full bg-neutral-200 transition-[width]" style={{ width: `${ratio * 100}%` }} />
        )}
      </div>
      <p className="text-sm">{label}</p>
      {state.status === "loading-font" && (
        <p className="text-xs text-neutral-400">初回のみ時間がかかります。2 回目以降は端末に保存されたフォントを使います。</p>
      )}
    </div>
  );
}

export default function ReadPage() {
  const { postId } = useParams<{ postId: string }>();
  const router = useRouter();
  // 作品カードの「組版で読む」から来た場合は ?from=post が付く
  const cameFromApp = useSearchParams().get("from") === "post";

  const { data: allPosts, error: postsError, isLoading } = useSWR<Post[]>("/api/posts", fetcher, {
    revalidateOnFocus: false,
  });
  const post = useMemo(() => allPosts?.find((p) => p.id === postId) ?? null, [allPosts, postId]);

  const { data: profileData, isLoading: profileLoading } = useSWR(
    post?.authorEmail ? ["/api/profiles", [post.authorEmail]] : null,
    profilesFetcher,
    { revalidateOnFocus: false },
  );
  const penName: string | undefined = post?.authorEmail
    ? profileData?.penNameMap?.[post.authorEmail]
    : undefined;

  // ペンネームの取得を待ってから組版する（作者名が変わって再組版になるのを防ぐ）
  const authorReady = post && (!post.authorEmail || !profileLoading);
  const source = useMemo(
    () =>
      post && authorReady
        ? { title: post.title, author: penName || post.author || "", body: post.body }
        : null,
    [post, authorReady, penName],
  );

  const typeset = useTypesetPdf(source);
  const pdf = typeset.status === "done" ? typeset.pdf : null;
  const { doc, error: pdfError } = usePdfDocument(pdf);

  const downloadPdf = () => {
    if (!pdf) return;
    const url = URL.createObjectURL(new Blob([pdf.slice()], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${post?.title || "作品"}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const backHref = post ? `/topic/${post.parentPostId ?? post.id}` : "/";
  // 作品ページは自身の戻るボタンで router.back() するため、ここで作品ページへ push すると
  // リーダー ⇄ 作品ページ を往復してしまう。アプリ内から来た場合は履歴を戻り、
  // URL を直接開いた場合は履歴に積まずに作品ページへ置き換える。
  const goBack = () => {
    if (cameFromApp && window.history.length > 1) router.back();
    else router.replace(backHref);
  };
  const errorMessage =
    postsError?.message ??
    (!isLoading && allPosts && !post ? "作品が見つかりませんでした" : null) ??
    (typeset.status === "error" ? `組版に失敗しました：${typeset.message}` : null) ??
    pdfError;

  return (
    <div className="novel-reader fixed inset-0 z-50 flex flex-col bg-neutral-800">
      <header className="flex items-center gap-3 px-3 py-2 text-neutral-100 border-b border-white/10">
        <button
          type="button"
          onClick={goBack}
          className="p-2 rounded-full hover:bg-white/10"
          aria-label="作品ページへ戻る"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-base truncate">{post?.title ?? "　"}</h1>
          {source?.author && <p className="text-xs text-neutral-400 truncate">{source.author}</p>}
        </div>
        {pdf && (
          <button
            type="button"
            onClick={downloadPdf}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm hover:bg-white/10"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">PDF</span>
          </button>
        )}
      </header>

      <main className="flex flex-col flex-1 min-h-0">
        {errorMessage ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-neutral-200 px-6 text-center">
            <p>{errorMessage}</p>
            <button type="button" onClick={goBack} className="text-sm underline underline-offset-4">
              戻る
            </button>
          </div>
        ) : doc ? (
          <NovelViewer doc={doc} />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <ProgressMessage state={typeset} />
          </div>
        )}
      </main>
    </div>
  );
}
