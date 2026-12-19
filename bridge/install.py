"""Connects FocusFence to the AI command-line tools on this computer (macOS and Linux).

  python3 install.py                 connect
  python3 install.py <extension id>  connect, for a copy of FocusFence with that id
  python3 install.py --uninstall     disconnect and remove the helper

It copies one small program into your user folder and tells Chrome that FocusFence, and no
other extension, may start it. No admin rights needed.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

NAME = "com.focusfence.ai"
HERE = os.path.dirname(os.path.realpath(__file__))
HOME = os.path.expanduser("~")
MAC = sys.platform == "darwin"
APP_DIR = HOME + ("/Library/Application Support/FocusFence" if MAC else "/.local/share/focusfence")
BROWSERS = {
    "Chrome": "Library/Application Support/Google/Chrome",
    "Chrome Beta": "Library/Application Support/Google/Chrome Beta",
    "Chromium": "Library/Application Support/Chromium",
    "Edge": "Library/Application Support/Microsoft Edge",
    "Brave": "Library/Application Support/BraveSoftware/Brave-Browser",
    "Arc": "Library/Application Support/Arc/User Data",
} if MAC else {
    "Chrome": ".config/google-chrome",
    "Chromium": ".config/chromium",
    "Edge": ".config/microsoft-edge",
    "Brave": ".config/BraveSoftware/Brave-Browser",
}


def extension_id(folder):
    """Chrome derives the id of an unpacked extension from its folder path."""
    digest = hashlib.sha256(os.path.realpath(folder).encode("utf-8")).hexdigest()[:32]
    return "".join(chr(ord("a") + int(c, 16)) for c in digest)


def terminal_path():
    """The PATH your own Terminal uses, so tools installed with npm, nvm or Homebrew are found."""
    shell = os.environ.get("SHELL") or "/bin/sh"
    try:
        out = subprocess.run([shell, "-ilc", 'printf "\\n@@%s@@" "$PATH"'], timeout=15, encoding="utf-8",
                             stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout
        found = re.search(r"@@(.+)@@", out)
        if found:
            return found.group(1)
    except (OSError, subprocess.SubprocessError):
        pass
    return os.environ.get("PATH", "")


def browser_dirs(extra=None):
    if extra:
        return {extra: extra}
    return {n: os.path.join(HOME, p) for n, p in BROWSERS.items() if os.path.isdir(os.path.join(HOME, p))}


def manifest_path(folder):
    return os.path.join(folder, "NativeMessagingHosts", NAME + ".json")


def uninstall(folders):
    for name, folder in folders.items():
        if os.path.exists(manifest_path(folder)):
            os.remove(manifest_path(folder))
            print("Disconnected from %s." % name)
    if os.path.isdir(APP_DIR):
        shutil.rmtree(APP_DIR)
    print("The AI helper is removed.")


def install(folders, ids):
    os.makedirs(APP_DIR, exist_ok=True)
    program = os.path.join(APP_DIR, "focusfence_ai.py")
    for name in ("focusfence_ai.py", "prompt.txt", "dsh-no-tools.yml"):
        shutil.copyfile(os.path.join(HERE, name), os.path.join(APP_DIR, name))
    with open(os.path.join(APP_DIR, "config.json"), "w", encoding="utf-8") as f:
        json.dump({"path": terminal_path()}, f, indent=2)
    # Chrome needs something it can run directly. This also pins the Python used right now.
    launcher = os.path.join(APP_DIR, "focusfence-ai")
    quote = lambda s: "'" + s.replace("'", "'\\''") + "'"
    with open(launcher, "w", encoding="utf-8") as f:
        f.write("#!/bin/sh\nexec %s -I %s\n" % (quote(sys.executable), quote(program)))
    os.chmod(launcher, 0o755)

    if not folders:
        sys.exit("No supported browser found (Chrome, Edge, Brave, Arc or Chromium).")
    for name, folder in folders.items():
        target = manifest_path(folder)
        origins = {"chrome-extension://%s/" % i for i in ids}
        try:
            with open(target, encoding="utf-8") as f:
                origins |= set(json.load(f).get("allowed_origins") or [])
        except (OSError, ValueError):
            pass
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "w", encoding="utf-8") as f:
            json.dump({"name": NAME, "description": "FocusFence AI helper", "path": launcher,
                       "type": "stdio", "allowed_origins": sorted(origins)}, f, indent=2)
        print("Connected to %s." % name)

    sys.path.insert(0, HERE)
    sys.dont_write_bytecode = True
    import focusfence_ai
    focusfence_ai.HERE = APP_DIR
    tools, _ = focusfence_ai.find_tools()
    print()
    if not tools:
        print("No AI tool found yet. Install Claude Code or Codex, then run this again.")
    for t in tools:
        state = {True: "ready", False: "signed out. " + t["signInHelp"], None: "installed"}[t["signedIn"]]
        print("%s: %s" % (t["name"], state))
    print("\nDone. Go back to FocusFence and click Check again.")


def main():
    global APP_DIR
    args = sys.argv[1:]
    profile = None
    if "--browser-dir" in args:  # for tests: a browser profile folder to use instead
        at = args.index("--browser-dir")
        profile = os.path.abspath(args[at + 1])
        del args[at:at + 2]
        APP_DIR = os.path.join(profile, "FocusFence")
    folders = browser_dirs(profile)
    if "--uninstall" in args:
        return uninstall(folders)
    bad = [a for a in args if not re.match(r"^[a-p]{32}$", a)]
    if bad:
        sys.exit("Not an extension id: %s" % bad[0])
    install(folders, [extension_id(os.path.dirname(HERE))] + args)


if __name__ == "__main__":
    main()
