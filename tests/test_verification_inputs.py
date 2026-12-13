from pathlib import Path
import re
import subprocess

import pytest
import yaml

from scripts.classify_verification_inputs import (
    REQUIRED, CHECKS, changed_paths, classify, retired_paths, verify,
)


def test_ci_covers_the_plan_and_does_not_deploy():
    source = Path(".github/workflows/ci.yml").read_text()
    flow = yaml.load(source, Loader=yaml.BaseLoader)
    assert flow["permissions"] == {"contents": "read"}
    assert flow["on"] == {event: {"branches": ["develop"]} for event in ("pull_request","push")}
    jobs = flow["jobs"]
    assert set(jobs) == REQUIRED | CHECKS | {"verification_scope", "quality_gate"}
    gate = jobs["quality_gate"]
    assert set(gate["needs"]) == set(jobs) - {"quality_gate"}
    assert gate["if"] == "always()"
    assert "--verify" in gate["steps"][-1]["run"]
    for name in CHECKS:
        assert f"'{name}'" in jobs[name]["if"]
    for job in jobs.values():
        for step in job["steps"]:
            if "uses" in step:
                assert re.fullmatch(r"[^@]+@[0-9a-f]{40}", step["uses"])


@pytest.mark.parametrize("name", ["docs/guide.md", ".cursor/rules/frontend.mdc",
                                 "apps/frontend/AGENTS.md", ".agents/skills/auth/SKILL.md"])
def test_governance(name):
    assert classify([name]) == REQUIRED | {"governance"}


def test_backend():
    assert classify(["apps/backend/app/models/article.rb"]) == REQUIRED | {"backend", "browser", "production"}
    assert classify(["apps/backend/Gemfile.lock"]) >= {"backend", "backend_audit", "dependency_review"}
    assert classify(["compose.yaml", "bin/blog"]) >= {"backend", "backend_audit"}
    assert classify(["scripts/export_legacy.py"]) >= {"backend", "governance"}
    assert classify(["apps/backend/AGENTS.md"]) == REQUIRED | {"governance"}


def test_combined_app_gates():
    assert classify(["apps/database/Dockerfile"]) >= {"backend", "browser", "production", "dependency_review"}
    assert classify(["apps/frontend/src/ui/editor.tsx"]) == REQUIRED | {"frontend", "browser", "production"}
    assert classify(["apps/frontend/package-lock.json"]) >= {"frontend", "browser", "dependency_review"}
    for path in ["docs/api-reference.md", "docs/authentication.md", "docs/openapi.json", "compose.yaml", "bin/blog"]:
        assert classify([path]) >= {"backend", "frontend", "browser"}


def test_isolated_production():
    assert classify(["compose.production-check.yaml"]) == REQUIRED | {"production"}
    assert classify(["scripts/check_production.mjs"]) == REQUIRED | {"production"}
    assert "production" in classify(["bin/blog"])


def test_scope():
    assert classify(["requirements-agent-harness.txt"]) == REQUIRED | {"governance","dependency_review"}
    assert classify([".github/workflows/ci.yml"]) >= {"governance","workflow_contract"}
    assert classify([], full=True) == (REQUIRED | CHECKS) - {"dependency_review"}


@pytest.mark.parametrize("path", ["invented.file", "unclassified/page.md", "docs/../x","/docs/guide"])
def test_unclassified_changes_block(path):
    with pytest.raises(ValueError):
        classify(["docs/help.md",path])


def test_both_sides_of_a_rename(monkeypatch):
    def run(argv, **kwargs):
        assert "--no-renames" in argv and "-z" in argv
        assert argv[-2] == "a" * 40 + "..." + "b" * 40
        assert kwargs["check"]
        return subprocess.CompletedProcess(argv, 0, stdout=b"docs/old name.md\0new\nfile\0")
    monkeypatch.setattr(subprocess, "run", run)
    assert changed_paths("a"*40, "b"*40) == ["docs/old name.md", "new\nfile"]


def test_missing_base_is_not_an_empty_diff():
    with pytest.raises(ValueError):
        changed_paths("", "a"*40)


def test_only_deleted_original_paths_select_full_retirement_gates(monkeypatch):
    def run(argv, **kwargs):
        assert kwargs["check"]
        if argv[1] == "diff":
            assert "--diff-filter=D" in argv
            data = b"Gemfile\0config.ru\0yarn.lock\0app/old.rb\0unknown.txt\0"
        else:
            assert argv[1] == "ls-tree"
            data = b"app/old.rb\0app/live.rb\0"
        return subprocess.CompletedProcess(argv, 0, stdout=data)
    monkeypatch.setattr(subprocess, "run", run)
    retired = retired_paths("a"*40, "b"*40)
    assert retired == {"app/old.rb"}
    assert classify(["app/old.rb"], retired=retired) == REQUIRED | CHECKS - {"dependency_review"}
    for name in ["app/new.rb", "app/live.rb", "unknown.txt"]:
        with pytest.raises(ValueError):
            classify([name], retired=retired)


def test_partial_results_block():
    selected = classify(["docs/help.md"])
    results = {k: "success" if k in selected else "skipped" for k in REQUIRED | CHECKS}
    assert verify(selected, results)
    assert not verify(set(), results)
    assert not verify(selected, {})
    for key in selected:
        for status in ("skipped","cancelled","failure"):
            assert not verify(selected, {**results, key: status})
    assert not verify(selected, {**results, "unknown": "success"})
