#!/usr/bin/env python3
"""Harzha-only stdio MCP. The upstream bearer never enters the client protocol."""
from contextlib import closing
import fcntl
import http.client
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / ".git/harzha-memory"
WORKSPACE = "harzha-local"
PROJECTS = {"main": "work-main", "knowledge": "knowledge"}
INDEX = "decisions/main.md"
TASK = r"[a-z][a-z0-9-]{2,47}"
VERSION = r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}"
FIELDS = ("goal", "bounds", "changes", "tests", "findings", "blockers", "next")
SOURCES = ("AGENTS.md", "docs/design-system.md", "docs/agent-workflow.md",
           "docs/ai-memory.md", "docs/decisions.md")


class Refused(Exception):
    pass


def require(ok, reason="invalid arguments"):
    if not ok:
        raise Refused(reason)


def git(*args):
    env = {"PATH": "/usr/bin:/bin", "GIT_NO_REPLACE_OBJECTS": "1"}
    return subprocess.check_output(["git", *args], cwd=ROOT, env=env,
                                   stderr=subprocess.DEVNULL, text=True).strip()


def head():
    require(git("symbolic-ref", "-q", "HEAD") == "refs/heads/main", "main required")
    return git("rev-parse", "--verify", "refs/heads/main^{commit}")


def rpc(method, params, auth=True):
    # Connect first. Check ownership before sending any bytes on that connection.
    with closing(http.client.HTTPConnection("127.0.0.1", 57381, timeout=6)) as conn:
        conn.connect()
        subprocess.run([ROOT / "scripts/ai-memory.sh", "listener"], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        headers = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}
        if auth:
            headers["Authorization"] = "Bearer " + (STATE / "data/auth-token").read_text().strip()
        conn.request("POST", "/mcp", json.dumps(dict(jsonrpc="2.0", id=1, method=method,
                                                     params=params)), headers)
        res = conn.getresponse()
        if not auth:
            require(res.status == 401, "anonymous access not rejected")
            return
        require(res.status == 200, "memory unavailable")
        raw = res.read(2_000_000).decode()
        msg = json.loads(next((line[5:] for line in raw.splitlines()
                               if line.startswith("data:") and line[5:].strip().startswith("{")), raw))
        require(msg["id"] == 1, "wrong upstream response")
        return msg


def scope(area):
    return {"workspace": WORKSPACE, "project": PROJECTS[area]}


def upstream(area, name, **args):
    # Only internal constants may select a scope or upstream method.
    dest = {"scopes": [scope(area)]} if name == "query" else scope(area)
    msg = rpc("tools/call", {"name": "memory_" + name, "arguments": {**args, **dest}})
    if "error" in msg:
        error = msg["error"]
        if (error.get("data") or {}).get("reason") == "precondition_failed":
            raise Refused("version conflict")
        if error["code"] == -32602 and "not found" in error["message"]:
            if name in ("recent", "query"):
                return {"hits": []}
            if name == "read_page":
                return None
        raise Refused("upstream refused request")
    result = msg["result"]
    require(not result.get("isError"), "upstream tool error")
    return json.loads(result["content"][0]["text"])


def safe(text):
    require(isinstance(text, str) and 0 < len(text.strip()) <= 500 and len(text) <= 500)
    require(not any(unicodedata.category(c).startswith("C") for c in text))
    require(not re.search(
        r"@|://|[\[\]<>]|(?:\d[ ()+.-]*){10}|(?:bearer|password|token|secret|пароль|токен|"
        r"api[_-]?key|database_url)\s*[:= ]\s*\S|(?:sk-|ghp_|aim_)\w{10,}|"
        r"-----BEGIN|[A-Za-z0-9+/=_-]{50,}", text, re.I), "sensitive or unsafe text")
    return text


def page(task):
    require(isinstance(task, str) and re.fullmatch(TASK, task))
    return f"tasks/{task}.md"


def allowed(area, path):
    return path == INDEX if area == "knowledge" else bool(re.fullmatch(rf"tasks/{TASK}\.md", path))


def read(area, path, related=False):
    require(allowed(area, path))
    item = upstream(area, "read_page", path=path, include_related=related, max_chars=50000)
    if item is None:
        return None
    require(item["path"] == path and not item["truncated"], "unexpected page")
    data = json.loads(item["body"])
    if area == "main":
        require(page(data["task"]) == path)
    result = dict(record=data, version=item["page_id"])
    if related:
        result["links"] = [edge["path"] for edge in item.get("related", [])
                           if all(edge.get(k) == v for k, v in scope(area).items())
                           and allowed(area, edge["path"])]
    return result


def write(area, path, data, existing):
    head()
    condition = {"expected_page_id": existing["version"]} if existing else {"create_only": True}
    body = json.dumps(data, ensure_ascii=False, sort_keys=True)
    require(len(body) < 48000, "record too large")
    saved = upstream(area, "write_page", path=path, body=body, **condition)
    require(saved["path"] == path, "unexpected write destination")
    return {"version": saved["page_id"]}


def committed(commit):
    # Initial facts are literal excerpts of existing project rules. Future decisions
    # are explicit one-line records, never summaries generated from a working tree.
    facts = {}
    for path in SOURCES:
        entry = git("ls-tree", commit, "--", path)
        if not entry.startswith(("100644 blob ", "100755 blob ")):
            continue
        lines = git("cat-file", "blob", f"{commit}:{path}").splitlines()
        for line in lines:
            marker = re.fullmatch(r"- \[harzha:([a-z][a-z0-9-]{1,39})\] (.+)", line)
            if marker:
                key, value = marker.groups()
                require(key not in facts, "duplicate decision")
                facts[key] = {"source": path, "text": safe(value)}
            if path == "AGENTS.md":
                for prefix, key in (("- `frontend/`:", "fsd"), ("- `backend/`:", "api"),
                                    ("- Целевая база", "postgres"), ("- Авторизация и сессии", "catalog")):
                    if line.startswith(prefix):
                        facts["base-" + key] = {"source": path, "text": safe(line[2:])}
    return facts


def sync():
    with (STATE / "sync.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        commit = head()
        old = read("knowledge", INDEX)
        previous = old["record"] if old else {}
        if previous.get("commit") == commit:
            return old
        facts = committed(commit)
        retired = sorted((set(previous.get("retired", [])) | set(previous.get("facts", {}))) - facts.keys())
        data = {"commit": commit, "facts": facts, "retired": retired}
        require(head() == commit, "main changed during synchronization")
        saved = write("knowledge", INDEX, data, old)
        require(head() == commit, "main changed during synchronization")
        return dict(record=data, **saved)


def save(args):
    path = page(args["task"])
    old = read("main", path)
    commit = head()
    base = old["record"]["base"] if old else args.get("base")
    require(base and args.get("base", base) == base, "missing or changed base")
    if not old:
        require(git("merge-base", base, commit) == base, "base outside main history")
    record = {key: safe(args[key]) for key in FIELDS}
    links = old["record"]["links"] if old else []
    if "links" in args:
        require(args["task"] not in args["links"])
        links = [f"[[{page(link)[:-3]}]]" for link in sorted(set(args["links"]))]
    record.update(task=args["task"], state=args["state"], base=base, links=links, commit=commit)
    if old and old["record"] == record:
        return {"version": old["version"], "unchanged": True}
    require(args["expected"] == (old["version"] if old else "new"), "version conflict")
    return write("main", path, record, old)


def hits(area, query=None, limit=10):
    prefix = "tasks/" if area == "main" else "decisions/"
    result = (upstream(area, "query", query=query, limit=limit, path_prefix=prefix)
              if query else upstream(area, "recent", limit=limit, path_prefix=prefix))
    # Never relay snippets, alternate result collections or raw upstream metadata.
    records = []
    for hit in result["hits"][:limit]:
        if not allowed(area, hit["path"]):
            continue
        item = read(area, hit["path"])
        if item and item["version"] == hit["id"]:
            records.append(item)
    return records, len(result["hits"]) >= limit or len(result["hits"]) != len(records)


ID = {"type": "string", "pattern": "^" + TASK + "$"}
AREA = {"type": "string", "enum": list(PROJECTS)}
TEXT = {"type": "string", "minLength": 1, "maxLength": 500}
SCHEMA = {
    "restore": ("Сверить main и восстановить контекст. При неоднозначности вернуть кандидатов.",
                {"task": ID}, []),
    "save_task": ("Сохранить резюме main. Для создания нужны expected=new и base (исходный SHA). "
                  "Для обновления expected=версия. Без links прежние связи сохраняются.",
                  {"task": ID, "expected": {"type": "string", "pattern": "^(new|" + VERSION + ")$"},
                   "base": {"type": "string", "pattern": "^[0-9a-f]{40}$"},
                   "state": {"type": "string", "enum": ["open", "closed"]},
                   "links": {"type": "array", "items": ID, "maxItems": 5},
                   **dict.fromkeys(FIELDS, TEXT)}, ["task", "expected", "state", *FIELDS]),
    "read": ("Прочитать задачу main по task или подтверждённые решения knowledge без task.",
             {"area": AREA, "task": ID}, ["area"]),
    "related": ("Связи задачи внутри main.", {"task": ID}, ["task"]),
    "recent": ("Последние записи указанной области.", {"area": AREA}, ["area"]),
    "query": ("Искать текст только в указанной области.", {"area": AREA, "text": TEXT}, ["area", "text"]),
}


def validate(name, args):
    require(isinstance(name, str) and name in SCHEMA and type(args) is dict)
    _, props, required = SCHEMA[name]
    require(set(required) <= args.keys() <= props.keys())
    for key, value in args.items():
        rule = props[key]
        if rule["type"] == "array":
            require(type(value) is list and len(value) <= rule["maxItems"])
            for link in value:
                page(link)
        elif "enum" in rule:
            require(value in rule["enum"])
        elif "pattern" in rule:
            require(isinstance(value, str) and re.fullmatch(rule["pattern"], value))
        else:
            safe(value)
    if name == "read":
        require(("task" in args) == (args["area"] == "main"))


def execute(name, args):
    validate(name, args)
    head()
    area = args.get("area", "main")
    if name == "restore":
        result = {"knowledge": sync()}
        if "task" in args:
            result["task"] = read("main", page(args["task"]))
        else:
            batch, result["limited"] = hits("main", limit=20)
            tasks = [item for item in batch if item["record"]["state"] == "open"]
            result["candidates"] = [{k: item["record"][k] for k in ("task", "goal")} for item in tasks]
            if len(tasks) == 1 and not result["limited"]:
                result["task"] = tasks[0]
        return result
    if name == "save_task":
        return save(args)
    if area == "knowledge":
        knowledge = sync()
        if name == "read":
            return knowledge
    if name in ("read", "related"):
        return read("main", page(args["task"]), name == "related")
    return hits(area, args.get("text"))[0]


def respond(method, params):
    if method == "initialize":
        requested = params.get("protocolVersion")
        supported = ("2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25")
        return {"protocolVersion": requested if requested in supported else supported[-1],
                "capabilities": {"tools": {}}, "serverInfo": {"name": "harzha_memory", "version": "1"}}
    if method == "ping":
        return {}
    if method == "tools/list":
        return {"tools": [{"name": name, "description": desc, "inputSchema": {
            "type": "object", "properties": props, "required": required, "additionalProperties": False}}
            for name, (desc, props, required) in SCHEMA.items()]}
    if method != "tools/call":
        raise Refused("unknown method")
    try:
        require(params.keys() <= {"name", "arguments", "_meta"})
        data = execute(params["name"], params.get("arguments", {}))
        return {"content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}]}
    except Exception as exc:
        reason = str(exc) if isinstance(exc, Refused) else "memory unavailable"
        return {"isError": True, "content": [{"type": "text", "text": reason}]}


def stdio():
    for line in sys.stdin:
        reply = {"jsonrpc": "2.0", "id": None}
        try:
            request = json.loads(line)
            if "id" not in request:
                continue
            reply["id"] = request["id"]
            require(request["jsonrpc"] == "2.0" and isinstance(request.get("params", {}), dict))
            reply["result"] = respond(request["method"], request.get("params", {}))
        except Exception:
            reply["error"] = {"code": -32600, "message": "invalid request"}
        print(json.dumps(reply), flush=True)


if __name__ == "__main__":
    os.umask(0o077)
    try:
        if sys.argv[1:] == ["mcp"]:
            stdio()
        elif sys.argv[1:] == ["sync"]:
            print("Harzha synchronized", sync()["record"]["commit"])
        elif sys.argv[1:] == ["status"]:
            rpc("tools/list", {}, auth=False)
            tools = {t["name"]: t["inputSchema"] for t in rpc("tools/list", {})["result"]["tools"]}
            require("scopes" in tools["memory_query"]["properties"])
            require("expected_page_id" in tools["memory_write_page"]["properties"])
            print("Harzha AI Memory 3.8.1 · 127.0.0.1:57381 · auth OK · scopes + CAS OK")
        else:
            raise Refused("unsupported operation")
    except Exception as exc:
        sys.exit(str(exc) if isinstance(exc, Refused) else "Harzha memory unavailable")
