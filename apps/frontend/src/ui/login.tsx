"use client";
import { useEffect, useRef, useState } from "react";
import { session, write, FormFailure } from "@/lib/client";
import { type SessionInfo, sessionInfo, empty } from "@/lib/contracts";
import { useTask, Failure } from "./actions";

type IdentityWindow = Window & {
  google?: {
    accounts: {
      id: {
        initialize: (settings: {
          client_id: string;
          nonce: string;
          callback: (response: { credential: string }) => void;
        }) => void;
        renderButton: (
          element: HTMLElement,
          settings: { theme: string; size: string; locale: string },
        ) => void;
      };
    };
  };
};
export function Login({ nonce }: { nonce: string }) {
  const [info, setInfo] = useState<SessionInfo | null>(null);
  const [attempt, retry] = useState(0);
  const mount = useRef<HTMLDivElement>(null);
  const { run, pending, error } = useTask();
  useEffect(() => {
    let active = true;
    let script: HTMLScriptElement | undefined;
    queueMicrotask(() => {
      if (active)
        void run(async () => {
          const data = await session();
          if (!active) return;
          setInfo(data);
          if (!data.client_id) return;
          if (!(window as IdentityWindow).google) {
            await new Promise<void>((resolve, reject) => {
              script = document.createElement("script");
              script.nonce = nonce;
              script.src = "https://accounts.google.com/gsi/client";
              script.onload = () => resolve();
              script.onerror = () =>
                reject(
                  new FormFailure(
                    "Googleのログインを読み込めませんでした。",
                    503,
                  ),
                );
              document.head.appendChild(script);
            });
          }
          if (!active || !mount.current) return;
          const google = (window as IdentityWindow).google?.accounts.id;
          if (!google)
            throw new FormFailure(
              "ログインサービスを準備できませんでした。",
              503,
            );
          google.initialize({
            client_id: data.client_id,
            nonce: data.nonce,
            callback: ({ credential }) => {
              if (active)
                void run(async () => {
                  await write(
                    "session",
                    "POST",
                    sessionInfo,
                    { credential },
                    data.csrf,
                  );
                  window.location.replace("/");
                });
            },
          });
          google.renderButton(mount.current, {
            theme: "outline",
            size: "large",
            locale: "ja",
          });
        });
    });
    return () => {
      active = false;
      script?.remove();
    };
  }, [nonce, attempt, run]);
  return (
    <>
      <div ref={mount} hidden={!!error} />
      {pending && <output>ログインを確認中です…</output>}
      {info?.local && !error && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const credential = new FormData(event.currentTarget).get("key");
            void run(async () => {
              await write(
                "session",
                "POST",
                sessionInfo,
                { credential },
                info.csrf,
              );
              window.location.replace("/");
            });
          }}
        >
          <label>
            開発用の鍵
            <input name="key" type="password" autoComplete="off" required />
          </label>
          <button className="primary" disabled={pending} type="submit">
            ログイン
          </button>
        </form>
      )}
      {info && !info.client_id && !info.local && (
        <p className="notice">
          この環境は閲覧専用です。ログイン設定が必要です。
        </p>
      )}
      <Failure error={error} />
      {error && (
        <button
          onClick={() => {
            mount.current?.replaceChildren();
            setInfo(null);
            retry((n) => n + 1);
          }}
        >
          もう一度試す
        </button>
      )}
    </>
  );
}

export function Logout() {
  const { pending, run, error } = useTask();
  return (
    <div>
      <button
        className="plain"
        disabled={pending}
        onClick={() =>
          void run(async () => {
            await write("session", "DELETE", empty);
            window.location.replace("/");
          })
        }
      >
        ログアウト
      </button>
      <Failure error={error} />
    </div>
  );
}
