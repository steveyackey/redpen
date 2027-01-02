---
title: "Releases"
description: "How redpen versions, tags, builds, and distributes releases: the release pull request, binary assets, Cachix, and redpen update."
order: 9
updated: "2026-12-30"
---

redpen uses SemVer. Changes merged to `main` collect in a release pull request, and merging that one publishes them. The titles of pull requests decide the version; nobody edits versions or the [changelog](changelog.md) by hand.

## Conventional Commits

Pull requests are squashed, so the title of each becomes one commit on `main` and one line in the release notes:

| Title | Release effect |
| --- | --- |
| `fix:`, `perf:`, `revert:` | Patch release |
| `feat:` | Minor release |
| `docs:`, `refactor:`, `test:`, `build:`, `ci:`, `chore:`, `style:` | None, and not in the notes |

Examples: `feat: add per-section llms bundles`, `fix: prune stale tag pages`. A check refuses other titles, and also breaking changes (`feat!:`): until 1.0, sites keep working with every new release.

## Release workflow

`.github/workflows/release.yml` runs on pushes to `main` and on manual `workflow_dispatch` (with an existing tag, to build and upload its files again).

1. **release-please** opens or updates the pull request `chore(release): X.Y.Z`. It holds the new [changelog](changelog.md) entry and the version in `package.blood`, `flake.nix`, `src/cli.blood` (`CLI_VERSION`), and `site/site.yaml`, which is the one that these docs show at the top. When nothing since the last release belongs in the notes, there is no pull request.
2. A maintainer reads it, tests it, and merges it.
3. release-please creates the tag `vX.Y.Z` and the GitHub Release as a draft with these notes. The workflow attaches `scripts/install.sh` and `scripts/install.ps1`.
4. The macOS and Linux programs are built, all on Linux, and uploaded to the draft. The macOS program then runs on a Mac, when GitHub has one free.
5. A **publish** job downloads the files of the draft, verifies their checksums, and runs the Linux program. It waits up to five minutes for the check on a Mac: a failure there stops the release, and a missing Mac does not. Then, it makes the release the latest one and installs it from the public addresses. If a build failed, the release stays a draft, and the previous release stays the latest.
6. The Windows zip can follow a little later, and the Docker image is built from the published release.
7. This site goes online with the release. A correction to the docs alone goes online right after its merge, unless features or fixes are waiting for a release.

### Version consistency

`scripts/check-versions.sh` fails if `package.blood`, `flake.nix`, `src/cli.blood`, `site/site.yaml`, and `.release-please-manifest.json` disagree. It runs inside `scripts/check.sh` and CI. It also fails if the newest entry of the changelog is for another version, or if `package.blood`, `package.lock`, and the Windows action name different versions of Blood. Do not edit versions or the changelog by hand: the release pull request does it. `scripts/set-version.sh` is for tests.

## Binary assets

The release workflow builds and uploads these files:

| Platform | Runner | Asset |
| --- | --- | --- |
| Linux x86_64 | `ubuntu-24.04` | `redpen-linux-x86_64.tar.gz` |
| Linux arm64 | `ubuntu-24.04-arm` | `redpen-linux-aarch64.tar.gz` |
| macOS arm64 | `ubuntu-24.04` | `redpen-macos-arm64.tar.gz` |
| Windows x86_64 | `windows-2025` | `redpen-windows-x86_64.zip` |

Windows has its own job, without Nix: it downloads the Blood release for Windows, checks that the program needs only libraries that Windows ships, and uploads a zip and its checksum. After the release is published, another job installs it with `install.ps1` in both PowerShell versions. The macOS program is built on Linux too, by `scripts/build-mac.sh`: Clang compiles it, and Zig links it. The script checks that the program is signed, needs macOS 15 or later, and uses only the system library. For Linux, the job:

1. Checks out the release tag, installs Nix, and configures the Cachix cache.
2. Builds the Nix package (`nix build .#packages.<system>.default`).
3. Builds a portable release binary with system Clang (`blood build redpen.main --release`).
4. Verifies that the binary needs no file of Nix and no glibc newer than 2.34, and runs it on Amazon Linux 2023 and Ubuntu 22.04.
5. Writes `<asset>.sha256`, packages `redpen` in a `.tar.gz`, and uploads the tarball and checksum to the GitHub Release.

`install.sh` and `install.ps1` are attached to the release too. `https://github.com/steveyackey/redpen/releases/latest/download/install.sh` always leads to the latest one.

Once the release is published, the `docker` workflow puts the two Linux ones into the image `ghcr.io/steveyackey/redpen`. See [Install with Docker](../start/install.md#with-docker).

The Cachix cache `redpen` (`https://redpen.cachix.org`) is configured in `flake.nix` and receives builds from CI using the `CACHIX_AUTH_TOKEN` Actions secret.

## Installing and updating

Prebuilt binaries are installed with the release script:

```sh title="terminal"
curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | sh
```

On Windows, use PowerShell:

```powershell title="PowerShell"
irm https://github.com/steveyackey/redpen/releases/latest/download/install.ps1 | iex
```

The shell installer selects the asset for Linux x86_64, Linux arm64, or macOS arm64 (macOS 15 or later), verifies its SHA-256 checksum, and installs to `REDPEN_INSTALL_DIR` (default `~/.local/bin`). Set `REDPEN_VERSION=vX.Y.Z` to pin a version. See [Install](../start/install.md).

Release-binary installations can update themselves, and the site they run in:

```text
redpen update [DIR] [--check | --yes | --undo] [--force] [--json]
```

| Flag | Effect |
| --- | --- |
| `--check` | Show what is new for redpen and the site without changing anything |
| `--yes` | Update both without a question |
| `--undo` | Put the files of the site back as they were before its last update |
| `--force` | Reinstall the latest release even when already up to date |
| `--json` | Print a machine-readable result |

`redpen update` downloads the matching asset and its `.sha256` from the latest GitHub Release, verifies the checksum, and replaces the running executable. It refuses to overwrite Nix-managed installs (paths under `/nix/store`, `/.nix-profile/`, `/etc/profiles/`, or `/run/current-system/`); update those with `nix profile upgrade redpen` or `nix flake update`. In the Docker image it updates only a site; get the new program with `docker pull`. The command requires `curl`, `sh`, and `tar` at runtime; on Windows, the `curl` and `tar` that come with it.

A site that works with one release works with every later one until the next major version, and all of 0.x counts as one. See [Updating](../guides/updating.md) for that promise, and for what happens to a site.

Illustrative JSON results, outside a site:

```json
{"ok":true,"current":"0.7.0","latest":"0.7.1","tag":"v0.7.1","update_available":true,"nix_managed":false}
```

```json
{"ok":true,"updated":true,"from":"0.7.0","to":"0.7.1","tag":"v0.7.1","path":"/home/you/.local/bin/redpen"}
```

`--check` returns `current`, `latest`, `tag`, `update_available`, and `nix_managed`. When already up to date without `--force`, the result is `{ok, updated:false, current, latest}`.

## Maintainer checklist

1. Give each pull request a Conventional Commit title, and keep version files untouched.
2. Run the local gate before merging: `scripts/check.sh` (sync checks, version check, `blood check`, `blood test`, `blood lint`, example builds, and audits).
3. Squash and merge. To release, test and merge the release pull request, and wait for the release workflow to finish.
4. Confirm the GitHub Release has the tag, changelog entry, `install.sh`, `install.ps1`, three tarballs, one zip, and four `.sha256` files.
5. Smoke-test installation and `redpen update --check` from a release binary if needed.

The repository's detailed release documentation is in [`docs/releasing.md`](https://github.com/steveyackey/redpen/blob/main/docs/releasing.md).

## Next

- [CLI reference](cli.md#update)
- [Install](../start/install.md)
- [Deploying](../guides/deploying.md)
