from pathlib import Path
import re
import tomllib
import yaml
import pytest

from scripts.check_python_dependencies import approved, pins


def test_codex_setup_and_cleanup():
    doc = tomllib.loads(Path(".codex/environments/environment.toml").read_text())
    assert doc["version"] == 1
    for entry in (doc["setup"], doc["setup"]["darwin"]):
        script = entry["script"]
        assert "scripts/validate_governance.py" in script and "pytest -q tests" in script
        assert "bin/blog up" not in script
    assert doc["cleanup"]["script"] == ""


def test_periodic_checks_are_selectable_and_do_not_deploy():
    doc = yaml.load(Path(".github/workflows/scheduled-maintenance.yml").read_text(), Loader=yaml.BaseLoader)
    assert doc["permissions"] == {"contents": "read"}
    assert doc["on"]["schedule"] == [{"cron": "0 3 * * 1"}]
    options = doc["on"]["workflow_dispatch"]["inputs"]["suite"]["options"]
    jobs = doc["jobs"]
    assert set(jobs) == {"codeql", "scorecard", "playwright", "backend_performance", "dependencies"}
    assert set(options) == {"all"} | {name.replace("_", "-") for name in jobs}
    for name, job in jobs.items():
        assert "github.ref == 'refs/heads/develop'" in job["if"]
        assert f"inputs.suite == '{name.replace('_', '-')}'" in job["if"]
        write = {k for k, v in job.get("permissions", {}).items() if v == "write"}
        assert write == ({"security-events"} if name == "codeql" else set())
        for step in job["steps"]:
            if "uses" in step:
                assert re.fullmatch(r"[^@]+@[0-9a-f]{40}", step["uses"])
            if "run" in step:
                assert step["run"] in {"bin/blog verify-production", "bin/blog verify-browser",
                                       "bin/blog audit", "bin/blog verify-web",
                                       "python3 scripts/check_python_dependencies.py"}
    assert any(s.get("run") == "python3 scripts/check_python_dependencies.py" for s in jobs["dependencies"]["steps"])
    langs = jobs["codeql"]["strategy"]["matrix"]["include"]
    assert {item["language"] for item in langs} == {"ruby", "python", "javascript-typescript"}
    assert jobs["scorecard"]["steps"][1]["with"]["publish_results"] == "false"


def test_dependency_updates_cover_the_active_stack():
    doc = yaml.safe_load(Path(".github/dependabot.yml").read_text())
    assert doc["version"] == 2
    pairs = {(i["package-ecosystem"], i["directory"]) for i in doc["updates"]}
    assert pairs == {("bundler", "/apps/backend"), ("npm", "/apps/frontend"), ("pip", "/"),
                     ("docker", "/apps/backend"), ("docker", "/apps/frontend"),
                     ("docker", "/apps/database"), ("docker-compose", "/"), ("github-actions", "/")}
    assert all(i["schedule"]["interval"] == "weekly" for i in doc["updates"])


def test_runtime_builds_and_privileges():
    compose = yaml.safe_load(Path("compose.yaml").read_text())
    for service in ["backend", "frontend", "db"]:
        cfg = compose["services"][service]
        assert "PATCH_DATE" in cfg["build"]["args"]
        dockerfile = (Path(cfg["build"]["context"]) / "Dockerfile").read_text()
        bases = re.findall(r"^FROM (\S+)", dockerfile, re.M)
        assert any("@" in image for image in bases)
        assert all(re.search(r"@sha256:[0-9a-f]{64}$", image) for image in bases if ":" in image)
        assert "APT::Update::Error-Mode=any" in dockerfile and "dist-upgrade" in dockerfile
        if service != "db":
            assert cfg["read_only"] and cfg["cap_drop"] == ["ALL"]
            assert "no-new-privileges:true" in cfg["security_opt"]


def test_python_wheels_and_release_metadata():
    requirements = Path("requirements-agent-harness.txt").read_text()
    assert "pytest" in pins(requirements)
    with pytest.raises(ValueError):
        pins(requirements + "extra==1.0\n")
    digest = "a" * 64
    release = {"info": {"version": "1.0", "yanked": False}, "vulnerabilities": [],
               "urls": [{"packagetype": "bdist_wheel", "yanked": False, "digests": {"sha256": digest}}]}
    assert approved(release, "1.0", {digest})
    assert not approved(release, "1.0", {"b" * 64})
    release["vulnerabilities"] = [{"withdrawn": None}]
    assert not approved(release, "1.0", {digest})
    release["vulnerabilities"] = [{"withdrawn": "withdrawn"}]
    assert approved(release, "1.0", {digest})
    release["urls"][0]["yanked"] = True
    assert not approved(release, "1.0", {digest})
