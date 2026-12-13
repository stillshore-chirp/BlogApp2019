import { cache } from "react";
import { read, recordId, viewer } from "@/lib/server";
import { detail, pageNumber, one, validId, type Query } from "@/lib/contracts";
import { Article } from "@/ui/dialogs";
type Props = { params: Promise<{ id: string }>; searchParams: Promise<Query> };
const load = cache((id: string, params: string) =>
  read("articles/" + recordId(id), detail, new URLSearchParams(params)),
);
async function entry({ params, searchParams }: Props) {
  const input = await searchParams;
  const target = one(input.comment);
  return load(
    (await params).id,
    validId(target) ? "comment=" + target : "page=" + pageNumber(input.page),
  );
}
export async function generateMetadata(props: Props) {
  const a = await entry(props);
  if (a.publication && a.publication !== "published")
    return { title: "公開前の記事", robots: { index: false, follow: false } };
  return { title: a.title, description: a.excerpt };
}
export default async function ArticlePage(props: Props) {
  const [a, user] = await Promise.all([entry(props), viewer()]);
  return (
    <>
      <p className="title">記事詳細</p>
      <div className="story-page">
        <Article article={a} user={user} />
      </div>
    </>
  );
}
