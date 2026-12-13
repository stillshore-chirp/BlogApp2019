"use client";
import Link from "next/link";
import { useLayoutEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";

import { write, FormFailure } from "@/lib/client";
import { changed, preview, type Detail, type Profile } from "@/lib/contracts";
import { DraftWriter, initial } from "@/lib/draft-writer";
import type { Copy, Fields } from "@/lib/draft-copy";
import { Hint } from "./hint";
import { PlaceLink } from "./place-link";
import { Photo, Prose, Avatar, Name } from "./reading";
import { useTask, Failure, Remove } from "./actions";

function Remaining({
  value,
  limit,
  id,
}: {
  value: string;
  limit: number;
  id?: string;
}) {
  const left = limit - value.length;
  return (
    <span className="remaining" id={id}>
      {left < 0
        ? "上限を" + (-left).toLocaleString("ja-JP") + "文字超えています"
        : "残り" + left.toLocaleString("ja-JP") + "文字"}
    </span>
  );
}

function readForm(form: HTMLFormElement, name: "article" | "profile") {
  const data = new FormData(form);
  const image = data.get(name + "[image]");
  if (image instanceof File) {
    if (!image.size) data.delete(name + "[image]");
    else if (image.size > 15 * 1024 * 1024)
      throw new FormFailure("画像は15 MB以内にしてください。", 422);
    else if (data.has(name + "[remove_image]"))
      throw new FormFailure("画像の変更と削除は同時にできません。", 422);
  }
  return data;
}
function Upload({ name, exists }: { name: string; exists: boolean }) {
  return (
    <>
      <label>
        画像
        <input
          type="file"
          name={name + "[image]"}
          accept="image/jpeg,image/png,image/webp,image/gif"
          aria-describedby="upload-help"
        />
      </label>
      <p className="help" id="upload-help">
        JPEG・PNG・WebP・GIF、15 MBまで。静止画として保存します。
      </p>
      {exists && (
        <label className="check">
          <input type="checkbox" name={name + "[remove_image]"} value="1" />
          現在の画像を削除する
        </label>
      )}
    </>
  );
}
export function Editor({
  article,
  secret,
  copy,
}: {
  article?: Detail;
  secret: string;
  copy?: Copy;
}) {
  const canDraft = !article || article.publication === "draft";
  const [visibility, setVisibility] = useState<Fields["visibility"]>(
    copy?.data.visibility ??
      (article?.publication === "private" ? "private" : "published"),
  );
  const tags =
    article?.publication === "draft" || article?.publication === "private"
      ? (article.pending_tags ?? [])
      : (article?.tags.map((t) => t.name) ?? []);
  const [title, setTitle] = useState(copy?.data.title ?? article?.title ?? "");
  const [invalid, setInvalid] = useState<"title" | "body" | "tag_list" | null>(
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [body, setBody] = useState(copy?.data.body ?? article?.body ?? "");
  const [tagText, setTagText] = useState(copy?.data.tags ?? tags.join(", "));
  const [note, setNote] = useState(
    copy?.data.note ?? article?.update_note ?? false,
  );
  const [progress, setProgress] = useState(initial);
  const [writer] = useState(() =>
    canDraft ? new DraftWriter(secret, article, copy, setProgress) : null,
  );
  const sameArticle = !progress.detached;
  const previous = useRef<Fields | null>(null);
  useLayoutEffect(() => writer?.start(), [writer]);
  useLayoutEffect(() => {
    if (!writer) return;
    const fields = { title, body, tags: tagText, note, visibility };
    const last = previous.current;
    previous.current = fields;
    if (!last && !copy) return;
    if (
      last &&
      last.title === title &&
      last.body === body &&
      last.tags === tagText &&
      last.note === note &&
      last.visibility === visibility
    )
      return;
    if (
      !copy &&
      !article &&
      last &&
      !last.title &&
      !last.body &&
      !last.tags &&
      !last.note &&
      !title &&
      !body &&
      !tagText &&
      !note
    )
      return;
    writer.change(fields);
  }, [writer, title, body, tagText, note, visibility, copy, article]);
  const [html, setHtml] = useState<string | null>(null);
  const { run, error, pending, clearError } = useTask();
  const target = article ? "articles/" + article.id : "articles";
  const compose = useRef<HTMLButtonElement>(null),
    previewTab = useRef<HTMLButtonElement>(null);
  const switching = useRef(false);
  useLayoutEffect(() => {
    // The fieldset must be enabled before its tabs can receive focus.
    if (pending || !switching.current) return;
    switching.current = false;
    const active = document.activeElement;
    if (
      active === document.body ||
      active === compose.current ||
      active === previewTab.current
    ) {
      (html === null ? compose : previewTab).current?.focus();
    }
  }, [pending, html, error]);

  useLayoutEffect(() => {
    if (!pending && invalid && error) {
      formRef.current
        ?.querySelector<HTMLElement>('[name="article[' + invalid + ']"]')
        ?.focus();
    }
  }, [pending, invalid, error]);
  function select(writeMode: boolean) {
    if (writeMode) {
      setHtml(null);
      compose.current?.focus();
    } else if (html !== null) {
      previewTab.current?.focus();
    } else {
      void run(async () => {
        switching.current = true;
        setHtml((await write("preview", "POST", preview, { body })).html);
      });
    }
  }
  return (
    <>
      <form
        className="editor"
        ref={formRef}
        onInput={() => {
          if (invalid) {
            setInvalid(null);
            clearError();
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          setInvalid(null);
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          const draft = canDraft && submitter?.getAttribute("value") !== "save";
          void run(async () => {
            const reject = (
              field: "body" | "title" | "tag_list",
              message: string,
            ) => {
              setInvalid(field);
              throw new FormFailure(message, 422);
            };
            if (!draft && !title.trim())
              reject("title", "タイトルを記載してください。");
            if (!draft && !body.trim()) {
              setHtml(null);
              reject("body", "本文を記載してください。");
            }
            const data = readForm(form, "article");
            if (!sameArticle) data.delete("article[remove_image]");
            const names = [
              ...new Set(
                String(data.get("article[tag_list]") ?? "")
                  .split(/[,、]/)
                  .map((t) => t.trim())
                  .filter(Boolean),
              ),
            ];
            if (names.length > 5 && names.some((name) => !tags.includes(name)))
              reject(
                "tag_list",
                "タグは5件までです。不要なタグを外してください。",
              );
            if (names.some((name) => Array.from(name).length > 100))
              reject("tag_list", "タグは1件100文字までです。");
            data.set("article[publication]", draft ? "draft" : visibility);
            data.set(
              "article[update_note]",
              data.has("article[update_note]") ? "1" : "0",
            );
            if (article)
              data.set("article[lock_version]", String(article.lock_version));
            const entry = writer
              ? await writer.submit(data)
              : await write(target, article ? "PATCH" : "POST", changed, data);
            window.location.assign(
              draft ? "/admin?collection=draft" : "/articles/" + entry.id,
            );
          });
        }}
      >
        {writer && (
          <div className="autosave">
            <output>
              {copy ? "復元した原稿です。 " : ""}
              {progress.message}
            </output>
            <Link href="/admin?collection=draft" prefetch={false}>
              下書き一覧
            </Link>
            {progress.localError && (
              <div>
                ブラウザに保存できません。サーバーへの保存を確認してから閉じてください。
              </div>
            )}
            {progress.failure && (
              <div>
                自動保存を完了できません。
                <Failure error={progress.failure} />
                {progress.failure.status !== 409 ? (
                  <button type="button" onClick={writer.retry}>
                    自動保存を再試行
                  </button>
                ) : (
                  <>
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href="/admin?collection=draft"
                    >
                      別のタブで下書きを確認
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            "元の記事は変更しません。画像を除き、この画面の内容を新しい下書きに保存しますか？",
                          )
                        )
                          writer.fork();
                      }}
                    >
                      別の下書きとして保存
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
        <fieldset disabled={pending}>
          <label className="input-group">
            <span>タイトル</span>
            <input
              name="article[title]"
              placeholder="タイトルを記載"
              required
              maxLength={100}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-invalid={invalid === "title"}
              aria-describedby="title-length"
            />
          </label>
          <div className="length-bar">
            <Remaining value={title} limit={100} id="title-length" />
          </div>
          {invalid === "title" && <Failure error={error} />}
          <div className="editor-box">
            <div
              className="pills"
              role="tablist"
              tabIndex={-1}
              aria-label="本文の表示"
              onKeyDown={(e) => {
                if (
                  ["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)
                ) {
                  e.preventDefault();
                  select(
                    e.key === "Home" || (e.key !== "End" && html !== null),
                  );
                }
              }}
            >
              <button
                type="button"
                role="tab"
                id="write-tab"
                aria-controls="write-panel"
                aria-selected={html === null}
                tabIndex={html === null ? 0 : -1}
                ref={compose}
                onClick={() => select(true)}
              >
                記述
              </button>
              <button
                type="button"
                role="tab"
                id="view-tab"
                aria-controls="preview"
                aria-selected={html !== null}
                tabIndex={html === null ? -1 : 0}
                ref={previewTab}
                onClick={() => select(false)}
              >
                プレビュー
              </button>
            </div>
            <div
              id="write-panel"
              role="tabpanel"
              aria-labelledby="write-tab"
              hidden={html !== null}
            >
              <label htmlFor="article-body" className="visually-hidden">
                本文
              </label>
              <textarea
                name="article[body]"
                id="article-body"
                rows={14}
                maxLength={20000}
                placeholder="本文を記載"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                aria-invalid={invalid === "body"}
                aria-describedby="markdown-help"
              />
              <p className="help" id="markdown-help">
                Markdown対応　
                <Remaining value={body} limit={20000} />
              </p>
              {invalid === "body" && <Failure error={error} />}
              <PlaceLink body={body} change={setBody} />
            </div>
            <div
              id="preview"
              role="tabpanel"
              aria-labelledby="view-tab"
              hidden={html === null}
              tabIndex={0}
            >
              {html ? <Prose html={html} /> : <p>本文を入力してください。</p>}
            </div>
          </div>
          <div className="upload">
            {sameArticle && article?.image_id && (
              <Photo id={article.image_id} small />
            )}
            <Upload
              name="article"
              exists={sameArticle && !!article?.image_id}
            />
            {writer && (
              <p className="help">
                画像の変更は「下書きに保存」または投稿時に反映されます。
              </p>
            )}
          </div>
          <label className="input-group">
            <span>タグ</span>
            <input
              name="article[tag_list]"
              placeholder="タグを追加（カンマ区切りで5件まで）"
              aria-invalid={invalid === "tag_list"}
              value={tagText}
              onChange={(e) => setTagText(e.target.value)}
            />
          </label>
          {invalid === "tag_list" && <Failure error={error} />}
          <label className="check update-note">
            <input
              type="checkbox"
              name="article[update_note]"
              value="1"
              checked={note}
              onChange={(e) => setNote(e.target.checked)}
            />
            アップデートのお知らせ
          </label>
          <section className="save-panel" aria-label="記事の保存">
            {canDraft && (
              <div className="draft-action">
                <button type="submit" value="draft" formNoValidate>
                  下書きに保存
                </button>
                <span>途中の原稿は管理画面の「下書き」から再開できます。</span>
              </div>
            )}
            <div className="hint-row">
              <label>
                公開範囲
                <select
                  value={visibility}
                  onChange={(event) =>
                    setVisibility(
                      event.target.value === "private"
                        ? "private"
                        : "published",
                    )
                  }
                >
                  <option value="published">公開</option>
                  <option value="private">非公開</option>
                </select>
              </label>
              <Hint label="公開範囲の説明">
                非公開の記事と下書きは運営者のみ閲覧できます。公開を選ぶと、記事とコメントを誰でも読めます。
              </Hint>
            </div>
            <p className="help">
              {visibility === "private"
                ? "運営者だけが閲覧できます。本番移行の対象には含まれません。"
                : "投稿するとログインなしで読めます。下書きは公開されません。"}
            </p>
            {!invalid && <Failure error={error} />}
            <button type="submit" value="save" className="publish">
              {pending
                ? "処理中…"
                : visibility === "private"
                  ? "非公開で保存する"
                  : article && article.publication !== "published"
                    ? "この記事を公開する"
                    : article
                      ? "編集を登録する"
                      : "上記の内容で投稿する"}
            </button>
          </section>
        </fieldset>
      </form>
      {article && sameArticle && (!writer || !progress.dirty) && (
        <Remove
          path={target}
          label="記事を削除"
          prompt="記事と画像、コメント・いいねを削除します。元に戻せません。削除しますか？"
          version={progress.target?.version ?? article.lock_version}
          back="/admin"
        />
      )}
    </>
  );
}
export function CommentForm({
  id,
  user,
  multiple,
  onChange,
}: {
  id: number;
  user: Profile;
  multiple: boolean;
  onChange?: () => void;
}) {
  const { pending, error, run } = useTask();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [text, setText] = useState("");
  return (
    <form
      className="comment-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const content = new FormData(form).get("comment");
        void run(async () => {
          const note = await write(
            "articles/" + id + "/comments",
            "POST",
            changed,
            {
              comment: { content },
            },
          );
          form.reset();
          setText("");
          setSaved(true);
          if (multiple) {
            window.location.assign(
              "/articles/" + id + "?comment=" + note.id + "#comment-" + note.id,
            );
            return;
          }
          onChange?.();
          router.refresh();
        });
      }}
    >
      <Avatar user={user} />
      <div>
        <Name user={user} />
        <label>
          <span className="visually-hidden">コメントを書く</span>
          <textarea
            name="comment"
            placeholder="コメントを書く..."
            onChange={(event) => {
              setSaved(false);
              setText(event.target.value);
            }}
            maxLength={500}
            required
            rows={3}
            disabled={pending}
          />
        </label>
        <p className="help">
          公開コメント　
          <Remaining value={text} limit={500} />
        </p>
        <Failure error={error} />
        {saved && <output>コメントを投稿しました。</output>}
        <button disabled={pending} type="submit">
          {pending ? "投稿中…" : "コメントする"}
        </button>
      </div>
    </form>
  );
}
export function ProfileForm({ user }: { user: Profile }) {
  const [name, setName] = useState(user.username);
  const [bio, setBio] = useState(user.profile);
  const { pending, error, run } = useTask();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        void run(async () => {
          await write("profile", "PATCH", changed, readForm(form, "profile"));
          window.location.assign("/users/" + user.id);
        });
      }}
    >
      <fieldset disabled={pending}>
        <Avatar user={user} size={64} />
        <label>
          公開名
          <input
            name="profile[username]"
            defaultValue={user.username}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            required
          />
        </label>
        <p className="help">
          <Remaining value={name} limit={100} />
          　過去の記事とコメントにも反映されます。
        </p>
        <label>
          自己紹介
          <textarea
            name="profile[profile]"
            defaultValue={user.profile}
            onChange={(event) => setBio(event.target.value)}
            rows={4}
            maxLength={150}
          />
        </label>
        <p className="help">
          <Remaining value={bio} limit={150} />
        </p>
        <Upload name="profile" exists={!!user.image_id} />
        <Failure error={error} />
        <div className="actions">
          <button className="primary" type="submit">
            {pending ? "保存中…" : "プロフィールを保存"}
          </button>
          <Link href="/admin">キャンセル</Link>
        </div>
      </fieldset>
    </form>
  );
}
export function TagForm({
  id,
  description,
}: {
  id: number;
  description: string;
}) {
  const [text, setText] = useState(description);
  const { pending, error, run } = useTask();
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("description");
          void run(async () => {
            await write("tags/" + id, "PATCH", changed, {
              tag: { description: value },
            });
            window.location.assign("/tags/" + id);
          });
        }}
      >
        <label>
          説明（Markdown）
          <textarea
            name="description"
            rows={10}
            defaultValue={description}
            onChange={(event) => setText(event.target.value)}
            disabled={pending}
            maxLength={20000}
          />
        </label>
        <p className="help">
          <Remaining value={text} limit={20000} />
        </p>
        <Failure error={error} />
        <div className="actions">
          <button className="primary" disabled={pending} type="submit">
            説明を保存
          </button>
          <Link href={"/tags/" + id}>キャンセル</Link>
        </div>
      </form>
      <Remove
        path={"tags/" + id}
        label="タグを削除"
        prompt="すべての記事からこのタグを外して削除します。記事は残ります。削除しますか？"
        back="/tags"
      />
    </>
  );
}
