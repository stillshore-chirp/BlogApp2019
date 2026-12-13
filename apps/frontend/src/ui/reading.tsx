import Link from "next/link";
import Image from "next/image";
import { dateText, type Profile, type Detail } from "@/lib/contracts";

export function Avatar({ user, size = 30 }: { user: Profile; size?: number }) {
  return (
    <Image
      src={
        user.image_id
          ? "/api/images/" + user.image_id
          : "/images/user-default.jpg"
      }
      width={size}
      height={size}
      alt=""
      className="avatar"
    />
  );
}
export function Name({ user }: { user: Profile }) {
  return (
    <>
      <strong>{user.username}</strong>
      {user.badge && <span className="badge admin">{user.badge}</span>}
    </>
  );
}
export function Byline({ user, date }: { user: Profile; date?: string }) {
  return (
    <Link className="byline" href={"/users/" + user.id}>
      <Avatar user={user} />
      <span>
        <Name user={user} />
        {date && <time dateTime={date}>{shortDate(date)}</time>}
      </span>
    </Link>
  );
}
export function shortDate(value: string) {
  const [day, hour] = dateText(value, true).split(" ");
  const [, m, d] = day.split("/");
  return m + "月" + d + "日 " + hour;
}
export function Photo({
  id,
  small = false,
}: {
  id: number | null;
  small?: boolean;
}) {
  return (
    <div className={small ? "thumbnail" : "cover"}>
      <Image
        src={id ? "/api/images/" + id : "/images/article-default.jpg"}
        width={id ? 1200 : 200}
        height={id ? 760 : 112}
        alt={small || !id ? "" : "記事の表紙"}
      />
    </div>
  );
}
export function TagLinks({ tags }: { tags: Detail["tags"] }) {
  return (
    <div className="tags">
      {tags.length ? (
        tags.map((t) => (
          <Link key={t.id} href={"/tags/" + t.id}>
            {t.name}
          </Link>
        ))
      ) : (
        <span>タグ登録なし</span>
      )}
    </div>
  );
}
export function Pager({
  page,
  total,
  path,
  query = "",
  anchor = "",
}: {
  page: number;
  total: number;
  path: string;
  query?: string;
  anchor?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / 8));
  if (pages === 1 && page === 1) return null;
  function link(value: number) {
    const params = new URLSearchParams(query);
    params.set("page", String(value));
    return path + "?" + params + anchor;
  }
  const from = Math.max(1, Math.min(page - 2, pages - 4));
  const numbers = Array.from(
    { length: Math.min(5, pages) },
    (_, i) => from + i,
  );
  return (
    <nav
      className="pager"
      aria-label={anchor ? "コメントのページ移動" : "ページ移動"}
    >
      {page > 1 && <Link href={link(Math.min(pages, page - 1))}>前へ</Link>}
      {numbers.map((n) => (
        <Link
          href={link(n)}
          key={n}
          aria-current={page === n ? "page" : undefined}
        >
          {n}
        </Link>
      ))}
      {page < pages && <Link href={link(page + 1)}>次へ</Link>}
    </nav>
  );
}
export function Blank({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="blank">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function Prose({ html }: { html: string }) {
  // Render only the server-sanitized Markdown returned by Rails.
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
export function Note({
  item,
  children,
}: {
  item: Detail["comments"][number];
  children?: React.ReactNode;
}) {
  return (
    <article className="note" id={"comment-" + item.id}>
      <div>
        <Avatar user={item.author} />
        <div className="note-main">
          <header>
            <Link href={"/users/" + item.author.id}>
              <Name user={item.author} />
            </Link>
            {children}
          </header>
          <time dateTime={item.created_at}>
            {dateText(item.created_at, true)}
          </time>
          <p>{item.content}</p>
        </div>
      </div>
      {item.article && (
        <Link
          className="comment-article"
          href={
            "/articles/" +
            item.article_id +
            "?comment=" +
            item.id +
            "#comment-" +
            item.id
          }
        >
          <b>コメントした記事</b>
          <span>{item.article.title}</span>
          <span className="byline">
            <Avatar user={item.article.author} />
            <span>
              <Name user={item.article.author} />
              <time dateTime={item.article.created_at}>
                {shortDate(item.article.created_at)}
              </time>
            </span>
          </span>
        </Link>
      )}
    </article>
  );
}
