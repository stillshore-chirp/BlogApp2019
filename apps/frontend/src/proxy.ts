import { NextResponse, type NextRequest } from "next/server";
import { transportHeaders } from "./lib/origin";

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV !== "production";
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" +
      nonce +
      "' 'strict-dynamic' https://accounts.google.com" +
      (dev ? " 'unsafe-eval'" : ""),
    "style-src 'self' 'unsafe-inline' https://accounts.google.com",
    "connect-src 'self' https://accounts.google.com" + (dev ? " ws:" : ""),
    "frame-src https://accounts.google.com",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const result = NextResponse.next({ request: { headers } });
  transportHeaders(result.headers);
  result.headers.set("Content-Security-Policy", policy);
  result.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  result.headers.set("X-Content-Type-Options", "nosniff");
  result.headers.set("X-Frame-Options", "DENY");
  result.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  result.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  result.headers.set("Cache-Control", "private, no-store");
  return result;
}
export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico).*)"],
};
