import { afterEach, expect, test, vi } from "vitest";
import { bodyLimit, receive, trustedClient } from "./ingress";
import { transportHeaders } from "./origin";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

test("use the configured HTTPS origin and trust only the normalized ingress field", () => {
  vi.stubEnv("BLOG_ORIGIN", "http://localhost:3000");
  vi.stubEnv("BLOG_TRUST_PROXY", "");
  const headers = new Headers({ "X-Real-IP": "127.0.0.1" });
  expect(transportHeaders(new Headers()).has("Strict-Transport-Security")).toBe(
    false,
  );
  expect(trustedClient(headers)).toBeUndefined();
  vi.stubEnv("BLOG_ORIGIN", "https://blog.example.invalid");
  vi.stubEnv("BLOG_TRUST_PROXY", "1");
  expect(transportHeaders(new Headers()).get("Strict-Transport-Security")).toBe(
    "max-age=31536000",
  );
  expect(trustedClient(headers)).toBe("127.0.0.1");
  expect(
    trustedClient(new Headers({ "X-Forwarded-For": "127.0.0.1" })),
  ).toBeNull();
  headers.append("X-Real-IP", "::1");
  expect(trustedClient(headers)).toBeNull();
});

test("reserve larger bodies for routes with attachments", () => {
  const type = "multipart/form-data";
  expect(bodyLimit("session", type)).toBe(16384);
  expect(bodyLimit("articles/1/comments", type)).toBe(262144);
  expect(bodyLimit("articles", "application/json")).toBe(262144);
  for (const path of ["article_imports", "article_imports/preview"]) {
    expect(bodyLimit(path, type)).toBe(13 * 1024 * 1024);
    expect(bodyLimit(path, "application/json")).toBe(262144);
  }
  expect(bodyLimit("article_exports", type)).toBe(262144);
  for (const path of ["articles", "articles/1", "profile"]) {
    expect(bodyLimit(path, type)).toBe(16777216);
  }
});

test("count actual bytes and cancel incomplete input", async () => {
  const chunks = () =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(2));
        controller.enqueue(new Uint8Array(2));
        controller.close();
      },
    });
  const result = await receive(chunks(), 4, null);
  expect(result).toBeInstanceOf(Blob);
  expect(await receive(chunks(), 3, null)).toBe(413);
  vi.useFakeTimers();
  const cancel = vi.fn<() => void>();
  const stream = new ReadableStream<Uint8Array>({ cancel });
  const waiting = receive(stream, 4, null, 500);
  await vi.advanceTimersByTimeAsync(500);
  expect(await waiting).toBe(408);
  expect(cancel).toHaveBeenCalledOnce();
  expect(stream.locked).toBe(false);
});
