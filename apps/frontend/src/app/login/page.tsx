import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { viewer } from "@/lib/server";
import { Login } from "@/ui/login";
export const metadata = { title: "運営者ログイン", robots: { index: false } };
export default async function LoginPage() {
  if (await viewer()) redirect("/admin");
  return (
    <div className="narrow auth">
      <p className="eyebrow">SIGN IN</p>
      <h1>運営者ログイン</h1>
      <p>
        記事やコメントを投稿できるのは、登録済みの運営者だけです。閲覧にはログインは必要ありません。
      </p>
      <Login nonce={(await headers()).get("x-nonce") ?? ""} />
      <Link href="/">記事一覧へ戻る</Link>
    </div>
  );
}
