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
            pkgCacheHash = "sha256-yhA4GQfdZqBnrwtgg2KY5vl183HTzwirLjL5/zYSmfQ=";
          };
        }
      );

      checks = forEach (
        pkgs: system: {
          default = blood-nix.lib.${system}.mkBloodTest {
            pname = "ssg";
            version = "0.1.0";
            src = ./.;
            pkgCacheHash = "sha256-yhA4GQfdZqBnrwtgg2KY5vl183HTzwirLjL5/zYSmfQ=";
          };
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
