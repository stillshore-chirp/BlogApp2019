import { read } from "@/lib/server";
import { people } from "@/lib/contracts";
import { Pager, Blank } from "@/ui/reading";
import { AccountCard } from "@/ui/dialogs";
export async function People({
  page,
  path = "/users",
  filter = {},
  query = "",
}: {
  page: number;
  path?: string;
  filter?: Record<string, string>;
  query?: string;
}) {
  const data = await read(
    "users",
    people,
    new URLSearchParams({ ...filter, page: String(page) }),
  );
  return (
    <>
      {data.items.length ? (
        <div className="people">
          {data.items.map((p) => (
            <AccountCard account={p} key={p.id} />
          ))}
        </div>
      ) : (
        <Blank title="表示できるアカウントがありません" />
      )}
      <Pager page={data.page} total={data.total} path={path} query={query} />
    </>
  );
}
