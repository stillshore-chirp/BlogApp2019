# Backend AGENTS.md

ルート [`AGENTS.md`](../../AGENTS.md) を先に適用し、この文書は `apps/backend/` 固有の契約だけを追加します。

## Hard gate

- API の request、response、HTTP status、認証・認可、永続化契約を変える場合は、関連する API 文書と契約テストを同じ変更内で確認する。
- 例外を黙殺せず、原因、影響、再試行可否を呼び出し側が判断できる形にする。
- ログへ secret、token、Cookie、認証 header、PII、ユーザー入力全文を出さない。
- 本番挙動を述べる場合は、[本番環境調査 Skill](../../.agents/skills/production-investigation/SKILL.md) の証跡条件に従う。
- 不具合修正では、外から観測できる失敗条件を固定する回帰テストを原則として追加する。

## 検証

- Rails の変更には bundle exec rspec と静的検査を実行する。DBの変更はPostgreSQLで新規構築、移行、復元を確認する。
- 認可は本人・許可外・匿名・失効済みの各状態と、拒否後のデータを確認する。
- 記事とコメントは公開プロフィールとの対応を保ち、非公開の属性を出力しない。画像とMarkdownは編集時と公開時の両方を検証する。
- APIの入出力は共有契約とフロント側の型に照らす。依存更新ではロックとセキュリティ検査を確認する。
