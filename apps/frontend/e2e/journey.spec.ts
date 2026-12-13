import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync, writeFileSync } from "node:fs";

test("記事を公開し、コメント・画像・検索・閲覧権限を照合する", async ({
  page,
  browser,
}, info) => {
  const screen = info.project.name;
  const title =
    screen === "desktop" ? "雨の日に読み返すノート" : "港町で過ごす午後";
  const author = "日記の筆者";
  const key = process.env.BLOG_E2E_KEY;
  if (!key) throw new Error("Missing isolated browser configuration");
  const errors: string[] = [];
  page.on("pageerror", () => errors.push("browser error"));
  const capture = async (current: Page, name: string) => {
    await current.evaluate(() => document.fonts.ready);
    const overflow = await current.evaluate(() => {
      const delta = document.documentElement.scrollWidth - window.innerWidth;
      return delta <= 0
        ? []
        : [
            String(delta),
            ...Array.from(document.querySelectorAll("body *"))
              .filter(
                (el) =>
                  el.getBoundingClientRect().right > window.innerWidth + 1,
              )
              .slice(0, 10)
              .map((el) => el.tagName + "." + el.className),
          ];
    });
    expect(overflow).toEqual([]);
    await current.screenshot({
      path: "/proof/" + screen + "-" + name + ".png",
      fullPage: false,
      animations: "disabled",
      mask: [current.locator('input[type="password"]')],
    });
  };
  async function access(where: string) {
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    const issues = scan.violations.map((v) => ({
      id: v.id,
      targets: v.nodes.map((n) => n.target),
    }));
    writeFileSync(
      "/proof/" + screen + "-" + where + ".json",
      JSON.stringify(issues),
    );
    expect(issues).toEqual([]);
  }
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const heading = (name: string) =>
    page.getByRole("heading", { name, exact: true });
  const start = await page.goto("/");
  expect(start?.status()).toBe(200);
  expect(start?.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(
    (await page.context().cookies()).filter((c) => c.name === "_blog_session"),
  ).toHaveLength(0);
  await expect(link("新規記事作成")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(link("本文へ移動")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(
    page.getByRole("heading", { level: 1, name: /記事一覧/ }),
  ).toBeVisible();
  const searchTop = await button("検索").boundingBox();
  const masthead = await page.getByRole("banner").boundingBox();
  expect(searchTop!.y).toBeGreaterThanOrEqual(
    masthead!.y + masthead!.height - 1,
  );
  await capture(page, "01-home");
  await access("index");
  await link("ログイン").click();
  const password = page.getByLabel("開発用の鍵");
  await expect(password).toBeVisible();
  await capture(page, "02-login");
  await password.fill(key);
  await button("ログイン").click();
  await expect(link("新規記事作成")).toBeVisible();
  await page.locator(".user-menu > summary").click();
  await link("管理者ツール画面").click();
  await expect(heading("管理画面")).toBeVisible();
  await capture(page, "03-admin");
  await page
    .getByRole("main")
    .getByRole("link", { name: "プロフィールを編集" })
    .click();
  await page.getByLabel("公開名").fill(author);
  await page.getByLabel("自己紹介").fill("散歩と読書の記録。");
  await button("プロフィールを保存").click();
  await expect(heading(author)).toBeVisible();
  await capture(page, "04-author");
  await link("新規記事作成").click();
  await page.getByLabel("タイトル").fill(title);
  const body =
    "## 手帖を開く\n\n小さな机に本を積んで、**今日の一行**を選びました。\n\n- 散歩の記録\n- 読みかけの本";
  await page.getByRole("textbox", { name: "本文", exact: true }).fill(body);
  await page.getByLabel("タグ", { exact: true }).fill("読書, 散歩");
  await page.getByLabel("画像", { exact: true }).setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: await page
      .evaluate(async () => {
        const c = document.createElement("canvas");
        c.width = 640;
        c.height = 360;
        const g = c.getContext("2d")!;
        g.fillStyle = "#e4e2d4";
        g.fillRect(0, 0, 640, 360);
        g.fillStyle = "#de8e4b";
        g.beginPath();
        g.arc(430, 120, 65, 0, Math.PI * 2);
        g.fill();
        for (let i = 0; i < 3; i++) {
          g.fillStyle = ["#8caaad", "#507786", "#2e485e"][i];
          g.beginPath();
          g.moveTo(0, 370);
          for (let x = 0; x < 650; x += 5)
            g.lineTo(x, 194 + i * 58 + Math.sin(x / 91 + i * 3) * 41);
          g.lineTo(645, 370);
          g.fill();
        }
        return c.toDataURL().split(",")[1];
      })
      .then((data) => Buffer.from(data, "base64")),
  });
  const composeTab = page.getByRole("tab", { name: "記述" });
  const previewTab = page.getByRole("tab", { name: "プレビュー" });
  await previewTab.click();
  await expect(heading("手帖を開く")).toBeVisible();
  await expect(previewTab).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(composeTab).toBeFocused();
  await expect(composeTab).toHaveAttribute("aria-selected", "true");
  await page.route(
    "**/api/preview",
    (route) =>
      route.fulfill({
        status: 422,
        json: { error: "本文を確認してください。" },
      }),
    { times: 1 },
  );
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "本文を確認",
  );
  await expect(composeTab).toBeFocused();
  await expect(page.getByLabel("本文", { exact: true })).toHaveValue(body);
  const response = Promise.withResolvers<void>();
  await page.route(
    "**/api/preview",
    async (route) => {
      await response.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await page.keyboard.press("ArrowRight");
  try {
    await expect(previewTab).toBeDisabled();
    if (screen === "desktop") await link("新規記事作成").focus();
  } finally {
    response.resolve();
  }
  await expect(previewTab).toBeEnabled();
  await expect(previewTab).toHaveAttribute("aria-selected", "true");
  if (screen === "desktop") {
    await expect(link("新規記事作成")).toBeFocused();
    await previewTab.click();
  }
  await expect(previewTab).toBeFocused();
  await capture(page, "05-preview");
  await access("editor");
  await expect(page.getByText("下書きを自動保存しました")).toBeVisible();
  await page.route(
    "**/api/articles/*",
    (route) =>
      route.fulfill({
        status: 422,
        json: { error: "入力内容を確認してください。" },
      }),
    { times: 1 },
  );
  await button("上記の内容で投稿する").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "入力内容",
  );
  await page.getByRole("tab", { name: "記述" }).click();
  await expect(
    page.getByRole("textbox", { name: "本文", exact: true }),
  ).toHaveValue(body);
  await expect(page.getByLabel("タイトル")).toHaveValue(title);
  await capture(page, "06-retry");
  await button("上記の内容で投稿する").click();
  await expect(heading(title)).toBeVisible();
  const url = page.url();
  await expect(page.getByAltText("記事の表紙")).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByAltText("記事の表紙")
        .evaluate((el) => (el as HTMLImageElement).naturalWidth),
    )
    .toBe(640);
  await capture(page, "07-published");
  await page.getByLabel("コメントを書く").fill("読み終えたら追記します。");
  await button("コメントする").click();
  await expect(
    page.getByText("読み終えたら追記します。", { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator("#comments").getByRole("link", { name: author }),
  ).toBeVisible();
  await capture(page, "08-comment");
  await page.getByRole("button", { name: /^いいね/ }).click();
  await expect(
    page.getByRole("button", { name: /いいねを取り消す/ }),
  ).toBeVisible();
  await link("記事の編集").click();
  await page.getByLabel("タイトル").fill(title + "・追記");
  await button("編集を登録する").click();
  await expect(heading(title + "・追記")).toBeVisible();
  await capture(page, "09-edited");
  await link("ホーム").click();
  await page
    .getByRole("main")
    .getByRole("link", { name: title + "・追記", exact: true })
    .click();
  const modal = page.getByRole("dialog");
  await expect(modal.getByText("読み終えたら追記します。")).toBeVisible();
  await modal.getByLabel("コメントを書く").fill(title + "の追記");
  await modal.getByRole("button", { name: "コメントする" }).click();
  await expect(modal.getByText(title + "の追記")).toBeVisible();
  await capture(page, "09a-modal-comment");
  await page.keyboard.press("Escape");
  await link("タグ一覧").click();
  await expect(heading("カテゴリタグ一覧")).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "読書", exact: true })
    .click();
  await expect(modal.getByRole("heading", { name: "読書" })).toBeVisible();
  await capture(page, "09b-tag");
  await modal.getByRole("link", { name: "タグの詳細へ" }).first().click();
  await link("説明の編集").click();
  await page
    .getByRole("textbox", { name: "説明（Markdown）" })
    .fill("**読みたい本**の記録");
  await button("説明を保存").click();
  await expect(page.getByText("読みたい本", { exact: true })).toBeVisible();
  await link("アカウント一覧").click();
  await expect(heading("アカウント一覧")).toBeVisible();
  await capture(page, "09c-people");
  await page
    .getByRole("main")
    .getByRole("link", { name: author + "のプロフィール" })
    .click();
  await page.getByRole("link", { name: /投稿コメント/ }).click();
  await expect(page.getByText(title + "の追記", { exact: true })).toBeVisible();
  await capture(page, "09d-posts");
  await page.locator(".user-menu > summary").click();
  await button("ログアウト").click();
  await expect(link("ログイン")).toBeVisible();
  await expect(link("新規記事作成")).toHaveCount(0);
  const card = page
    .getByRole("main")
    .getByRole("link", { name: title + "・追記", exact: true });
  await expect(card).toBeVisible();
  await capture(page, "10-list");
  await page.getByText("検索条件・並び順").click();
  const hint = button("検索方法の説明");
  if (screen === "mobile") await hint.tap();
  else await hint.hover();
  await expect(page.getByRole("tooltip")).toContainText("本文・タグ");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await hint.blur();
  await hint.focus();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("記事を検索").fill("読書");
  await page.getByLabel("検索対象").selectOption("tag");
  await page.getByLabel("並び順").selectOption("commented");
  await button("条件を適用").click();
  await expect(heading("検索結果")).toBeVisible();
  await expect(card).toBeVisible();
  await expect(page.getByLabel("並び順")).toHaveValue("commented");
  await capture(page, "10a-filter");
  await access("search");
  await page.getByLabel("記事を検索").fill("見つからない入力例");
  await button("検索").click();
  await expect(heading("該当する記事がありません")).toBeVisible();
  await capture(page, "11-empty");
  await link("検索を解除").click();
  const profileLink = page
    .getByRole("main")
    .getByRole("link", { name: author + "のプロフィール" })
    .first();
  await profileLink.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("散歩と読書の記録。")).toBeVisible();
  await capture(page, "11a-account");
  await page.keyboard.press("Escape");
  await expect(profileLink).toBeFocused();
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("読み終えたら追記します。")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "コメントする" }),
  ).toHaveCount(0);
  await capture(page, "11b-dialog");
  await dialog.getByRole("link", { name: "記事詳細へ" }).first().click();
  await expect(page).toHaveURL(url);
  await expect(page.getByLabel("コメントを書く")).toHaveCount(0);
  await expect(link("記事の編集")).toHaveCount(0);
  await capture(page, "12-visitor");
  await access("reader");
  const direct = await page.request.get(url);
  expect(direct.status()).toBe(200);
  expect(await direct.text()).toContain(title + "・追記");
  const anon = await browser.newContext({
    javaScriptEnabled: false,
    viewport: info.project.use.viewport,
  });
  const reader = await anon.newPage();
  await reader.goto(url);
  await expect(reader.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /手帖を開く 小さな机に本を積んで、今日の一行を選びました。/,
  );
  await expect(
    reader.getByRole("heading", { name: title + "・追記" }),
  ).toBeVisible();
  await expect(
    reader.locator("#comments").getByRole("link", { name: author }),
  ).toHaveCount(2);
  await expect(
    reader.getByRole("button", { name: "コメントする" }),
  ).toHaveCount(0);
  await capture(reader, "13-direct");
  await anon.close();
  await page.goto(url + "/edit");
  await expect(heading("運営者ログイン")).toBeVisible();
  await page.goto("/admin/transfer");
  await expect(heading("運営者ログイン")).toBeVisible();
  await password.fill(key);
  await button("ログイン").click();
  await expect(link("新規記事作成")).toBeVisible();
  await page.locator(".user-menu > summary").click();
  await link("管理者ツール画面").click();
  await link("記事を移す").click();
  const row = page.getByRole("checkbox", { name: new RegExp(title) });
  await row.focus();
  await page.keyboard.press("Space");
  await expect(row).toBeChecked();
  await capture(page, "14-export");
  await access("export");
  const download = page.waitForEvent("download");
  await button("1件を書き出す").click();
  const archive = await download;
  expect(archive.suggestedFilename()).toMatch(
    /^blogapp2019-articles-.*\.json$/,
  );
  const buffer = readFileSync(await archive.path());
  const file = {
    name: "blogapp2019-articles.json",
    mimeType: "application/json",
    buffer,
  };
  const exported = JSON.parse(buffer.toString("utf8"));
  expect(exported.entries).toHaveLength(1);
  const source = await page.request.get("/api" + new URL(url).pathname);
  const stored = await source.json();
  // Browser form submission can encode textarea line endings as CRLF.
  expect(stored.body.replaceAll(/\r\n/g, "\n")).toBe(body);
  expect(exported.entries[0].body).toBe(stored.body);
  expect(exported.entries[0].comments).toHaveLength(2);
  expect(exported.entries[0].cover).toBeTruthy();

  // Remove only the synthetic post in this disposable stack, then load the exact download.
  await page.goto(url + "/edit");
  page.once("dialog", (dialog) => dialog.accept());
  await button("記事を削除").click();
  await expect(heading("管理画面")).toBeVisible();
  await link("記事を移す").click();
  await link("取り込む").click();
  const input = page.getByLabel("記事ファイル", { exact: true });
  await input.setInputFiles({ ...file, buffer: Buffer.from("{}") });
  await button("内容を確認する").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "読み取れません",
  );
  await input.setInputFiles(file);
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await button("内容を確認する").click();
  await expect(page.getByText(/新しく公開する記事 1件/)).toBeVisible();
  await expect(button("1件を取り込んで公開する")).toBeDisabled();
  await page.getByText("本文・表紙・コメントを確認").click();
  await expect(page.getByAltText("取り込む記事の表紙")).toBeVisible();
  await expect(page.getByRole("blockquote").first()).toContainText(
    "読み終えたら追記します。",
  );
  await access("import");
  await page.getByText("本文・表紙・コメントを確認").click();
  await page.getByRole("checkbox", { name: /記事とコメントを/ }).check();
  await capture(page, "15-import");
  await button("1件を取り込んで公開する").click();
  await expect(page.getByText("1件を公開しました。")).toBeVisible();
  await expect(
    page
      .getByRole("complementary", { name: "サイドバー" })
      .getByText(title + "・追記", { exact: true })
      .first(),
  ).toBeVisible();
  await capture(page, "16-result");
  const destination = await link(title + "・追記").getAttribute("href");
  expect(destination).toMatch(/^\/articles\/\d+$/);
  await button("別のファイルを選ぶ").click();
  await input.setInputFiles(file);
  await button("内容を確認する").click();
  await expect(page.getByText(/新しく公開する記事 0件/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /取り込んで公開する/ }),
  ).toHaveCount(0);
  await capture(page, "17-existing");
  await page.goto(destination!);
  const imported = await page.request.get("/api" + destination);
  expect((await imported.json()).body).toBe(stored.body);
  await expect(heading(title + "・追記")).toBeVisible();
  await expect(
    page.locator("#comments").getByRole("link", { name: author }),
  ).toHaveCount(2);
  await expect(page.getByAltText("記事の表紙")).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("link", { name: "読書", exact: true }),
  ).toBeVisible();
  const draftTitle = title + "・保存用";
  const main = page.getByRole("main");
  await link("新規記事作成").click();
  await page
    .getByLabel("本文", { exact: true })
    .fill("週末の散策を記録します。");
  await page.getByLabel("タグ", { exact: true }).fill("週末の手帖");
  await expect(page.getByText("残り100文字", { exact: true })).toBeVisible();
  await page.getByText("地図リンクを追加").click();
  await page.getByLabel("地名または緯度・経度").fill("架空の公園");
  await button("本文の末尾に追加").click();
  await expect(page.getByLabel("本文", { exact: true })).toBeFocused();
  await page.getByRole("tab", { name: "プレビュー" }).click();
  await expect(
    main.getByRole("link", { name: "架空の公園（Google マップ）" }),
  ).toHaveAttribute(
    "href",
    "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent("架空の公園"),
  );
  await capture(page, "17b-map");
  await page.getByRole("tab", { name: "記述" }).click();
  await page
    .getByLabel("本文", { exact: true })
    .fill("週末の散策を記録します。");
  const tagBox = page.getByLabel("タグ", { exact: true });
  await tagBox.fill("春,夏,秋,冬,散歩,読書");
  await button("下書きに保存").click();
  await expect(tagBox).toBeFocused();
  await expect(main.getByRole("alert")).toContainText("5件まで");
  await capture(page, "17a-correction");
  await tagBox.fill("週末の手帖");
  await button("下書きに保存").click();
  await expect(heading("下書きの記事")).toBeVisible();
  await capture(page, "18-drafts");
  await access("drafts");
  await main
    .locator(".rows li")
    .filter({ hasText: "週末の散策を記録します。" })
    .first()
    .getByRole("link", { name: "続きを書く" })
    .click();
  await expect(page.getByLabel("本文", { exact: true })).toHaveValue(
    "週末の散策を記録します。",
  );
  await expect(page.getByLabel("タグ", { exact: true })).toHaveValue(
    "週末の手帖",
  );
  await page.getByLabel("タイトル").fill(draftTitle);
  await page
    .getByRole("combobox", { name: "公開範囲", exact: true })
    .selectOption("private");
  await button("非公開で保存する").scrollIntoViewIfNeeded();
  await capture(page, "19-save-private");
  await button("非公開で保存する").click();
  await expect(main.getByText("運営者のみ閲覧できます")).toBeVisible();
  const privatePath = new URL(page.url()).pathname;
  const visitor = await browser.newContext();
  expect(
    (
      await visitor.request.get(new URL("/api" + privatePath, page.url()).href)
    ).status(),
  ).toBe(404);
  const privateView = await visitor.newPage();
  await privateView.goto(page.url());
  await expect(privateView.getByText(draftTitle)).toHaveCount(0);
  await visitor.close();
  await page.goto("/admin/transfer");
  await expect(
    page.getByRole("checkbox", { name: new RegExp(draftTitle) }),
  ).toHaveCount(0);
  await page.goto("/admin");
  await link("非公開").click();
  await expect(main.getByText(draftTitle)).toBeVisible();
  await main
    .locator(".rows li")
    .filter({ hasText: draftTitle })
    .getByRole("link", { name: "編集", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "公開範囲", exact: true }),
  ).toHaveValue("private");
  await page
    .getByRole("combobox", { name: "公開範囲", exact: true })
    .selectOption("published");
  await button("この記事を公開する").click();
  await expect(heading(draftTitle)).toBeVisible();
  await expect(page.getByLabel("コメントを書く")).toBeVisible();
  await button("お気に入りに追加").click();
  await expect(button("お気に入りから外す")).toBeVisible();
  await page.goto("/admin");
  await link("お気に入り").click();
  await main.getByRole("link", { name: draftTitle, exact: true }).click();
  await button("お気に入りから外す").click();
  await expect(button("お気に入りに追加")).toBeVisible();
  const active = await (await page.request.get("/api/session")).json();
  for (let i = 1; i <= 8; i++) {
    const comment = await page.request.post(
      "/api" + privatePath + "/comments",
      {
        headers: {
          Origin: new URL(page.url()).origin,
          "X-CSRF-Token": active.csrf,
        },
        data: { comment: { content: "散策の記録・" + i } },
      },
    );
    expect(comment.status()).toBe(201);
  }
  await page.reload();
  await page.getByLabel("コメントを書く").fill("九つ目の記録");
  await button("コメントする").click();
  await expect(page.getByText("九つ目の記録", { exact: true })).toBeVisible();
  await expect(main.locator(".note")).toHaveCount(1);
  await capture(page, "20-comment-page");
  await link("前へ").click();
  await expect(main.locator(".note")).toHaveCount(8);
  await expect(page.getByText("九つ目の記録", { exact: true })).toHaveCount(0);
  await page.goto("/users/" + active.user.id + "?tab=comments");
  await expect(
    main.getByRole("link", { name: /投稿コメント/ }),
  ).toHaveAttribute("aria-current", "page");
  await main
    .locator(".note")
    .filter({ hasText: "九つ目の記録" })
    .filter({ hasText: draftTitle })
    .getByRole("link", { name: /コメントした記事/ })
    .click();
  await expect(heading(draftTitle)).toBeVisible();
  await expect(main.locator(".note")).toHaveCount(1);
  await expect(page.getByText("九つ目の記録", { exact: true })).toBeVisible();
  await access("from-activity");
  const fragment = new URL(page.url()).hash;
  expect(fragment).toMatch(/^#comment-\d+$/);
  await page.goto(privatePath + fragment);
  await expect(main.getByText("九つ目の記録", { exact: true })).toBeVisible();
  await expect(main.locator(".note:target")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("閉じた原稿を復元し、下書きを再開して競合と二重保存を防ぐ", async ({
  page,
  context,
  browser,
}, info) => {
  const key = process.env.BLOG_E2E_KEY;
  if (!key) throw Error("Missing isolated browser configuration");
  const title = "自動保存の試験・" + info.project.name;
  const text = "夕方、川沿いの道を歩いた。";
  const input = (p: Page) => p.getByLabel("本文", { exact: true });
  const saved = (p: Page) =>
    p.getByText("下書きを自動保存しました", { exact: false });
  const shot = async (p: Page, name: string) => {
    await p.evaluate(() => document.fonts.ready);
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await p.screenshot({
      path: "/proof/" + info.project.name + "-draft-" + name + ".png",
      animations: "disabled",
    });
    const audit = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations.map((v) => v.id)).toEqual([]);
  };
  await page.goto("/login");
  await page.getByLabel("開発用の鍵").fill(key);
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page.getByRole("link", { name: "新規記事作成" })).toBeVisible();
  await page.goto("/articles/new");
  await page.getByLabel("タイトル").fill(title);
  await page.getByLabel("タグ", { exact: true }).fill("散策");
  await page.getByLabel("アップデートのお知らせ").check();
  await input(page).fill(text);
  await expect(page.getByText(/このブラウザに保存済み/)).toBeVisible();
  expect(
    await page.evaluate((s) => JSON.stringify(localStorage).includes(s), text),
  ).toBe(false);
  await page.close();

  const reopened = await context.newPage();
  await reopened.goto("/admin?collection=draft");
  await expect(
    reopened.getByRole("heading", { name: "このブラウザの未同期原稿" }),
  ).toBeVisible();
  await shot(reopened, "recover");
  await reopened.getByRole("link", { name: "原稿を復元" }).press("Enter");
  await expect(input(reopened)).toHaveValue(text);
  await expect(reopened.getByLabel("タイトル")).toHaveValue(title);
  await expect(reopened.getByLabel("タグ", { exact: true })).toHaveValue(
    "散策",
  );
  await expect(reopened.getByLabel("アップデートのお知らせ")).toBeChecked();
  await expect(saved(reopened)).toBeVisible();
  await shot(reopened, "saved");
  await reopened.close();

  const editing = await context.newPage();
  await editing.goto("/admin?collection=draft");
  const row = editing.locator(".rows li").filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await expect(editing.getByRole("link", { name: "原稿を復元" })).toHaveCount(
    0,
  );
  await row.getByRole("link", { name: "続きを書く" }).click();
  await expect(input(editing)).toHaveValue(text);
  const url = new URL(editing.url()).pathname;
  const api = "/api" + url.replace(/\/edit$/, "");
  const guest = await browser.newContext();
  expect(
    (await guest.request.get(new URL(api, editing.url()).href)).status(),
  ).toBe(404);
  await guest.close();
  const stale = await context.newPage();
  await stale.goto(url);
  await expect(input(stale)).toHaveValue(text);
  await editing.route("**" + api, (r) => r.abort(), { times: 1 });
  await input(editing).fill(text + " 雨が降った。");
  await expect(
    editing.getByRole("button", { name: "自動保存を再試行" }),
  ).toBeVisible();
  await shot(editing, "retry");
  await editing.getByRole("button", { name: "自動保存を再試行" }).click();
  await expect(saved(editing)).toBeVisible();
  await input(stale).fill("別タブの原稿");
  await expect(stale.getByRole("main").getByRole("alert")).toContainText(
    "変更",
  );
  await stale.close();
  await editing.reload();
  await expect(input(editing)).toHaveValue(text + " 雨が降った。");
  await editing.goto("/admin?collection=draft");
  await editing.getByRole("link", { name: "原稿を復元" }).click();
  await expect(editing.getByText("別タブの原稿")).toBeVisible();
  await editing.getByRole("button", { name: "別の下書きとして復元" }).click();
  await expect(input(editing)).toHaveValue("別タブの原稿");
  await editing.getByLabel("タイトル").fill(title + "・別稿");
  await editing.getByRole("button", { name: "下書きに保存" }).click();
  await expect(row).toHaveCount(2);
  await expect(editing.getByRole("link", { name: "原稿を復元" })).toHaveCount(
    0,
  );
  for (let i = 2; i > 0; i--) {
    await row.first().getByRole("link", { name: "続きを書く" }).click();
    editing.once("dialog", (d) => d.accept());
    await editing.getByRole("button", { name: "記事を削除" }).click();
    await expect(
      editing.getByRole("heading", { name: "管理画面" }),
    ).toBeVisible();
    await editing.goto("/admin?collection=draft");
    await expect(row).toHaveCount(i - 1);
  }
});
