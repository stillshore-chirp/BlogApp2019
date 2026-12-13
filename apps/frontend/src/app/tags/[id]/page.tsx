import Link from "next/link";
import { read, recordId, viewer } from "@/lib/server";
import { tagDetail, articles, type Query, pageNumber } from "@/lib/contracts";
import { Pager, Prose } from "@/ui/reading";
import { EntryList } from "@/ui/dialogs";
export default async function TagPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const id = recordId((await params).id);
  const q = new URLSearchParams({
    page: String(pageNumber((await searchParams).page)),
    tag: id,
  });
  const [tag, data, user] = await Promise.all([
    read("tags/" + id, tagDetail),
    read("articles", articles, q),
    viewer(),
  ]);
  return (
    <>
      <h1>{tag.name}とは？</h1>
      <section className="tag-card">
        <header>
          <h2>{tag.name}</h2>
          {user && (
            <Link className="button light" href={"/tags/" + id + "/edit"}>
              説明の編集
            </Link>
          )}
        </header>
        {tag.html ? <Prose html={tag.html} /> : <p>まだ説明文がありません。</p>}
      </section>
      <h2 className="title">
        {tag.name}のタグがついた記事{data.total === 0 ? "はありません" : ""}
      </h2>
      <EntryList entries={data.items} />
      <Pager path={"/tags/" + id} page={data.page} total={data.total} />
    </>
  );
}
