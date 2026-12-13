import { chromium, test, expect, type Page } from "@playwright/test";
import { mkdtempSync } from "node:fs";
test("ブラウザを終了してから同じプロファイルで未同期の原稿を取り出す", async ({
  baseURL,
}) => {
  const key = process.env.BLOG_E2E_KEY;
  if (!key) throw Error("Missing isolated browser configuration");
  // A private temporary directory inside the disposable browser container.
  const directory = mkdtempSync("/tmp/blog-draft-");
  const launch = () =>
    chromium.launchPersistentContext(directory, { baseURL, locale: "ja-JP" });
  const login = async (p: Page) => {
    await p.goto("/admin?collection=draft");
    await expect(
      p.getByRole("heading", { name: /^(管理画面|運営者ログイン)$/ }),
    ).toBeVisible();
    if (new URL(p.url()).pathname === "/login") {
      await p.getByLabel("開発用の鍵").fill(key);
      await p.getByRole("button", { name: "ログイン", exact: true }).click();
      await expect(p.getByRole("link", { name: "新規記事作成" })).toBeVisible();
    }
  };
  const first = await launch();
  const text = "書きかけの小さな旅行記";
  try {
    const p = await first.newPage();
    p.setDefaultTimeout(12000);
    await login(p);
    await p.goto("/articles/new");
    await p.route("**/api/articles", (r) => r.abort());
    await p.getByLabel("本文", { exact: true }).fill(text);
    await expect(
      p.getByRole("button", { name: "自動保存を再試行" }),
    ).toBeVisible();
  } finally {
    await first.close();
  }
  const second = await launch();
  try {
    const p = await second.newPage();
    p.setDefaultTimeout(12000);
    await login(p);
    await p.goto("/admin?collection=draft");
    const recovery = p.getByRole("link", { name: "原稿を復元" });
    await expect(recovery).toBeVisible();
    const release = Promise.withResolvers<void>();
    let sent = false;
    await p.route(
      "**/api/articles",
      async (r) => {
        sent = true;
        await release.promise;
        await r.continue();
      },
      { times: 1 },
    );
    try {
      await recovery.click();
      const body = p.getByLabel("本文", { exact: true });
      await expect(body).toHaveValue(text);
      await expect
        .poll(() => sent, { message: "新規の自動保存を受信" })
        .toBe(true);
      await body.fill(text + "の続き");
      await p.getByRole("button", { name: "下書きに保存" }).click();
      await expect(body).toBeDisabled();
    } finally {
      release.resolve();
    }
    const row = p.locator(".rows li").filter({ hasText: text });
    await expect(row).toHaveCount(1);
    await row.getByRole("link", { name: "続きを書く" }).click();
    await expect(p.getByLabel("本文", { exact: true })).toHaveValue(
      text + "の続き",
    );
    p.once("dialog", (d) => d.accept());
    await p.getByRole("button", { name: "記事を削除" }).click();
    await expect(p.getByRole("heading", { name: "管理画面" })).toBeVisible();
    await expect(p.getByRole("link", { name: "原稿を復元" })).toHaveCount(0);
  } finally {
    await second.close();
  }
});
