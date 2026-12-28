---
title: "Releases"
description: "How redpen versions, tags, builds, and distributes releases: Conventional Commits, semantic-release, binary assets, Cachix, and redpen update."
order: 9
updated: "2026-12-27"
---

redpen uses SemVer and automates releases on every push to `main`. Commit messages are the release input; maintainers do not hand-edit versions or `CHANGELOG.md`. Release tags follow SemVer from the `v0.1.0` baseline; a breaking change promotes to `1.0.0`.

## Conventional Commits

Use Conventional Commits for every change merged to `main`:

| Commit type | Release effect |
| --- | --- |
| `fix:` | Patch release |
| `feat:` | Minor release |
| Any type with `!` or a `BREAKING CHANGE:` footer | Major release |
| `docs:`, `refactor:`, `test:`, `chore:`, `ci:`, `style:`, `perf:` | No release unless marked breaking |

Examples: `feat: add per-section llms bundles`, `fix: prune stale tag pages`, `feat!: rename configuration key`.

## Release workflow

`.github/workflows/release.yml` runs on pushes to `main` and on manual `workflow_dispatch` (with an existing tag to rebuild/upload binaries without running semantic-release).

On a push:

1. **semantic-release** analyzes commits since the last `vX.Y.Z` tag (configured in the repository's release config).
2. It updates `CHANGELOG.md` and runs `scripts/set-version.sh <version>` to update the three version files:
   - `package.blood`
   - `flake.nix`
   - `src/cli.blood` (`CLI_VERSION`)
3. It commits `chore(release): <version>`, creates and pushes tag `v<version>`, and creates the GitHub Release as a draft with generated notes, `scripts/install.sh`, and `scripts/install.ps1`. The draft becomes the latest release once the macOS and Linux files are uploaded and their checksums verified; the Windows zip can follow a little later.
4. If there are no releasable commits, nothing is released and no binaries are built.

### Version consistency

`scripts/check-versions.sh` fails if `package.blood`, `flake.nix`, and `src/cli.blood` disagree. It runs inside `scripts/check.sh` and CI. Do not hand-edit versions or `CHANGELOG.md` during normal development; push a Conventional Commit and let the release workflow update them. `scripts/set-version.sh` exists for release automation and local testing only.

## Binary assets

A second job in the release workflow builds and uploads release assets for each supported platform:

| Platform | Runner | Asset |
| --- | --- | --- |
| Linux x86_64 | `ubuntu-24.04` | `redpen-linux-x86_64.tar.gz` |
| Linux arm64 | `ubuntu-24.04-arm` | `redpen-linux-aarch64.tar.gz` |
| macOS arm64 | `macos-15` | `redpen-macos-arm64.tar.gz` |
| Windows x86_64 | `windows-2025` | `redpen-windows-x86_64.zip` |

Windows has its own job, without Nix: it downloads the Blood release for Windows, checks that the program needs only libraries that Windows ships, and uploads a zip and its checksum. For each other platform the job:

1. Checks out the release tag, installs Nix, and configures the Cachix cache.
2. Builds the Nix package (`nix build .#packages.<system>.default`).
3. Builds a portable release binary with system Clang (`blood build redpen.main --release`).
4. Verifies the binary does not link `/nix/store` libraries (`ldd` on Linux, `otool -L` on macOS).
5. Writes `<asset>.sha256`, packages `redpen` in a `.tar.gz`, and uploads the tarball and checksum to the GitHub Release.
6. `install.sh` (and `install.ps1` for Windows) is attached to the release and is also reachable at the stable URL `https://github.com/steveyackey/redpen/releases/latest/download/install.sh`.

Once the binaries are uploaded, the `docker` workflow puts the two Linux ones into the image `ghcr.io/steveyackey/redpen`. See [Install with Docker](../start/install.md#with-docker).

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

Release-binary installations can update themselves:

```text
redpen update [--check] [--force] [--json]
```

| Flag | Effect |
| --- | --- |
| `--check` | Report current and latest versions without changing anything |
| `--force` | Reinstall the latest release even when already up to date |
| `--json` | Print a machine-readable result |

`redpen update` downloads the matching asset and its `.sha256` from the latest GitHub Release, verifies the checksum, and replaces the running executable. It refuses to overwrite Nix-managed installs (paths under `/nix/store`, `/.nix-profile/`, `/etc/profiles/`, or `/run/current-system/`); update those with `nix profile upgrade` or `nix flake update`. The command requires `curl`, `sh`, and `tar` at runtime; on Windows, the `curl` and `tar` that come with it.

Illustrative JSON results:

```json
{"ok":true,"current":"0.1.0","latest":"0.2.0","tag":"v0.2.0","update_available":true,"nix_managed":false}
```

```json
{"ok":true,"updated":true,"from":"0.1.0","to":"0.2.0","tag":"v0.2.0","path":"/home/you/.local/bin/redpen"}
```

`--check` returns `current`, `latest`, `tag`, `update_available`, and `nix_managed`. When already up to date without `--force`, the result is `{ok, updated:false, current, latest}`.

## Maintainer checklist

1. Use Conventional Commit messages and keep version files untouched.
2. Run the local gate before merging: `scripts/check.sh` (sync checks, version check, `blood check`, `blood test`, `blood lint`, example builds, and audits).
3. Merge to `main`; wait for the release workflow to finish.
4. Confirm the GitHub Release has the tag, `CHANGELOG.md` entry, `install.sh`, `install.ps1`, three tarballs, one zip, and four `.sha256` files.
5. Smoke-test installation and `redpen update --check` from a release binary if needed.

The repository's detailed release documentation is in [`docs/releasing.md`](https://github.com/steveyackey/redpen/blob/main/docs/releasing.md).

## Next

- [CLI reference](cli.md#update)
- [Install](../start/install.md)
- [Deploying](../guides/deploying.md)
