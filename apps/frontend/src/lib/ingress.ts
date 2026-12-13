import { isIP } from "node:net";

export function trustedClient(headers: Headers) {
  if (process.env.BLOG_TRUST_PROXY !== "1") return undefined;
  const ip = headers.get("x-real-ip");
  return ip && !ip.includes("%") && isIP(ip) ? ip : null;
}

export function bodyLimit(route: string, contentType: string | null) {
  if (route === "session") return 16 * 1024;
  if (
    (route === "article_imports" || route === "article_imports/preview") &&
    contentType?.toLowerCase().startsWith("multipart/form-data")
  )
    return 13 * 1024 * 1024;
  if (
    /^(?:profile|articles(?:\/\d+)?)$/.test(route) &&
    contentType?.toLowerCase().startsWith("multipart/form-data")
  )
    return 16 * 1024 * 1024;
  return 256 * 1024;
}

export async function receive(
  stream: ReadableStream<Uint8Array>,
  max: number,
  type: string | null,
  timeout = 15_000,
): Promise<Blob | 408 | 413 | undefined> {
  const reader = stream.getReader();
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    void reader.cancel().catch(() => {});
  }, timeout);
  try {
    let length = 0;
    const chunks: ArrayBuffer[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (expired) return 408;
      if (done) break;
      length += value.byteLength;
      if (length > max) {
        void reader.cancel().catch(() => {});
        return 413;
      }
      if (value.byteLength) chunks.push(value.slice().buffer);
    }
    if (length > 0) return new Blob(chunks, { type: type ?? "" });
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
}
