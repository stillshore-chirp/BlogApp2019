"use client";
import Link from "next/link";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="narrow">
      <h1>読み込めませんでした</h1>
      <p role="alert">接続を確認し、少し待ってからもう一度お試しください。</p>
      <div className="actions">
        <button onClick={reset}>再試行</button>
        <Link href="/">記事一覧へ戻る</Link>
      </div>
    </div>
  );
}
