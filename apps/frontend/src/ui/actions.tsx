"use client";
import { useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2, Bookmark, Heart, UserPlus, UserCheck } from "lucide-react";
import { FormFailure, write } from "@/lib/client";
import { empty } from "@/lib/contracts";

export function useTask() {
  const active = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormFailure | null>(null);
  const run = useCallback(async (action: () => Promise<void>) => {
    if (active.current) return;
    active.current = true;
    setPending(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(
        e instanceof FormFailure
          ? e
          : new FormFailure(
              "通信が中断しました。入力を残したまま、別のタブで結果をご確認ください。",
              0,
            ),
      );
    } finally {
      active.current = false;
      setPending(false);
    }
  }, []);
  return { pending, run, error, clearError: () => setError(null) };
}

export function Failure({ error }: { error: FormFailure | null }) {
  if (!error) return null;
  return (
    <div className="failure" role="alert">
      {error.message}{" "}
      {(error.status === 401 || error.status === 403) && (
        <Link target="_blank" href="/login">
          別のタブでログイン
        </Link>
      )}
      {error.status === 409 && (
        <a target="_blank" rel="noreferrer" href={window.location.href}>
          最新の内容を別のタブで開く
        </a>
      )}
    </div>
  );
}
type Removal = {
  path: string;
  label: string;
  prompt: string;
  version?: number;
  back?: string;
  onChange?: () => void;
};
export function Remove({
  path,
  label,
  prompt,
  version,
  back,
  onChange,
}: Removal) {
  const { pending, run, error } = useTask();
  const router = useRouter();
  return (
    <div>
      <button
        type="button"
        className="danger plain"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(prompt)) return;
          void run(async () => {
            await write(
              path,
              "DELETE",
              empty,
              version === undefined ? undefined : { lock_version: version },
            );
            if (back) window.location.replace(back);
            else {
              onChange?.();
              router.refresh();
            }
          });
        }}
      >
        <Trash2 size={16} aria-hidden="true" />
        {pending ? "削除中…" : label}
      </button>
      <Failure error={error} />
    </div>
  );
}

export function Reaction({
  active,
  path,
  follow = false,
  bookmark = false,
  onChange,
  count,
}: {
  active: boolean;
  path: string;
  follow?: boolean;
  bookmark?: boolean;
  onChange?: () => void;
  count?: number;
}) {
  const { pending, run, error } = useTask();
  const router = useRouter();
  const Icon = bookmark
    ? Bookmark
    : follow
      ? active
        ? UserCheck
        : UserPlus
      : Heart;
  return (
    <div>
      <button
        className={bookmark ? "dark" : follow ? "primary" : "like"}
        aria-pressed={active}
        disabled={pending}
        onClick={() =>
          void run(async () => {
            await write(path, active ? "DELETE" : "POST", empty);
            onChange?.();
            router.refresh();
          })
        }
      >
        <Icon size={18} aria-hidden="true" />
        {bookmark
          ? active
            ? "お気に入りから外す"
            : "お気に入りに追加"
          : follow
            ? active
              ? "フォロー解除"
              : "フォローする"
            : active
              ? "いいねを取り消す"
              : "いいねする"}{" "}
        {count}
      </button>
      <Failure error={error} />
    </div>
  );
}
