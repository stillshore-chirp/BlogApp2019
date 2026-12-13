import Link from "next/link";
import { ArrowLeft, Download, Upload } from "lucide-react";
import { owner, read } from "@/lib/server";
import { site } from "@/lib/origin";
import { articles, pageNumber, type Query } from "@/lib/contracts";
import { Blank, Pager } from "@/ui/reading";
import { ExportArticles, ImportArticles } from "@/ui/transfer";

export const metadata = { title: "記事を移す", robots: { index: false } };

export default async function Transfer({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const person = await owner();
  const query = await searchParams;
  const importing = query.mode === "import";
  const host = site().host;
  const data = importing
    ? null
    : await read(
        "articles",
        articles,
        new URLSearchParams({
          user: String(person.id),
          page: String(pageNumber(query.page)),
        }),
      );
  return (
    <section className="narrow transfer">
      <Link href="/admin" className="transfer-back">
        <ArrowLeft size={16} /> 管理画面に戻る
      </Link>
      <h1>記事を移す</h1>
      <p>移行元でファイルを保存し、移行先の管理画面で取り込みます。</p>
      <nav aria-label="記事の移行" className="transfer-nav">
        <Link
          href="/admin/transfer"
          aria-current={!importing ? "page" : undefined}
        >
          <Download size={17} /> 書き出す
        </Link>
        <Link
          href="/admin/transfer?mode=import"
          aria-current={importing ? "page" : undefined}
        >
          <Upload size={17} /> 取り込む
        </Link>
      </nav>
      <p className="transfer-location">
        {importing ? "公開先" : "移行元"} <strong>{host}</strong>　投稿者{" "}
        <strong>{person.username}</strong>
      </p>
      {data ? (
        data.items.length ? (
          <>
            <ExportArticles
              key={data.page}
              items={data.items.map(
                ({ id, title, created_at, comment_count, image_id }) => ({
                  id,
                  title,
                  created_at,
                  comment_count,
                  image_id,
                }),
              )}
            />
            <Pager path="/admin/transfer" page={data.page} total={data.total} />
          </>
        ) : (
          <Blank title="書き出せる記事はありません">
            <Link href="/articles/new">記事を書く</Link>
          </Blank>
        )
      ) : (
        <ImportArticles host={host} author={person.username} />
      )}
    </section>
  );
}
