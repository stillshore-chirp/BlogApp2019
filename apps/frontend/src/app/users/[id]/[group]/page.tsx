import { notFound, redirect } from "next/navigation";
import { recordId } from "@/lib/server";
import { type Query, pageNumber } from "@/lib/contracts";
export default async function Following({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; group: string }>;
  searchParams: Promise<Query>;
}) {
  const { id, group } = await params;
  if (group !== "followers" && group !== "following") notFound();
  redirect(
    "/users/" +
      recordId(id) +
      "?tab=" +
      group +
      "&page=" +
      pageNumber((await searchParams).page),
  );
}
