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
            version = "0.39.0"; # x-release-please-version
            src = ./.;
            entry = "redpen.main";
            # Recursive sha256 of the `blood pkg fetch` cache (package.lock).
            pkgCacheHash = "sha256-ARkvoZ9Dd7q8qyMOMWMJKOI83k5SJRUSlDAwWEl4jPE=";
          };
          # Version-matched agent skill for Nix/home-manager skill linking:
          # $out/share/skills/redpen/redpen (SKILL.md and references/)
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
            version = "0.39.0"; # x-release-please-version
            src = ./.;
            pkgCacheHash = "sha256-ARkvoZ9Dd7q8qyMOMWMJKOI83k5SJRUSlDAwWEl4jPE=";
          };
          # Fail when src/skill_embed.blood drifts from .agents/skills/redpen/.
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
            # There is no git history in the sandbox; the release job checks every release.
            bash scripts/sync-history.sh --check-newest
            touch $out
          '';
          # Fail when src/editor_embed.blood drifts from editor/.
          editor-sync = pkgs.runCommand "redpen-editor-sync" {
            nativeBuildInputs = [
              pkgs.bash
              pkgs.python3
            ];
          } ''
            cd ${self}
            bash scripts/sync-editor.sh --check
            touch $out
          '';
        }
      );

      devShells = forEach (
        pkgs: system: {
          # Minimal shell for release binary builds (no bloodtest).
          release = blood-nix.lib.${system}.mkShell {
            wasm = false;
            installSkill = false;
          };
          # The release shell with zig, which links programs for macOS on Linux (scripts/build-mac.sh).
          mac = blood-nix.lib.${system}.mkShell {
            wasm = false;
            installSkill = false;
            packages = [ pkgs.zig ];
          };
          # Firefox and WebKit, the engine of Safari, for scripts/check-engines.sh.
          browsers = pkgs.mkShellNoCC (
            {
              packages = [ pkgs.nodejs ];
              PLAYWRIGHT = pkgs.playwright-driver;
              PLAYWRIGHT_BROWSERS_PATH = pkgs.playwright-driver.browsers.override {
                withChromium = false;
                withFfmpeg = false;
              };
            }
            // pkgs.lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
              FIREFOX = pkgs.lib.getExe pkgs.firefox;
              # WebKit draws with Mesa, and stops at a video without these plugins.
              __EGL_VENDOR_LIBRARY_FILENAMES = "${pkgs.mesa}/share/glvnd/egl_vendor.d/50_mesa.json";
              LIBGL_DRIVERS_PATH = "${pkgs.mesa}/lib/dri";
              GBM_BACKENDS_PATH = "${pkgs.mesa}/lib/gbm";
              GST_PLUGIN_SYSTEM_PATH_1_0 = pkgs.lib.makeSearchPathOutput "lib" "lib/gstreamer-1.0" (
                with pkgs.gst_all_1;
                [
                  gstreamer
                  gst-plugins-base
                  gst-plugins-good
                  gst-plugins-bad
                  gst-libav
                ]
              );
            }
          );
          default = blood-nix.lib.${system}.mkShell {
            # Link the version-matched Blood agent skill into .claude/skills
            # and .agents/skills on shell entry.
            installSkill = true;
            packages = [
              bloodtest.packages.${system}.default
              pkgs.python3
            ];
          };
        }
      );

      formatter = forEach (pkgs: _: pkgs.nixfmt);
    };
}
