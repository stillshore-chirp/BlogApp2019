import { afterEach, expect, test, vi } from "vitest";
import {
  draftKey,
  forget,
  remember,
  restore,
  seal,
  type Snapshot,
} from "./draft-copy";

afterEach(() => vi.unstubAllGlobals());
const secret = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
test("a saved copy is bound to both its operator and storage slot", async () => {
  const data: Snapshot = {
    title: "手帖",
    body: "海辺の記録".repeat(4000),
    tags: "散策",
    note: true,
    visibility: "private",
    time: Date.now(),
    creation: crypto.randomUUID(),
    target: { id: 3, version: 2 },
  };
  const key = await draftKey(secret());
  const name = crypto.randomUUID();
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    setItem: (k: string, v: string) => storage.set(k, v),
    getItem: (k: string) => storage.get(k),
    removeItem: (k: string) => storage.delete(k),
  });
  const sealed = await seal(key, name, data);
  remember(name, sealed);
  const copy = await restore(key, name);
  expect(copy.data).toEqual(data);
  await expect(restore(await draftKey(secret()), name)).rejects.toMatchObject({
    name: "OperationError",
  });
  const other = crypto.randomUUID();
  remember(other, sealed);
  await expect(restore(key, other)).rejects.toMatchObject({
    name: "OperationError",
  });
  const next = await seal(key, name, data);
  expect(next).not.toBe(sealed);
  remember(name, next);
  forget(copy);
  const updated = await restore(key, name);
  expect(updated.sealed).toBe(next);
  forget(updated);
  await expect(restore(key, name)).rejects.toThrow("Missing draft");
});
