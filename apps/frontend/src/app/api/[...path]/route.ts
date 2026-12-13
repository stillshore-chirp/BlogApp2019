import type { NextRequest } from "next/server";
import { apiHost, upstreamHeaders, validRoute, site } from "@/lib/origin";
const MAX = 16 * 1024 * 1024;
function problem(status: number, error: string) {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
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
    headers.set("Origin", origin);
    headers.set("X-CSRF-Token", request.headers.get("X-CSRF-Token") ?? "");
    const type = request.headers.get("content-type");
    if (type && !/^(application\/json|multipart\/form-data)(?:;|$)/i.test(type))
      return problem(415, "対応していない形式です。");
    if (type) headers.set("Content-Type", type);
  }
  try {
    let body: BodyInit | undefined;
    if (request.body) {
      const size = request.headers.get("content-length");
      if (size !== null && Number(size) > MAX)
        return problem(413, "画像は15 MB以内にしてください。");
      const reader = request.body.getReader();
      let length = 0;
      const chunks: ArrayBuffer[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > MAX) {
          await reader.cancel();
          return problem(413, "画像は15 MB以内にしてください。");
        }
        chunks.push(value.slice().buffer);
      }
      if (length > 0)
        body = new Blob(chunks, { type: headers.get("Content-Type") ?? "" });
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
    const response = new Headers({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    });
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
  }
}
export { forward as GET, forward as POST, forward as PATCH, forward as DELETE };
