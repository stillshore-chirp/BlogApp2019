import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ZodType } from "zod";
import { sessionInfo, validId } from "./contracts";
import { apiHost, upstreamHeaders, validRoute } from "./origin";

export function recordId(value: string) {
  if (!validId(value)) notFound();
  return value;
}

export async function read<T>(
  path: string,
  schema: ZodType<T>,
  params?: URLSearchParams,
) {
  if (!validRoute(path)) notFound();
  const headers = upstreamHeaders(
    (await cookies()).get("_blog_session")?.value,
  );
  const url = new URL("/api/" + path, apiHost);
  if (params) url.search = params.toString();
  const result = await fetch(url, {
    headers,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (result.status === 404) notFound();
  if (!result.ok) throw new Error("ブログを読み込めませんでした。");
  const parsed = schema.safeParse(await result.json());
  if (!parsed.success)
    throw new Error("表示データの形式を確認できませんでした。");
  return parsed.data;
}
const current = cache(async () => {
  if (!(await cookies()).has("_blog_session")) return null;
  return read("session", sessionInfo);
});
export const viewer = cache(async () => (await current())?.user ?? null);
export async function recoveryKey() {
  const info = await current();
  if (!info?.user || !info.recovery_key) redirect("/login");
  return info.recovery_key;
}
export async function owner() {
  const user = await viewer();
  if (!user) redirect("/login");
  return user;
}
