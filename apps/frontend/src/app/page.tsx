import Link from "next/link";
import { Search } from "lucide-react";
import { read, viewer } from "@/lib/server";
import { articles, one, pageNumber, type Query } from "@/lib/contracts";
import { Blank, Pager } from "@/ui/reading";
import { Hint } from "@/ui/hint";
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
  const scopes = {
    all: "すべて",
    title: "タイトル",
    body: "本文",
    tag: "タグ",
  };
  const sorts = {
    newest: "投稿日順",
    updated: "更新日順",
    commented: "新しいコメント順",
    comments: "コメントが多い順",
    likes: "いいねが多い順",
  };
  const field = Object.hasOwn(scopes, one(input.search_in))
    ? one(input.search_in)
    : "all";
  const order = Object.hasOwn(sorts, one(input.order))
    ? one(input.order)
    : "newest";
  if (field !== "all") params.set("search_in", field);
  if (order !== "newest") params.set("order", order);
  if (one(input.updates) === "1") params.set("updates", "1");
  params.set("page", String(pageNumber(input.page)));
  const [data, user] = await Promise.all([
    read("articles", articles, params),
    viewer(),
  ]);
  return (
    <>
      <div className="page-head">
        <h1>
          {q ? "検索結果" : order !== "newest" ? "記事一覧" : "新着記事一覧"}
        </h1>
        <search>
          <form action="/" key={JSON.stringify([q, field, order])}>
            <div className="search">
              <input
                aria-label="記事を検索"
                name="q"
                type="search"
                placeholder="記事を検索"
                maxLength={100}
                defaultValue={q}
              />
              <button
                aria-label="検索"
                type="submit"
                title="指定した条件で記事を検索"
              >
                <Search size={16} />
              </button>
            </div>
            {params.has("updates") && (
              <input type="hidden" name="updates" value="1" />
            )}
            <details
              className="search-options"
              open={field !== "all" || order !== "newest"}
            >
              <summary>検索条件・並び順</summary>
              <div>
                <div className="hint-row">
                  検索のヒント
                  <Hint label="検索方法の説明">
                    「すべて」はタイトル・本文・タグを検索します。空欄で並べ替えだけもできます。
                  </Hint>
                </div>
                <label>
                  検索対象
                  <select name="search_in" defaultValue={field}>
                    {Object.entries(scopes).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  並び順
                  <select name="order" defaultValue={order}>
                    {Object.entries(sorts).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="primary" type="submit">
                  条件を適用
                </button>
              </div>
            </details>
          </form>
        </search>
      </div>
      {(q ||
        order !== "newest" ||
        field !== "all" ||
        params.has("updates")) && (
        <p className="filter">
          {q && "「" + q + "」"} {data.total} 件{" "}
          <Link href="/">検索を解除</Link>
        </p>
      )}
      {data.items.length ? (
        <EntryList entries={data.items} />
      ) : q || params.has("updates") || data.page > 1 ? (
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
