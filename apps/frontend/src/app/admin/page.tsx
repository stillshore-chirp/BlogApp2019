import { DraftShelf } from "@/ui/draft-recovery";
import Link from "next/link";
import { owner, read, recoveryKey } from "@/lib/server";
import {
  articles,
  type Query,
  pageNumber,
  one,
  dateText,
} from "@/lib/contracts";
import { Pager, Blank, Byline } from "@/ui/reading";
import { ArrowLeftRight, PenLine } from "lucide-react";
export const metadata = { title: "管理画面", robots: { index: false } };
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const person = await owner();
  const input = await searchParams;
  const choice = one(input.collection);
  const collection =
    choice === "draft" || choice === "private" || choice === "bookmarks"
      ? choice
      : "published";
  const sections = {
    published: "公開中",
    draft: "下書き",
    private: "非公開",
    bookmarks: "お気に入り",
  };
  const query = "collection=" + collection;
  const data = await read(
    "articles",
    articles,
    new URLSearchParams({
      collection,
      page: String(pageNumber(input.page)),
    }),
  );
  return (
    <section className="narrow">
      <p className="eyebrow">EDITOR</p>
      <h1>管理画面</h1>
      <Byline user={person} />
      <nav className="actions" aria-label="管理">
        <Link className="button primary" href="/articles/new">
          <PenLine size={16} />
          記事を書く
        </Link>
        <Link href="/profile">プロフィールを編集</Link>
        <Link href="/tags">タグを管理</Link>
        <Link className="button dark" href="/admin/transfer">
          <ArrowLeftRight size={16} />
          記事を移す
        </Link>
      </nav>
      <DraftShelf secret={await recoveryKey()} />
      <nav className="tabs library" aria-label="記事の公開状態">
        {Object.entries(sections).map(([key, name]) => (
          <Link
            key={key}
            href={"/admin?collection=" + key}
            aria-current={key === collection ? "page" : undefined}
          >
            {name}
          </Link>
        ))}
      </nav>
      <h2>{sections[collection]}の記事</h2>
      {collection === "bookmarks" && (
        <p className="help">
          「いいね」とは別に、自分だけが見られる一覧です。公開中の記事を表示します。
        </p>
      )}
      {data.items.length ? (
        <ul className="rows">
          {data.items.map((a) => (
            <li key={a.id}>
              <div>
                <Link href={"/articles/" + a.id}>
                  {a.title.trim() || "無題の下書き"}
                </Link>
                {collection === "draft" && (
                  <div className="muted">
                    <time dateTime={a.updated_at}>
                      {dateText(a.updated_at, true)} 更新
                    </time>
                    {a.excerpt && (
                      <div>
                        {Array.from(a.excerpt).slice(0, 42).join("")}
                        {Array.from(a.excerpt).length > 42 ? "…" : ""}
                      </div>
                    )}
                  </div>
                )}
                {collection === "published" && (
                  <Link
                    className="muted"
                    href={"/articles/" + a.id + "#comments"}
                  >
                    コメント {a.comment_count}件
                  </Link>
                )}
              </div>
              <Link
                className="button compact"
                href={"/articles/" + a.id + "/edit"}
              >
                {collection === "draft" ? "続きを書く" : "編集"}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Blank title="記事はありません" />
      )}
      <Pager query={query} path="/admin" page={data.page} total={data.total} />
    </section>
  );
}
