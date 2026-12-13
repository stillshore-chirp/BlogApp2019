import Link from "next/link";
export const metadata = { title: "お問い合わせ" };
export default function Contact() {
  const addr = process.env.BLOG_PUBLIC_CONTACT;
  return (
    <div className="narrow">
      <p className="eyebrow">CONTACT</p>
      <h1>お問い合わせ</h1>
      {addr && /^[^?\s@]+@[^?\s@]+\.[a-z]+$/i.test(addr) ? (
        <p>
          掲載内容については <a href={"mailto:" + addr}>{addr}</a>{" "}
          までご連絡ください。
        </p>
      ) : (
        <p>現在、公開のお問い合わせ窓口は設けていません。</p>
      )}
      <Link href="/">記事一覧へ戻る</Link>
    </div>
  );
}
