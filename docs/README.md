# redpen docs index

Read the page that matches your task:

| Doc | Read it when |
| --- | --- |
| [`../README.md`](../README.md) | A short introduction: what redpen is, how to install it, and where to read on |
| [Documentation site](https://use-redpen.dev/docs/) | Using redpen: CLI, frontmatter, templates, filters, themes, config, outputs, the visual editor, and deploying (source in [`../site/content/docs/`](../site/content/docs/)) |
| [`contributing.md`](contributing.md) | Working on redpen: dev shell, ways to run it, project layout, examples, the docs site |
| [`authoring.md`](authoring.md) | Writing docs/blog sites: sections (incl. virtual sections), ordering, hidden pages, TOC, shortcodes, titled code fences, raw HTML opt-in, tags/topics/archive, pagination, search, drafts, manifest prune, links, verification |
| [`agent-guide.md`](agent-guide.md) | Driving redpen from an agent: llms files, bundles, `search-index.json`, mirrors, `.redpen-manifest.json`, `redpen search`/`inspect`/`audit`/`serve`, JSON outputs |
| [`architecture.md`](architecture.md) | Module/layer map (`code_meta`, shortcodes, build pipeline), manifest prune, template context, visual editor, components |
| [`design.md`](design.md) | Changing how anything looks: shared tokens, the measurable checklist, patterns, and `check-design.mjs` |
| [`optimization.md`](optimization.md) | Build-time performance, runtime/Lighthouse goals, manifest/topics costs, image pipeline, benchmarks |
| [`testing.md`](testing.md) | Test layers, built-site gates, examples/e2e/sync checks, draft/manifest coverage, determinism rules |
| [`roadmap.md`](roadmap.md) | What is planned |
| [`roadmap-v3.md`](roadmap-v3.md) | The v3 contract and acceptance gates, all shipped |
| [`roadmap-v2.md`](roadmap-v2.md) | Historical v2 integration contract and acceptance gates (current behavior in the documentation site, authoring, and architecture) |
| [`cut-the-noise-ablation.md`](cut-the-noise-ablation.md) | Protocol for running the blinded instruction-ablation eval |
| [`../site/`](../site/) | Official docs site source (use-redpen.dev); built by redpen, deployed to Cloudflare Pages via `.github/workflows/pages.yml` |
| [`releasing.md`](releasing.md) | Release automation, version files, prebuilt binaries, installer, `redpen update`, Cachix |
| [`../AGENTS.md`](../AGENTS.md) | Rules for coding agents in this repository |
| [`../.agents/skills/redpen/SKILL.md`](../.agents/skills/redpen/SKILL.md) | Agent skill for building sites with redpen; ships with the program |
| [`../.agents/skills/redpen-dev/SKILL.md`](../.agents/skills/redpen-dev/SKILL.md) | Agent skill for working on redpen itself |
| [`../.agents/skills/redpen-plan/SKILL.md`](../.agents/skills/redpen-plan/SKILL.md) | Agent skill for planning a feature of redpen before its code |
