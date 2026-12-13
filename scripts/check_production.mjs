// Run inside the isolated Next.js container. Never print cookies or response bodies.
import { performance } from "node:perf_hooks";
const origin = "https://blog.example.invalid";
const request = (path, options) => fetch("http://127.0.0.1:3000" + path, { ...options, redirect: "manual", signal: AbortSignal.timeout(8000) });
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function secure(response) {
  check(response.headers.get("Strict-Transport-Security") === "max-age=31536000", "Public HSTS policy");
  check(response.headers.get("Cache-Control")?.includes("no-store"), "No shared cache");
  check(response.headers.get("X-Content-Type-Options") === "nosniff", "No MIME sniffing");
}
const home = await request("/");
secure(home);
secure(await request("/login"));
secure(await request("/api/articles"));
check(home.ok && home.headers.get("Content-Security-Policy")?.includes("frame-ancestors 'none'") && !home.headers.has("Set-Cookie"), "Public page headers");
check((await home.text()).includes("新着記事一覧"), "Server rendered home");
const session = await request("/api/session");
secure(session);
check(session.ok && session.headers.get("Cache-Control")?.includes("no-store"), "Private session headers");
const cookie = session.headers.get("Set-Cookie") || "";
for (const rule of [/^_blog_session=/, /; *secure/i, /; *httponly/i, /; *samesite=lax/i]) {
  check(rule.test(cookie), "Production cookie policy");
}
const data = await session.json();
check(data.user === null && !data.local && data.client_id && data.csrf, "Production login state");
const post = (headers) => request("/api/articles", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin, "X-Real-IP": "127.0.0.1", Cookie: cookie.split(";")[0], ...headers }, body: "{}" });
const unverified = await post({"X-Real-IP": ""});
secure(unverified);
check(unverified.status === 503, "Trusted ingress required");
check((await post({})).status === 403, "CSRF required");
check((await post({"X-CSRF-Token": data.csrf})).status === 401, "Public read only");
check((await post({Origin: "https://other.example.invalid"})).status === 403, "Origin required");
const times = [];
for (let i = 0; i < 25; i++) {
  const start = performance.now();
  const response = await request("/api/articles");
  check(response.ok && (await response.json()).items.length === 0, "Disposable article index");
  times.push(performance.now() - start);
}
const p95 = times.sort((a,b) => a-b)[Math.ceil(times.length * 0.95) - 1];
console.log("Article API, empty DB, 25 sequential requests, p95 ms:", Math.ceil(p95));
check(p95 < 1000, "Article API exceeded one second");
console.log("Production verification passed");
