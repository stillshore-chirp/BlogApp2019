"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
  type MouseEvent,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type Account,
  type Profile,
  type Summary,
  type Detail,
  detail,
  userDetail,
  tagDetail,
} from "@/lib/contracts";
import { request } from "@/lib/client";
import {
  Avatar,
  Name,
  Byline,
  Photo,
  Prose,
  TagLinks,
  Note,
  Pager,
  shortDate,
} from "./reading";
import { Remove, Reaction } from "./actions";
import { CommentForm } from "./editor";

type Target = { kind: "articles" | "users" | "tags"; id: number };
type Preview =
  | { kind: "articles"; data: Detail }
  | { kind: "users"; data: Account }
  | { kind: "tags"; data: { id: number; name: string; html: string } };
const DialogContext = createContext<{
  user: Profile | null;
  open: (target: Target) => void;
}>({ user: null, open: () => {} });
function intercept(e: MouseEvent<HTMLAnchorElement>, open: () => void) {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  open();
}
export function DialogProvider({
  children,
  user,
}: {
  children: ReactNode;
  user: Profile | null;
}) {
  const [target, setTarget] = useState<Target | null>(null);
  return (
    <DialogContext.Provider value={{ user, open: setTarget }}>
      {children}
      {target && (
        <PreviewDialog
          key={target.kind + "/" + target.id}
          target={target}
          user={user}
          dismiss={() =>
            setTarget((current) => (current === target ? null : current))
          }
        />
      )}
    </DialogContext.Provider>
  );
}
function PreviewDialog({
  target,
  user,
  dismiss,
}: {
  target: Target;
  user: Profile | null;
  dismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, refresh] = useState(0);
  const reload = () => refresh((n) => n + 1);
  const path = target.kind + "/" + target.id;
  const pathname = usePathname();
  const start = useRef(pathname);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (pathname !== start.current) {
      dialog.close();
      return;
    }
    dialog.setAttribute("closedby", "any");
    dialog.showModal();
    return () => dialog.close();
  }, [pathname]);
  useEffect(() => {
    const job = new AbortController();
    async function load(): Promise<Preview> {
      const options = { signal: job.signal };
      if (target.kind === "articles")
        return { kind: "articles", data: await request(path, detail, options) };
      if (target.kind === "users")
        return {
          kind: "users",
          data: await request(path, userDetail, options),
        };
      return { kind: "tags", data: await request(path, tagDetail, options) };
    }
    load()
      .then((value) => {
        if (!job.signal.aborted) {
          setData(value);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!job.signal.aborted) setFailed(true);
      });
    return () => job.abort();
  }, [target, path, revision]);
  const close = () => ref.current?.close();
  const title =
    target.kind === "articles"
      ? "記事プレビュー"
      : target.kind === "users"
        ? "アカウント情報"
        : "タグの説明";
  return (
    <dialog
      ref={ref}
      className={"dialog " + target.kind + "-dialog"}
      aria-label={title}
      onClose={() => {
        if (!ref.current?.open) dismiss();
      }}
    >
      {failed && (
        <div role="alert" className="failure">
          読み込めませんでした。<button onClick={reload}>再試行</button>{" "}
          <Link href={"/" + path}>詳細を開く</Link>{" "}
          <button onClick={close}>閉じる</button>
        </div>
      )}
      {!data && !failed && (
        <div className="dialog-buttons">
          <output>読み込み中…</output>
          <button onClick={close}>閉じる</button>
        </div>
      )}
      {data?.kind === "articles" && (
        <Article
          article={data.data}
          user={user}
          close={close}
          onChange={reload}
        />
      )}
      {data?.kind === "users" && (
        <>
          <AccountCard account={data.data} onChange={reload} />
          <footer className="dialog-buttons">
            <Link className="button primary" href={"/" + path} onClick={close}>
              ユーザー詳細へ
            </Link>
            <button onClick={close}>閉じる</button>
          </footer>
        </>
      )}
      {data?.kind === "tags" && (
        <>
          <header className="dialog-head">
            <h2>{data.data.name}</h2>
            <button onClick={close}>閉じる</button>
            <Link className="button primary" href={"/" + path} onClick={close}>
              タグの詳細へ
            </Link>
          </header>
          <div className="tag-description">
            {data.data.html ? (
              <Prose html={data.data.html} />
            ) : (
              <p>まだ説明文がありません。</p>
            )}
          </div>
          <footer className="dialog-buttons">
            <button onClick={close}>閉じる</button>
            <Link className="button primary" href={"/" + path} onClick={close}>
              タグの詳細へ
            </Link>
          </footer>
        </>
      )}
    </dialog>
  );
}
export function AccountCard({
  account,
  onChange,
}: {
  account: Account;
  onChange?: () => void;
}) {
  const { user } = useContext(DialogContext);
  const path = "/users/" + account.id;
  return (
    <div className="person">
      <Link href={path} aria-label={account.username + "のプロフィール"}>
        <Avatar user={account} size={50} />
      </Link>
      <div className="person-info">
        <div className="tools">
          <div>
            <Link href={path}>
              <Name user={account} />
            </Link>
            <div className="metrics">
              <Link href={path}>
                投稿<span>{account.article_count}</span>
              </Link>
              <Link href={path + "/following"}>
                フォロー<span>{account.following_count}</span>
              </Link>
              <Link href={path + "/followers"}>
                フォロワー<span>{account.follower_count}</span>
              </Link>
            </div>
          </div>
          {user &&
            (user.id === account.id ? (
              <Link className="button" href="/profile">
                ユーザー情報の編集
              </Link>
            ) : (
              <Reaction
                follow
                path={"users/" + account.id + "/follow"}
                active={account.following ?? false}
                onChange={onChange}
              />
            ))}
        </div>
        <p>{account.profile || "プロフィール文がありません。"}</p>
      </div>
    </div>
  );
}
function UpdateBadge() {
  return <span className="badge update">アプリ更新</span>;
}
export function EntryList({ entries }: { entries: Summary[] }) {
  const { open } = useContext(DialogContext);
  return (
    <div className="entries">
      {entries.map((a) => (
        <article className="entry" key={a.id}>
          <a
            className="author"
            href={"/users/" + a.author.id}
            aria-label={a.author.username + "のプロフィール"}
            aria-haspopup="dialog"
            onClick={(e) =>
              intercept(e, () => open({ kind: "users", id: a.author.id }))
            }
          >
            <Avatar user={a.author} />
            <span>
              <Name user={a.author} />
              <time dateTime={a.created_at}>{shortDate(a.created_at)}</time>
            </span>
          </a>
          <div className="card-main">
            <h2>
              {a.update_note && <UpdateBadge />}
              <a
                aria-haspopup="dialog"
                href={"/articles/" + a.id}
                onClick={(e) =>
                  intercept(e, () => open({ kind: "articles", id: a.id }))
                }
              >
                {a.title}
              </a>
            </h2>
            <Photo id={a.image_id} small />
            <div className="excerpt" inert aria-hidden="true">
              <Prose html={a.excerpt_html} />
            </div>
            <div className="counts">
              コメント({a.comment_count}) いいね({a.like_count})
            </div>
          </div>
          <TagLinks tags={a.tags} />
        </article>
      ))}
    </div>
  );
}
export function TopicCard({
  id,
  name,
  html,
}: {
  id: number;
  name: string;
  html: string;
}) {
  const { open } = useContext(DialogContext);
  return (
    <article className="topic">
      <h2>
        <a
          href={"/tags/" + id}
          aria-haspopup="dialog"
          onClick={(e) => intercept(e, () => open({ kind: "tags", id }))}
        >
          {name}
        </a>
      </h2>
      <div className="description" inert>
        {html ? <Prose html={html} /> : <p>まだ説明文がありません。</p>}
      </div>
    </article>
  );
}
export function Article({
  article: a,
  user,
  close,
  onChange,
}: {
  article: Detail;
  user: Profile | null;
  close?: () => void;
  onChange?: () => void;
}) {
  const path = "articles/" + a.id;
  useEffect(() => {
    if (close || a.comment_count <= 8) return;
    // Existing links can have only a fragment. The server needs the comment ID to locate its page.
    const locate = () => {
      const id = /^#comment-([1-9]\d{0,15})$/.exec(window.location.hash)?.[1];
      if (
        !id ||
        !Number.isSafeInteger(Number(id)) ||
        document.getElementById("comment-" + id)
      )
        return;
      const url = new URL(window.location.href);
      if (url.searchParams.get("comment") === id) return;
      url.searchParams.delete("page");
      url.searchParams.set("comment", id);
      window.location.replace(url);
    };
    locate();
    window.addEventListener("hashchange", locate);
    return () => window.removeEventListener("hashchange", locate);
  }, [close, a.comment_count, a.comment_page]);
  const unpublished = a.publication === "draft" || a.publication === "private";
  const Heading = close ? "h2" : "h1";
  const actions = close ? (
    <>
      <Link className="button primary" href={"/" + path} onClick={close}>
        記事詳細へ
      </Link>
      <button type="button" onClick={close}>
        閉じる
      </button>
    </>
  ) : null;
  return (
    <>
      <article className="story">
        <header>
          <div className="story-heading">
            <Byline user={a.author} date={a.created_at} />
            {actions}
          </div>
          <Heading>
            {unpublished && (
              <span className="badge admin">
                {a.publication === "draft" ? "下書き" : "非公開"}
              </span>
            )}
            {a.update_note && <UpdateBadge />}
            {close ? (
              <Link href={"/" + path} onClick={close}>
                {a.title}
              </Link>
            ) : (
              a.title.trim() || "無題の下書き"
            )}
          </Heading>
          <div className="story-tools">
            {unpublished ? (
              <span>{a.pending_tags?.join("、")}</span>
            ) : (
              <TagLinks tags={a.tags} />
            )}
            {user && !close && (
              <>
                <Remove
                  path={path}
                  label="記事の削除"
                  prompt="記事と画像、コメント・いいねを削除します。元に戻せません。削除しますか？"
                  version={a.lock_version}
                  back="/"
                />
                <Link className="button light" href={"/" + path + "/edit"}>
                  記事の編集
                </Link>
              </>
            )}
          </div>
        </header>
        <div className="story-body">
          <Photo id={a.image_id} />
          <Prose html={a.html} />
        </div>
        {close ? (
          <footer className="dialog-buttons">{actions}</footer>
        ) : unpublished ? (
          <footer className="story-social">
            <span>運営者のみ閲覧できます</span>
          </footer>
        ) : (
          <footer className="story-social">
            {user && (
              <Reaction
                bookmark
                path={path + "/bookmark"}
                active={a.bookmarked ?? false}
              />
            )}
            {user ? (
              <Reaction
                path={path + "/like"}
                active={a.liked ?? false}
                count={a.like_count}
              />
            ) : (
              <span>いいね({a.like_count})</span>
            )}
          </footer>
        )}
      </article>
      {!unpublished && (
        <section
          id={close ? "modal-comments" : "comments"}
          className="comments"
          aria-label="コメント"
        >
          <h2 className="visually-hidden">コメント {a.comment_count} 件</h2>
          {!a.comments.length && (
            <p className="muted">まだコメントはありません。</p>
          )}
          {a.comments.map((item) => (
            <Note item={item} key={item.id}>
              {user && (
                <Remove
                  path={path + "/comments/" + item.id}
                  prompt="コメントを削除します。元に戻せません。削除しますか？"
                  label="削除"
                  onChange={onChange}
                />
              )}
            </Note>
          ))}
          <Pager
            path={"/" + path}
            page={a.comment_page}
            total={a.comment_count}
            anchor="#comments"
          />
          {user && (
            <CommentForm
              id={a.id}
              user={user}
              onChange={onChange}
              multiple={a.comment_count >= 8}
            />
          )}
        </section>
      )}
    </>
  );
}
