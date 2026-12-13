import { z } from "zod";

const snapshot = z.object({
  title: z.string(),
  body: z.string(),
  tags: z.string(),
  note: z.boolean(),
  visibility: z.enum(["private", "published"]),
  target: z
    .object({
      id: z.number().int().positive(),
      version: z.number().int().nonnegative(),
    })
    .nullable(),
  creation: z.uuid(),
  time: z.number().int().positive(),
});
export type Snapshot = z.infer<typeof snapshot>;
export type Fields = Pick<
  Snapshot,
  "title" | "body" | "tags" | "note" | "visibility"
>;
export type Copy = { name: string; sealed: string; data: Snapshot };

const prefix = "blog.draft.v1.";
const bytes = (data: string) =>
  Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
const encode = (data: Uint8Array) => {
  let raw = "";
  for (let i = 0; i < data.length; i += 8192)
    raw += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(raw);
};
export function draftKey(secret: string) {
  return crypto.subtle.importKey("raw", bytes(secret), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
function algorithm(name: string, iv: Uint8Array<ArrayBuffer>) {
  return {
    name: "AES-GCM",
    iv,
    additionalData: new TextEncoder().encode(prefix + name),
  };
}
export async function seal(key: CryptoKey, name: string, data: Snapshot) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    algorithm(name, iv),
    key,
    new TextEncoder().encode(JSON.stringify(data)),
  );
  return encode(iv) + encode(new Uint8Array(cipher));
}
export function remember(name: string, sealed: string) {
  localStorage.setItem(prefix + name, sealed);
}
export function forget(copy: Pick<Copy, "name" | "sealed">) {
  if (localStorage.getItem(prefix + copy.name) === copy.sealed)
    localStorage.removeItem(prefix + copy.name);
}
export async function restore(key: CryptoKey, name: string): Promise<Copy> {
  if (!z.uuid().safeParse(name).success) throw Error("Invalid draft");
  const sealed = localStorage.getItem(prefix + name);
  if (!sealed) throw Error("Missing draft");
  const plain = await crypto.subtle.decrypt(
    algorithm(name, bytes(sealed.slice(0, 16))),
    key,
    bytes(sealed.slice(16)),
  );
  return {
    name,
    sealed,
    data: snapshot.parse(JSON.parse(new TextDecoder().decode(plain))),
  };
}
export async function copies(secret: string) {
  const key = await draftKey(secret);
  const list: Copy[] = [];
  for (const name of Object.keys(localStorage)) {
    if (!name.startsWith(prefix)) continue;
    try {
      list.push(await restore(key, name.slice(prefix.length)));
    } catch {
      // An unreadable entry may belong to a different operator. Never delete it.
      continue;
    }
  }
  return list.sort((a, b) => b.data.time - a.data.time);
}
