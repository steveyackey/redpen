{
  description = "ssg: a fast, accessible, agent-friendly static site generator in Blood";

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
            pname = "ssg";
            version = "0.1.0";
            src = ./.;
            entry = "ssg.main";
            # Recursive sha256 of the `blood pkg fetch` cache (package.lock).
            pkgCacheHash = "sha256-wWlv6Sc0rEMPQzX/kSsnV5TkMMRjvoUhCDVlrV0O2T4=";
          };
          # Version-matched agent skill for Nix/home-manager skill linking:
          # $out/share/skills/ssg/ssg/SKILL.md
          ssg-skill = pkgs.runCommand "ssg-skill" {
            passthru = {
              skillDir = "${placeholder "out"}/share/skills/ssg/ssg";
              skillsDir = "${placeholder "out"}/share/skills/ssg";
            };
          } ''
            mkdir -p "$out/share/skills/ssg"
            cp -R ${./.agents/skills/ssg} "$out/share/skills/ssg/ssg"
          '';
        }
      );

      checks = forEach (
        pkgs: system: {
          default = blood-nix.lib.${system}.mkBloodTest {
            pname = "ssg";
            version = "0.1.0";
            src = ./.;
            pkgCacheHash = "sha256-wWlv6Sc0rEMPQzX/kSsnV5TkMMRjvoUhCDVlrV0O2T4=";
          };
          # Fail when src/skill_embed.blood drifts from .agents/skills/ssg/SKILL.md.
          skill-sync = pkgs.runCommand "ssg-skill-sync" {
            nativeBuildInputs = [
              pkgs.bash
              pkgs.coreutils
              pkgs.diffutils
              pkgs.python3
            ];
          } ''
            cd ${self}
            bash scripts/sync-skill.sh --check
            test -s .agents/skills/ssg/SKILL.md
            test -s src/skill_embed.blood
            touch $out
          '';
          # Fail when theme/, generated styles partial, or example copies drift.
          theme-sync = pkgs.runCommand "ssg-theme-sync" {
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
