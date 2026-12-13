import { read, recoveryKey, recordId } from "@/lib/server";
import { detail } from "@/lib/contracts";
import { Editor } from "@/ui/editor";
export const metadata = { title: "記事を編集", robots: { index: false } };
export default async function EditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const secret = await recoveryKey();
  const article = await read("articles/" + recordId((await params).id), detail);
  if (article.body === undefined || article.lock_version === undefined)
    throw new Error("ログインを確認してください。");
  return (
    <>
      <h1>記事を編集</h1>
      <Editor secret={secret} key={article.id} article={article} />
    </>
  );
}
