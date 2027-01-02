# Releasing redpen

[`.github/workflows/release.yml`](../.github/workflows/release.yml) runs on every push to `main`.
[release-please](https://github.com/googleapis/release-please) keeps one **release pull request** open, named
`chore(release): X.Y.Z`. It collects what was merged since the last release, with the next version and the
changelog. **Merging it publishes the release.** Until then, nothing reaches users.

## How a change gets into a release

A pull request is merged with **Squash and merge**, so its title becomes one commit on `main` and one line in the
release notes. `title.yml` checks that the title is a Conventional Commit:

| Title | Effect |
| --- | --- |
| `feat: …` | The next release is a minor one: 0.33.1 becomes 0.34.0 |
| `fix: …`, `perf: …`, `revert: …` | A patch release: 0.33.1 becomes 0.33.2 |
| `docs:`, `refactor:`, `test:`, `build:`, `ci:`, `chore:`, `style:` | None, and not in the notes |

Don't use merge commits. release-please reads the commits of `main` by date and stops at the last release, so it
misses the commits of a branch that are older than that release, without a word. In the repository settings,
squash merging is the only way to merge, and its commit takes only the title.

A breaking change (`feat!:`) before 1.0 makes a minor release (`bump-minor-pre-major`), but it still breaks the
promise [below](#until-10), so the title check refuses it. 1.0.0 comes only when somebody asks for it: add
`"release-as": "1.0.0"` to the package in `release-please-config.json`, and remove it after the release.

## Publish a release

1. Wait until the `release` job for the newest commit on `main` is green, about a minute after a merge. A change
   that is merged after the last update of the release pull request still ships with it, but stays out of the notes
   for good.
2. Open the pull request `chore(release): X.Y.Z` and read the notes. To change a line, or to make several of it, add
   this to the description of the merged pull request it came from. The next push to `main` picks it up:

   ```text
   BEGIN_COMMIT_OVERRIDE
   feat: what the notes should say

   fix: a second line
   END_COMMIT_OVERRIDE
   ```
3. Wait until `check`, `windows`, and `linux` are green. `release.yml` starts them after each update of the pull request. GitHub
   also shows **Approve workflows to run**, because a workflow opened the pull request. That button only repeats the
   checks. Click it when they did not start.
4. Test it. The branch of the pull request has to hold the newest commit of `main`; every push to `main` brings it up
   to date (`always-update`), and starts the checks again. Build the program from that branch, and try each entry of the notes with it, the way
   somebody with a site would. If one doesn't work, don't merge: a published release can't be taken back.
5. Squash and merge it, if nothing was merged to `main` since the test. Then watch the run until the release is public,
   and install it. When GitHub had no Mac free, run `mac-check.yml` again with the tag.

release-please can open the pull request because "Allow GitHub Actions to create and approve pull requests" is on,
in Settings, Actions, General. Its settings are in `release-please-config.json`, and the last released version is in
`.release-please-manifest.json`. It finds the version in `package.blood`, `flake.nix`, `src/cli.blood`, and `site/site.yaml` (the docs site shows it) by the
comment `x-release-please-version`.

The changelog is a page of the docs site, `site/content/docs/reference/changelog.md`. release-please puts each entry above
the newest one and leaves the frontmatter alone (`changelog-path`), so the page goes online with its release.
The title of a pull request is thus text on the site: a broken link in one fails the checks of the release pull
request. Correct it with the override in step 2 above.

## What happens after the merge

Before anything is released, `scripts/sync-history.sh --check` compares `src/history_embed.blood` with every release tag and the working tree. If it stops the run, do what its message says.

1. **release-please** creates the tag `vX.Y.Z` on the merge, and the GitHub Release as a draft. The workflow attaches
   `scripts/install.sh` and `scripts/install.ps1`. The tag comes at once (`force-tag-creation`), because release-please
   looks for it to know what the next release has to contain.
   If a run failed or was canceled before the draft was there, run it again. After that, run the workflow by hand
   with the tag: `gh workflow run release.yml -f tag=vX.Y.Z`. That works from 0.39.0 on, the first release that has `scripts/build-linux.sh`. Wait until no other run builds the same tag: both would upload.
2. **Binary matrix** builds the tagged commit on:
   | Platform | Runner | Asset |
   | --- | --- | --- |
   | Linux x86_64 | `ubuntu-24.04` | `redpen-linux-x86_64.tar.gz` |
   | Linux arm64 | `ubuntu-24.04-arm` | `redpen-linux-aarch64.tar.gz` |
   | macOS arm64 | `ubuntu-24.04` | `redpen-macos-arm64.tar.gz` |

   Each Linux job runs `scripts/build-linux.sh`, which builds with system Clang
   and stops when the program needs a file of Nix or a glibc newer than 2.34.
   `scripts/test-old-linux.sh` then runs it on Amazon Linux 2023 and Ubuntu
   22.04, the systems of hosts that build sites. The job uploads the tarball and
   its `.sha256` checksum to the GitHub Release. Beside them, the `nix` jobs build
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
6. **Docs site:** [`pages.yml`](../.github/workflows/pages.yml) puts `site/` online, so that a new feature and its
   docs arrive together. A change to `site/` alone goes online right after its merge, as long as
   no `feat:`, `fix:`, `perf:`, or `revert:` waits for a release. Otherwise it goes online with that release. To publish `main` as it is,
   run `gh workflow run pages.yml`.

Everything runs in one workflow, or is started by it, because a tag or release made with the token of a workflow
starts no other workflow.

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

## The GitHub action

`action.yml` and `scripts/action.sh` are what `uses: steveyackey/redpen@vX.Y.Z` runs in the workflow of a site. The tag
picks only these files: the redpen comes from `redpen:` in the site's `site.yaml`. So a release has nothing extra to do, there is no
moving tag such as `v0`, and the tag in the docs can stay as it is. People leave an old tag in
their workflow, so an old action must be able to install every later release: keep the names of the release files and the
`.sha256` beside them, and the output of `redpen --version`.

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

No commit is marked as breaking until we want 1.0.0. Then:

- A site without `redpen:` in its `site.yaml`, or with a 0.x version there, stops building until `redpen update`
  ran in it. That includes `site/`, `examples/`, and sites in tests.
- `redpen update` needs a way to rename settings and fields in people's files. It belongs in the new release,
  which does the work, so nothing had to be prepared for it in 0.x.

## Version consistency

`scripts/check-versions.sh` (run by `scripts/check.sh` and CI) fails if
`package.blood`, `flake.nix`, `src/cli.blood`, `site/site.yaml`, `.release-please-manifest.json`, and
the newest entry of the changelog disagree, or if `package.blood`, `package.lock`, and
`.github/actions/blood-windows/action.yml` name different versions of Blood. Do not hand-edit
versions or the changelog: the release pull request does it.
