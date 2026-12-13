import { cache } from "react";
import { read, recordId, viewer } from "@/lib/server";
import { detail } from "@/lib/contracts";
import { Article } from "@/ui/dialogs";
type Props = { params: Promise<{ id: string }> };
const entry = cache((id: string) => read("articles/" + recordId(id), detail));
export async function generateMetadata({ params }: Props) {
  const a = await entry((await params).id);
  if (a.publication && a.publication !== "published")
    return { title: "公開前の記事", robots: { index: false, follow: false } };
  return { title: a.title, description: a.excerpt };
}
export default async function ArticlePage({ params }: Props) {
  const [a, user] = await Promise.all([entry((await params).id), viewer()]);
  return (
    <>
      <p className="title">記事詳細</p>
      <div className="story-page">
        <Article article={a} user={user} />
      </div>
    </>
  );
}
