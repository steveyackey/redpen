#!/usr/bin/env bash
# sync-history.sh — keep every version of the starter's and the theme's files that a release had.
#
# "redpen update-theme" compares a site's templates and styles with them, so it can tell a file
# nobody edited from one that somebody did. The texts come from the release tags (vX.Y.Z) and
# the working tree, and go to src/history_embed.blood. Lines that versions share are kept once.
#
# Usage:
#   scripts/sync-history.sh           write src/history_embed.blood (needs the release tags)
#   scripts/sync-history.sh --check   check that it has the files of the working tree as the
#                                     newest version, and those of every release (needs the tags)
#   scripts/sync-history.sh --check-newest
#                                     check only the files of the working tree, where there is no
#                                     history, as in the sandbox of "nix flake check"

set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)

case "${1:-}" in
  ""|--check|--check-newest) ;;
  -h|--help) sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
  *) printf 'sync-history: unknown option: %s (try --help)\n' "$1" >&2; exit 2 ;;
esac

exec python3 - "$ROOT" "${1:-}" <<'PY'
import io, os, re, subprocess, sys, tarfile

root, mode = sys.argv[1], sys.argv[2]
out_path = os.path.join(root, "src/history_embed.blood")
kept = ("templates/", "static/style.css", "static/favicon.svg")

def git(*args):
    return subprocess.run(["git", "-C", root, *args], capture_output=True, check=True).stdout

def release_tags():
    try:
        tags = re.findall(r"^v(\d+)\.(\d+)\.(\d+)$", git("tag", "-l").decode(), re.M)
    except (OSError, subprocess.CalledProcessError):
        return []
    return ["%d.%d.%d" % t for t in sorted(tuple(int(n) for n in t) for t in tags)]

def text_of(quote, body, indent):
    """The value of a Blood text block."""
    if quote == '"""':
        lines = body.split("\n")
        body = "\n".join(l[len(indent):] if l.startswith(indent) else l.lstrip(" ") for l in lines)
        return re.sub(r"\\(.)", lambda m: {"n": "\n", "t": "\t", "r": "\r"}.get(m[1], m[1]), body, flags=re.S)
    return body

def starter_files(sources):
    """What `redpen new` writes, read from the source of scaffold_site."""
    consts, files = {}, {}
    for src in sources:
        for m in re.finditer(r'^(?:pub )?const ([A-Z0-9_]+): str = """\n(.*?)\n([ \t]*)"""$', src, re.M | re.S):
            consts[m[1]] = text_of('"""', m[2], m[3])
        for m in re.finditer(r'^(?:pub )?const ([A-Z0-9_]+): str = r(#+)"(.*?)"\2$', src, re.M | re.S):
            consts[m[1]] = m[3]
    for src in sources:
        for m in re.finditer(r'scaffold_write\(\w+, "([^"]+)", ([A-Z0-9_]+)\)', src):
            files[m[1]] = consts[m[2]]
    return files

def pick(kind, files):
    if not files: sys.exit("sync-history: no %s files found" % kind)
    return {(kind, path): text for path, text in files.items() if path.startswith(kept)}

def at_tag(tag):
    with tarfile.open(fileobj=io.BytesIO(git("archive", refs[tag], "src", "theme"))) as tar:
        files = {m.name: tar.extractfile(m).read().decode("utf-8") for m in tar if m.isfile()}
    found = pick("starter", starter_files([t for n, t in files.items() if n.endswith(".blood") and "history_embed" not in n]))
    found.update(pick("theme", {n[6:]: t for n, t in files.items() if n.startswith("theme/")}))
    return found

def in_tree():
    read = lambda path: open(path, encoding="utf-8", newline="").read()
    src = os.path.join(root, "src")
    found = pick("starter", starter_files([read(os.path.join(src, n)) for n in sorted(os.listdir(src)) if n.endswith(".blood") and "history_embed" not in n]))
    theme = os.path.join(root, "theme")
    files = {}
    for folder, _, names in os.walk(theme):
        for n in names:
            path = os.path.join(folder, n)
            files[os.path.relpath(path, theme).replace(os.sep, "/")] = read(path)
    found.update(pick("theme", files))
    return found

def pieces(path, text):
    """The minified stylesheet is a single line, so it is cut after each rule."""
    if path.endswith("partials/styles.html"): return "rules", [p for p in re.split(r"(?<=\})", text.replace("\n", "")) if p]
    return "lines", text.split("\n")

def join(how, parts):
    return "".join(parts) + "\n" if how == "rules" else "\n".join(parts)

def encode(history):
    pool, numbers, rows = [], {}, []
    for (kind, path), versions in sorted(history.items()):
        for since, text in versions:
            how, parts = pieces(path, text)
            if join(how, parts) != text: sys.exit("sync-history: %s cannot be written down" % path)
            runs = []
            for part in parts:
                n = numbers.setdefault(part, len(pool))
                if n == len(pool): pool.append(part)
                if runs and runs[-1][1] + 1 == n: runs[-1][1] = n
                else: runs.append([n, n])
            rows.append(" ".join([kind, path, since or "-", how, ",".join("%d" % a if a == b else "%d-%d" % (a, b) for a, b in runs)]))
    return pool, rows

def decode(source):
    m = re.search(r'HISTORY_PARTS: str = r##"(.*?)"##', source, re.S)
    rows = re.search(r'HISTORY_FILES: str = r##"(.*?)"##', source, re.S)
    pool, history = m[1].split("\n"), {}
    for row in rows[1].split("\n"):
        kind, path, since, how, runs = row.split(" ")
        parts = []
        for run in runs.split(","):
            a, _, b = run.partition("-")
            parts += pool[int(a):int(b or a) + 1]
        history.setdefault((kind, path), []).append((since, join(how, parts)))
    return history

def version_at(commit):
    m = re.search(r'^\s*version: "([^"]+)"', git("show", commit + ":package.blood").decode(), re.M)
    return m and m[1]

def release_commit(version):
    """The commit on main that will get the tag of this version: the merged release pull request."""
    try:
        for commit in git("rev-list", "--first-parent", "HEAD", "--", "package.blood").decode().split():
            if version_at(commit) == version != version_at(commit + "^1"): return commit
    except (OSError, subprocess.CalledProcessError): pass
    return None

tags, now = release_tags() if mode != "--check-newest" else [], in_tree()
refs = {tag: "v" + tag for tag in tags}

if mode != "--check-newest":
    # A release that is missing here would drop out of the history without a word.
    version = re.search(r'^\s*version: "([^"]+)"', open(os.path.join(root, "package.blood"), encoding="utf-8").read(), re.M)[1]
    if version not in tags:
        # The release pull request and the first minutes after its merge have a version without a tag.
        # A check takes the commit that will get the tag; writing waits for the tag.
        commit = release_commit(version)
        if mode == "--check" and commit and version_at(commit + "^1") in tags:
            tags.append(version)
            refs[version] = commit
        else:
            sys.exit("\n".join([
                "sync-history: the tag v%s of the current version is not here, so its files cannot be checked." % version,
                "Run: git fetch --tags --unshallow (or without --unshallow in a full clone)",
                "If it is still missing, the release workflow has not made it yet. When its run for this commit has failed or was canceled, run it again: %s" % (commit or "the merge of the release pull request"),
                "When that run failed because this history is out of date, make the tag here only, and don't push it: git tag v%s %s" % (version, commit or "COMMIT"),
                "Then run scripts/sync-history.sh and commit the result. The workflow makes the real tag."]))

if mode:
    try: source = open(out_path, encoding="utf-8").read()
    except OSError: source = ""
    have, wrong = decode(source) if source else {}, []
    for key, text in now.items():
        if not have.get(key) or have[key][-1][1] != text: wrong.append("%s %s: the newest version is missing" % key)
    for tag in tags:
        for key, text in at_tag(tag).items():
            if all(text != t for _, t in have.get(key, [])): wrong.append("%s %s: the version of %s is missing" % (*key, tag))
    if wrong:
        print("\n".join(wrong[:20]), file=sys.stderr)
        sys.exit("The history of the theme is out of date, so `redpen update-theme` would take new files for edited ones.\nRun: git fetch --tags && scripts/sync-history.sh\nThen add a line about each new version to src/theme_notes.blood, and commit both.")
    print("The history of the theme is up to date (%s)." % ("%d release tags checked" % len(tags) if tags else "newest version only"))
    sys.exit(0)

history = {}
for since, files in [(t, at_tag(t)) for t in tags] + [("", now)]:
    for key, text in files.items():
        versions = history.setdefault(key, [])
        if not versions or versions[-1][1] != text: versions.append((since, text))
    for key in history:
        if key not in files: sys.exit("sync-history: %s %s is gone since %s; update-theme does not know how to remove files" % (*key, since or "the last release"))
pool, rows = encode(history)
body = "\n".join(pool)
if '"##' in body: sys.exit('sync-history: a line holds "##, which ends the text')
with open(out_path, "w", encoding="utf-8", newline="") as f:
    f.write('/// Every version of the starter\'s and the theme\'s files that a release had. Written by scripts/sync-history.sh; do not edit.\nnamespace redpen\n\n')
    f.write('/// The different lines of all versions.\nconst HISTORY_PARTS: str = r##"%s"##\n\n' % body)
    f.write('/// One version of a file on each line, oldest first: kind, path, first release ("-" when it has none yet), how its parts are joined, and which parts.\nconst HISTORY_FILES: str = r##"%s"##\n' % "\n".join(rows))
print("Wrote %d versions of %d files, %d KB." % (len(rows), len(history), os.path.getsize(out_path) // 1000))
PY
