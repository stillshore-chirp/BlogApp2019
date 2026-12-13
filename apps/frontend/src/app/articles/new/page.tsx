import { owner } from "@/lib/server";
import { Editor } from "@/ui/editor";
export const metadata = { title: "新規記事の投稿", robots: { index: false } };
export default async function NewPage() {
  await owner();
  return (
    <>
      <h1>新規記事の投稿</h1>
      <Editor />
    </>
  );
}
