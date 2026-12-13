"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { Profile } from "@/lib/contracts";
import { Avatar } from "./reading";
import { Logout } from "./login";
export function Menu({ user }: { user: Profile }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    const el = menu.current;
    if (!el) return;
    el.open = false;
    function outside(e: PointerEvent) {
      if (el && e.target instanceof Node && !el.contains(e.target))
        el.open = false;
    }
    function close(e: KeyboardEvent) {
      if (el?.open && e.key === "Escape") {
        el.open = false;
        el.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", close);
    };
  }, [pathname]);
  return (
    <details className="user-menu" ref={menu}>
      <summary>
        <Avatar user={user} size={16} />
        <span className="menu-name">{user.username} さん</span>
        <span className="badge admin">管理者</span>
      </summary>
      <nav aria-label="ユーザーメニュー">
        <Logout />
        <Link href="/profile">ユーザー設定変更</Link>
        <Link href={"/users/" + user.id}>ユーザー詳細</Link>
        <Link href="/admin">管理者ツール画面</Link>
      </nav>
    </details>
  );
}
export function AboutButton() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className="readme"
        onClick={() => ref.current?.showModal()}
      >
        アプリ概要(README.md)
      </button>
      <dialog ref={ref} className="dialog info-dialog" aria-label="アプリ概要">
        <header className="dialog-head">
          <h2>アプリ概要</h2>
          <button onClick={() => ref.current?.close()}>閉じる</button>
        </header>
        <div className="prose">
          <h3>BlogApp2019</h3>
          <p>記事とコメントはログインせずに読めます。</p>
          <ul>
            <li>カードの上部を押すと投稿者のプロフィールが開きます。</li>
            <li>
              記事を押すと本文とコメントを表示します。「記事詳細へ」で個別のページに移れます。
            </li>
            <li>青いタグから同じ話題の記事を探せます。</li>
          </ul>
          <p>投稿と編集は運営者専用です。</p>
        </div>
        <footer className="dialog-buttons">
          <Link href="/about" onClick={() => ref.current?.close()}>
            このブログについて
          </Link>
          <Link href="/contact" onClick={() => ref.current?.close()}>
            お問い合わせ
          </Link>
          <button onClick={() => ref.current?.close()}>閉じる</button>
        </footer>
      </dialog>
    </>
  );
}
