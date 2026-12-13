import { z } from "zod";
import { sessionInfo } from "./contracts";

export class FormFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
) {
  const result = await fetch("/api/" + path, {
    ...init,
    cache: "no-store",
    credentials: "same-origin",
    redirect: "error",
    signal: init.signal
      ? AbortSignal.any([init.signal, AbortSignal.timeout(20000)])
      : AbortSignal.timeout(20000),
  });
  const data: unknown =
    result.status === 204 ? null : await result.json().catch(() => null);
  if (!result.ok) {
    const info = z.object({ error: z.string() }).safeParse(data);
    const message =
      result.status === 429
        ? "操作が続いています。1分後にお試しください。"
        : info.success
          ? info.data.error
          : "通信できませんでした。接続を確認してください。";
    throw new FormFailure(message, result.status);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success)
    throw new FormFailure(
      "結果を確認できません。別のタブで保存状態をご確認ください。",
      502,
    );
  return parsed.data;
}
export function session() {
  return request("session", sessionInfo);
}
export async function write<T>(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  schema: z.ZodType<T>,
  payload?: FormData | Record<string, unknown>,
  csrf?: string,
) {
  const key = csrf ?? (await session()).csrf;
  const headers = new Headers({ "X-CSRF-Token": key });
  const multipart = payload instanceof FormData;
  if (!multipart && payload) headers.set("Content-Type", "application/json");
  return request(path, schema, {
    method,
    headers,
    body: multipart ? payload : payload ? JSON.stringify(payload) : undefined,
  });
}
