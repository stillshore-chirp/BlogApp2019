import { test, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

test("client-side components do not read server settings or contact Rails directly", () => {
  const files = readdirSync("src/ui", {
    recursive: true,
    encoding: "utf8",
  }).filter((name) => /\.tsx?$/.test(name));
  expect(files.length).toBeGreaterThan(0);
  const inputs = [
    ...files.map((name) => join("src/ui", name)),
    "src/lib/client.ts",
    "src/lib/contracts.ts",
    "src/lib/draft-copy.ts",
    "src/lib/draft-writer.ts",
  ];
  for (const path of inputs) {
    const source = readFileSync(path, "utf8");
    // Async Server Components may call the server-only data layer.
    const serverComponent =
      path.startsWith("src/ui/") && !source.startsWith('"use client"');
    const forbidden = serverComponent
      ? /process\.env|backend:3001/
      : /process\.env|next\/headers|server-only|backend:3001|lib\/(origin|server)["']|from ["']\.\/(origin|server)["']/;
    expect(source).not.toMatch(forbidden);
  }
  for (const path of ["src/lib/server.ts", "src/app/api/[...path]/route.ts"]) {
    const source = readFileSync(path, "utf8");
    expect(source).toContain("validRoute(");
    expect(source).toContain('cache: "no-store"');
  }
});
