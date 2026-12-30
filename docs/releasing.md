# Releasing redpen

Releases are automated on every push to `main` by
[`.github/workflows/release.yml`](../.github/workflows/release.yml).
Commit messages are the release input: **use Conventional Commits**
(`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, and `!` or
`BREAKING CHANGE:` for breaking changes).

## What happens on push to `main`

Before anything is released, `scripts/sync-history.sh --check` compares `src/history_embed.blood` with every release tag and the working tree. If it stops the run, do what its message says and push again. If a release stopped after its commit and before its tag, the message has the command that creates the tag.

1. **semantic-release** (`.releaserc.json`) analyzes commits since the last
   `vX.Y.Z` tag:
   - `fix:` is a patch release, `feat:` is a minor release, and a breaking change is a major release.
   - Updates `CHANGELOG.md`, and runs `scripts/set-version.sh <version>` to
     update `package.blood`, `flake.nix`, and `src/cli.blood`.
   - Commits `chore(release): <version>` and pushes the tag `v<version>`.
   - Creates the GitHub Release as a draft with generated notes and attaches
     `scripts/install.sh` and `scripts/install.ps1`.
   - If there are no releasable commits, nothing is released.
   - `package.json` replaces `@semantic-release/npm` with a tiny package that is
     already installed. redpen is not published to npm, and that plugin brings
     in a full copy of npm. Remove the override before adding the plugin to
     `.releaserc.json`.
2. **Binary matrix** builds the tagged commit on:
   | Platform | Runner | Asset |
   | --- | --- | --- |
   | Linux x86_64 | `ubuntu-24.04` | `redpen-linux-x86_64.tar.gz` |
   | Linux arm64 | `ubuntu-24.04-arm` | `redpen-linux-aarch64.tar.gz` |
   | macOS arm64 | `ubuntu-24.04` | `redpen-macos-arm64.tar.gz` |

   Each Linux job builds a portable release binary with system Clang, verifies
   it does not link `/nix/store`, writes a `.sha256` checksum, and uploads the
   tarball + checksum to the GitHub Release. Beside them, the `nix` jobs build
   the Nix package for both systems and cache it on Cachix `redpen`. **Publish**
   waits for those too.

   The Mac program is built on Linux by `scripts/build-mac.sh`, because GitHub
   is often short of Macs and drops a job that finds none within 15 minutes
   ([runner-images#15291](https://github.com/actions/runner-images/issues/15291)).
   Clang compiles, and zig links: it brings a list of what the Mac system library
   offers. The script checks the signature, the oldest macOS, and the libraries.
   To run it on Linux: `nix develop .#mac -c scripts/build-mac.sh`.
   [`mac-check.yml`](../.github/workflows/mac-check.yml) then runs the program on
   `macos-26`, and builds the Nix package there for the cache. It is a workflow of
   its own, so a Mac that never comes does not mark the release as failed; repeat
   it with `gh workflow run mac-check.yml -f tag=vX.Y.Z`. **Publish** waits up to five minutes for it. A program
   that fails on a Mac keeps the release a draft; a missing Mac does not.
   Without a tag, and with `--ref BRANCH`, it only builds and tests that branch on a Mac.
3. **Publish** downloads the draft's files, verifies the checksums, and runs the
   program, then publishes the release as the latest. Until then the previous
   release stays the latest one. It then downloads everything again through the
   `/releases/latest/` addresses and runs `install.sh`. If a build failed, the
   release stays a draft: run the workflow by hand with its tag, or push a fix.
4. **Windows** builds `redpen-windows-x86_64.zip` in its own job on
   `windows-2025`, so a problem there does not hold back the other platforms.
   - Nix does not run there. `.github/actions/blood-windows` downloads the
     Blood release for Windows and checks its SHA-256. Change the version and
     checksum there when `flake.lock` moves to another Blood.
   - Blood links against `VCRUNTIME140.dll`, which Windows does not ship
     ([blood#1470](https://github.com/anomalyco/blood/issues/1470)). The action
     puts the static editions of the two runtime libraries first in the linker's
     search path, and `scripts/build-windows.sh` fails if the program still
     needs that file. Drop this once Blood does it.
   - A last job installs the published release with `install.ps1` in Windows
     PowerShell 5.1 and PowerShell 7, then runs `redpen update --force`.
   - It can finish after the release is published. `install.ps1` takes the
     newest release that has the Windows file.
5. **Docker image:** once the release is published, the `image` job starts
   [`docker.yml`](../.github/workflows/docker.yml), a separate workflow, so a
   problem with the image never marks a release as failed. It takes the two
   Linux tarballs of the release, checks their SHA-256, runs
   `scripts/docker-smoke.sh` on x86_64 and arm64, and pushes
   `ghcr.io/steveyackey/redpen` with the tags `X.Y.Z`, `X.Y`, and `latest`
   (and `X` from 1.0 on), an SBOM, and provenance. Only the newest release moves
   `X.Y`, and `latest`. To publish or repeat an existing release:
   `gh workflow run docker.yml -f tag=vX.Y.Z` (from the first release that has
   `docker/`).
6. Releases follow SemVer from the `v0.1.0` baseline tag; a breaking change
   promotes to `1.0.0`.

Cachix cache `redpen` (`https://redpen.cachix.org`) is configured in
`flake.nix` and receives builds from the workflow; `CACHIX_AUTH_TOKEN` is a
repository Actions secret.

## The Docker image

`docker/Dockerfile` only copies files, so both platforms build on one runner.
The base is `gcr.io/distroless/cc-debian13:debug`, pinned by digest: it has the
glibc the binaries need, libstdc++ for the Node.js that GitHub mounts into job
containers, and a BusyBox shell for GitLab CI. To update it, read the new digest
with `docker buildx imagetools inspect` and run the smoke test.

`docker/entrypoint.sh` runs redpen as the owner of the working directory. With
rootless Docker, Podman, and Docker Desktop that owner shows up as root inside,
which is the user outside.

To test a local change, put `amd64/redpen`, `arm64/redpen`, and
`entrypoint.sh` in a directory `context`:

```sh
docker build -f docker/Dockerfile -t redpen-test context
scripts/docker-smoke.sh redpen-test path/to/native/redpen
```

## Install a prebuilt binary

```sh
curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | sh
```

The installer picks the asset for Linux x86_64, Linux arm64, or macOS arm64 (macOS 15 or later),
verifies its SHA-256, and installs to `$REDPEN_INSTALL_DIR` (default
`~/.local/bin`). Set `REDPEN_VERSION=vX.Y.Z` to pin a version.

On 64-bit Windows, in PowerShell:

```powershell
irm https://github.com/steveyackey/redpen/releases/latest/download/install.ps1 | iex
```

It takes the same two variables, installs to `%LOCALAPPDATA%\Programs\redpen`,
and adds that directory to the user `PATH`. It needs no administrator rights and
does not change the execution policy.

The Windows program is not signed. The installer's downloads carry no
"from the internet" mark, so SmartScreen does not ask about them. A zip downloaded
with a browser does carry it, and Windows may then show "Windows protected your PC".
Smart App Control, which is on for some Windows 11 PCs, can block unsigned programs
that Microsoft does not know, however they were installed, and has no exception for
a single program.

## Updating

```sh
redpen update --check      # show what is new for redpen and the site, and change nothing
redpen update              # update redpen and the site in this directory, after a question
redpen update --undo       # put the files of the site back
redpen update --force      # reinstall the current latest release
redpen update --json       # machine-readable result
```

`redpen update` verifies the release asset's SHA-256 before replacing the
running executable. On Windows the old program is renamed to
`redpen.exe.old` first, and the next update removes it. Nix-managed installs (`/nix/store`, profile links) are
never overwritten: update them with `nix profile upgrade redpen` or
`nix flake update`.

The new release does the work on a site: the old one downloads it, checks it, and starts it with
`update --continue task.json`. Every later release reads that file, so its fields
(`UpdateTask` in `src/update.blood`) keep their names and meaning until 1.0.

## Until 1.0

A site of any 0.x release works with every later 0.x release: settings, frontmatter, template values, commands,
and addresses. `scripts/check-old-sites.sh` builds the sites of all release tags, and
`src/promise_tests.blood` holds what the docs name. After a release, add its addresses with
`scripts/check-old-sites.sh path/to/redpen --save`; until then the check prints a note and passes. Renaming
something means that the old name keeps working.

A commit marked as breaking publishes 1.0.0, so none is, until that is what we want. Then:

- A site without `redpen:` in its `site.yaml`, or with a 0.x version there, stops building until `redpen update`
  ran in it. That includes `site/`, `examples/`, and sites in tests.
- `redpen update` needs a way to rename settings and fields in people's files. It belongs in the new release,
  which does the work, so nothing had to be prepared for it in 0.x.

## Version consistency

`scripts/check-versions.sh` (run by `scripts/check.sh` and CI) fails if
`package.blood`, `flake.nix`, and `src/cli.blood` disagree. Do not hand-edit
versions or `CHANGELOG.md` during normal development; push a Conventional
Commit and let the release workflow do it.
