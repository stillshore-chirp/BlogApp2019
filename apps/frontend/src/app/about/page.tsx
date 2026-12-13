import Link from "next/link";
export const metadata = { title: "このブログについて" };
export default function About() {
  return (
    <article className="narrow">
      <p className="eyebrow">ABOUT</p>
      <h1>このブログについて</h1>
      <div className="prose">
        <p>BlogApp2019は、日々の記録や技術の覚え書きを載せる個人ブログです。</p>
        <p>
          記事やコメントはどなたでも読めます。気になる話題はタイトルや本文の検索、
          <Link href="/tags">タグ一覧</Link>から探せます。
          <Link href="/users">投稿者一覧</Link>
          では、書いた人ごとに記事をまとめて読めます。
        </p>
        <p>
          記事の更新やコメントの投稿は運営者が行います。読者の登録は必要ありません。
        </p>
      </div>
      <Link className="button" href="/">
        記事一覧へ
      </Link>
    </article>
  );
}
