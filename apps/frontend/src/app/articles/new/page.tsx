import { DraftShelf, Resume } from "@/ui/draft-recovery";
import { one, type Query } from "@/lib/contracts";
import { recoveryKey } from "@/lib/server";
import { Editor } from "@/ui/editor";
export const metadata = { title: "新規記事の投稿", robots: { index: false } };
export default async function NewPage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const secret = await recoveryKey();
  const restore = one((await searchParams).restore);
  return (
    <>
      <h1>{restore ? "下書きの復元" : "新規記事の投稿"}</h1>
      {restore ? (
        <Resume secret={secret} name={restore} key={restore} />
      ) : (
        <>
          <DraftShelf secret={secret} />
          <Editor secret={secret} />
        </>
      )}
    </>
  );
}
