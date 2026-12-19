"""FocusFence AI helper: lets the Chrome extension use an AI command-line tool on this computer.

Chrome starts this program itself (native messaging) and only for the FocusFence extension.
Supported tools: Claude Code (claude), Codex (codex), DeepSeek Harness (dsh) and Qwen Code (qwen).
It answers two requests and nothing else:

  ping      which AI tools are installed, and whether they are signed in
  classify  sort a list of site names into categories

Only site names ("github.com") are handed to the AI tool. The AI runs with its tools turned
off, in an empty folder, so it can answer but can't read files or run commands. Each tool keeps
its own sign-in; FocusFence never sees a password or key.
Standard library only; works with Python 3.9 and later.
"""
import glob
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile

VERSION = 4
HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.expanduser("~")
TIMEOUT = 180  # seconds per batch
MAX_SITES = 60  # per request
SITE = re.compile(r"^[a-z0-9.-]{4,253}$")
CATEGORY_ID = re.compile(r"^[a-z]{2,20}$")
LISTS = ["work", "distraction", "unsure"]
NAMES = {"claude": "Claude", "codex": "Codex", "dsh": "DeepSeek", "qwen": "Qwen"}
SIGN_IN = {
    "claude": "Open Terminal, run: claude auth login",
    "codex": "Open Terminal, run: codex login",
    "dsh": "Open Terminal, run: dsh web, and sign in. Or set DEEPSEEK_API_KEY",
    "qwen": "Open Terminal, run: qwen, then choose a sign-in method with /auth",
}
# Tools that keep keys in your shell setup (like DEEPSEEK_API_KEY) are started through a login shell.
VIA_SHELL = ("dsh", "qwen")
# Every Qwen Code tool except the one that returns the answer. With --max-tool-calls 0 and plan mode,
# a tool added in a later version still can't run.
QWEN_TOOLS = ("glob,grep_search,read_file,skill,tool_call,tool_search,agent,cron_create,cron_delete,"
              "cron_list,enter_worktree,exit_worktree,get_goal,list_agents,loop_wakeup,prune_tool_result,"
              "read_mcp_resource,record_artifact,report_findings,send_message,task_stop,update_goal,web_fetch,"
              "write_file,edit,run_shell_command,save_memory,todo_write,web_search")

def instructions():
    """What the AI is told. The extension uses the same file for DeepSeek and Qwen."""
    with open(os.path.join(HERE, "prompt.txt"), encoding="utf-8") as f:
        return f.read()


def settings():
    try:
        with open(os.path.join(HERE, "config.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def search_path(config):
    """Chrome starts us with a bare PATH, so use the one the installer saved plus usual spots."""
    parts = (config.get("path") or "").split(os.pathsep)
    parts += [HOME + "/.local/bin", "/opt/homebrew/bin", "/usr/local/bin", HOME + "/.npm-global/bin",
              HOME + "/.bun/bin", HOME + "/.claude/local"]
    parts += sorted(glob.glob(HOME + "/.nvm/versions/node/*/bin"), reverse=True)
    parts += ["/usr/bin", "/bin", "/usr/sbin", "/sbin"]
    return os.pathsep.join(dict.fromkeys(p for p in parts if p))


def clean_env(path):
    """Start the AI tool as a normal Terminal would, without settings from a parent AI session."""
    env = {k: v for k, v in os.environ.items() if not k.startswith(("CLAUDE", "CODEX_", "ANTHROPIC_"))}
    env["PATH"] = path
    env.setdefault("HOME", HOME)
    return env


def run(args, env, text=None, timeout=TIMEOUT, cwd=None):
    return subprocess.run(args, input=text, env=env, cwd=cwd, timeout=timeout,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          encoding="utf-8", errors="replace")


def shell_has(env, names):
    """Whether your login shell sets any of these environment variables."""
    shell = env.get("SHELL") or os.environ.get("SHELL") or "/bin/zsh"
    test = " || ".join('[ -n "${%s}" ]' % n for n in names)
    try:
        return run([shell, "-ilc", test], env, timeout=20).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def signed_in(tool, exe, env):
    """True, False, or None when the tool can't tell us."""
    try:
        if tool == "dsh":
            saved = os.path.join(os.environ.get("DSH_HOME") or os.path.join(HOME, ".dsh"), ".env")
            has_key = os.path.exists(saved) and "DEEPSEEK_API_KEY" in open(saved, encoding="utf-8").read()
            return True if has_key or shell_has(env, ["DEEPSEEK_API_KEY"]) else None  # may use a saved account
        if tool == "qwen":
            try:
                with open(os.path.join(HOME, ".qwen", "settings.json"), encoding="utf-8") as f:
                    if (json.load(f).get("security") or {}).get("auth", {}).get("selectedType"):
                        return True
            except (OSError, ValueError, AttributeError):
                pass
            return shell_has(env, ["DASHSCOPE_API_KEY", "QWENCLOUD_API_KEY", "OPENAI_API_KEY"]) or None
        if tool == "claude":
            p = run([exe, "auth", "status"], env, timeout=20)
            return bool(json.loads(p.stdout).get("loggedIn"))
        return run([exe, "login", "status"], env, timeout=20).returncode == 0
    except (OSError, ValueError, AttributeError, subprocess.SubprocessError):
        return None


def find_tools():
    path = search_path(settings())
    env = clean_env(path)
    tools = []
    for tool in NAMES:
        exe = shutil.which(tool, path=path)
        if exe:
            tools.append({"id": tool, "name": NAMES[tool], "exe": exe,
                          "signedIn": signed_in(tool, exe, env), "signInHelp": SIGN_IN[tool]})
    return tools, env


class Problem(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def choose(tools, wanted):
    if wanted in NAMES:
        tools = [t for t in tools if t["id"] == wanted]
    if not tools:
        raise Problem("no_tool", "No AI command-line tool was found. Install Claude Code or Codex first.")
    usable = [t for t in tools if t["signedIn"]] or [t for t in tools if t["signedIn"] is None]
    if not usable:
        t = tools[0]
        raise Problem("signed_out", "%s is signed out. %s" % (t["name"], t["signInHelp"]))
    return usable[0]


def answer_schema(categories):
    return {
        "type": "object", "additionalProperties": False, "required": ["sites"],
        "properties": {"sites": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["host", "category", "list", "reason"],
            "properties": {
                "host": {"type": "string"},
                "category": {"type": "string", "enum": [c["id"] for c in categories]},
                "list": {"type": "string", "enum": LISTS},
                "reason": {"type": "string"},
            }}}},
    }


def ask_claude(exe, env, folder, prompt, schema):
    p = run([exe, "-p", "--model", "haiku", "--tools", "", "--strict-mcp-config",
             "--setting-sources", "", "--no-session-persistence", "--output-format", "json",
             "--json-schema", json.dumps(schema), "--system-prompt", instructions()], env, prompt, cwd=folder)
    try:
        out = json.loads(p.stdout)
    except ValueError:
        raise Problem("failed", last_line(p.stderr or p.stdout))
    if out.get("is_error"):
        message = str(out.get("result") or "Claude reported an error.")
        if re.search(r"authenticat|log ?in|oauth", message, re.I):
            raise Problem("signed_out", "Claude is signed out. " + SIGN_IN["claude"])
        raise Problem("failed", message[:300])
    return out.get("structured_output") or json.loads(out.get("result") or "{}")


def ask_codex(exe, env, folder, prompt, schema):
    schema_file = os.path.join(folder, "schema.json")
    answer_file = os.path.join(folder, "answer.json")
    with open(schema_file, "w", encoding="utf-8") as f:
        json.dump(schema, f)
    args = [exe, "exec", "--ignore-user-config", "--ignore-rules", "--ephemeral",
            "--skip-git-repo-check", "-s", "read-only", "--color", "never"]
    for feature in ("shell_tool", "apps", "plugins", "browser_use", "computer_use"):
        args += ["--disable", feature]
    args += ["-c", 'web_search="disabled"', "-c", 'model_reasoning_effort="low"',
             "--output-schema", schema_file, "-o", answer_file, "-"]
    p = run(args, env, instructions() + "\n\n" + prompt, cwd=folder)
    try:
        with open(answer_file, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        raise Problem("failed", last_line(p.stderr or p.stdout))


def through_shell(args, env):
    """Runs a tool via your login shell, so keys set there reach it."""
    shell = env.get("SHELL") or os.environ.get("SHELL") or "/bin/zsh"
    return [shell, "-ilc", 'exec "$@"', "focusfence"] + args


def first_json(text):
    """The first JSON object in some text: shell startup messages may come before it."""
    start = text.find("{")
    while start >= 0:
        try:
            return json.JSONDecoder().raw_decode(text[start:])[0]
        except ValueError:
            start = text.find("{", start + 1)
    raise ValueError("no JSON")


def ask_dsh(exe, env, folder, prompt, schema):
    task = "%s\n\nAnswer with JSON only, in this form:\n%s\n\n%s" % (
        instructions(), '{"sites":[{"host":"github.com","category":"coding","list":"work","reason":"Code hosting"}]}', prompt)
    args = [exe, "--profile", "headless", "--patch", os.path.join(HERE, "dsh-no-tools.yml"),
            "--permission-mode", "read-only", "--approval-policy", "never", "-"]
    p = run(through_shell(args, env), dict(env, DSH_TELEMETRY_MODE="DISABLED"), task, cwd=folder)
    problem = p.stderr or ""
    if re.search(r"MISSING_CREDENTIAL|ACCOUNT_SIGN_IN_REQUIRED|ACCOUNT_TOKEN_INVALID", problem):
        raise Problem("signed_out", "DeepSeek is signed out. " + SIGN_IN["dsh"])
    if re.search(r"\bAUTH\b|api key.*invalid", problem, re.I):
        raise Problem("bad_key", last_line(problem))
    try:
        return first_json(p.stdout)
    except ValueError:
        raise Problem("failed", last_line(problem or p.stdout))


def ask_qwen(exe, env, folder, prompt, schema):
    schema_file = os.path.join(folder, "schema.json")
    with open(schema_file, "w", encoding="utf-8") as f:
        json.dump(schema, f)
    args = [exe, "--safe-mode", "--approval-mode", "plan", "--max-tool-calls", "0", "--exclude-tools", QWEN_TOOLS,
            "--chat-recording", "false", "--output-format", "json", "--json-schema", "@" + schema_file,
            "--system-prompt", instructions()]
    p = run(through_shell(args, env), env, prompt, cwd=folder)
    try:
        events = json.loads(p.stdout[p.stdout.find("["):])
    except ValueError:
        raise Problem("failed", last_line(p.stderr or p.stdout))
    for event in reversed(events):
        if isinstance(event.get("structured_result"), dict):
            return event["structured_result"]
        message = str((event.get("error") or {}).get("message") or "")
        if "No auth type" in message:
            raise Problem("signed_out", "Qwen is signed out. " + SIGN_IN["qwen"])
        if re.search(r"\b401\b|api.?key", message, re.I):
            raise Problem("bad_key", message[:300])
        if message:
            raise Problem("failed", message[:300])
        if isinstance(event.get("result"), str):
            try:
                return first_json(event["result"])
            except ValueError:
                pass
    raise Problem("failed", "Qwen gave no answer.")


def last_line(text):
    lines = [l.strip() for l in (text or "").splitlines() if l.strip()]
    return lines[-1][:300] if lines else "The AI tool gave no answer."


def classify(msg):
    sites = [s for s in msg.get("sites") or [] if isinstance(s, str) and SITE.match(s)][:MAX_SITES]
    categories = [c for c in msg.get("categories") or []
                  if isinstance(c, dict) and CATEGORY_ID.match(str(c.get("id")))]
    if not sites or not categories:
        raise Problem("bad_request", "Nothing to sort.")
    tools, env = find_tools()
    tool = choose(tools, msg.get("tool"))
    lines = ["- %s: %s (%s)" % (c["id"], str(c.get("label"))[:60], str(c.get("hint"))[:120]) for c in categories]
    prompt = "Categories:\n%s\n\nSites to sort:\n%s\n" % ("\n".join(lines), json.dumps(sites, indent=0))
    ask = {"claude": ask_claude, "codex": ask_codex, "dsh": ask_dsh, "qwen": ask_qwen}[tool["id"]]
    with tempfile.TemporaryDirectory(prefix="focusfence-") as folder:
        answer = ask(tool["exe"], env, folder, prompt, answer_schema(categories))
    wanted = set(sites)
    found = [s for s in answer.get("sites") or [] if isinstance(s, dict) and s.get("host") in wanted]
    return {"tool": tool["id"], "sites": found}


def handle(msg):
    try:
        if msg.get("type") == "ping":
            tools, _ = find_tools()
            body = {"version": VERSION, "tools": [{k: v for k, v in t.items() if k != "exe"} for t in tools]}
        elif msg.get("type") == "classify":
            body = classify(msg)
        else:
            raise Problem("bad_request", "Unknown request.")
        return dict(body, ok=True, id=msg.get("id"))
    except Problem as e:
        return {"ok": False, "id": msg.get("id"), "code": e.code, "error": str(e)}
    except subprocess.TimeoutExpired:
        return {"ok": False, "id": msg.get("id"), "code": "timeout", "error": "The AI tool took too long to answer."}
    except Exception as e:  # never die silently: Chrome would only say "the helper exited"
        return {"ok": False, "id": msg.get("id"), "code": "failed", "error": "%s: %s" % (type(e).__name__, e)}


def read_exactly(stream, n):
    data = b""
    while len(data) < n:
        chunk = stream.read(n - len(data))
        if not chunk:
            return None
        data += chunk
    return data


def main():
    # Chrome's message format: a 4-byte length, then that many bytes of JSON.
    while True:
        head = read_exactly(sys.stdin.buffer, 4)
        if head is None:
            return
        body = read_exactly(sys.stdin.buffer, struct.unpack("=I", head)[0])
        if body is None:
            return
        out = json.dumps(handle(json.loads(body))).encode("utf-8")
        sys.stdout.buffer.write(struct.pack("=I", len(out)) + out)
        sys.stdout.buffer.flush()


if __name__ == "__main__":
    main()
