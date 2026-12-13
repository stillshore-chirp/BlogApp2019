# BlogApp2019

写真を背景にした記事カードから、本文、投稿者、タグ、コメントをたどれるブログです。訪問者はログインなしで読めます。記事やコメントを投稿できるのは、許可された運営者だけです。

## 手元で起動する

Docker Compose v2.24.4以降とPython 3を用意し、このディレクトリで実行してください。初回はコンテナのビルドとデータベースの準備を行います。

```sh
bin/blog up
bin/blog status
```

[http://localhost:3000](http://localhost:3000) を開きます。最初は記事のない閲覧専用の状態です。停止するには `bin/blog stop` を実行します。記事と画像は作業ディレクトリごとのPostgreSQLボリュームに残ります。

旧データを取り込む場合は、**最初にログインする前**に[移行手順](docs/data-migration.md)を確認してください。既存のDBやアップロードを自動で公開することはありません。

## ローカルでの執筆

本人だけが利用する端末で、開発用ログインを明示的に有効にできます。

```sh
bin/blog enable-local
bin/blog up
```

「ログイン」で `.local/login.key` の内容を入力します。鍵の扱い、無効化、Googleアカウントによる運営者の指定は[認証手順](docs/authentication.md)を参照してください。コードや公開記録へ鍵を含めないでください。開発用ログインは本番モードで拒否されます。

## 構成

| 場所 | 役割 |
|---|---|
| [apps/frontend](apps/frontend/) | Node.js 26、Next.js 16、React 19、TypeScript 7。公開ページのサーバー描画と編集画面 |
| [apps/backend](apps/backend/) | Ruby 4、Rails 8.1、PostgreSQL 19。認証、権限、Markdown、画像、記事とコメント |
| [bin/blog](bin/blog) | ローカル起動、テスト、移行と復元検証 |
| [開発規則](docs/agent-harness.md) | Codex、Claude Code、Cursorの共通参照と静的検査 |

[利用案内](UserManual.md) ・ [運用と復旧](OPERATIONS.md) ・ [検証の入口](docs/testing/index.md) ・ [API](docs/api-reference.md)

開発の基準は `develop` です。保存版 `portfolio2019` は参照用として保持し、現行版の起動や配備には使用しません。クラウドへの自動配備はありません。
