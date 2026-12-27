# Testing Strategy

## Layers

1. **Unit tests (pure):**
   - `value` / YAML: ordered maps, scalar resolution, JSON escaping, list coercions.
   - `slug`: slugify edge cases, Unicode, URLs, path safety, HTML/XML escaping.
   - `expr`: precedence, short-circuit, comparisons, filters, quoting, parse errors.
   - `template`: autoescape, raw/safe, inheritance/blocks (child overrides parent), includes, loops and `loop.*`, `if/elif/else`, `set`, whitespace trimming, missing variables, syntax errors (unclosed tags, unknown tag, unknown filter).
   - `content`: frontmatter split (LF/CRLF, missing delimiter), dates (ISO, RFC3339, RFC822, human), word count, excerpts, titles, URL/output/mirror path rules, sort order, drafts.
2. **Integration tests on `std.sys.MemFs`:**
   - Build a complete fixture site (site.yaml, templates, posts, pages, tags, static files, aliases) and assert every output path and key contents.
   - Assertions: HTML titles/meta/canonical/JSON-LD, zero scripts, RSS XML escaping and absolute URLs, sitemap entries, robots, `llms.txt`/`llms-full.txt`, markdown mirrors, `_headers`/`_redirects`, 404, tags index/tag pages, static copy, draft exclusion, include-drafts override, error cases for malformed frontmatter/template.
   - XSS/SEO security tests: `<script>` in title/tags/body is escaped where needed; feed XML escapes `& < >`; markdown raw HTML escaped by default.
3. **Seeded/property-style tests:** Blood `(seed: u64)` tests / `--seeds` for slug idempotency, escape round-trips, and safe path rejection; optionally `pkg/verify` properties if added as test dep.
4. **CLI tests:** run `ssg` commands with `std.sys.Stdio.Capture`, `std.sys.Env.Test`, and `MemFs`/TempDir for `build`, `new`, `list`, `inspect --json`, `bench`, `--json` error output; exit codes 0/1/2.
5. **Performance checks:** `ssg bench` smoke test; regression ceiling on synthetic build; assert linear-ish scaling and output file counts. Also run `blood test --release`.
6. **Quality gates (finish):**
   - `blood check`
   - `blood lint`
   - `blood test`
   - `bloodtest` inside `nix develop` (reachability-based fast iteration)
   - `nix flake check -L` and `nix build && nix run` once CLI/theme land.

## Determinism and hygiene

- Fixed dates/fixtures; no network in tests; no wall-clock timestamps embedded in output.
- Tests use `std.sys.MemFs` or `std.r#test.TempDir` and never write to the repo.
- Avoid `let mut` (old syntax), use `priv fn` for test helpers when appropriate, avoid assertless tests, keep big tests split into focused cases.
- Every module has sibling `*_tests.blood`; tests are fast and parallelizable.
