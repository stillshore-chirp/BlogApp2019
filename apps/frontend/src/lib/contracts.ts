import { z } from "zod";

const id = z.number().int().positive().safe();
const count = z.number().int().min(0);
const date = z.iso.datetime({ offset: true });
export const profile = z.object({
  id,
  username: z.string(),
  badge: z.literal("管理者").nullable(),
  profile: z.string(),
  image_id: id.nullable(),
});
export type Profile = z.infer<typeof profile>;
export const sessionInfo = z.object({
  user: profile.nullable(),
  csrf: z.string().min(1),
  client_id: z.string().nullable(),
  local: z.boolean(),
  nonce: z.string().min(1),
  recovery_key: z.string().length(44).nullable(),
});
export type SessionInfo = z.infer<typeof sessionInfo>;
const tag = z.object({ id, name: z.string() });
export const tagSummary = tag.extend({
  article_count: count,
  html: z.string(),
});
export const tagDetail = tag.extend({
  html: z.string(),
  description: z.string().optional(),
});
export const comment = z.object({
  id,
  article_id: id,
  content: z.string(),
  author: profile,
  article: z
    .object({ title: z.string(), author: profile, created_at: date })
    .optional(),
  created_at: date,
});
export const account = profile.extend({
  article_count: count,
  follower_count: count,
  following_count: count,
  following: z.boolean().optional(),
});
export type Account = z.infer<typeof account>;
export const userDetail = account.extend({
  article_count: count,
  comment_count: count,
  like_count: count,
  following_count: count,
  follower_count: count,
  comments: z.array(comment),
  following: z.boolean().optional(),
});
const base = z.object({
  id,
  title: z.string(),
  author: profile,
  excerpt: z.string(),
  image_id: id.nullable(),
  tags: z.array(tag),
  update_note: z.boolean(),
  created_at: date,
  updated_at: date,
  like_count: count,
});
export const summary = base.extend({
  comment_count: count,
  excerpt_html: z.string(),
});
export const detail = base.extend({
  comment_count: count,
  comment_page: count.min(1),
  html: z.string(),
  comments: z.array(comment),
  body: z.string().optional(),
  lock_version: count.optional(),
  bookmarked: z.boolean().optional(),
  liked: z.boolean().optional(),
  publication: z.enum(["published", "private", "draft"]).optional(),
  pending_tags: z.array(z.string()).optional(),
});
export type Summary = z.infer<typeof summary>;
export type Detail = z.infer<typeof detail>;
export function list<T extends z.ZodType>(item: T) {
  return z.object({ items: z.array(item), total: count, page: count.min(1) });
}
export const articles = list(summary);
export const tags = list(tagSummary);
export const people = list(account);
const headline = z.object({ id, title: z.string(), created_at: date });
export const sidebar = z.object({
  newest: z.array(headline),
  updates: z.array(headline),
  commented: z.array(z.object({ id, title: z.string(), count })),
  tags: z.array(tag.extend({ count })),
});
export const preview = z.object({ html: z.string() });
const transferFields = {
  title: z.string(),
  body: z.string(),
  cover: z.string().nullable(),
  tags: z.array(z.string()),
  update_note: z.boolean(),
  created_at: date,
  updated_at: date,
  comments: z.array(
    z.strictObject({ content: z.string(), created_at: date, updated_at: date }),
  ),
};
export const articleArchive = z.strictObject({
  format: z.literal("blogapp2019-articles-v1"),
  entries: z
    .array(z.strictObject({ ...transferFields, key: z.uuid() }))
    .min(1)
    .max(8),
});
export const transferPlan = z.object({
  confirmation: z.string().min(1),
  items: z.array(z.object({ ...transferFields, existing_id: id.nullable() })),
});
export const transferResult = z.object({
  items: z.array(z.object({ id, created: z.boolean() })),
});
export type TransferPlan = z.infer<typeof transferPlan>;
export type TransferResult = z.infer<typeof transferResult>;
export const changed = z.object({ id });
export const empty = z.null();
export type Query = Record<string, string | string[] | undefined>;
export function one(input: string | string[] | undefined) {
  return typeof input === "string" ? input : "";
}
export function pageNumber(input: string | string[] | undefined) {
  return Math.min(Math.max(Number.parseInt(one(input), 10) || 1, 1), 100000);
}
export function validId(value: string) {
  return /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value));
}
export function dateText(value: string, clock = false) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(clock ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(new Date(value));
}
