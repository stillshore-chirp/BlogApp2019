"""Select CI checks from version-controlled paths and verify their final results."""

import argparse
import json
import os
from pathlib import PurePosixPath
import subprocess
import sys

REQUIRED = {"security_text_scan"}
CHECKS = {"governance", "workflow_contract", "dependency_review", "backend", "backend_audit",
          "frontend", "browser", "production"}
POLICY_FILES = {
    "AGENTS.md", "requirements-agent-harness.txt",
    ".github/pull_request_template.md", "docs/testing/index.md",
}
WORKFLOW_FILES = {
    "scripts/classify_verification_inputs.py", "tests/test_verification_inputs.py",
    ".github/dependabot.yml",
}
DEPENDENCIES = {"Gemfile", "Gemfile.lock", "package.json", "package-lock.json",
                "yarn.lock", "requirements-agent-harness.txt", "Dockerfile"}


def classify(paths: list[str], *, full: bool = False, retired: frozenset[str] = frozenset()) -> set[str]:
    selected = set(REQUIRED)
    if full:
        selected.update(CHECKS - {"dependency_review"})
    for name in paths:
        path = PurePosixPath(name)
        if not name or path.is_absolute() or ".." in path.parts or str(path) != name:
            raise ValueError("Invalid path in diff")
        if path.name in DEPENDENCIES or name == ".github/dependabot.yml":
            selected.add("dependency_review")
        if name in retired:
            selected.update(CHECKS - {"dependency_review"})
        elif name in {"compose.production-check.yaml", "scripts/check_production.mjs"}:
            selected.add("production")
        elif name in WORKFLOW_FILES or name.startswith((".github/workflows/", ".github/actions/")):
            selected.update(CHECKS - {"dependency_review"})
        elif name.startswith("apps/frontend/") and path.name != "AGENTS.md":
            selected.update({"frontend", "browser", "production"})
        elif name in {"scripts/export_legacy.py", "tests/test_legacy_export.py", "docs/data-migration.md"}:
            selected.update({"governance", "backend"})
        elif name.startswith("apps/database/"):
            selected.update({"backend", "browser", "production"})
        elif name in {"bin/blog", "compose.yaml", "docs/api-reference.md", "docs/authentication.md", "docs/openapi.json"} or (
                name.startswith("apps/backend/") and path.name != "AGENTS.md"):
            selected.update({"backend", "browser", "production"})
            if name in {"bin/blog", "compose.yaml", "docs/api-reference.md", "docs/authentication.md", "docs/openapi.json"}:
                selected.add("frontend")
            if path.name in DEPENDENCIES or name in {"bin/blog", "compose.yaml", "apps/backend/.ruby-version"}:
                selected.add("backend_audit")
            if name.startswith("docs/"):
                selected.add("governance")
        elif (name in POLICY_FILES or path.name == "AGENTS.md"
              or name.startswith((".agents/", ".claude/", ".cursor/", ".codex/",
                                  ".github/ISSUE_TEMPLATE/", "scripts/", "tests/"))):
            selected.add("governance")
        elif name.startswith("docs/") or name in {"README.md", "UserManual.md", "OPERATIONS.md",
                                                "SECURITY.md", ".gitignore"}:
            selected.add("governance")
        elif path.name not in DEPENDENCIES:
            raise ValueError("Unclassified change. Extend the verification contract.")
    return selected


def changed_paths(base: str, head: str, *, deleted_only: bool = False) -> list[str]:
    import re
    if not all(re.fullmatch("[0-9a-f]{40}", rev) for rev in (base, head)):
        raise ValueError("Missing revision")
    raw = subprocess.run(
        ["git", "diff", "--no-renames", "--name-only", "-z",
         *(["--diff-filter=D"] if deleted_only else []), f"{base}...{head}", "--"],
        capture_output=True, check=True,
    ).stdout
    return [name.decode("utf-8") for name in raw.split(b"\0") if name]


def retired_paths(base: str, head: str) -> frozenset[str]:
    # Only the removal of the original root application can use this exception.
    # New or renamed destinations still need an explicit classification.
    deleted = set(changed_paths(base, head, deleted_only=True))
    if not {"Gemfile", "config.ru", "yarn.lock"} <= deleted:
        return frozenset()
    original = subprocess.run(
        ["git", "ls-tree", "-r", "-z", "--name-only", "49456c265ee460cb17b6790d3eb2ee8046d84d81"],
        check=True, capture_output=True,
    ).stdout
    return frozenset(name.decode("utf-8") for name in original.split(b"\0") if name) & deleted


def verify(selected: set[str], results: dict) -> bool:
    if not REQUIRED <= selected <= REQUIRED | CHECKS:
        return False
    if set(results) != REQUIRED | CHECKS:
        return False
    return all(value == ("success" if key in selected else "skipped")
               for key, value in results.items())


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--full", action="store_true")
    parser.add_argument("--base")
    parser.add_argument("--head")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if args.verify:
        needs = json.loads(os.environ["JOB_RESULTS"])
        scope = needs.pop("verification_scope")
        if scope["result"] != "success":
            return 1
        selected = set(json.loads(scope["outputs"]["checks"]))
        return int(not verify(selected, {k: v["result"] for k, v in needs.items()}))
    if args.full and (args.base or args.head):
        parser.error("Use either --full or --base and --head")
    try:
        paths = [] if args.full else changed_paths(args.base or "", args.head or "")
        retired = frozenset() if args.full else retired_paths(args.base, args.head)
        selected = classify(paths, full=args.full, retired=retired)
    except (ValueError, subprocess.CalledProcessError):
        print("Unable to classify all changes. Check revisions and path rules.", file=sys.stderr)
        return 1
    print("checks=" + json.dumps(sorted(selected)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
