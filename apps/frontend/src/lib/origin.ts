export const apiHost = "http://backend:3001";
export function transportHeaders(headers: Headers) {
  if (site().protocol === "https:")
    headers.set("Strict-Transport-Security", "max-age=31536000");
  return headers;
}
export function site() {
  const url = new URL(process.env.BLOG_ORIGIN || "http://localhost:3000");
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["127.0.0.1", "localhost"].includes(url.hostname)
    )
  )
    throw new Error("外部接続にはHTTPSが必要です。");
  return url;
}
export function upstreamHeaders(cookie?: string) {
  const url = site();
  const headers = new Headers({
    Accept: "application/json",
    "X-Forwarded-Host": url.host,
    "X-Forwarded-Proto": url.protocol.slice(0, -1),
  });
  if (cookie)
    headers.set("Cookie", "_blog_session=" + encodeURIComponent(cookie));
  return headers;
}
export function validRoute(path: string) {
  if (
    ["article_exports", "article_imports", "article_imports/preview"].includes(
      path,
    )
  )
    return true;
  return /^(sidebar|session|profile|preview|images\/[1-9]\d{0,17}|users(?:\/[1-9]\d{0,17}(?:\/follow)?)?|tags(?:\/[1-9]\d{0,17})?|articles(?:\/[1-9]\d{0,17}(?:\/(?:like|bookmark|comments(?:\/[1-9]\d{0,17})?))?)?)$/.test(
    path,
  );
}
