"""Check the repository's pinned Python wheels against release-specific PyPI data."""
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen


def pins(text):
    lines = text.replace("\\\n", " ").splitlines()
    if lines[:2] != ["--require-hashes", "--only-binary :all:"]:
        raise ValueError("Require hashed wheels")
    result = {}
    for line in lines[2:]:
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        spec, *hashes = line.split()
        match = re.fullmatch(r"([A-Za-z0-9_-]+)==([0-9]+(?:\.[0-9]+)+)", spec)
        if not match or not hashes or not all(re.fullmatch("--hash=sha256:[a-f0-9]{64}", h) for h in hashes):
            raise ValueError("Unsupported requirement")
        name, version = match.groups()
        if name in result:
            raise ValueError("Duplicate requirement")
        result[name] = version, {h.split(":")[1] for h in hashes}
    if not result:
        raise ValueError("No requirements")
    return result


def approved(release, version, hashes):
    available = {item["digests"]["sha256"] for item in release["urls"]
                 if item["packagetype"] == "bdist_wheel" and not item["yanked"]}
    return (release["info"]["version"] == version and not release["info"]["yanked"]
            and hashes <= available and not any(not item.get("withdrawn") for item in release["vulnerabilities"]))


def main():
    required = pins(Path("requirements-agent-harness.txt").read_text())
    for name, (version, hashes) in required.items():
        with urlopen(f"https://pypi.org/pypi/{name}/{version}/json", timeout=15) as response:
            if not approved(json.load(response), version, hashes):
                sys.exit(f"Check release status, pinned wheels and advisories for {name}.")
    print(f"Python release checks passed for {len(required)} packages.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError):
        sys.exit("Unable to verify Python dependencies. Check the lock and PyPI availability.")
