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

通常接続は `script/check_runtime.rb` で実際の権限を照合する。RSpec は採番を復元する取り込み試験を含むため、移行用の一時接続で実行する。通常接続の書き込みは復元用サンプルの生成とブラウザ試験で検証する。旧構成の所有者からの移行を合成レコードで試し、別 DB へ復元した試験用セッションの失効も確認する。公開、非公開、下書きの区別、未公開のタグ名、お気に入りと利用者・記事との対応も復元後に照合する。

[APIの契約](../api-reference.md)と[認証](../authentication.md)も参照。

## Web と操作試験

- `bin/blog verify-web` は固定した依存からコンテナを作り、Next.jsの本番ビルド、TypeScript、Oxlint、Prettier、Vitestとnpmの依存監査を実行する。
- `bin/blog verify-browser` は一時DBと一時鍵、Rails、Next.jsの本番ビルド、Chromiumを使用する。開発用の設定や記事は引き継がない。PCとモバイルで同じ公開・閲覧手順を試験し、6種類の幅で一覧を検査する。
- 結果はローカルの `.local/proof/blog-check-*/` に出力する。画面と操作の対応は[画面確認](ui-verification.md)、操作は[利用案内](../../UserManual.md)を参照する。CIでは失敗したときだけ合成入力の画面を14日間保存する。
- フロントエンドの変更には frontend と browser、Railsの変更には backend と browser を選択する。共通の実行定義は両側を検査する。

## 本番モードの起動

`bin/blog verify-production` は開発・テスト用Gemを除いたRailsとNext.jsの本番ビルドを内部ネットワーク上で起動する。Docker Compose v2.24.4以降を使用する。ビルド時の依存取得にはネットワーク接続が必要。

- テスト専用の鍵と空のDBを生成し、開発用ログインを設定した場合は起動を拒否することを確認する。実サービスとの通信やホストへのポート公開は行わない。
- HTTPSを終端したプロキシからの転送を想定し、Next.js を通したページ・API・エラー応答の HSTS、Cookie、共有キャッシュの禁止、Origin、CSRF、転送情報の欠落と未認証の書き込み拒否を検証する。実際の証明書やインターネット側の経路は対象外。
- 空の一覧APIを25回逐次取得し、応答時間の95パーセンタイルが1秒未満か確認する。負荷試験や本番の性能保証には使用しない。
- Rails と Next.js は非 root、権限追加禁止、コード書き込み不可、作業用一時領域のみ書き込み可能な状態を照合する。3サービスのイメージ ID と導入済み OS パッケージ一覧を `.local/proof/blog-check-*/packages.json` に保存する。パッケージ一覧は脆弱性の網羅的な判定を意味しない。
- CIではアプリ、起動定義、試験スクリプトの変更時に production ジョブで選択する。配備、証明書、外部認証、実データは検証範囲に含めない。

## APIと実装の境界

[契約検査](../api-reference.md)で生成した成功応答の仕様をフロントエンドとバックエンドの両方で検証する。Vitestは画面部品からのサーバー専用設定の直接参照も検査する。RSpecではアプリケーションコードの行カバレッジを集計し、80%未満を失敗とする。重要な操作と権限境界の試験は行カバレッジとは別に確認する。

## 定期・手動の保守

[定期検査](../../.github/workflows/scheduled-maintenance.yml)は毎週月曜12時（日本時間）にdevelopを検証する。手動実行ではdevelopと対象を選ぶ。検証結果の公開や配備は行わず、CodeQLの検出結果はリポジトリのコードスキャンへ渡す。

| 選択 | 確認内容 |
|---|---|
| codeql | Ruby、JavaScript・TypeScript、Pythonの解析 |
| scorecard | OpenSSF Scorecard。結果の外部公開は無効。SARIFは30日間保持 |
| backend-performance | 隔離した本番モードの起動・権限と一覧APIの応答時間 |
| playwright | PC・モバイルの操作、キーボード、表示幅、アクセシビリティ |
| dependencies | Python の配布物と勧告、Gem のアドバイザリー、npm 監査と Web の検証 |
| all | 上記すべて |

[Dependabot](../../.github/dependabot.yml)は実行環境ごとの依存更新を毎週提案する。更新の自動マージは行わない。判定不能や外部サービスのエラーは対象の実行結果を確認し、検査済みとして扱わない。定期実行にはGitHub Actions、CodeQLにはリポジトリ側のコードスキャンが利用できることが必要。

Python の検証環境は SHA-256 を指定した wheel のみを使用する。`python3 scripts/check_python_dependencies.py` は固定した版ごとに [PyPI のリリース情報](https://docs.pypi.org/api/json/) と照合する。配布停止、固定ハッシュの不一致、有効な勧告、取得失敗があれば失敗する。更新時は信頼する配布元と版を確認し、対象 wheel のハッシュも同時に更新する。
