import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFileSync } from "node:fs";

test("8件のカード、改ページ、戻り先と幅別の配置を確認する", async ({
  page,
}) => {
  const base = "http://localhost:3000";
  const get = async () => {
    const r = await page.request.get("/api/session");
    return (await r.json()) as { csrf: string };
  };
  const login = await page.request.post("/api/session", {
    headers: { Origin: base, "X-CSRF-Token": (await get()).csrf },
    data: { credential: process.env.BLOG_E2E_KEY },
  });
  expect(login.ok()).toBe(true);
  const headers = { Origin: base, "X-CSRF-Token": (await get()).csrf };
  const titles = [
    "海辺の図書館",
    "暮らしのメモ",
    "写真を整理する",
    "古い本を手に取って",
    "散歩道を描く",
    "夜の竹林",
    "電車で読む短編",
    "小さな道具の手入れ",
    "タグとコメントの使い方",
  ];
  for (const [index, title] of titles.entries()) {
    const r = await page.request.post("/api/articles", {
      headers,
      data: {
        article: {
          title,
          body:
            "**" +
            title +
            "**\n\n日々の小さな発見を手帖にまとめました。\n\n- 朝の記録\n- 夕方の覚え書き",
          tag_list: index % 2 ? "記録, 暮らし" : "日記, 記録",
          update_note: index === 8,
        },
      },
    });
    expect(r.status()).toBe(201);
  }
  await page.goto("/home");
  const entries = page.locator("main .entry");
  await expect(entries).toHaveCount(8);
  await expect(
    page.getByRole("heading", { name: "新着記事一覧" }),
  ).toBeVisible();
  const expected = [
    [1440, 4],
    [1024, 3],
    [768, 3],
    [620, 2],
    [390, 1],
    [320, 1],
  ];
  for (const [width, columns] of expected) {
    await page.setViewportSize({ width, height: width > 700 ? 950 : 844 });
    await page.evaluate(() => document.fonts.ready);
    const boxes = await entries.evaluateAll((list) =>
      list.map((node) => node.getBoundingClientRect().top),
    );
    expect(boxes.filter((y) => y === boxes[0])).toHaveLength(columns);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({ path: "/proof/cards-" + width + ".png" });
  }
  await page.context().clearCookies();
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/home");
  await expect(page.getByRole("link", { name: "ログイン" })).toBeVisible();
  await expect(entries).toHaveCount(8);
  await page.screenshot({ path: "/proof/visitor-grid.png" });
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const violations = audit.violations.map((item) => ({
    id: item.id,
    selectors: item.nodes.map((n) => n.target),
  }));
  writeFileSync("/proof/cards.json", JSON.stringify(violations));
  expect(violations).toEqual([]);
  await page.getByRole("link", { name: "次へ" }).click();
  await expect(
    page.getByRole("main").getByRole("link", { name: "海辺の図書館" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "前へ" }).click();
  await expect(entries).toHaveCount(8);
  await page.getByRole("button", { name: "アプリ概要(README.md)" }).click();
  await expect(page.getByRole("dialog", { name: "アプリ概要" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("main")
    .getByRole("link", { name: titles.at(-1), exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: /タグとコメント/ }),
  ).toBeVisible();
  await page.screenshot({ path: "/proof/cards-dialog.png" });
  await dialog.getByRole("button", { name: "閉じる" }).first().click();
  await expect(dialog).not.toBeVisible();
});
