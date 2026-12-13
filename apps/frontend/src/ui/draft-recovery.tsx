"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { copies, forget, draftKey, restore, type Copy } from "@/lib/draft-copy";
import { dateText, detail, type Detail } from "@/lib/contracts";
import { request, FormFailure } from "@/lib/client";
import { Editor } from "./editor";

export function DraftShelf({ secret }: { secret: string }) {
  const [list, setList] = useState<Copy[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    function refresh() {
      void copies(secret)
        .then((items) => {
          if (current) setList(items);
        })
        .catch(() => {
          if (current) setFailed(true);
        });
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => {
      current = false;
      window.removeEventListener("storage", refresh);
    };
  }, [secret]);
  if (failed)
    return (
      <p>
        ブラウザの保存領域を確認できません。保存の許可と空き容量をご確認ください。
      </p>
    );
  if (!list.length) return null;
  return (
    <section className="recovery">
      <h2>このブラウザの未同期原稿</h2>
      <p>
        サーバーに保存できたか確認できない原稿です。別のタブで執筆中のものも含みます。
      </p>
      <ul className="rows">
        {list.map((copy) => (
          <li key={copy.name}>
            <div>
              <strong>{copy.data.title.trim() || "無題の下書き"}</strong>
              <div>{copy.data.body.slice(0, 50)}</div>
              <time>
                {dateText(new Date(copy.data.time).toISOString(), true)}
              </time>
            </div>
            <a
              className="button compact"
              href={"/articles/new?restore=" + copy.name}
            >
              原稿を復元
            </a>
            <button
              className="plain danger"
              type="button"
              onClick={() => {
                if (
                  !window.confirm(
                    "このブラウザの復元用コピーを削除します。未同期の内容は元に戻せません。削除しますか？",
                  )
                )
                  return;
                try {
                  forget(copy);
                  setList(list.filter((c) => c !== copy));
                } catch {
                  setFailed(true);
                }
              }}
            >
              コピーを削除
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Loaded = { copy: Copy; article?: Detail; conflict?: boolean };
export function Resume({ secret, name }: { secret: string; name: string }) {
  const [loaded, setLoaded] = useState<Loaded>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    async function load(): Promise<Loaded> {
      const copy = await restore(await draftKey(secret), name);
      const target = copy.data.target;
      if (!target) return { copy };
      try {
        const article = await request("articles/" + target.id, detail);
        if (
          article.publication === "draft" &&
          article.lock_version === target.version
        )
          return { copy, article };
      } catch (e) {
        if (!(e instanceof FormFailure && e.status === 404)) throw e;
      }
      return { copy, conflict: true };
    }
    void load()
      .then((result) => {
        if (current) setLoaded(result);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [name, secret]);
  if (failed)
    return (
      <p className="recovery" role="alert">
        原稿を開けません。接続とログインを確認し、
        <Link href="/admin?collection=draft">下書き一覧</Link>
        を開き直してください。
      </p>
    );
  if (!loaded) return <output className="recovery">原稿を確認中…</output>;
  const { copy, article, conflict } = loaded;
  if (conflict)
    return (
      <section className="recovery">
        <h2>保存先の記事が変更または削除されました</h2>
        <p>
          元の記事は変更しません。
          <a href="/admin?collection=draft" target="_blank" rel="noreferrer">
            下書き一覧を別のタブで確認
          </a>
          できます。
        </p>
        <h3>{copy.data.title || "無題の下書き"}</h3>
        <p style={{ whiteSpace: "pre-wrap" }}>{copy.data.body}</p>
        <button
          onClick={() =>
            setLoaded({
              copy: {
                ...copy,
                data: {
                  ...copy.data,
                  target: null,
                  creation: crypto.randomUUID(),
                },
              },
            })
          }
        >
          別の下書きとして復元
        </button>
      </section>
    );
  return <Editor secret={secret} article={article} copy={copy} />;
}
