"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { Download, FileCheck2, ImageIcon } from "lucide-react";
import { FormFailure, write } from "@/lib/client";
import {
  articleArchive,
  dateText,
  transferPlan,
  transferResult,
  type Summary,
  type TransferPlan,
  type TransferResult,
} from "@/lib/contracts";
import { useTask, Failure } from "./actions";

type Entry = Pick<
  Summary,
  "id" | "title" | "created_at" | "image_id" | "comment_count"
>;
const maxBytes = 12 * 1024 * 1024;

export function ExportArticles({ items }: { items: Entry[] }) {
  const [selected, select] = useState<number[]>([]);
  const [saved, setSaved] = useState(false);
  const { run, pending, error, clearError } = useTask();
  function choose(ids: number[]) {
    clearError();
    setSaved(false);
    select(ids);
  }
  function download() {
    setSaved(false);
    void run(async () => {
      const archive = await write("article_exports", "POST", articleArchive, {
        article_ids: selected,
      });
      const file = new Blob([JSON.stringify(archive)], {
        type: "application/json",
      });
      if (file.size > maxBytes) {
        throw new FormFailure(
          "12 MiBを超えています。記事を分けて書き出してください。",
          413,
        );
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download =
        "blogapp2019-articles-" +
        new Date().toISOString().replace(/[:.]/g, "-") +
        ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setSaved(true);
    });
  }
  return (
    <>
      <h2>移したい記事を選択</h2>
      <p className="help">
        自分の記事とコメント、表紙、タグ、投稿・更新日時を保存します。選択はこのページ内で有効です。
      </p>
      <fieldset disabled={pending}>
        <legend className="visually-hidden">書き出す記事</legend>
        <label className="check pick-all">
          <input
            type="checkbox"
            checked={selected.length === items.length}
            onChange={(e) =>
              choose(e.target.checked ? items.map((item) => item.id) : [])
            }
          />
          このページをすべて選択（{items.length}件）
        </label>
        {items.map((item) => (
          <label className="check transfer-row" key={item.id}>
            <span className="visually-hidden">書き出す記事</span>
            <input
              type="checkbox"
              checked={selected.includes(item.id)}
              onChange={(e) =>
                choose(
                  e.target.checked
                    ? [...selected, item.id]
                    : selected.filter((id) => id !== item.id),
                )
              }
            />
            <span>
              <strong>{item.title}</strong>
              <span className="transfer-meta">
                {dateText(item.created_at, true)}　コメント {item.comment_count}
                件
                {item.image_id && (
                  <>
                    <ImageIcon size={14} />
                    表紙あり
                  </>
                )}
              </span>
            </span>
          </label>
        ))}
        <p className="help">
          1ファイルは8記事、合計1,000コメント、12
          MiBまで。原文を含むので非公開の場所に保管してください。
        </p>
        <button
          className="primary"
          type="button"
          onClick={download}
          disabled={pending || selected.length === 0}
        >
          <Download size={17} />
          {pending ? "書き出し中…" : selected.length + "件を書き出す"}
        </button>
      </fieldset>
      <Failure error={error} />
      {saved && (
        <output>
          ダウンロードを開始しました。移行先で「記事を移す」→「取り込む」を開き、保存したJSONファイルを選んでください。
        </output>
      )}
    </>
  );
}

function Review({ plan }: { plan: TransferPlan }) {
  return (
    <ul className="transfer-review">
      {plan.items.map((item, index) => (
        <li key={index}>
          {item.existing_id ? (
            <>
              <p className="muted">登録済み・変更なし</p>
              <Link href={"/articles/" + item.existing_id}>
                {item.title}（公開先を確認）
              </Link>
            </>
          ) : (
            <>
              <h3>{item.title}</h3>
              <p className="transfer-meta">
                {dateText(item.created_at, true)}　コメント{" "}
                {item.comments.length}件
              </p>
              <p>
                タグ　{item.tags.join("、") || "なし"}
                {item.update_note && "　／　更新情報に掲載"}
              </p>
              <details>
                <summary>本文・表紙・コメントを確認</summary>
                {item.cover && (
                  <Image
                    alt="取り込む記事の表紙"
                    src={"data:image/webp;base64," + item.cover}
                    width={480}
                    height={300}
                    unoptimized
                  />
                )}
                <pre>{item.body}</pre>
                {item.comments.map((comment, i) => (
                  <blockquote key={i}>
                    <time dateTime={comment.created_at}>
                      {dateText(comment.created_at, true)}
                    </time>
                    <p>{comment.content}</p>
                  </blockquote>
                ))}
              </details>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ImportArticles({
  host,
  author,
}: {
  host: string;
  author: string;
}) {
  const [source, setSource] = useState<File | null>(null);
  const [plan, setPlan] = useState<TransferPlan | null>(null);
  const [result, setResult] = useState<TransferResult | null>(null);
  const [acknowledged, acknowledge] = useState(false);
  const { run, pending, error, clearError } = useTask();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLOutputElement>(null);
  useLayoutEffect(() => {
    if (document.activeElement === document.body) status.current?.focus();
  }, [plan, result]);
  const newCount = plan?.items.filter((item) => !item.existing_id).length ?? 0;

  function reset(file: File | null) {
    clearError();
    setSource(file);
    setPlan(null);
    setResult(null);
    acknowledge(false);
  }
  function check() {
    if (!source) return;
    void run(async () => {
      if (source.size > maxBytes)
        throw new FormFailure(
          "ファイルが12 MiBを超えています。記事を分けて書き出してください。",
          413,
        );
      const data = new FormData();
      data.set("archive", source);
      setPlan(
        await write("article_imports/preview", "POST", transferPlan, data),
      );
    });
  }
  function publish() {
    if (!source || !plan || !newCount || !acknowledged) return;
    const data = new FormData();
    data.set("archive", source);
    data.set("confirmation", plan.confirmation);
    void run(async () => {
      try {
        setResult(await write("article_imports", "POST", transferResult, data));
        router.refresh();
      } catch (failure) {
        reset(source);
        throw failure;
      }
    });
  }
  return (
    <>
      <h2>記事ファイルを取り込む</h2>
      <p className="help">
        自分で書き出したJSONファイル（12
        MiBまで）を選びます。内容を確認するだけでは公開されません。
      </p>
      <label className="transfer-file">
        記事ファイル
        <input
          type="file"
          accept=".json,application/json"
          ref={input}
          disabled={pending}
          onChange={(event) => reset(event.target.files?.[0] ?? null)}
        />
      </label>
      {!plan && (
        <button
          type="button"
          className="primary"
          disabled={!source || pending}
          onClick={check}
        >
          <FileCheck2 size={17} />
          {pending ? "確認中…" : "内容を確認する"}
        </button>
      )}
      <Failure error={error} />
      {plan && !result && (
        <>
          <output ref={status} tabIndex={-1}>
            新しく公開する記事 {newCount}件　登録済み{" "}
            {plan.items.length - newCount}件
          </output>
          <p className="help">
            登録済みの記事は、内容に違いがあっても上書きしません。
          </p>
          <Review plan={plan} />
          {newCount > 0 && (
            <>
              <label className="check transfer-consent">
                <input
                  type="checkbox"
                  disabled={pending}
                  checked={acknowledged}
                  onChange={(e) => acknowledge(e.target.checked)}
                />
                <span>
                  記事とコメントを「{author}」として {host} に公開します
                </span>
              </label>
              <p className="help">
                確認は10分間有効です。本文中のリンクもご確認ください。
              </p>
              <button
                type="button"
                className="primary"
                disabled={pending || !acknowledged}
                onClick={publish}
              >
                {pending ? "公開中…" : newCount + "件を取り込んで公開する"}
              </button>
            </>
          )}
        </>
      )}
      {plan && result && (
        <>
          <output ref={status} tabIndex={-1}>
            {result.items.filter((item) => item.created).length}
            件を公開しました。
          </output>
          <ul className="transfer-review">
            {result.items.map((item, index) => (
              <li key={item.id}>
                <p className="muted">
                  {item.created ? "公開しました" : "登録済み・変更なし"}
                </p>
                <Link href={"/articles/" + item.id}>
                  {plan.items[index].title}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {plan && (
        <button
          type="button"
          className="dark"
          disabled={pending}
          onClick={() => {
            reset(null);
            if (input.current) {
              input.current.value = "";
              input.current.focus();
            }
          }}
        >
          {result || !newCount ? "別のファイルを選ぶ" : "取り込みをやめる"}
        </button>
      )}
    </>
  );
}
