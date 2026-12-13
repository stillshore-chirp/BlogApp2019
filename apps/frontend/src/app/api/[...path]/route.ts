import type { NextRequest } from "next/server";
import {
  apiHost,
  upstreamHeaders,
  validRoute,
  site,
  transportHeaders,
} from "@/lib/origin";
import { bodyLimit, receive, trustedClient } from "@/lib/ingress";

let activeBodies = 0;
function responseHeaders() {
  return transportHeaders(
    new Headers({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    }),
  );
}
function problem(status: number, error: string) {
  return Response.json({ error }, { status, headers: responseHeaders() });
}
async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const route = path.join("/");
  if (!validRoute(route)) return problem(404, "ページが見つかりません。");
  const headers = upstreamHeaders(request.cookies.get("_blog_session")?.value);
  const method = request.method;
  if (method !== "GET" && method !== "HEAD") {
    const origin = site().origin;
    if (request.headers.get("origin") !== origin)
      return problem(403, "接続元を確認できません。");
    const address = trustedClient(request.headers);
    if (address === null)
      return problem(503, "接続を確認できません。時間をおいてお試しください。");
    if (address) headers.set("X-Blog-Client-IP", address);
    headers.set("Origin", origin);
    headers.set("X-CSRF-Token", request.headers.get("X-CSRF-Token") ?? "");
    const type = request.headers.get("content-type");
    if (type && !/^(application\/json|multipart\/form-data)(?:;|$)/i.test(type))
      return problem(415, "対応していない形式です。");
    if (type) headers.set("Content-Type", type);
  }
  const stream = request.body;
  if (stream && activeBodies >= 4)
    return problem(
      503,
      "処理が混み合っています。しばらくしてからお試しください。",
    );
  if (stream) activeBodies++;
  try {
    let body: BodyInit | undefined;
    if (stream) {
      const type = headers.get("Content-Type");
      const max = bodyLimit(route, type);
      const size = request.headers.get("content-length");
      const payload =
        size !== null && Number(size) > max
          ? 413
          : await receive(stream, max, type);
      if (payload === 413)
        return problem(
          413,
          route.startsWith("article_imports")
            ? "記事ファイルは12 MiB以内にしてください。"
            : "入力サイズが上限を超えています。画像は15 MB以内にしてください。",
        );
      if (payload === 408)
        return problem(
          408,
          "受信時間を超えました。接続を確認して再送してください。",
        );
      body = payload;
    }
    const url = new URL("/api/" + route, apiHost);
    url.search = request.nextUrl.search;
    const upstream = await fetch(url, {
      method,
      headers,
      body,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(18000),
    });
    if (upstream.status >= 300 && upstream.status < 400)
      return problem(502, "接続先を確認してください。");
    const response = responseHeaders();
    for (const key of ["content-type", "content-disposition", "retry-after"]) {
      const value = upstream.headers.get(key);
      if (value) response.set(key, value);
    }
    for (const cookie of upstream.headers.getSetCookie()) {
      if (cookie.startsWith("_blog_session="))
        response.append("Set-Cookie", cookie);
    }
    if (upstream.status >= 500)
      return problem(
        503,
        "接続できません。しばらく待ってから再度お試しください。",
      );
    return new Response(upstream.body, {
      status: upstream.status,
      headers: response,
    });
  } catch {
    return problem(
      502,
      "通信が中断しました。別のタブで保存状態をご確認ください。",
    );
  } finally {
    if (stream) activeBodies--;
  }
}
export { forward as GET, forward as POST, forward as PATCH, forward as DELETE };
