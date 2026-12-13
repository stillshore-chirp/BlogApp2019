import Link from "next/link";
import { redirect } from "next/navigation";
import { read, recordId } from "@/lib/server";
import {
  userDetail,
  articles,
  pageNumber,
  one,
  type Query,
  validId,
} from "@/lib/contracts";
import { Note, Pager, Blank } from "@/ui/reading";
import { AccountCard, EntryList } from "@/ui/dialogs";
import { People } from "@/ui/people";
export default async function UserPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const input = await searchParams;
  const raw = (await params).id;
  if (raw === "show" && validId(one(input.id)))
    redirect("/users/" + one(input.id));
  if (raw === "show") redirect("/users");
  const id = recordId(raw);
  const tab = one(input.tab);
  const kind = ["comments", "likes", "following", "followers"].includes(tab)
    ? tab
    : "";
  const comments = kind === "comments",
    likes = kind === "likes",
    group = kind === "following" || kind === "followers";
  const page = pageNumber(input.page);
  const [user, data] = await Promise.all([
    read(
      "users/" + id,
      userDetail,
      new URLSearchParams({ page: String(comments ? page : 1) }),
    ),
    comments || group
      ? null
      : read(
          "articles",
          articles,
          new URLSearchParams({
            [likes ? "liked_by" : "user"]: id,
            page: String(page),
          }),
        ),
  ]);
  const path = "/users/" + id;
  const sections = [
    ["", "投稿記事", user.article_count],
    ["comments", "投稿コメント", user.comment_count],
    ["likes", "いいねした記事", user.like_count],
    ["following", "フォロー", user.following_count],
    ["followers", "フォロワー", user.follower_count],
  ] as const;
  return (
    <>
      <h1>{user.username}</h1>
      <div className="account">
        <AccountCard account={user} />
      </div>
      <section className="profile-tabs">
        <nav className="tabs" aria-label="ユーザーの活動">
          {sections.map(([key, label, count]) => (
            <Link
              key={key}
              href={path + (key ? "?tab=" + key : "")}
              scroll={false}
              aria-current={kind === key ? "page" : undefined}
            >
              {label}({count})
            </Link>
          ))}
        </nav>
        <div className="results">
          {group ? (
            <People
              path={path}
              page={page}
              filter={{ [kind + "_of"]: id }}
              query={"tab=" + kind}
            />
          ) : (
            <>
              {data ? (
                data.items.length ? (
                  <EntryList entries={data.items} />
                ) : (
                  <Blank title="記事がありません" />
                )
              ) : user.comments.length ? (
                <div className="people">
                  {user.comments.map((c) => (
                    <Note item={c} key={c.id} />
                  ))}
                </div>
              ) : (
                <Blank title="コメントがありません" />
              )}
              <Pager
                path={path}
                page={page}
                total={data ? data.total : user.comment_count}
                query={comments ? "tab=comments" : likes ? "tab=likes" : ""}
              />
            </>
          )}
        </div>
      </section>
    </>
  );
}
