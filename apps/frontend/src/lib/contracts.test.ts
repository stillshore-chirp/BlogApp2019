import { describe, test, expect } from "vitest";
import {
  profile,
  sessionInfo,
  dateText,
  validId,
  pageNumber,
  articles,
} from "./contracts";
import { validRoute } from "./origin";
describe("API contract", () => {
  test("only exposes fields used by the UI", () => {
    const user = {
      id: 1,
      username: "著者",
      badge: null,
      profile: "",
      image_id: null,
    };
    expect(profile.parse({ ...user, extra: "unrelated" })).toEqual(user);
    expect(sessionInfo.safeParse({ user }).success).toBe(false);
    expect(articles.safeParse({ items: [{}], total: 1, page: 1 }).success).toBe(
      false,
    );
  });
  test("uses Tokyo time", () => {
    expect(dateText("2026-01-01T15:03:00Z")).toBe("2026/01/02");
  });
  test("rejects ambiguous record IDs", () => {
    for (const input of [
      "a",
      "0",
      "1.2",
      "01",
      "1/2",
      "-1",
      "9007199254740993",
    ])
      expect(validId(input)).toBe(false);
  });
  test("bounds pagination", () => {
    expect(pageNumber("0")).toBe(1);
    expect(pageNumber("100001")).toBe(100000);
    expect(pageNumber(["3"])).toBe(1);
  });
  test("only passes blog API routes", () => {
    for (const path of [
      "articles",
      "articles/1/comments/4",
      "articles/1/bookmark",
      "article_exports",
      "article_imports",
      "article_imports/preview",
      "users/1/follow",
      "preview",
      "session",
      "tags/6",
      "images/5",
      "profile",
    ])
      expect(validRoute(path)).toBe(true);
    for (const path of [
      "",
      "admin",
      "up",
      "articles/1/delete",
      "users/sign_up",
      "session/guest",
      "users/../session",
      "//host",
    ])
      expect(validRoute(path)).toBe(false);
  });
});
