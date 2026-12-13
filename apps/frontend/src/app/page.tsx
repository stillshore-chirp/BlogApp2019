import Link from "next/link";
import { Search } from "lucide-react";
import { read, viewer } from "@/lib/server";
import { articles, one, pageNumber, type Query } from "@/lib/contracts";
import { Blank, Pager } from "@/ui/reading";
import { EntryList } from "@/ui/dialogs";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const input = await searchParams;
  const q = one(input.q).trim().slice(0, 100);
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (one(input.order) === "comments") params.set("order", "comments");
  if (one(input.updates) === "1") params.set("updates", "1");
  params.set("page", String(pageNumber(input.page)));
  const [data, user] = await Promise.all([
    read("articles", articles, params),
    viewer(),
  ]);
  return (
    <>
      <div className="page-head">
        <h1>{q ? "検索結果" : "新着記事一覧"}</h1>
        <search>
          <form action="/" className="search" key={q}>
            <input
              aria-label="記事を検索"
              name="q"
              type="search"
              placeholder="記事を検索"
              maxLength={100}
              defaultValue={q}
            />
            <button aria-label="検索" type="submit">
              <Search size={16} />
            </button>
          </form>
        </search>
      </div>
      {q && (
        <p className="filter">
          「{q}」 {data.total} 件 <Link href="/">検索を解除</Link>
        </p>
      )}
      {data.items.length ? (
        <EntryList entries={data.items} />
      ) : q || data.page > 1 ? (
        <Blank title="該当する記事がありません">
          <Link href="/">すべての記事を表示</Link>
        </Blank>
      ) : (
        <Blank title="まだ記事はありません">
          {user ? (
            <Link href="/articles/new" className="button primary">
              新規記事を投稿する
            </Link>
          ) : (
            <p>記事が公開されると、ここに表示されます。</p>
          )}
        </Blank>
      )}
      <Pager
        path="/"
        page={data.page}
        total={data.total}
        query={params.toString()}
      />
    </>
  );
}
