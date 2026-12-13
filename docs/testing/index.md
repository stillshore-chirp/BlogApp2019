# 検証の入口

この文書は現在有効な検証のみを列挙する。移行中の旧アプリの起動や新しいアプリの動作は開発規則の検査では確認できない。

## ローカル

Python 3.14 の隔離環境で実行する。

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-agent-harness.txt
python scripts/security_scan_text.py
python scripts/validate_governance.py
python scripts/validate_plugin_eval_benchmark.py .agents/skills/skill-evaluation/references/application-security-benchmark.json
python -m pytest -q tests
```

評価用の設定は静的に検査する。実サービスやモデルには接続しない。追加の指示量調査には `python scripts/measure_effective_instruction_budget.py --help` を参照する。

## 変更の選択

[CI](../../.github/workflows/ci.yml) は develop へのプルリクエストでは分岐点からの差分、develop への反映時には全検証を使う。保存版への書き込みや本番への配備は行わない。

- [変更分類](../../scripts/classify_verification_inputs.py) は削除と改名元を含めて評価する。未分類、差分取得失敗、必要な検査の欠落は失敗となる。
- 不可視文字の検査は毎回行う。ルール、Skill、テンプレート、文書、検証ツールの変更時には構成と回帰試験を実行する。
- ワークフローと分類規則の変更時はジョブの依存関係、固定されたAction、最終判定を試験する。依存定義を変えるPRでは依存差分を審査する。
- 移行中に新しい実行領域を追加するときは対応する検査、分類規則、回帰試験、本文を一緒に更新する。

## RailsとPostgreSQL

Docker Compose v2とPython 3を使用する。リポジトリ直下から実行する。

- `bin/blog verify-backend` は新規の一時プロジェクトでマイグレーション、クラス読み込み、RSpec、RuboCop、Brakeman、合成データのバックアップと別DBでの復元・関連照合を行う。API、設定、起動手順、関連文書の変更で backend ジョブが選ばれる。
- `bin/blog audit` は隔離したイメージでアドバイザリーを更新し、Gemfile.lockを検査する。依存やコンテナの構成を変えたときは backend_audit も実行する。
- どちらも終了時に検証用のComposeプロジェクトとそのボリュームを片付ける。開発用のDBには接続しない。
- `bin/blog up` は作業ディレクトリ専用の開発環境を構築する。稼働状況は `bin/blog status`、データを保持した停止は `bin/blog stop`。DBの鍵は `.local/database.key` に保持する。作業ディレクトリと鍵を対応付けて保管する。

[APIの契約](../api-reference.md)と[認証](../authentication.md)も参照。

## Web と操作試験

- `bin/blog verify-web` は固定した依存からコンテナを作り、Next.jsの本番ビルド、TypeScript、Oxlint、Prettier、Vitestとnpmの依存監査を実行する。
- `bin/blog verify-browser` は一時DBと一時鍵、Rails、Next.jsの本番ビルド、Chromiumを使用する。開発用の設定や記事は引き継がない。PCとモバイルで同じ公開・閲覧手順を試験し、6種類の幅で一覧を検査する。
- 結果はローカルの `.local/proof/blog-check-*/` に出力する。画面と操作の対応は[画面確認](ui-verification.md)、操作は[利用案内](../../UserManual.md)を参照する。CIでは失敗したときだけ合成入力の画面を14日間保存する。
- フロントエンドの変更には frontend と browser、Railsの変更には backend と browser を選択する。共通の実行定義は両側を検査する。
