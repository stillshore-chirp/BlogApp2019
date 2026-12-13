import { owner, read, recordId } from "@/lib/server";
import { tagDetail } from "@/lib/contracts";
import { TagForm } from "@/ui/editor";
export const metadata = { title: "タグを編集", robots: { index: false } };
export default async function EditTag({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await owner();
  const tag = await read("tags/" + recordId((await params).id), tagDetail);
  if (tag.description === undefined)
    throw new Error("ログインを確認してください。");
  return (
    <div className="narrow">
      <p className="eyebrow">タグを編集</p>
      <h1># {tag.name}</h1>
      <TagForm id={tag.id} description={tag.description} />
    </div>
  );
}
