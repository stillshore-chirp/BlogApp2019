import Link from "next/link";
import { owner, read } from "@/lib/server";
import { articles, type Query, pageNumber } from "@/lib/contracts";
import { Pager, Blank, Byline } from "@/ui/reading";
import { ArrowLeftRight, PenLine } from "lucide-react";
export const metadata = { title: "管理画面", robots: { index: false } };
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const person = await owner();
  const data = await read(
    "articles",
    articles,
    new URLSearchParams({
      page: String(pageNumber((await searchParams).page)),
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
      <h2>公開中の記事</h2>
      {data.items.length ? (
        <ul className="rows">
          {data.items.map((a) => (
            <li key={a.id}>
              <div>
                <Link href={"/articles/" + a.id}>{a.title}</Link>
                <Link
                  className="muted"
                  href={"/articles/" + a.id + "#comments"}
                >
                  コメント {a.comment_count}件
                </Link>
              </div>
              <Link
                className="button compact"
                href={"/articles/" + a.id + "/edit"}
              >
                編集
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Blank title="記事はありません" />
      )}
      <Pager path="/admin" page={data.page} total={data.total} />
    </section>
  );
}
