{
  description = "redpen: a fast, accessible, agent-friendly static site generator in Blood";

  nixConfig = {
    extra-substituters = [
      "https://redpen.cachix.org"
      "https://steveyackey-blood-nix.cachix.org"
    ];
    extra-trusted-public-keys = [
      "redpen.cachix.org-1:7nM/M+v4nocGKY6p2CeSWrvD6x3XG8j6s6Gi+AYlLSc="
      "steveyackey-blood-nix.cachix.org-1:cT3U0YUaMLIL+M23RYL0/bxAk6vpZkrsFP/zxA73d1A="
    ];
  };

  inputs = {
    blood-nix.url = "github:steveyackey/blood-nix";
    nixpkgs.follows = "blood-nix/nixpkgs";
    bloodtest.url = "github:steveyackey/bloodtest";
    bloodtest.inputs.nixpkgs.follows = "nixpkgs";
  };

  outputs =
    {
      self,
      blood-nix,
      nixpkgs,
      bloodtest,
    }:
    let
      systems = builtins.attrNames blood-nix.packages;
      forEach = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system} system);
    in
    {
      packages = forEach (
        pkgs: system: {
          default = blood-nix.lib.${system}.mkBloodPackage {
            pname = "redpen";
            version = "0.1.0";
            src = ./.;
            entry = "redpen.main";
            # Recursive sha256 of the `blood pkg fetch` cache (package.lock).
            pkgCacheHash = "sha256-wWlv6Sc0rEMPQzX/kSsnV5TkMMRjvoUhCDVlrV0O2T4=";
          };
          # Version-matched agent skill for Nix/home-manager skill linking:
          # $out/share/skills/redpen/redpen/SKILL.md
          redpen-skill = pkgs.runCommand "redpen-skill" {
            passthru = {
              skillDir = "${placeholder "out"}/share/skills/redpen/redpen";
              skillsDir = "${placeholder "out"}/share/skills/redpen";
            };
          } ''
            mkdir -p "$out/share/skills/redpen"
            cp -R ${./.agents/skills/redpen} "$out/share/skills/redpen/redpen"
          '';
        }
      );

      checks = forEach (
        pkgs: system: {
          default = blood-nix.lib.${system}.mkBloodTest {
            pname = "redpen";
            version = "0.1.0";
            src = ./.;
            pkgCacheHash = "sha256-wWlv6Sc0rEMPQzX/kSsnV5TkMMRjvoUhCDVlrV0O2T4=";
          };
          # Fail when src/skill_embed.blood drifts from .agents/skills/redpen/SKILL.md.
          skill-sync = pkgs.runCommand "redpen-skill-sync" {
            nativeBuildInputs = [
              pkgs.bash
              pkgs.coreutils
              pkgs.diffutils
              pkgs.python3
            ];
          } ''
            cd ${self}
            bash scripts/sync-skill.sh --check
            test -s .agents/skills/redpen/SKILL.md
            test -s src/skill_embed.blood
            touch $out
          '';
          # Fail when theme/, generated styles partial, or example copies drift.
          theme-sync = pkgs.runCommand "redpen-theme-sync" {
            nativeBuildInputs = [
              pkgs.bash
              pkgs.coreutils
              pkgs.diffutils
              pkgs.python3
            ];
          } ''
            cd ${self}
            bash scripts/sync-theme.sh --check
            touch $out
          '';
        }
      );

      devShells = forEach (
        pkgs: system: {
          # Minimal shell for release binary builds (no bloodtest/image tools).
          release = blood-nix.lib.${system}.mkShell {
            wasm = false;
            installSkill = false;
          };
          default = blood-nix.lib.${system}.mkShell {
            # Link the version-matched Blood agent skill into .claude/skills
            # and .agents/skills on shell entry.
            installSkill = true;
            packages = [
              bloodtest.packages.${system}.default
              pkgs.python3
              pkgs.imagemagick
              pkgs.libwebp
              pkgs.libavif
              pkgs.oxipng
              pkgs.pngquant
              pkgs.jpegoptim
            ];
          };
        }
      );

      formatter = forEach (pkgs: _: pkgs.nixfmt);
    };
}
