import Link from "next/link";
import type { Metadata } from "next";
import { viewer, read } from "@/lib/server";
import { sidebar, dateText } from "@/lib/contracts";
import { Menu, AboutButton } from "@/ui/navigation";
import { DialogProvider } from "@/ui/dialogs";
import "./style.css";

export const metadata: Metadata = {
  title: { default: "新着記事一覧", template: "%s | BlogApp2019" },
  description: "BlogApp2019 記事とコメントを読める個人ブログ。",
};
export const dynamic = "force-dynamic";
async function Rankings() {
  const data = await read("sidebar", sidebar).catch(() => null);
  if (!data)
    return (
      <aside>
        <p className="notice">ランキングを読み込めませんでした。</p>
      </aside>
    );
  const dated = (items: typeof data.newest) =>
    items.map((a) => (
      <Link href={"/articles/" + a.id} key={a.id}>
        <span>{a.title}</span>
        <time dateTime={a.created_at}>--{dateText(a.created_at).slice(5)}</time>
      </Link>
    ));
  const groups = [
    { title: "最新アップデート", items: dated(data.updates) },
    { title: "投稿日順", items: dated(data.newest) },
    {
      title: "コメント数順",
      items: data.commented.map((a) => (
        <Link href={"/articles/" + a.id} key={a.id}>
          <span>{a.title}</span>
          <span>--({a.count})</span>
        </Link>
      )),
    },
    {
      title: "人気タグ",
      items: data.tags.map((t) => (
        <Link key={t.id} href={"/tags/" + t.id}>
          <span>{t.name}</span>
          <span>--({t.count})</span>
        </Link>
      )),
    },
  ];
  return (
    <aside aria-label="サイドバー">
      <div className="sidebar">
        {groups.map((g) => (
          <section key={g.title}>
            <h2>{g.title}</h2>
            <div>{g.items.length ? g.items : <span>まだありません</span>}</div>
          </section>
        ))}
      </div>
    </aside>
  );
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await viewer().catch(() => null);
  return (
    <html lang="ja">
      <body>
        <a className="skip" href="#main">
          本文へ移動
        </a>
        <header className="mast">
          <nav aria-label="メイン">
            <Link href="/home">ホーム</Link>
            <Link href="/users">アカウント一覧</Link>
            <Link href="/tags">タグ一覧</Link>
            {user && (
              <Link className="button dark" href="/articles/new">
                新規記事作成
              </Link>
            )}
          </nav>
          <AboutButton />
          {user ? (
            <Menu user={user} />
          ) : (
            <Link href="/login" className="button primary login">
              ログイン
            </Link>
          )}
        </header>
        <div className="frame">
          <DialogProvider user={user}>
            <main id="main" tabIndex={-1}>
              {children}
            </main>
          </DialogProvider>
          <Rankings />
        </div>
      </body>
    </html>
  );
}
