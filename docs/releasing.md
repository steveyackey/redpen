# Releasing redpen

Releases are fully automated on every push to `main` by
[`.github/workflows/release.yml`](../.github/workflows/release.yml).
Commit messages are the release input: **use Conventional Commits**
(`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, and `!` or
`BREAKING CHANGE:` for breaking changes).

## What happens on push to `main`

1. **semantic-release** (`.releaserc.json`) analyzes commits since the last
   `vX.Y.Z` tag:
   - `fix:` → patch, `feat:` → minor, breaking change → major.
   - Updates `CHANGELOG.md`, and runs `scripts/set-version.sh <version>` to
     update `package.blood`, `flake.nix`, and `src/cli.blood`.
   - Commits `chore(release): <version>` and pushes the tag `v<version>`.
   - Creates the GitHub Release with generated notes and attaches
     `scripts/install.sh`.
   - If there are no releasable commits, nothing is released.
2. **Binary matrix** builds the tagged commit on:
   | Platform | Runner | Asset |
   | --- | --- | --- |
   | Linux x86_64 | `ubuntu-24.04` | `redpen-linux-x86_64.tar.gz` |
   | Linux arm64 | `ubuntu-24.04-arm` | `redpen-linux-aarch64.tar.gz` |
   | macOS arm64 | `macos-15` | `redpen-macos-arm64.tar.gz` |

   Each job builds the Nix package (cached on Cachix `redpen`), builds a
   portable release binary with system Clang, verifies it does not link
   `/nix/store`, writes a `.sha256` checksum, and uploads the tarball +
   checksum to the GitHub Release.
3. The first automated release is `1.0.0` because the history includes a
   breaking rename (`ssg` → `redpen`). Later releases follow SemVer.

Cachix cache `redpen` (`https://redpen.cachix.org`) is configured in
`flake.nix` and receives builds from the workflow; `CACHIX_AUTH_TOKEN` is a
repository Actions secret.

## Install a prebuilt binary

```sh
curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | sh
```

The installer picks the asset for Linux x86_64, Linux arm64, or macOS arm64,
verifies its SHA-256, and installs to `$REDPEN_INSTALL_DIR` (default
`~/.local/bin`). Set `REDPEN_VERSION=vX.Y.Z` to pin a version.

## Updating

```sh
redpen update --check      # show current + latest version
redpen update              # download, verify checksum, replace this binary
redpen update --force      # reinstall the current latest release
redpen update --json       # machine-readable result
```

`redpen update` verifies the release asset's SHA-256 before replacing the
running executable. Nix-managed installs (`/nix/store`, profile links) are
never overwritten: update them with `nix profile upgrade` or
`nix flake update`.

## Version consistency

`scripts/check-versions.sh` (run by `scripts/check.sh` and CI) fails if
`package.blood`, `flake.nix`, and `src/cli.blood` disagree. Do not hand-edit
versions or `CHANGELOG.md` during normal development; push a Conventional
Commit and let the release workflow do it.
