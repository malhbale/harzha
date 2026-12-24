#!/usr/bin/env python3
"""Check Harzha Codex contracts. --snapshot prints only the version of the shared tree."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tomllib

ROOT = Path(__file__).resolve().parents[1]
ASTRA, SOL = "gpt-6.3-astra", "gpt-6.2-sol"
ROLES = {
    "tech_lead": ["architecture"], "frontend": ["frontend", "design"],
    "backend": ["backend", "database"], "database": ["database"], "qa": ["testing"],
    "ui_ux": ["design"], "devops": ["devops"], "reviewer": ["review"],
    "usability": ["design", "testing"], "acceptance": ["acceptance"],
}
SKILLS = {"harzha-" + s
          for s in ["delivery", "memory", *(x for items in ROLES.values() for x in items)]}


def need(value, message):
    if not value:
        raise SystemExit("FAILED: " + message)


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def snapshot():
    flags = git("ls-files", "-v", "-z").split(b"\0")
    need(not any(f and (f[0:1].islower() or f.startswith(b"S ")) for f in flags),
         "skip-worktree or assume-unchanged hides files from review")
    digest = hashlib.sha256()
    for data in (git("rev-parse", "HEAD"), git("ls-files", "--stage", "-z"),
                 git("status", "--porcelain=v1", "--untracked-files=all", "-z")):
        digest.update(hashlib.sha256(data).digest())
    files = git("ls-files", "-m", "-o", "--exclude-standard", "-z")
    for name in sorted(set(files.split(b"\0")) - {b""}):
        path = ROOT / os.fsdecode(name)
        digest.update(name + b"\0")
        if path.is_symlink():
            digest.update(b"link" + os.readlink(os.fsencode(path)))
        elif path.exists():
            need(path.is_file(), "special file in working tree")
            digest.update(str(path.stat().st_mode).encode())
            with path.open("rb") as stream:
                digest.update(hashlib.file_digest(stream, "sha256").digest())
        digest.update(b"\0")
    return digest.hexdigest()


def settings():
    config = tomllib.loads(Path(".codex/config.toml").read_text())
    need((config["model"], config["model_reasoning_effort"]) == (ASTRA, "high"), "orchestrator")
    need(config["agents"] == dict(enabled=True, max_concurrent_threads_per_session=3,
                                  default_subagent_model=SOL,
                                  default_subagent_reasoning_effort="medium"), "agent defaults")
    need(set(config["mcp_servers"]) == {"harzha_memory"}, "unexpected MCP")
    server = config["mcp_servers"]["harzha_memory"]
    need(server["command"] == "/bin/sh" and server["args"] == [
        "-c", 'root=$(git rev-parse --show-toplevel) || exit 1; exec "$root/scripts/ai-memory.sh" mcp'],
        "MCP launcher")
    need(set(server["enabled_tools"]) == {"restore", "read", "recent", "related", "query", "save_task"}
         and server.get("default_tools_approval_mode") == "approve", "bounded MCP")
    files = list(Path(".codex/agents").glob("*.toml"))
    need({p.stem for p in files} == {"harzha_" + r for r in ROLES}, "profiles")
    expected = {}
    rules = Path("AGENTS.md").read_text()
    for path in files:
        spec = tomllib.loads(path.read_text())
        name = spec["name"]
        need(name == path.stem and spec["description"].strip(), str(path))
        role = name.removeprefix("harzha_")
        model = ASTRA if role == "acceptance" else SOL
        effort = "medium" if role in ("qa", "devops") else "high"
        need(set(spec) == {"name", "description", "developer_instructions", "model",
                           "model_reasoning_effort"}, "unsupported role override")
        need((spec["model"], spec["model_reasoning_effort"]) == (model, effort), name)
        expected[name] = (model, effort)
        need(f"`{name}` | `{model}` | `{effort}`" in rules, "role table " + name)
        body = spec["developer_instructions"]
        for phrase in ("main", "/Users/sovarim/projects/harzha", "worktree", "push", "Не делегируй"):
            need(phrase in body, "role boundary " + name)
        for skill in ROLES[role]:
            need(f"/harzha-{skill}/SKILL.md" in body,
                 name + " skill " + skill)
    return expected


def instructions():
    skills = list(Path(".agents/skills").glob("*/SKILL.md"))
    need({p.parent.name for p in skills} == SKILLS, "skills")
    for path in skills:
        meta = path.read_text().split("---\n", 2)
        need(len(meta) == 3 and not meta[0] and meta[2].strip(), str(path))
        need(re.findall(r"^name: (.*)$", meta[1], re.M) == [path.parent.name]
             and re.search(r"^description: \S", meta[1], re.M), "frontmatter " + str(path))
    documents = [Path("docs") / (name + ".md") for name in
                 ("agent-workflow", "ai-memory", "design-system", "agent-sources")]
    for path in [*skills, *documents, Path("AGENTS.md"), Path(".codex/config.toml"),
                 *Path(".codex/agents").glob("*.toml")]:
        body = path.read_text()
        for link in re.findall(r"\[[^\]\n]+\]\(([^)]+)\)", body):
            if not link.startswith(("https://", "http://", "#")):
                need((path.parent / link.split("#")[0]).exists(), f"{path} → {link}")
        if path.name == "agent-sources.md":
            continue
        need(set(re.findall(r"gpt-[\w.-]+", body)) <= {ASTRA, SOL}, str(path) + " model")
        need(not re.search(r"(?i)\blow\b|обязательн\w* оливков|создай (?:ветку|worktree)|"
                           r"git push origin|работай самостоятельно|замени недоступную модель", body),
             str(path) + " conflicting rule")
    for name in ("harzha-frontend", "harzha-design", "harzha-acceptance"):
        need("design-system.md" in Path(f".agents/skills/{name}/SKILL.md").read_text(), name)


def discovery(expected):
    subprocess.run(["codex", "--strict-config", "app-server", "--print-startup-config"],
                   stdout=subprocess.DEVNULL, check=True, timeout=30)
    raw = subprocess.check_output(["codex", "debug", "prompt-input", "local discovery only"],
                                  stderr=subprocess.DEVNULL, timeout=45)
    prompt = json.loads(raw)
    tools = json.dumps([i for i in prompt if i["type"] == "additional_tools"])
    for name, (model, effort) in expected.items():
        marker = name + ": {"
        need(tools.count(marker) == 1, "discovery " + name)
        spec = tools.split(marker, 1)[1].split("}", 1)[0]
        need(f"model is set to `{model}`" in spec and
             f"reasoning effort is set to `{effort}`" in spec, "binding " + name)
    catalog = raw.decode()
    root = str(ROOT / ".agents/skills")
    alias = re.search(r"`(r\d+)` = `" + re.escape(root) + "`", catalog)
    prefix = alias[1] if alias else root
    for name in SKILLS:
        need(catalog.count(f"{name}: (file: {prefix}/{name}/SKILL.md)") == 1,
             "skill discovery " + name)


if __name__ == "__main__":
    os.chdir(ROOT)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", action="store_true")
    args = parser.parse_args()
    need(git("branch", "--show-current").strip() == b"main", "main required")
    if not args.snapshot:
        expected = settings()
        instructions()
        discovery(expected)
        subprocess.run(["python3", "scripts/audit-agents.py"], check=True)
        print(f"Codex configuration, {len(ROLES)} profiles, {len(SKILLS)} skills, local links and discovery OK")
    print(snapshot())
