---
title: "Changelog"
description: "What changed in each release of redpen, newest first: new features and fixes."
order: 10
llms: false
toc_short: true
---

## [0.41.0](https://github.com/steveyackey/redpen/compare/v0.40.1...v0.41.0) (2027-01-02)


### Features

* a last look before publishing, and a feed that works in emails ([#115](https://github.com/steveyackey/redpen/issues/115)) ([3cec02f](https://github.com/steveyackey/redpen/commit/3cec02f24f41a8e283d57b08deca65fc527f9864))
* a link on your own site to edit a page, which only you see ([#117](https://github.com/steveyackey/redpen/issues/117)) ([fa164be](https://github.com/steveyackey/redpen/commit/fa164be4831f591aebaf3ef71a885b6b20f30471))
* lead back to the start page from the name of the site ([#124](https://github.com/steveyackey/redpen/issues/124)) ([c6aa86f](https://github.com/steveyackey/redpen/commit/c6aa86f714a6c30e082f0b5c5ce1834e529f0bfb))
* paste notes from Obsidian with private comments kept out ([#119](https://github.com/steveyackey/redpen/issues/119)) ([24226ba](https://github.com/steveyackey/redpen/commit/24226ba9140e4001d92643b37139721741bde373))
* show the drafts written last first, with how they begin ([#121](https://github.com/steveyackey/redpen/issues/121)) ([1deda76](https://github.com/steveyackey/redpen/commit/1deda76f494cf0d014e47aea1c8c65e0ec4ece5c))
* show what search results say while a page has no description ([#122](https://github.com/steveyackey/redpen/issues/122)) ([282c177](https://github.com/steveyackey/redpen/commit/282c177d7607bbb26253e2b36f11bddafd620414))
* six known themes for the editor in light and dark, and a cleaner look ([#109](https://github.com/steveyackey/redpen/issues/109)) ([dde71c8](https://github.com/steveyackey/redpen/commit/dde71c8d9e70e65984127c489f4b1d9a19624975))
* start writing at once with New in the editor ([#114](https://github.com/steveyackey/redpen/issues/114)) ([255dcad](https://github.com/steveyackey/redpen/commit/255dcad05c5fd91fac3fa981584757281368a5f9))
* the editor tells you when a page that you published is live ([#116](https://github.com/steveyackey/redpen/issues/116)) ([e601927](https://github.com/steveyackey/redpen/commit/e601927b5d0b1733c886498fc83d8b7d312b32e1))
* the shared opt-out from AI training, titles for search results, and who is behind a site ([#113](https://github.com/steveyackey/redpen/issues/113)) ([c906bfe](https://github.com/steveyackey/redpen/commit/c906bfeba8540bd1eb948603c02134e9b3e4158d))
* write on a phone with the tools above the keyboard ([#118](https://github.com/steveyackey/redpen/issues/118)) ([31f080c](https://github.com/steveyackey/redpen/commit/31f080cbd248ee43a1bb740ddd31414a4af005b7))


### Bug Fixes

* give Publish and the choices in the editor room on a phone ([#127](https://github.com/steveyackey/redpen/issues/127)) ([095e4d7](https://github.com/steveyackey/redpen/commit/095e4d73a3ce1d35d22371bec5adc597bdbc0ace))
* keep every tap on the buttons of the editor while it saves ([#123](https://github.com/steveyackey/redpen/issues/123)) ([7523cd2](https://github.com/steveyackey/redpen/commit/7523cd2e5b05fe46663c77e4e07bf8cc3562ef72))
* show what others wrote while the editor saved something ([#120](https://github.com/steveyackey/redpen/issues/120)) ([830b10e](https://github.com/steveyackey/redpen/commit/830b10e60276a61aec9a62a6a6a8cd48a6939ed3))

## [0.40.1](https://github.com/steveyackey/redpen/compare/v0.40.0...v0.40.1) (2027-01-01)


### Bug Fixes

* allow a site's own scripts on translated pages, and make one guide of the two on Blood components ([#101](https://github.com/steveyackey/redpen/issues/101)) ([60b9939](https://github.com/steveyackey/redpen/commit/60b9939936a661bb7a2945cf0bdff0ff6e8af1a6))

## [0.40.0](https://github.com/steveyackey/redpen/compare/v0.39.0...v0.40.0) (2027-01-01)


### Features

* formulas in TeX, drawn when the site is built ([#94](https://github.com/steveyackey/redpen/issues/94)) ([5c7b5e1](https://github.com/steveyackey/redpen/commit/5c7b5e113bbb264291303f5d893de137c9556732))
* Mermaid diagrams, drawn when the site is built ([#99](https://github.com/steveyackey/redpen/issues/99)) ([9353b8c](https://github.com/steveyackey/redpen/commit/9353b8c2801edbded1de6c01735d76ef86252e79))
* sign in once for all endpoints of an API ([#92](https://github.com/steveyackey/redpen/issues/92)) ([f652a83](https://github.com/steveyackey/redpen/commit/f652a83248c0308f6b88ed5c5d02681b40e91875))


### Bug Fixes

* keep what is typed in Safari, and play videos in the preview ([#95](https://github.com/steveyackey/redpen/issues/95)) ([4b0a83f](https://github.com/steveyackey/redpen/commit/4b0a83fd9aa58abdfc4cc5fd6bc2ea210101ef8a))
* make the method labels in the docs menu large enough to read ([#98](https://github.com/steveyackey/redpen/issues/98)) ([70e08ce](https://github.com/steveyackey/redpen/commit/70e08ceb46fbf7fc720f0f2244f40b13bf613038))
* **serve:** show a page again when what broke it is corrected ([#96](https://github.com/steveyackey/redpen/issues/96)) ([3db4d2d](https://github.com/steveyackey/redpen/commit/3db4d2dd5f2da9f5da3a0d52427b6c1d11daff32))

## [0.39.0](https://github.com/steveyackey/redpen/compare/v0.38.0...v0.39.0) (2027-01-01)


### Features

* a GitHub action that builds a site with the redpen from its site.yaml ([#89](https://github.com/steveyackey/redpen/issues/89)) ([daf767d](https://github.com/steveyackey/redpen/commit/daf767de03e5664842fb5d81372fc91baad1e59b))
* an "Edit this page" link on docs pages ([#87](https://github.com/steveyackey/redpen/issues/87)) ([3a251ba](https://github.com/steveyackey/redpen/commit/3a251ba18a5b8b29b255139d6491d0b846578f3d))
* **build:** smaller copies of wide images for phones ([#82](https://github.com/steveyackey/redpen/issues/82)) ([0a7df18](https://github.com/steveyackey/redpen/commit/0a7df183101a6f0ad340b13780adf46dbdfb0451))
* copy a prompt for an AI agent from the pages of an API ([#84](https://github.com/steveyackey/redpen/issues/84)) ([c7526fd](https://github.com/steveyackey/redpen/commit/c7526fd061db627d03af41b0d4320c3fa519cf17))


### Bug Fixes

* build with Blood 0.0.30 ([#79](https://github.com/steveyackey/redpen/issues/79)) ([dd264d3](https://github.com/steveyackey/redpen/commit/dd264d398012d55a4604d97affdfc42849e8eb64))
* leave empty sections out of llms.txt and llms-small.txt ([#90](https://github.com/steveyackey/redpen/issues/90)) ([cda1083](https://github.com/steveyackey/redpen/commit/cda1083fd7fe79ac9e3460d2d17612638beeb2e0))
* leave text fragments out when looking up the heading of a link ([#81](https://github.com/steveyackey/redpen/issues/81)) ([f3776d3](https://github.com/steveyackey/redpen/commit/f3776d3ed79734d1b638acd4e112ed78fcdf37bb))
* start on older Linux systems, such as Ubuntu 22.04 and the build machines of Vercel ([#93](https://github.com/steveyackey/redpen/issues/93)) ([1718535](https://github.com/steveyackey/redpen/commit/1718535bb98ea234f87643f133f108f73c9f89fd))

## [0.38.0](https://github.com/steveyackey/redpen/compare/v0.37.1...v0.38.0) (2027-01-01)


### Features

* **editor:** show the Git branch of the site ([#72](https://github.com/steveyackey/redpen/issues/72)) ([247dac4](https://github.com/steveyackey/redpen/commit/247dac4fe39b8738019c8578f168d25e658c5d81))
* example requests in Go, Rust, C#, and Blood, in the languages you choose ([#77](https://github.com/steveyackey/redpen/issues/77)) ([1afd8f8](https://github.com/steveyackey/redpen/commit/1afd8f8dc2c2fdbe59cefa90b5b8a0e9b04c5daf))


### Bug Fixes

* **editor:** show a component again when a hook changes its template ([#71](https://github.com/steveyackey/redpen/issues/71)) ([01e12a5](https://github.com/steveyackey/redpen/commit/01e12a5184f8d3d322cc1eebc791ccdd270c7783))

## [0.37.1](https://github.com/steveyackey/redpen/compare/v0.37.0...v0.37.1) (2027-01-01)


### Bug Fixes

* the "Try it" buttons can be read in themes without an accent color ([#74](https://github.com/steveyackey/redpen/issues/74)) ([f090c54](https://github.com/steveyackey/redpen/commit/f090c54e48df0da4a9c7eba448086bc320e4afbf))

## [0.37.0](https://github.com/steveyackey/redpen/compare/v0.36.0...v0.37.0) (2027-01-01)


### Features

* add and look at API docs in the editor ([#67](https://github.com/steveyackey/redpen/issues/67)) ([1d3118a](https://github.com/steveyackey/redpen/commit/1d3118aa6fbf40608cd853dabf39ccd4ea8ca2f5))
* API docs from an OpenAPI file ([#61](https://github.com/steveyackey/redpen/issues/61)) ([3621ccb](https://github.com/steveyackey/redpen/commit/3621ccbb7b4471a2239330d89233aa84d3520755))
* let readers try an API from its docs ([#66](https://github.com/steveyackey/redpen/issues/66)) ([8b45ddf](https://github.com/steveyackey/redpen/commit/8b45ddf30b042a10b8f931108b336b6d02beca37))


### Bug Fixes

* **editor:** no page takes an address that leads to another page's translation ([#62](https://github.com/steveyackey/redpen/issues/62)) ([ed1cabf](https://github.com/steveyackey/redpen/commit/ed1cabf5661f9dd49aedd991fac1ee7018ce0f0a))

## [0.36.0](https://github.com/steveyackey/redpen/compare/v0.35.0...v0.36.0) (2027-01-01)


### Features

* **editor:** find and change pages in a wide list on large sites ([#60](https://github.com/steveyackey/redpen/issues/60)) ([4769636](https://github.com/steveyackey/redpen/commit/47696369ab028071b660852ef402266c140d1f9b))

## [0.35.0](https://github.com/steveyackey/redpen/compare/v0.34.0...v0.35.0) (2026-12-31)


### Features

* **editor:** offer every language that redpen colors for a code block ([#54](https://github.com/steveyackey/redpen/issues/54)) ([afa0d27](https://github.com/steveyackey/redpen/commit/afa0d2741a1210080460d7a15721c9acecc1b583))
* **editor:** open and edit older versions of the docs ([#51](https://github.com/steveyackey/redpen/issues/51)) ([f19b748](https://github.com/steveyackey/redpen/commit/f19b748452ccc75c58ca16afe3a82d551cc996d5))
* **editor:** replace words in all pages, with every place shown first ([#55](https://github.com/steveyackey/redpen/issues/55)) ([e4aef1e](https://github.com/steveyackey/redpen/commit/e4aef1edeb65c76c663a7be8d9fe94a8aa89a33e))
* **editor:** translate pages, see what is missing or outdated, and keep translations with their originals ([#53](https://github.com/steveyackey/redpen/issues/53)) ([3bda824](https://github.com/steveyackey/redpen/commit/3bda82419b8f41a604267c7b25d2f28b77af3570))
* footnotes on pages, and in the editor ([#57](https://github.com/steveyackey/redpen/issues/57)) ([455a51e](https://github.com/steveyackey/redpen/commit/455a51e0d47e8f787559227fe57221977372a573))
* scheduled posts that go online by themselves ([#58](https://github.com/steveyackey/redpen/issues/58)) ([8b7e139](https://github.com/steveyackey/redpen/commit/8b7e139e5baa69723bef7453abe2103ae58f7aca))

## [0.34.0](https://github.com/steveyackey/redpen/compare/v0.33.1...v0.34.0) (2026-12-31)

### Features

* **editor:** put the site online through Git after one approval in the terminal ([b95586b](https://github.com/steveyackey/redpen/commit/b95586b270117ddee159ccf3d84d873e5524cd18))

### Bug Fixes

* **editor:** keep Git's index right when publishing is stopped, and respect ignored files and merge rules ([84bbdaf](https://github.com/steveyackey/redpen/commit/84bbdaf52f8a340ffffcf42fb65120ca473e7e05))
* **editor:** let Git's index follow the commit whatever runs beside it ([05f35e6](https://github.com/steveyackey/redpen/commit/05f35e6ef924b68caa8da8cc9817bac283a98384))
* **editor:** publish exactly what was shown, and merge away from the files ([a6e7494](https://github.com/steveyackey/redpen/commit/a6e7494402656232cdacd1a0bce0081f4eadb9ec))

## [0.33.1](https://github.com/steveyackey/redpen/compare/v0.33.0...v0.33.1) (2026-12-31)

### Bug Fixes

* a rule to a server named like the old address works in the preview ([df6c36b](https://github.com/steveyackey/redpen/commit/df6c36bb9617b5711292b3841360787e5383bbbf))
* a template block inside one of the same name no longer crashes redpen ([f3dfe6a](https://github.com/steveyackey/redpen/commit/f3dfe6abbdd422ef197685ee2cf55079243d1979))
* no endless redirects in the preview, however the address is written ([b96a102](https://github.com/steveyackey/redpen/commit/b96a10288520c78dabf6e7b01f7a7de99c0d57d8))
* rules with comments, loops and odd texts, and moves beside unread pages ([cdd9c14](https://github.com/steveyackey/redpen/commit/cdd9c14bbdf5d61c856b7d9acf96f71d3a0fcaf0))
* serve and edit follow the site's _redirects ([23c1284](https://github.com/steveyackey/redpen/commit/23c12846bd0f3a5de00c477dfca951effea04380)), closes [#33](https://github.com/steveyackey/redpen/issues/33)

## [0.33.0](https://github.com/steveyackey/redpen/compare/v0.32.0...v0.33.0) (2026-12-31)

### Features

* category pages, a path for tags, and whole frontmatter in lists of posts ([952bb65](https://github.com/steveyackey/redpen/commit/952bb65189c4b62a436e9bcfa9a8f2c27662fe90)), closes [#37](https://github.com/steveyackey/redpen/issues/37) [#38](https://github.com/steveyackey/redpen/issues/38)

### Bug Fixes

* pages in HTML give way to the page of tags where tags_path puts it ([a6b5f29](https://github.com/steveyackey/redpen/commit/a6b5f297b6ec5528d5af8591c0411559994ebdf2))
* redpen's own menu still shows no page of tags on a site without a blog ([7bdde22](https://github.com/steveyackey/redpen/commit/7bdde228f63b5606132b439fa00c00bbf9177a41))
* refuse tag and category paths that leave the site or an address ([05eb21f](https://github.com/steveyackey/redpen/commit/05eb21fa80fdbb7d96d8b4f2dd330a2de0e3ddd5))

## [0.32.0](https://github.com/steveyackey/redpen/compare/v0.31.0...v0.32.0) (2026-12-31)

### Features

* pages written in HTML ([3ccb429](https://github.com/steveyackey/redpen/commit/3ccb429b63d0695d3a0d94549e3e5368d73c3573))

### Bug Fixes

* a file that is no page hides no page in HTML, and languages keep their address ([3ec289e](https://github.com/steveyackey/redpen/commit/3ec289e6ee7de21fecf89f86f1f44d7b3fd7f206))
* **audit:** HTML files from static/ need no title, heading, or canonical link ([2c25be4](https://github.com/steveyackey/redpen/commit/2c25be4425fcd57f0cd5f2d27b91101ab9f6fc1a)), closes [#39](https://github.com/steveyackey/redpen/issues/39)
* **audit:** keep the sitemap warnings of other pages beside HTML from static/ ([41776a4](https://github.com/steveyackey/redpen/commit/41776a43c74833172964ff6a31a73f010f0679f9))
* headings in HTML comments are in no table of contents, and scripts keep their links ([c5380cf](https://github.com/steveyackey/redpen/commit/c5380cfd8eac1366d3e04c60456b821a3851d0cb))
* old .html files with frontmatter in content/pages are published now, and the update guide says so ([da71b38](https://github.com/steveyackey/redpen/commit/da71b3851d525646674a6ce41b0ce2dd54e247fa))
* pages in HTML never stop a build that worked before ([1b3c721](https://github.com/steveyackey/redpen/commit/1b3c72151dc08bb43abea47ca1a3b6a17c08289d))

## [0.31.0](https://github.com/steveyackey/redpen/compare/v0.30.1...v0.31.0) (2026-12-31)

### Features

* authors with photo and link, and fields that every post must have ([92a0eb6](https://github.com/steveyackey/redpen/commit/92a0eb61b105843231f77eab753375932172c9ac))

### Bug Fixes

* **editor:** an empty field of a site without post_fields stays plain text ([2d7addc](https://github.com/steveyackey/redpen/commit/2d7addcca6d2bc8e361ad34bb439607c7fb19d74))
* keep the writer's capitals and commas, and let bylines take any words ([26aa169](https://github.com/steveyackey/redpen/commit/26aa169f8b9b3171da85d5fb937ce088e63773da))
* leave the author field of other sites alone, and judge numbers alike ([d74bc09](https://github.com/steveyackey/redpen/commit/d74bc09b64b687429600e8a0fdae17a32e987f35))

## [0.30.1](https://github.com/steveyackey/redpen/compare/v0.30.0...v0.30.1) (2026-12-31)

### Bug Fixes

* **editor:** a page in the editor can't lead to one whose scripts could write files ([574ca43](https://github.com/steveyackey/redpen/commit/574ca4372e950692ba5da125b3b4c56a897ab8f3))
* **editor:** take the refresh out of a page where the editor builds it ([dd25952](https://github.com/steveyackey/redpen/commit/dd2595248d603a4f617d0da971ae79129da5d400))
* merge main and what the review of the migration fixes found ([751245e](https://github.com/steveyackey/redpen/commit/751245ea65479235ac8baac01ba35ebe0e6f4397))
* what moving a large site to redpen ran into ([a23c384](https://github.com/steveyackey/redpen/commit/a23c3847abd1647d9999929fe5e1148d16265d11))

## [0.30.0](https://github.com/steveyackey/redpen/compare/v0.29.0...v0.30.0) (2026-12-31)

### Features

* **editor:** choose the colors of the editor ([0c2511e](https://github.com/steveyackey/redpen/commit/0c2511e5e5ac7a2927a5b853cffc812bdb1a3759))

### Bug Fixes

* **editor:** the chosen colors leave other screens and the page alone ([4762bd8](https://github.com/steveyackey/redpen/commit/4762bd8e77406225993e3ced8f45e40989e11238))

## [0.29.0](https://github.com/steveyackey/redpen/compare/v0.28.1...v0.29.0) (2026-12-30)

### Features

* **editor:** see every page with a newer theme before you update the site ([e96b50a](https://github.com/steveyackey/redpen/commit/e96b50a4f2c0ac8c6d26f21810ee2f446c0d55f2))

### Bug Fixes

* **editor:** keep pages that move on by themselves in the comparison ([94e1ad5](https://github.com/steveyackey/redpen/commit/94e1ad57cde49d81c1368e3254a24612565275ba))
* **editor:** offer an update only when it shows, and undo only the editor's own ([9b16757](https://github.com/steveyackey/redpen/commit/9b167573e9d1104a3d3c82ced4771d36e6a4a8f3))
* **editor:** stop asking for a page of the comparison when redpen has ended ([d0f2404](https://github.com/steveyackey/redpen/commit/d0f24043c90633017a22b244c23ff58702e09988))

## [0.28.1](https://github.com/steveyackey/redpen/compare/v0.28.0...v0.28.1) (2026-12-30)

### Bug Fixes

* **editor:** a move waits when a page with links can't be found ([9401dd9](https://github.com/steveyackey/redpen/commit/9401dd91e9006d80ec3452292fb68004edd4b392))
* **editor:** links to what a template adds are not listed as broken ([1482e3b](https://github.com/steveyackey/redpen/commit/1482e3b5530828e448df8c687edbd9aea6e64604))

### Performance Improvements

* **serve:** the preview no longer holds the text of every page ([d9bb455](https://github.com/steveyackey/redpen/commit/d9bb4555e24b65caf82b9e7cfa3d1f2f85f57b4d))

## [0.28.0](https://github.com/steveyackey/redpen/compare/v0.27.0...v0.28.0) (2026-12-30)

### Features

* **editor:** go back to an earlier version of a page ([3b47720](https://github.com/steveyackey/redpen/commit/3b477208df4cb874cfd9b812080de8a30f8a5e1c))

### Bug Fixes

* **editor:** a folder name with an accent is read by bytes ([262b322](https://github.com/steveyackey/redpen/commit/262b3223f0aadcb521d8c3a892150563ed1ad216))
* **editor:** a version never lands in the field of another page ([02dbe46](https://github.com/steveyackey/redpen/commit/02dbe4642874851a1681430d954cff16c8ef3031))
* **editor:** keep typed text in the field when it can be neither saved nor kept ([d05f457](https://github.com/steveyackey/redpen/commit/d05f457774fe0e6e5b306156865d36d1ec1ce1b5))
* **editor:** lose no version to a second change, a deleted text, or a wrong clock ([756f319](https://github.com/steveyackey/redpen/commit/756f3199cdf0760878add2fe61b1e5033bf2582d))
* **editor:** on Windows, only a full path names the folder of the versions ([a4c5a5c](https://github.com/steveyackey/redpen/commit/a4c5a5cd5ec0f76fae5a83b84919039cc2c42c0e))
* **editor:** say why a page can't go back in Markdown, and clear the error once it did ([28ca476](https://github.com/steveyackey/redpen/commit/28ca476136022bcba42f49552ab04e00b80d541c))
* **editor:** text that is rewritten bit by bit keeps its version, and one's own changes are named so ([01a275f](https://github.com/steveyackey/redpen/commit/01a275fb15bc242fd9a734eda38d0966f9b7985f))

## [0.27.0](https://github.com/steveyackey/redpen/compare/v0.26.0...v0.27.0) (2026-12-30)

### Features

* readers get a changed stylesheet, script, or image on their next visit ([760c8b7](https://github.com/steveyackey/redpen/commit/760c8b79d28067001188437fd8dcfeb5b788ab2a))

### Bug Fixes

* an image that a page preloads and shows loads once, however its address is written ([f05a3bc](https://github.com/steveyackey/redpen/commit/f05a3bc5253e72556b705e2b2ee8fae13538c60b))
* files with any name keep working under a fingerprint, and review findings on versions ([bb0970a](https://github.com/steveyackey/redpen/commit/bb0970a6179b4bb8a1c59c2757165634ef4c3211))

## [0.26.0](https://github.com/steveyackey/redpen/compare/v0.25.1...v0.26.0) (2026-12-30)

### Features

* colors for 25 more languages in code blocks ([f0464f2](https://github.com/steveyackey/redpen/commit/f0464f21db11d6030e910e7aa02a5f7f98e64368))

### Bug Fixes

* colors for lists of selectors, code in Svelte tags, headers, and more, and no hints about correct names ([7ad1b6c](https://github.com/steveyackey/redpen/commit/7ad1b6cbe667b2e654c6cac3be2504a79904bf7a))
* colors for selectors of browser makers, and quotes in the code of Svelte tags ([98caed1](https://github.com/steveyackey/redpen/commit/98caed1abdd7c14e5a077f5fb7945cd39aeef61c))
* colors for values over several lines in CSS, answers in HTTP blocks, and statements after an empty line ([1b99791](https://github.com/steveyackey/redpen/commit/1b99791a681d5a02d74ec72c46636e60aee00ae0))
* many strings in one tag take no longer to color, and values with the prefix of a browser maker stay values ([7c391af](https://github.com/steveyackey/redpen/commit/7c391af85af856125df0443c425800dbbf58a6af))

## [0.25.1](https://github.com/steveyackey/redpen/compare/v0.25.0...v0.25.1) (2026-12-30)

### Bug Fixes

* links and images with any file name work on translated pages ([1ef8af2](https://github.com/steveyackey/redpen/commit/1ef8af209a12d1d4d2a0a9112cda99fa9ead847d))

## [0.25.0](https://github.com/steveyackey/redpen/compare/v0.24.1...v0.25.0) (2026-12-30)

### Features

* **editor:** bring two versions of a page together block by block ([3297181](https://github.com/steveyackey/redpen/commit/3297181ca57dc43ecebbb909513c2a00a4d51f3e))
* **editor:** keep both sides when a page also changes outside the editor, and show what changed ([d78ab4c](https://github.com/steveyackey/redpen/commit/d78ab4cd50a0b4ac59860d8e5a03b86bc1e7f667))

### Bug Fixes

* **editor:** details and Markdown beside each other know the same, and line ends stay ([3d74640](https://github.com/steveyackey/redpen/commit/3d74640562ae4f5e895faadf8c4f8c4cabf07062))
* **editor:** keep every word when an answer is undone or a details field is redrawn ([7ff4844](https://github.com/steveyackey/redpen/commit/7ff4844aa718d5abdea5b9c26ec789eedeee63cb))
* **editor:** keep half-typed details with their page ([f457047](https://github.com/steveyackey/redpen/commit/f4570475e2f0f5285a674edd60ce7605ec17f9be))
* **editor:** let a change from outside wait for a half-typed details field ([362e528](https://github.com/steveyackey/redpen/commit/362e5286872699083eddc681126f1156dcf7ecaa))
* **editor:** undo only its own step, and lose no text around a change from outside ([c2de221](https://github.com/steveyackey/redpen/commit/c2de2218ed17b96851c1e0d17221db58f3d9a9a2))

## [0.24.1](https://github.com/steveyackey/redpen/compare/v0.24.0...v0.24.1) (2026-12-30)

### Bug Fixes

* a busy GitHub doesn't read as a release without its files ([6765276](https://github.com/steveyackey/redpen/commit/676527631c45bb8b91536f8341707f6c2982820d))
* installing and updating work when GitHub limits questions about releases ([3b631e2](https://github.com/steveyackey/redpen/commit/3b631e269dde6d69deb4ce5e614be40fcaaac457))

## [0.24.0](https://github.com/steveyackey/redpen/compare/v0.23.0...v0.24.0) (2026-12-30)

### Features

* build a site in several languages ([197e4bf](https://github.com/steveyackey/redpen/commit/197e4bf535922a699a1f111673a803e6cfb991ce))
* start a translation with redpen new translation, and tell what is missing or outdated ([4b9c92e](https://github.com/steveyackey/redpen/commit/4b9c92ea952aaeaf66fb2f45fbee927995646ab9))

### Bug Fixes

* a site's own `languages` list and page fields stay its own, and review findings on translations ([6562037](https://github.com/steveyackey/redpen/commit/65620371d9c59fc65449ebf2aa2fd43b081af5ad))
* a translation folder with a wrong name stops the build, and links to files below the main language's code stay ([6479c25](https://github.com/steveyackey/redpen/commit/6479c2500864ce3f86686daab7707b7fa2ad5ceb))
* links to the main language pass by an alias, and a list of languages written by hand gets the right advice ([628f480](https://github.com/steveyackey/redpen/commit/628f480bc58846ea198880cc32f8b5ddf12d1c5f))

### Performance Improvements

* links of a menu in another language take the short way ([33d6dc3](https://github.com/steveyackey/redpen/commit/33d6dc3162c508f71993d88785e1b2f721baf991))

## [0.23.0](https://github.com/steveyackey/redpen/compare/v0.22.0...v0.23.0) (2026-12-30)

### Features

* **editor:** say when a hook failed, and run it again ([5dd95bf](https://github.com/steveyackey/redpen/commit/5dd95bf18813284a9a8bb0ad2e66e2e8756c7593))

### Bug Fixes

* **editor:** keep naming the hook on a page that its last run left alone ([097071a](https://github.com/steveyackey/redpen/commit/097071abe011e90026f6c21658c58f5d587bab2f))
* **editor:** let go of the page list wherever a press ends, and say only what is true about hooks ([6a1655f](https://github.com/steveyackey/redpen/commit/6a1655f7304c4cc631b4ae73c0c6de04c6d4ad6a))

## [0.22.0](https://github.com/steveyackey/redpen/compare/v0.21.0...v0.22.0) (2026-12-30)

### Features

* keep older versions of the docs beside the current ones ([8b3f996](https://github.com/steveyackey/redpen/commit/8b3f99658c29d316762bcf7d7cffe4635e9c6b6e))
* menu, docs, and checks for versions of the docs ([38a7bff](https://github.com/steveyackey/redpen/commit/38a7bffacacca3916b87a75e8d32f9b36dea61c3))

### Bug Fixes

* a link in an old version follows an alias only where a build does ([0591743](https://github.com/steveyackey/redpen/commit/0591743e948e7c06f6f399def932458e736d5bf8))
* of two pages with one alias, a copied link follows the first, as redirects do ([94e451b](https://github.com/steveyackey/redpen/commit/94e451bcd913968ebb904e001aa9a7aaeb07c403))
* versions of the docs work with older and edited templates, and keep every kind of link ([39eeee9](https://github.com/steveyackey/redpen/commit/39eeee947c8089bf273d55609b3b485a8f238d63))

## [0.21.0](https://github.com/steveyackey/redpen/compare/v0.20.1...v0.21.0) (2026-12-30)

### Features

* **editor:** sizes, names, and privacy for pictures ([7b68bb0](https://github.com/steveyackey/redpen/commit/7b68bb04e01d269cb2b39b922829b902be2d7527))

### Bug Fixes

* **editor:** broken photos and late answers in the image settings ([1482058](https://github.com/steveyackey/redpen/commit/1482058aa94e316f7b348706a2f9ba83171b75bf))
* **editor:** change figures in the page itself ([b393d30](https://github.com/steveyackey/redpen/commit/b393d301be001af0fe7bb9077bb336064b39d170))
* **editor:** don't load a picture again while it is described ([badb2ee](https://github.com/steveyackey/redpen/commit/badb2eebeb341cc075a0051289ddf565feaba231))
* **editor:** keep the settings of a new picture that just got a size ([1c6ba40](https://github.com/steveyackey/redpen/commit/1c6ba403ce6074292b0c23ad15d9eee519f01dd0))
* **editor:** the page stays still while a picture is described ([e6bcf0d](https://github.com/steveyackey/redpen/commit/e6bcf0d2ea4b37f330c2aae1b9182157ef201518))
* **editor:** uploads that redpen can't decode lose their location too ([018764a](https://github.com/steveyackey/redpen/commit/018764acaf427af8ce0e86e143ce4d36c6fbd485))

## [0.20.1](https://github.com/steveyackey/redpen/compare/v0.20.0...v0.20.1) (2026-12-30)

### Bug Fixes

* **nix:** build on a Mac again ([6af1c2c](https://github.com/steveyackey/redpen/commit/6af1c2ce88d129fd47693b08bf28ce35705c3fb2))

## [0.20.0](https://github.com/steveyackey/redpen/compare/v0.19.0...v0.20.0) (2026-12-30)

### Features

* redpen update brings the site up to date too, and can be undone ([2c7ee1b](https://github.com/steveyackey/redpen/commit/2c7ee1ba4d286bb2b611102be1681cdb1e101403))

### Bug Fixes

* an update knows the site's own files, names lost redirects, and works without curl ([d5d5a88](https://github.com/steveyackey/redpen/commit/d5d5a88927a3d91e08836d53c979deb08c4452e9))
* undo takes back exactly one update ([0587f1b](https://github.com/steveyackey/redpen/commit/0587f1b02fa657a30036e0f8e2b4896a54089909))

## [0.19.0](https://github.com/steveyackey/redpen/compare/v0.18.0...v0.19.0) (2026-12-30)

### Features

* run your own programs before and after a build ([33e059c](https://github.com/steveyackey/redpen/commit/33e059cfe24b38024757135d50af27645fb68de8))

## [0.18.0](https://github.com/steveyackey/redpen/compare/v0.17.8...v0.18.0) (2026-12-30)

### Features

* **editor:** links follow a renamed heading, and broken links are listed ([0d7fae9](https://github.com/steveyackey/redpen/commit/0d7fae9a36bc18d10771db4b6b51181ab9fbce2e))

### Bug Fixes

* **editor:** say plainly what is wrong with a link ([d9de54b](https://github.com/steveyackey/redpen/commit/d9de54b58ed6ad688facefcd8a285d13ad5d0ef4))
* undo of a renamed heading keeps everything else, and check reads raw HTML ([24c3446](https://github.com/steveyackey/redpen/commit/24c344607bc388554b6925f05798281f118718f8))
* undo of a renamed heading never takes back other lines ([bb298af](https://github.com/steveyackey/redpen/commit/bb298afa7a610c092be8fcf472ce8b845233668d))

## [0.17.8](https://github.com/steveyackey/redpen/compare/v0.17.7...v0.17.8) (2026-12-30)

### Bug Fixes

* **audit:** read a page that ends inside a closing tag ([7b998f9](https://github.com/steveyackey/redpen/commit/7b998f9e295981f296630fdd46eaa99055de2e04))

### Performance Improvements

* build and audit large sites up to four times as fast ([a2a4f9b](https://github.com/steveyackey/redpen/commit/a2a4f9b855d906cf4e6eb0cc68765f351968253d))

## [0.17.7](https://github.com/steveyackey/redpen/compare/v0.17.6...v0.17.7) (2026-12-30)

### Bug Fixes

* a failed build no longer leaves pages behind, and check finds address clashes ([9c60e84](https://github.com/steveyackey/redpen/commit/9c60e8451fcd192c08a5aeaaea047e00f2207e4f))
* keep the list of written files readable for others ([352fd09](https://github.com/steveyackey/redpen/commit/352fd09974b14fd7c180c95bd8db09286071eed5))
* record only what a failed build wrote, and find file and folder clashes ([e5cf9fa](https://github.com/steveyackey/redpen/commit/e5cf9faee3f01a8d7c9d4b5e1f9bf0cfb011f423))

### Performance Improvements

* write the planned paths to the manifest with less work ([003a7cd](https://github.com/steveyackey/redpen/commit/003a7cd8447d3a10e2dd86535dd842cceac6b32f))

## [0.17.6](https://github.com/steveyackey/redpen/compare/v0.17.5...v0.17.6) (2026-12-30)

### Bug Fixes

* build with Blood 0.0.28 ([0413204](https://github.com/steveyackey/redpen/commit/0413204bf2d3da1ed70dc5a049d40dc271296f14))

## [0.17.5](https://github.com/steveyackey/redpen/compare/v0.17.4...v0.17.5) (2026-12-30)

### Bug Fixes

* **images:** keep what the review found at risk when notes are removed ([1125fae](https://github.com/steveyackey/redpen/commit/1125fae87271849e384ef81d8e9781bd681746bb))
* **images:** remove the city that Photoshop notes, and say so in the skill ([d8c42ba](https://github.com/steveyackey/redpen/commit/d8c42bafc57dd4d9b247fb590c14d8c8f91fde9e))
* **images:** remove the location from every PNG ([bc11ab4](https://github.com/steveyackey/redpen/commit/bc11ab4d7411f5ce00ec008fcc4cfd11b8fdc2be))

## [0.17.4](https://github.com/steveyackey/redpen/compare/v0.17.3...v0.17.4) (2026-12-30)

### Bug Fixes

* **skill:** correct what the review found in the guide for owners ([6cceb3c](https://github.com/steveyackey/redpen/commit/6cceb3c06f93fca31f9d72927b57e0e43f448366))
* **skill:** say who can reach a preview and what the owner has to do once ([5946952](https://github.com/steveyackey/redpen/commit/5946952675b399eee0c5c8b709ee937d44ab5e74))
* **skill:** tell agents how to run a site for someone who doesn't code ([7a59dec](https://github.com/steveyackey/redpen/commit/7a59dec02afca041686159b19b6501f67111e8ee))

## [0.17.3](https://github.com/steveyackey/redpen/compare/v0.17.2...v0.17.3) (2026-12-30)

### Bug Fixes

* follow links between posts, pages, and docs, and let layout: wide stand alone ([9a008ec](https://github.com/steveyackey/redpen/commit/9a008ec061205aca6c837cda2de8763b2c138353))
* read links to file names with an apostrophe ([bcf71a7](https://github.com/steveyackey/redpen/commit/bcf71a7cccac566a01715bf622da67c2ef5c2403))

## [0.17.2](https://github.com/steveyackey/redpen/compare/v0.17.1...v0.17.2) (2026-12-30)

### Bug Fixes

* keep the tags page when a site without a blog links to it ([fd8eb8b](https://github.com/steveyackey/redpen/commit/fd8eb8b3c833d66feab03af52cb4ca83bee2f7c4))
* leave out the tags page and the list of posts on sites without a blog ([1c96800](https://github.com/steveyackey/redpen/commit/1c96800a085a8359a9f1c4a087034fdd995eb448))
* show and hide the tags page in the live preview as its links come and go ([5bf81e0](https://github.com/steveyackey/redpen/commit/5bf81e0a109db5e01e9aaee006da24cc98bc01bc))
* **theme:** show the current mode on the light and dark button ([123ae3d](https://github.com/steveyackey/redpen/commit/123ae3d882c06dcecf44bf24b81026e3fde3a100))

## [0.17.1](https://github.com/steveyackey/redpen/compare/v0.17.0...v0.17.1) (2026-12-30)

### Bug Fixes

* correct what a review and a second build test found in the skill ([7cf1af7](https://github.com/steveyackey/redpen/commit/7cf1af7f0a9123f93d1ebb30e56ebbf5525a92ba))
* cover new sites, shortcodes, and templates in the skill ([7c4470c](https://github.com/steveyackey/redpen/commit/7c4470c08599b3acccebc9c967cc865a5d90e52b))
* keep out of the skills what an agent can see for itself ([080f198](https://github.com/steveyackey/redpen/commit/080f198349f5ac6cb16d33b3986c4f9d45716c8f))
* state precisely what redpen's checks miss ([74465ff](https://github.com/steveyackey/redpen/commit/74465ff5f881c671ac0200dd83e327fae4f8e9a6))

## [0.17.0](https://github.com/steveyackey/redpen/compare/v0.16.0...v0.17.0) (2026-12-30)

### Features

* split the agent skill into one for sites and one for redpen itself ([a406c2c](https://github.com/steveyackey/redpen/commit/a406c2c41e8a4f6f7c0d90e4148ba038a67e2f46))

### Bug Fixes

* keep files that are in the way of the skill, and correct what the skill says ([5b99490](https://github.com/steveyackey/redpen/commit/5b9949086fef54eaf86e09d2526d88c3f97b6c5c))

## [0.16.0](https://github.com/steveyackey/redpen/compare/v0.15.0...v0.16.0) (2026-12-30)

### Features

* add tabs that need no JavaScript ([a4a0206](https://github.com/steveyackey/redpen/commit/a4a0206bbfa2731c0ee1780b8392a3e57bc32508))
* color Nix code ([992ee71](https://github.com/steveyackey/redpen/commit/992ee71f2445454e9180d09f9989bf9e961093cc))
* count docs in the build summary and its JSON ([b6375d3](https://github.com/steveyackey/redpen/commit/b6375d3df206011dfffb0c3b6410b4e9e4fc4a83))
* **search:** forgive typos on the site and in redpen search ([394f5bc](https://github.com/steveyackey/redpen/commit/394f5bc7e9bdc276e22073c93a775e0587d5ac3b))
* start each Markdown copy with the title and description of its page ([80fe0fc](https://github.com/steveyackey/redpen/commit/80fe0fc456b50d82b64957120ad73eba4996b31a))

### Bug Fixes

* give PNGs with an EXIF block their width and height ([17d1692](https://github.com/steveyackey/redpen/commit/17d16924871ca4a3d322f903332adbad9ee8bcf9))

## [0.15.0](https://github.com/steveyackey/redpen/compare/v0.14.0...v0.15.0) (2026-12-30)

### Features

* give sites a modern default theme that site.yaml can restyle ([5c9fc8a](https://github.com/steveyackey/redpen/commit/5c9fc8a42747f3d67c0abd89ca0ae7c1195e038e))

## [0.14.0](https://github.com/steveyackey/redpen/compare/v0.13.2...v0.14.0) (2026-12-30)

### Features

* **audit:** let a site allow script files by name ([2b3246f](https://github.com/steveyackey/redpen/commit/2b3246f686a3d832bfe03f4722a8d7b7f8625067))
* write the width and height of images from their files ([f6daf93](https://github.com/steveyackey/redpen/commit/f6daf935ec1e5a8ee755b4bd12a45ae122a8be44))

### Bug Fixes

* **theme:** let the end of long code lines scroll out from under the Copy button ([a42a034](https://github.com/steveyackey/redpen/commit/a42a034595071eb00b06b3e019b1ddeaa62c4e5f))

## [0.13.2](https://github.com/steveyackey/redpen/compare/v0.13.1...v0.13.2) (2026-12-30)

### Bug Fixes

* **editor:** write, delete, and paste in Firefox and Safari's engine as in Chrome ([8d35baa](https://github.com/steveyackey/redpen/commit/8d35baa8619203f0493f4b4918a031c55b672be0))

## [0.13.1](https://github.com/steveyackey/redpen/compare/v0.13.0...v0.13.1) (2026-12-29)

### Bug Fixes

* **editor:** keep a retried paste on its own page, and letters typed over code in order ([fae7a15](https://github.com/steveyackey/redpen/commit/fae7a159c2d83d6db65ffa4c5ccc5a7567d5e5e1))
* **editor:** keep every word when copying, cutting, and pasting between blocks ([b1e0970](https://github.com/steveyackey/redpen/commit/b1e0970985bc528fd3ee18e99aa0abb6c8d9b6bd))
* **editor:** keep nested lists in order after a paste or a deletion, and copy bare words from a line ([266e185](https://github.com/steveyackey/redpen/commit/266e185fb0ef363c5fc79bf6834f50b4ff8eb669))
* **editor:** keep the spaces around a deleted word, wherever typing goes on ([8f5af8b](https://github.com/steveyackey/redpen/commit/8f5af8b2b9e019792cf27098ff6eed09af1c1edb))
* **editor:** keep the text after a selection, and know copies after a drag, in Firefox ([3d47e3c](https://github.com/steveyackey/redpen/commit/3d47e3cfce0fe0c0996cb105768521fc0213a0f9))
* **editor:** leave the mark of hard spaces out of copied HTML ([9372b3f](https://github.com/steveyackey/redpen/commit/9372b3f0483937e96c3232920a152b2223282a29))
* **editor:** lose nothing when a paste, a cut, or a deletion takes a whole item, code, or a component ([a9bb285](https://github.com/steveyackey/redpen/commit/a9bb28562535445078fa1bd9e8b328b0df3d5b30))
* **editor:** use the remembered copy only when its HTML is the same ([f9f821c](https://github.com/steveyackey/redpen/commit/f9f821c8889a566cdcca0474132800a24c8d2271))

## [0.13.0](https://github.com/steveyackey/redpen/compare/v0.12.2...v0.13.0) (2026-12-29)

### Features

* publish a site under a path of a domain ([67e2289](https://github.com/steveyackey/redpen/commit/67e228976a6da3b44825d4ecce12ddac30c85888))

### Bug Fixes

* name search addresses, menus, and base_url problems under a path ([147c2be](https://github.com/steveyackey/redpen/commit/147c2be67ced5c8eee169e0a6da9989d31d56726))
* name search pages of themes before 0.3.1 under a path, which need redpen update-theme ([36ab521](https://github.com/steveyackey/redpen/commit/36ab52110265959438f45f5885c794404e05c405))

## [0.12.2](https://github.com/steveyackey/redpen/compare/v0.12.1...v0.12.2) (2026-12-29)

### Bug Fixes

* **editor:** keep pictures and components when the text next to them changes ([0ff3e57](https://github.com/steveyackey/redpen/commit/0ff3e573e13b97e9af3d36bc8f0016589f80d847))
* name a directory link that leads nowhere on Windows ([9917bfe](https://github.com/steveyackey/redpen/commit/9917bfe360a326c1338601dd7442c8103d1f07f1))
* quote Windows paths in the commands update-theme prints, and test it on Windows ([466e3c4](https://github.com/steveyackey/redpen/commit/466e3c49b42add5af18792e471ad6d7a7c29fb8a))

## [0.12.1](https://github.com/steveyackey/redpen/compare/v0.12.0...v0.12.1) (2026-12-29)

### Bug Fixes

* **editor:** keep pictures and the caret when an item leaves its list ([9ab372d](https://github.com/steveyackey/redpen/commit/9ab372d9926e7f7fdf94e44d0b998593336e0101))
* keep the caret when Enter leaves a list, and let update-theme name what it cannot use ([3decd3c](https://github.com/steveyackey/redpen/commit/3decd3c03bb373c5e2a6c227d6e20aee04b6b262))

## [0.12.0](https://github.com/steveyackey/redpen/compare/v0.11.1...v0.12.0) (2026-12-29)

### Features

* add update-theme, which brings the styles and templates of a site up to date ([2ea0e99](https://github.com/steveyackey/redpen/commit/2ea0e99dea7197a5c190b77a8bde2383ee2d375d))
* say more clearly what update-theme does not update, and why ([e7e13d9](https://github.com/steveyackey/redpen/commit/e7e13d947daa98b9d21d35ce51f9e1d3db50263a))

### Bug Fixes

* read a list after a footnote as a list, and match many component tags quickly ([9f64813](https://github.com/steveyackey/redpen/commit/9f64813956f8cae06bab8cd7b56cadfbf4198699))

## [0.11.1](https://github.com/steveyackey/redpen/compare/v0.11.0...v0.11.1) (2026-12-29)

### Bug Fixes

* change only real links in Markdown copies, and read any text once ([f75b27c](https://github.com/steveyackey/redpen/commit/f75b27c5ed4ec77d83f88ab6099b66587eb67b40))
* **editor:** start a new item in bold, spaced, and longer list items too ([58c30a7](https://github.com/steveyackey/redpen/commit/58c30a73538e74ddbd0982a73611ce626edb199f))
* give links in Markdown copies the address of the page ([2558e40](https://github.com/steveyackey/redpen/commit/2558e40a64ab773a684948914416a3470ac33408))
* keep links working in components inside HTML, and in nested lists and quotes ([8db1862](https://github.com/steveyackey/redpen/commit/8db1862f4acfb3e3151fc73eb1bf55c1ae57d109))

## [0.11.0](https://github.com/steveyackey/redpen/compare/v0.10.1...v0.11.0) (2026-12-29)

### Features

* edit the use-redpen.dev home page in the editor, and give Markdown copies the page itself ([15a2a1c](https://github.com/steveyackey/redpen/commit/15a2a1cc0f8e298e73ae1a20cf598a24da1cbcfb))

### Bug Fixes

* **editor:** keep the caret while a picture uploads, and never skip a refused undo ([2a8ce9d](https://github.com/steveyackey/redpen/commit/2a8ce9d246e4c25efcb493b2abfaef3c965efa8a))
* **editor:** leave the caret in a field next to the page when a picture arrives ([f606bd6](https://github.com/steveyackey/redpen/commit/f606bd69f33edbc33a0f94dc11e83de81f92de7b))
* **theme:** copy code without the line break at its end ([db50956](https://github.com/steveyackey/redpen/commit/db50956bda50416de391cc35e6e2b1129b9d3ede))

## [0.10.1](https://github.com/steveyackey/redpen/compare/v0.10.0...v0.10.1) (2026-12-29)

### Bug Fixes

* build the Mac program on Linux, and give Windows its file again ([2b17948](https://github.com/steveyackey/redpen/commit/2b17948c25113cdb6fc1e3f7546c19975d9a78c3))

## [0.10.0](https://github.com/steveyackey/redpen/compare/v0.9.0...v0.10.0) (2026-12-29)

### Features

* **editor:** search the text of pages, and change several pages at once ([3520389](https://github.com/steveyackey/redpen/commit/352038969bb38d29cac7b67f21e53a15337d2eb5))
* keep docs sidebars and the search page short on large sites ([ace2dfc](https://github.com/steveyackey/redpen/commit/ace2dfc602c608aeb0729430b9f1f1e6d4377e4e))

### Bug Fixes

* **editor:** act only on pages that are in sight, and make the page list quicker to use ([dff13d9](https://github.com/steveyackey/redpen/commit/dff13d931b958a1ba27488fa35eeeec1836cdb32))
* **editor:** keep every text in its component, and nothing typed is lost ([b800bf3](https://github.com/steveyackey/redpen/commit/b800bf3d19bf4ed7bfe117f03e4ab6740facb6bb))
* **editor:** select all inside a title, keep cards without one, and keep late uploads off other pages ([72f26eb](https://github.com/steveyackey/redpen/commit/72f26eb82489337eb0c5d89c36ed0a72703e8249))

## [0.9.0](https://github.com/steveyackey/redpen/compare/v0.8.1...v0.9.0) (2026-12-29)

### Features

* **editor:** arrange docs by dragging, and rename, move, merge, and delete sections ([4a0f6c3](https://github.com/steveyackey/redpen/commit/4a0f6c3750cb93fcd25ce11537f8d70fd2976434))

### Bug Fixes

* **editor:** go Back and Forward right after typing ([a3af141](https://github.com/steveyackey/redpen/commit/a3af141777251238347d8a2758d06bcc94846a4d))
* **editor:** keep every part of the window on one page, and links right after a move ([5c06246](https://github.com/steveyackey/redpen/commit/5c06246d13539dbe1aead9c29bcf6502c9b74c25))
* **editor:** keep the page closed until it is back after a move, an undo, or the trash ([2489eba](https://github.com/steveyackey/redpen/commit/2489ebab85a92d0d76f6a24dfb6d417e986ea7d6))
* **editor:** keep the text after Back, and the Undo of a move, merge, or delete ([856973a](https://github.com/steveyackey/redpen/commit/856973a5e36d27550473575d334e206294857dd5))
* **editor:** lose no page, word, comment, or permission when files change ([84e3ed4](https://github.com/steveyackey/redpen/commit/84e3ed4d1f623040802b8a809112e8390b7a8a0b))

## [0.8.1](https://github.com/steveyackey/redpen/compare/v0.8.0...v0.8.1) (2026-12-28)

### Bug Fixes

* give everything in a docs page the same two edges ([8f08581](https://github.com/steveyackey/redpen/commit/8f08581072e877775ad4d7853f5bf226f87b247d))

## [0.8.0](https://github.com/steveyackey/redpen/compare/v0.7.6...v0.8.0) (2026-12-28)

### Features

* one set of design rules for the theme, new sites, the site, and the editor ([e19a922](https://github.com/steveyackey/redpen/commit/e19a92225deff3b1391a2fc27d2d345fe0264586))

## [0.7.6](https://github.com/steveyackey/redpen/compare/v0.7.5...v0.7.6) (2026-12-28)

### Bug Fixes

* give the editor its intended sizes, starting with the New button ([d5007dd](https://github.com/steveyackey/redpen/commit/d5007dd31cc6a160ad7cdc4de5af3d625d51341e))
* lay out the docs home, search, and tag pages like the pages around them ([b2d8192](https://github.com/steveyackey/redpen/commit/b2d8192c0fde76818ed14131a0bfdbe090be185b))

## [0.7.5](https://github.com/steveyackey/redpen/compare/v0.7.4...v0.7.5) (2026-12-28)

### Bug Fixes

* show a dated time on the day its author wrote ([eb24f2c](https://github.com/steveyackey/redpen/commit/eb24f2c13432259ba913bf3aea5686b3f7bd9fbb))

## [0.7.4](https://github.com/steveyackey/redpen/compare/v0.7.3...v0.7.4) (2026-12-28)

### Bug Fixes

* date new posts by the writer's calendar instead of UTC ([7058589](https://github.com/steveyackey/redpen/commit/705858907354f4a4a8816c236321eb14fe4ed00c))

## [0.7.3](https://github.com/steveyackey/redpen/compare/v0.7.2...v0.7.3) (2026-12-28)

### Bug Fixes

* answer --help everywhere, and never install by surprise ([a4a8e5c](https://github.com/steveyackey/redpen/commit/a4a8e5c1128481f88e78dffccfa0a5129d5c25cf))

## [0.7.2](https://github.com/steveyackey/redpen/compare/v0.7.1...v0.7.2) (2026-12-28)

### Bug Fixes

* name the Nix update command that works, and report strict audits as failed ([eeb6cc4](https://github.com/steveyackey/redpen/commit/eeb6cc4bb967e86024c80974f75d817a4f67fd79))

## [0.7.1](https://github.com/steveyackey/redpen/compare/v0.7.0...v0.7.1) (2026-12-28)

### Bug Fixes

* write lists with a serial comma in help, messages, and the starter site ([525b3b4](https://github.com/steveyackey/redpen/commit/525b3b4c714fd3e8bc3df3d036eb8d2d015faed1))

## [0.7.0](https://github.com/steveyackey/redpen/compare/v0.6.1...v0.7.0) (2026-12-28)

### Features

* Docker image, and editing through forwarded ports and from other devices ([1537c35](https://github.com/steveyackey/redpen/commit/1537c35268ff8fd6f4cb8332653a7e368063b877))

## [0.6.1](https://github.com/steveyackey/redpen/compare/v0.6.0...v0.6.1) (2026-12-28)

### Bug Fixes

* publish a release only when every file is there ([28daaef](https://github.com/steveyackey/redpen/commit/28daaef3f869a11a7c161c5773c5664b9c338f5d))

## [0.6.0](https://github.com/steveyackey/redpen/compare/v0.5.0...v0.6.0) (2026-12-28)

### Features

* support Windows ([24aa265](https://github.com/steveyackey/redpen/commit/24aa265659dd8f8161a8f5e1cdd91620a2b773f3))

## [0.5.0](https://github.com/steveyackey/redpen/compare/v0.4.0...v0.5.0) (2026-12-28)

### Features

* opt-in search on every page, copy buttons and long-lived caching ([a3fdd29](https://github.com/steveyackey/redpen/commit/a3fdd291d41ac744f167da40618d627a83aa513a))

## [0.4.0](https://github.com/steveyackey/redpen/compare/v0.3.1...v0.4.0) (2026-12-28)

### Features

* exact sitemaps, AI crawler choices and accessibility warnings in the audit ([cd4589e](https://github.com/steveyackey/redpen/commit/cd4589e823e381e012e1f4e9261f842f89d7bed2))

## [0.3.1](https://github.com/steveyackey/redpen/compare/v0.3.0...v0.3.1) (2026-12-28)

### Bug Fixes

* rank search results on the page like the command line does ([3f13990](https://github.com/steveyackey/redpen/commit/3f139906ca15efed57f22abf0a0b33876784eac7))

## [0.3.0](https://github.com/steveyackey/redpen/compare/v0.2.0...v0.3.0) (2026-12-28)

### Features

* visual editor, custom components and image optimization in Blood ([2e4c5e7](https://github.com/steveyackey/redpen/commit/2e4c5e7ccacb9b6519960f402875e77868a11abb))

## [0.2.0](https://github.com/steveyackey/redpen/compare/v0.1.0...v0.2.0) (2026-12-27)

### Features

* live in-memory preview with hot reload and parallel builds ([2f549b5](https://github.com/steveyackey/redpen/commit/2f549b51a80e4d92267c20c9acf91af70b4cb357))

## 0.1.0 (2026-12-27)

### Features

* initial release of redpen (formerly ssg): a fast, agent-friendly static site generator written in Blood
* docs mode with sections, sidebar, TOC, breadcrumbs, pager, and TechArticle/Breadcrumb JSON-LD
* blogs with tags, topics, archive, pagination, related posts, and series
* templates with inheritance, includes-with-args, filters, shortcodes, titled code fences, and `raw_html` opt-in
* search index + optional `/search/` page + `redpen search`
* `redpen serve`, `redpen audit`, `redpen check`, manifest-based output pruning
* agent outputs: `llms.txt`, `llms-full.txt`, `llms-small.txt`, per-section docs bundles, Markdown mirrors, `search-index.json`, JSON-LD, sitemap, robots, `_headers`, `_redirects`
* multi-arch release binaries, install script, and self-update via `redpen update`
