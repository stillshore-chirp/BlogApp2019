import { z } from "zod";
import { changed, type Detail } from "./contracts";
import { FormFailure, session, write } from "./client";
import {
  draftKey,
  forget,
  remember,
  seal,
  type Copy,
  type Fields,
  type Snapshot,
} from "./draft-copy";

const saved = changed.extend({
  lock_version: z.number().int().nonnegative(),
  publication: z.literal("draft"),
});
type Target = Snapshot["target"];
export type Progress = {
  message: string;
  detached?: boolean;
  dirty?: boolean;
  localError?: boolean;
  failure?: FormFailure;
  target: Target;
};
const waiting = "下書きを自動保存します";
export const initial: Progress = { message: waiting, target: null };

// One writer per mounted editor. Only a confirmed server response advances
// the destination and its lock version. Manual writes join the same queue.
export class DraftWriter {
  private key?: Promise<CryptoKey | undefined>;
  private name = "";
  private creation = "";
  private revision = 0;
  private persisted = 0;
  private latest?: Fields;
  private local?: { name: string; sealed: string };
  private localRevision = 0;
  private alarm?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private paused = false;
  private mounted = false;
  private started = 0;
  private state: Progress;
  private original?: Copy;

  constructor(
    private secret: string,
    article: Detail | undefined,
    copy: Copy | undefined,
    private report: (s: Progress) => void,
  ) {
    this.state = {
      message: waiting,
      target: article
        ? { id: article.id, version: article.lock_version! }
        : null,
    };
    this.original = copy;
    this.creation = copy?.data.creation ?? "";
  }
  start() {
    this.mounted = true;
    this.name ||= crypto.randomUUID();
    this.creation ||= crypto.randomUUID();
    this.key ??= Promise.resolve()
      .then(() => draftKey(this.secret))
      .catch(() => {
        this.update({ localError: true });
        return undefined;
      });
    window.addEventListener("online", this.retry);
    if (this.revision > this.persisted) this.queue();
    return () => {
      this.mounted = false;
      clearTimeout(this.alarm);
      window.removeEventListener("online", this.retry);
      window.removeEventListener("beforeunload", this.warn);
    };
  }
  private warn = (e: BeforeUnloadEvent) => {
    e.preventDefault();
    e.returnValue = true;
  };
  private update(patch: Partial<Progress>) {
    this.state = { ...this.state, ...patch };
    if (this.mounted) this.report(this.state);
  }
  change(fields: Fields) {
    this.latest = fields;
    this.revision++;
    this.update({ dirty: true, message: "保存中…" });
    window.addEventListener("beforeunload", this.warn);
    void this.backup();
    this.queue();
  }
  private async backup() {
    const version = this.revision;
    const data = {
      ...this.latest!,
      target: this.state.target,
      creation: this.creation,
      time: Date.now(),
    };
    try {
      const key = await this.key;
      if (!key) return;
      const sealed = await seal(key, this.name, data);
      if (
        version !== this.revision ||
        version <= this.persisted ||
        data.target !== this.state.target
      )
        return;
      remember(this.name, sealed);
      this.local = { name: this.name, sealed };
      if (this.original) forget(this.original);
      this.original = undefined;
      this.localRevision = version;
      window.removeEventListener("beforeunload", this.warn);
      this.update({
        localError: false,
        message: "このブラウザに保存済み・同期待ち",
      });
    } catch {
      if (version === this.revision && version > this.persisted)
        this.update({ localError: true });
    }
  }
  private queue() {
    if (
      this.paused ||
      this.active ||
      !this.mounted ||
      this.persisted === this.revision ||
      this.state.failure?.status === 409
    )
      return;
    this.started ||= Date.now();
    clearTimeout(this.alarm);
    this.alarm = setTimeout(
      this.flush,
      Math.min(1800, Math.max(0, this.started + 10000 - Date.now())),
    );
  }
  fork() {
    if (
      this.active ||
      this.paused ||
      this.state.failure?.status !== 409 ||
      !this.latest
    )
      return;
    this.creation = crypto.randomUUID();
    this.update({ target: null, detached: true, failure: undefined });
    this.change(this.latest);
    this.flush();
  }
  retry = () => {
    if (this.state.failure?.status !== 409) this.flush();
  };
  private flush = () => {
    if (
      this.paused ||
      this.active ||
      !this.mounted ||
      this.persisted === this.revision ||
      !this.latest
    )
      return;
    clearTimeout(this.alarm);
    this.started = 0;
    const version = this.revision;
    const { title, body, tags, note } = this.latest;
    const data = new FormData();
    for (const [k, v] of Object.entries({
      title,
      body,
      tag_list: tags,
      update_note: note ? "1" : "0",
      publication: "draft",
    }))
      data.set("article[" + k + "]", v);
    this.active = this.send(data, saved)
      .then((result) => {
        this.update({
          target: { id: result.id, version: result.lock_version },
          failure: undefined,
        });
        this.confirm(version);
        if (version < this.revision) void this.backup();
      })
      .catch((e) => {
        const failure =
          e instanceof FormFailure
            ? e
            : new FormFailure("接続を確認し、再試行してください。", 0);
        this.update({
          failure,
          message:
            this.localRevision === this.revision
              ? "このブラウザに保存済み・未同期"
              : "サーバーに保存できませんでした",
        });
      })
      .finally(() => {
        this.active = undefined;
        if (version < this.revision) this.queue();
      });
  };
  private async send<T>(data: FormData, schema: z.ZodType<T>) {
    const target = this.state.target;
    if (target) data.set("article[lock_version]", String(target.version));
    else data.set("article[creation_id]", this.creation);
    const info = await session();
    if (!info.user || info.recovery_key !== this.secret)
      throw new FormFailure("同じ運営者でログインしてください。", 401);
    return write(
      target ? "articles/" + target.id : "articles",
      target ? "PATCH" : "POST",
      schema,
      data,
      info.csrf,
    );
  }
  private confirm(version: number) {
    this.persisted = version;
    try {
      if (this.original) forget(this.original);
      this.original = undefined;
      if (this.local && this.localRevision <= version) forget(this.local);
    } catch {
      this.update({ localError: true });
    }
    if (version === this.revision) {
      window.removeEventListener("beforeunload", this.warn);
      this.update({
        dirty: false,
        message: "下書きを自動保存しました",
        failure: undefined,
      });
    }
  }
  async submit(data: FormData) {
    this.paused = true;
    clearTimeout(this.alarm);
    await this.active;
    try {
      const result = await this.send(data, changed);
      this.confirm(this.revision);
      return result;
    } catch (e) {
      this.paused = false;
      if (e instanceof FormFailure && e.status === 409)
        this.update({ failure: e });
      else this.queue();
      throw e;
    }
  }
}
