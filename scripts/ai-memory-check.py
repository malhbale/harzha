#!/usr/bin/env python3
"""Exercise the trusted project's MCP via separate local Codex processes."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import runpy
import signal
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/ai-memory.sh"
SERVER = "harzha_memory"
TOOLS = {"query", "read", "related", "save_task", "recent", "restore"}
A, B = "check-harzha-a", "check-harzha-b"


def check(ok, where):
    if not ok:
        raise RuntimeError(where)


@contextmanager
def chat():
    with subprocess.Popen(["codex", "--strict-config", "app-server"], cwd=ROOT, text=True,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL) as proc:
        seq = 0

        def rpc(method, **params):
            nonlocal seq
            seq += 1
            request = {"method": method, "params": params}
            if method != "initialized":
                request["id"] = seq
            print(json.dumps(request), file=proc.stdin, flush=True)
            if method != "initialized":
                for line in proc.stdout:
                    result = json.loads(line)
                    if result.get("id") == seq:
                        check("error" not in result, method)
                        return result["result"]
                raise RuntimeError("app-server stopped")

        try:
            rpc("initialize", clientInfo={"name": "harzha_check", "version": "1"},
                capabilities={"experimentalApi": True})
            rpc("initialized")
            start = rpc("thread/start", cwd=str(ROOT), ephemeral=True, sandbox="read-only",
                        approvalPolicy="never", allowProviderModelFallback=False)
            check((start["model"], start["reasoningEffort"]) == ("gpt-6.3-astra", "high"),
                  "Unexpected model or effort in fresh Codex thread")
            thread = start["thread"]["id"]
            items = rpc("mcpServerStatus/list", threadId=thread, serverName=SERVER)["data"]
            check(len(items) == 1 and items[0]["name"] == SERVER and set(items[0]["tools"]) == TOOLS,
                  "project MCP discovery")
            skills = rpc("skills/list", cwds=[str(ROOT)], forceReload=True)["data"][0]["skills"]
            active = {Path(s["path"]).resolve() for s in skills if s["enabled"]}
            check(set(ROOT.glob(".agents/skills/*/SKILL.md")) <= active, "project skill discovery")

            def call(tool, error=None, **args):
                result = rpc("mcpServer/tool/call", threadId=thread, server=SERVER, tool=tool,
                             arguments=args)
                text = result["content"][0]["text"]
                if error:
                    check(result.get("isError") and error in text, "expected refusal: " + tool)
                    return
                check(not result.get("isError"), "MCP failed: " + tool)
                return json.loads(text)

            print("Codex", proc.pid, "·", start["model"], start["reasoningEffort"],
                  "· project skills + MCP OK", flush=True)
            yield thread, call
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                proc.kill()


def fixture(task):
    return dict(task=task, expected="new", state="closed", goal="HarzhaCanary " + task,
                bounds="Только синтетическая проверка", changes="Тест чтения",
                tests="Codex live alpha" if task == A else "Codex live beta", findings="нет", blockers="нет", next="Повторное чтение",
                links=[A] if task == B else [])


def seed(call, task):
    old = call("read", area="main", task=task)
    sample = fixture(task)
    if old:
        check(old["record"]["goal"] == sample["goal"] and old["record"]["state"] == "closed",
              "reserved fixture name occupied")
        return old
    base = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    return call("save_task", base=base, **sample)


def sessions():
    with chat() as (first, call):
        one = seed(call, A)
        check(call("read", area="main", task=A)["version"] == one["version"], "read after write")
    with chat() as (second, call):
        check(first != second, "same thread")
        check(call("restore", task=A)["task"]["version"] == one["version"], "cross-thread restore")
        two = seed(call, B)
        conflict = dict(fixture(A), goal="Стороннее изменение", expected=two["version"])
        call("save_task", error="version conflict", **conflict)
        call("save_task", error="invalid", **dict(fixture(A), area="knowledge"))
        for bad in [{"global": True}, {"scopes": []}, {"project": "_global"},
                    {"workspace": "other"}, {"cwd": "."}]:
            call("query", error="invalid", area="main", text="HarzhaCanary", **bad)
        call("related", error="invalid", task="../other")
        call("read", error="invalid", area="knowledge", task=A)
        call("recent", error="invalid", area="_global")
        call("read", error="invalid", area="main", task="other/escape")
    with chat() as (third, call):
        check(third not in (first, second), "reused thread")
        check(call("restore", task=B)["task"]["version"] == two["version"], "second task lost")
        check(call("read", area="main", task=A)["version"] == one["version"], "first task lost")
        items = call("query", area="main", text="HarzhaCanary")
        check({A, B} <= {i["record"]["task"] for i in items}, "scoped search")
        check(f"tasks/{A}.md" in call("related", task=B)["links"], "scoped relation")
        check(call("recent", area="main"), "recent tasks")
        check(not call("query", area="knowledge", text="HarzhaCanary"), "scope isolation")
        print("Independent threads, persistence, search, relation, conflict and refusals OK")


def isolated():
    """Unrelated empty Git fixture + disposable real stdio server. No Harzha refs."""
    import hashlib
    module = runpy.run_path(str(ROOT / "scripts/harzha-memory.py"))
    env = module["execute"].__globals__
    binary = env["STATE"] / "ai-memory-3.8.1"
    check(hashlib.sha256(binary.read_bytes()).hexdigest() ==
          "35599cecbb5ee5f0d4fe38a35550315732ca3756f922be96689f0900edbde635", "binary digest")
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp)
        repo = base / "sample"
        repo.mkdir()
        clean = dict(HOME=tmp, PATH="/usr/bin:/bin", GIT_CONFIG_NOSYSTEM="1",
                     AI_MEMORY_PROFILE__ENABLED="false", AI_MEMORY_PROFILE__SHARE="off",
                     AI_MEMORY_AUTO_IMPROVE__SCHEDULER__ENABLED="false",
                     AI_MEMORY_EMBEDDING_PROVIDER="none")

        def git(*args):
            subprocess.run(["git", "-c", "user.name=Fixture", "-c", "user.email=test@invalid",
                            *args], cwd=repo, env=clean, check=True, stdout=subprocess.DEVNULL)

        git("init", "-q", "-b", "main")
        git("commit", "--allow-empty", "-qm", "empty")
        env.update(ROOT=repo, STATE=base)
        execute = env["execute"]
        cmd = [binary, "serve", "--transport", "stdio", "--no-watcher", "--data-dir", base / "data"]
        with subprocess.Popen(cmd, cwd=base, env=clean, text=True, stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as process:
            seq = 0

            def rpc(method, params):
                nonlocal seq
                seq += 1
                request = dict(jsonrpc="2.0", method=method, params=params)
                if method != "notifications/initialized":
                    request["id"] = seq
                print(json.dumps(request), file=process.stdin, flush=True)
                if "id" in request:
                    for line in process.stdout:
                        msg = json.loads(line)
                        if msg.get("id") == seq:
                            return msg
                    raise RuntimeError("isolated server exited")

            try:
                env["rpc"] = rpc
                rpc("initialize", dict(protocolVersion="2025-06-18", capabilities={},
                                       clientInfo=dict(name="fixture", version="1")))
                rpc("notifications/initialized", {})
                sync = env["sync"]
                original = sync()
                (repo / "docs").mkdir()
                (repo / "docs/decisions.md").write_text("- [harzha:second] Uncommitted\n")
                (repo / "AGENTS.md").write_text("- [harzha:first] Confirmed\n")
                git("add", "AGENTS.md", "docs/decisions.md")
                check(sync() == original, "staged data leaked")
                git("commit", "-qm", "partial", "--", "AGENTS.md")
                partial = sync()
                check(set(partial["record"]["facts"]) == {"first"}, "partial promotion")
                check(sync() == partial, "sync not idempotent")
                (repo / "AGENTS.md").write_text("")
                git("commit", "-qm", "undo", "--", "AGENTS.md")
                check(sync()["record"]["retired"] == ["first"], "retirement")
                for task in (A, B):
                    execute("save_task", dict(fixture(task), state="open", base=original["record"]["commit"]))
                restored = execute("restore", {})
                check(len(restored["candidates"]) == 2 and "task" not in restored, "ambiguous restore")
                first = execute("read", {"area": "main", "task": A})
                check(first["record"]["base"] == original["record"]["commit"] and
                      first["record"]["commit"] == env["head"](), "base and milestone")
                # Simulate one candidate changing after recent returned its version.
                def stale(method, params):
                    msg = rpc(method, params)
                    if params.get("name") == "memory_recent":
                        content = msg["result"]["content"][0]
                        payload = json.loads(content["text"])
                        payload["hits"][0]["id"] = "previous-version"
                        content["text"] = json.dumps(payload)
                    return msg

                env["rpc"] = stale
                incomplete = execute("restore", {})
                check(incomplete["limited"] and "task" not in incomplete, "incomplete restore")
                env["rpc"] = rpc
                for destination in ({"scope": "global"}, {"workspace": "other", "project": "test"}):
                    reply = rpc("tools/call", {"name": "memory_write_page", "arguments": {
                        **destination, "path": f"tasks/{A}.md", "body": "ForeignCanary",
                        "create_only": True}})
                    check("result" in reply and not reply["result"].get("isError"), "foreign fixture")
                check(not execute("query", dict(area="main", text="ForeignCanary")), "foreign search")
                check(execute("read", dict(area="main", task=A))["record"]["task"] == A, "path overlap")
                check(all(x["record"]["task"] in (A, B) for x in execute("recent", {"area": "main"})),
                      "foreign recent")
                # Inject a foreign backlink into an otherwise real read response.
                def foreign_link(method, params):
                    msg = rpc(method, params)
                    content = msg["result"]["content"][0]
                    payload = json.loads(content["text"])
                    payload["related"].append(dict(workspace="other", project="work-main",
                                                   path="tasks/foreign.md"))
                    content["text"] = json.dumps(payload)
                    return msg

                env["rpc"] = foreign_link
                check(execute("related", dict(task=B))["links"] == [f"tasks/{A}.md"],
                      "foreign backlink")
                env["rpc"] = rpc
                git("update-ref", "--no-deref", "HEAD", env["head"]())
                for name, args in [("restore", {}), ("save_task", fixture(A))]:
                    check(env["respond"]("tools/call", dict(name=name, arguments=args)).get("isError"),
                          "detached HEAD allowed")
                git("symbolic-ref", "HEAD", "refs/heads/main")
                env["rpc"] = lambda *_: (_ for _ in ()).throw(ConnectionError())
                check(env["respond"]("tools/call", dict(name="restore")).get("isError"), "outage")
                env["rpc"] = rpc
                check(execute("restore", {}) == restored, "recovery")
                def drop_reply(method, params):
                    msg = rpc(method, params)
                    if params.get("name") == "memory_write_page":
                        raise ConnectionError()
                    return msg

                update = dict(fixture(A), expected=first["version"], tests="lost reply")
                env["rpc"] = drop_reply
                check(env["respond"]("tools/call", dict(name="save_task", arguments=update))
                      .get("isError"), "missing response")
                env["rpc"] = rpc
                retry = execute("save_task", update)
                check(retry.get("unchanged") and retry["version"] != first["version"],
                      "duplicate after lost response")
                try:
                    env["write"]("main", env["page"](A), first["record"], first)
                except env["Refused"] as error:
                    check(str(error) == "version conflict", "unexpected CAS refusal")
                else:
                    raise RuntimeError("stale upstream update accepted")
                check(execute("read", {"area": "main", "task": A})["version"] == retry["version"],
                      "stale update changed task")
                git("commit", "--allow-empty", "-qm", "next milestone", "--only")
                update["expected"] = retry["version"]
                milestone = execute("save_task", update)
                latest = execute("read", {"area": "main", "task": A})["record"]
                check(milestone["version"] != retry["version"] and
                      latest["commit"] == env["head"]() and latest["base"] == first["record"]["base"],
                      "same summary at new milestone")
                check(execute("save_task", update).get("unchanged"), "duplicate milestone")
                print("Isolated main, partial commit, undo, ambiguity, foreign scopes, outage + recovery OK")
            finally:
                process.terminate()


def timeout(*_args):
    raise TimeoutError("check timeout")


if __name__ == "__main__":
    os.chdir(ROOT)
    os.umask(0o077)
    signal.signal(signal.SIGALRM, timeout)
    signal.alarm(150)
    subprocess.run([SCRIPT, "status"], check=True)
    isolated()
    sessions()
