import { type Query, pageNumber } from "@/lib/contracts";
import { People } from "@/ui/people";
export const metadata = { title: "アカウント一覧" };
export default async function Users({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  return (
    <>
      <h1>アカウント一覧</h1>
      <People page={pageNumber((await searchParams).page)} />
    </>
  );
}
