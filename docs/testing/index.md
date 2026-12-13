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
