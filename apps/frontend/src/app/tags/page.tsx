import { read } from "@/lib/server";
import { tags, pageNumber, type Query } from "@/lib/contracts";
import { Pager, Blank } from "@/ui/reading";
import { TopicCard } from "@/ui/dialogs";
export const metadata = { title: "カテゴリタグ一覧" };
export default async function TagsPage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const data = await read(
    "tags",
    tags,
    new URLSearchParams({
      page: String(pageNumber((await searchParams).page)),
    }),
  );
  return (
    <>
      <h1>カテゴリタグ一覧</h1>
      {data.items.length ? (
        <div className="entries topics">
          {data.items.map((t) => (
            <TopicCard key={t.id} {...t} />
          ))}
        </div>
      ) : (
        <Blank title="タグがありません" />
      )}
      <Pager path="/tags" page={data.page} total={data.total} />
    </>
  );
}
