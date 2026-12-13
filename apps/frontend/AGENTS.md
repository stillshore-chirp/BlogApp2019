# Frontend AGENTS.md

ルート [`AGENTS.md`](../../AGENTS.md) を先に適用し、この文書は `apps/frontend/` 固有の契約だけを追加します。

## Hard gate

- 画面、操作、表示状態、文言、アクセシビリティ、ユーザーに見えるAPI結果を変える場合は、実装前に [UI/UXレビューSkill](../../.agents/skills/ui-ux-review/SKILL.md) を読む。
- loading、empty、no-results、partial、error、validation-error、disabled、permission-deniedを、該当する範囲で区別する。
- 主要操作はキーボード、可視フォーカス、accessible name、意味のあるrole / labelで利用できるようにする。
- UIの主要操作、フロー、文言が変わる場合は `UserManual.md` の更新要否を確認する。
- 実装詳細だけを検査するテストへ寄せず、利用者から観測できるrole、label、text、状態遷移を優先する。

## 検証

- 導入版に対応する node_modules/next/dist/docs/ を参照し、型検査、lint、Vitest、本番ビルド、Playwrightで影響範囲を確認する。
- 公開記事の直リンク、ログアウト後の表示、フォームの入力保持、画像、コメントの投稿者表示を確認する。
- サーバー側の認証情報をブラウザに渡さない。個別の情報を共有キャッシュに入れない。
- PC・モバイル、キーボード、フォーカスを実際に確認し、合成データによる証跡と未確認点を区別する。
