import Link from "next/link";
export default function Missing() {
  return (
    <div className="narrow">
      <p className="eyebrow">404</p>
      <h1>ページが見つかりません</h1>
      <p>URLが変更されたか、削除された可能性があります。</p>
      <Link className="button" href="/">
        記事一覧へ戻る
      </Link>
    </div>
  );
}
