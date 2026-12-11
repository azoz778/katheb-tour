# KATHEB demo and commissioned-delivery baseline

Internal baseline for the **Real Estate Visualisation** goal. It records what
this repository can do today, what it needs to run, how it is validated, what
is missing, and where the reusable demo ends and a commissioned client
delivery would begin. It is an inventory, not a plan or an offer.

- Repository: `azoz778/katheb-tour` (public), default branch `main`. Since
  2026-12-10 the repository lives on our own Git server
  (`https://huawei.tail41aaa6.ts.net/azoz778/katheb-tour`), where pull requests
  are opened and checked; GitHub holds a copy of `main` that serves GitHub
  Pages.
- Evidence date: 2026-12-11. The viewer on `main` is the single commit
  `8c356de` (2026-09-30, "KATHEB Type 01 walkable tour - v4 viewer with mobile
  / medium / full builds"); the three commits after it (`a4a66a3`, `991cb11`,
  `ec537e9`, 2026-12-10/11) add only the pull-request checks in
  `.forgejo/workflows/ci.yml` (section 3.1).
- Sources: the files on `main`, the two open pull requests (#1, #2), the GitHub
  repository settings readable with `gh`, and the company portfolio register on
  the board (ATO-2, document `portfolio-register`). Nothing here comes from a
  client, a contract or a brief, because none is in the repository.

Everything in this repository is a **demonstration**. No file in it is, or
records, a commissioned client delivery (see section 5).

## 1. Current demo capabilities

### 1.1 What the demo is

A static, client-side walkable tour of one apartment type ("KATHEB Type 01",
3 bedrooms, 14 rooms plus the lift lobby) rendered with three.js r186 from a
Blender model whose lighting was baked in Cycles. There is one document route,
`/` (`index.html`); everything else is a query parameter. There is no server
code, no build step and no package manifest on `main`.

| Area | What `main` provides | Evidence |
| --- | --- | --- |
| Rendering | Baked lightmaps as emissive/basic materials, no runtime tone mapping, per-room PMREM reflection probes rendered from the scene itself, glass/sky/foliage material classes | `main.js` load section |
| Quality tiers | `full` (JPEG atlases, 92.4 MB), `medium` (KTX2/ETC1S, 46.7 MB), `mobile` (KTX2/ETC1S, 26.5 MB); picked from touch/UA/GPU/memory/max-texture heuristics, forceable with `?q=` | `main.js` `pickQuality()`, `views.json` `builds`/`build_mb` |
| Navigation | Mouse look (pointer lock) + WASD/arrows, Shift to walk faster, right-click or `F` teleport to floor, number keys / `N` / `P` to jump between 17 named views, touch joystick + drag-look + tap-to-teleport on phones | `main.js` controls and touch sections, `index.html` help text |
| Collision | 592 x 664 occupancy grid at 0.025 m (14.8 m x 16.6 m), 0.2 m body radius, corner sliding | `collision.json`, `main.js` `blocked()` |
| HUD | Room buttons, current-room label, minimap with heading, FPS counter, brightness `[` `]`, per-room auto-exposure `E`, credits `C`, help `H`, quality switch links | `index.html`, `main.js` `buildHud()` |
| Fallbacks | WebGL-unavailable message; `webglcontextlost` offers the next lighter build | `main.js` |
| Automation hooks | `window.__ready`, `__quality`, `__device`, `__loadStats`, `__texStats()`, `__cam`, `__setView`, `__views()`, `__grid()`, `__roomAt`, `__blocked`, `__teleportAt`, `__tapProbe`, `__renderer` | `main.js` tail |
| Capture mode | `?shot` keeps the drawing buffer and hides UI for screenshots | `main.js`, `style_v4.css` |

URL parameters on `main`: `q=mobile|medium|full`, `view=<name>`, `fov=<deg>`,
`b=<brightness>`, `noauto`, `shot`, `glb=<path>` (debug override of the model
URL; not a safe public input).

### 1.2 Where it runs today

- GitHub Pages serves `main` at `https://azoz778.github.io/katheb-tour/`
  (legacy Pages build from branch `main`, path `/`, HTTPS enforced, no custom
  domain). It has been publicly reachable since 2026-09-30. Every merge to
  `main` on our Git server is copied to GitHub and republishes it; see
  section 6.
- `_headers` is in the Netlify / Cloudflare Pages format. GitHub Pages does not
  read it, so the long-cache rule for `/assets/*` is not in effect on the
  current host.
- `file://` is outside the supported runtime: ES modules and `fetch()` need
  HTTP. Any static server works (for example `python3 -m http.server`).

### 1.3 Related KATHEB work outside this repository

The board's portfolio register lists other KATHEB items. They are **not** in
this repository and are not inventoried here; they are listed only so the
boundary is clear:

| Register item | Register status | Where |
| --- | --- | --- |
| katheb-web-tour (this repo) | demo | `azoz778/katheb-tour` |
| katheb-film (Blender walkthrough film) | delivered | not on GitHub |
| katheb-unreal (UE 5.8 interactive tour) | demo | not on GitHub |
| katheb-sales-site (building → unit → inside) | staging | private repo `azoz778/katheb-site` |
| katheb-floorplan (3D floor plan, 360°, DXF) | delivered | not on GitHub |
| katheb-gsplat (Gaussian splat experiment) | abandoned | not on GitHub |

The register's "delivered" entries are the owner's record, not something this
repository can prove. Claims about them belong to the register, not to this
document.

## 2. Required assets and inputs

### 2.1 Checked in (everything the viewer needs at runtime)

| Asset | Size / shape | Notes |
| --- | --- | --- |
| `assets/katheb_v3_apartment.glb` | 92.4 MB | full build, Draco geometry, embedded JPEG textures |
| `assets/katheb_v3_apartment_medium.glb` | 46.7 MB | medium build, Draco + KTX2 (ETC1S) |
| `assets/katheb_v3_apartment_mobile.glb` | 26.5 MB | mobile build, Draco + KTX2 (ETC1S) |
| `views.json` | 17 views, 16 room rectangles, 16 probe positions, group→room map, credits, `ev_global`, `reach_targets` | Blender plan coordinates; the viewer flips Y |
| `collision.json` | 592 x 664 grid, values 0 free / 1 wall / 2 furniture | generated from the Blender scene |
| `vendor/three/` | three.js r186 build, GLTF/DRACO/KTX2 loaders, PointerLockControls, Draco and Basis decoders (JS + WASM) | MIT; vendored, no CDN |
| `index.html`, `main.js`, `style.css`, `style_v3.css`, `style_v4.css` | ~37 KB | the whole viewer |
| `.nojekyll`, `_headers` | | hosting hints |

Repository size with assets is about 162 MB; the three GLBs are stored as
plain Git blobs (no Git LFS).

### 2.2 Third-party content and licences

Recorded in `README.md` and `views.json` `credits`:

- Window view "Riyadh aerial helicam 2013" by Ville Hyvönen, **CC BY-SA 2.0**
  (Wikimedia Commons), blurred, hazed and tiled into the sky texture.
- Textures and scanned props: Poly Haven and ambientCG (CC0).
- Artworks: The Metropolitan Museum of Art Open Access (CC0), Redouté and
  Seurat.
- three.js (MIT).

The CC BY-SA 2.0 window view requires attribution and share-alike terms. It
is acceptable for a demo with the credits panel; for a commissioned delivery
the client would need to accept those terms or the window view would need to
be replaced with licensed or client-supplied imagery.

### 2.3 Not in the repository (needed to change the scene)

The repository holds only the baked outputs. Reproducing or modifying them
needs inputs that are not checked in and are not inventoried here:

- the Blender source scene, bake settings and the Cycles HQ4 render job;
- the texture-atlas, KTX2 (ETC1S) and Draco compression pipeline that produces
  the three builds (there is a `build_variants.sh` and KTX tooling in the
  owner's local `~/katheb-tools`, outside Git);
- the exporter that writes `views.json` (room rectangles, probes, exposure
  gains) and `collision.json`;
- the original photo and texture sources.

Until those are in a repository (or documented), the demo is reproducible only
on the owner's PC.

## 3. Validation commands and current status

### 3.1 On `main`

`main` has **no** validation tooling (no `Makefile`, no scripts), but since
2026-12-10 it **does have pull-request checks**: `.forgejo/workflows/ci.yml`
defines one job, `ci`, that runs on our own Git server for every pull request
against `main` (runner label `ci-light`, the fast lane for short jobs). The
job:

1. checks out the branch and merges `origin/main` into it, so it tests the
   change as it would land, not the branch alone;
2. runs `node --input-type=module --check < main.js` (syntax only);
3. parses `views.json` and `collision.json` with `JSON.parse`.

A pull request is finished, and merges by itself, once this job is green
and both reviews are posted on it for its head commit: `Claude review: SHIP
<sha7>` by Reviewer Claude and `Codex review: SHIP <sha7>` by Reviewer Codex.
A new head needs both verdicts again; a `FIX` from either reviewer goes back
to the Developer. Nobody merges by hand and nobody asks the owner to merge.
GitHub runs no checks of its own on the copy of `main`; its only workflow is
`pages-build-deployment`, which publishes the demo after each merge.
`make validate` and `make smoke` (section 3.2) are **not** in CI.

The same checks, run locally on `main` with nothing installed beyond Python
3, Node and Git:

```sh
node --input-type=module --check < main.js   # what CI runs
python3 -m json.tool views.json >/dev/null
python3 -m json.tool collision.json >/dev/null
git diff --check                             # whitespace
python3 -m http.server 8000                  # then open http://localhost:8000/?q=mobile&view=foyer
```

### 3.2 On the open pull requests (not yet on `main`)

| PR | Branch (head on 2026-12-11) | Adds | Verdicts | Merge state |
| --- | --- | --- | --- | --- |
| [#1](https://huawei.tail41aaa6.ts.net/azoz778/katheb-tour/pulls/1) (ATO-47) | `pc/ATO-47-establish-katheb-tour-validation-baseline` (`e184fe3`) | `Makefile` with `make validate`, `scripts/validate_tour.py`, README rewrite | `Claude review: SHIP b044e5a`, `Codex review: SHIP b044e5a` (2026-11-30) | open, CI green; merges by itself once both verdicts are SHIP for the current head `e184fe3` |
| [#2](https://huawei.tail41aaa6.ts.net/azoz778/katheb-tour/pulls/2) (ATO-83) | `pc/ATO-83-add-katheb-mobile-foyer-browser-smoke-test` (`be1e227`), stacked on #1 | `make smoke`, `scripts/smoke_mobile_foyer.mjs`, `package.json` (Playwright 1.65.2 pinned), scene-state signal in `main.js` | `Claude review: SHIP 5fd46dc`, `Codex review: SHIP 5fd46dc` (2026-12-02) | open, CI green; merges by itself once both verdicts are SHIP for the current head `be1e227` |

**`make validate`** (PR #1): dependency-free Python. Starts a loopback static
server, requests `/?q=mobile&view=foyer`, checks that the HTML and 25 required
static files are served, checks every named view against the collision grid,
and parses all three GLB containers (headers, embedded buffers, Draco/KTX2
extension declarations). Deterministic, under a second. It does not render.

**`make smoke`** (PR #2): headless Chromium with phone emulation and software
WebGL loads `/?q=mobile&view=foyer`, waits for the scene-ready signal and
fails on scene error or timeout, any failed / 4xx / 5xx / off-origin request,
any `console.error` or uncaught exception, a model other than the declared
mobile build, a camera not at the foyer view, a missing phone HUD, or a frame
with no geometry. Writes `smoke-artifacts/mobile-foyer.{png,json}`. Overrides:
`KATHEB_SMOKE_CHROMIUM=<binary>`, `KATHEB_SMOKE_CDP_URL=<url>`,
`KATHEB_SMOKE_TIMEOUT_MS`. On the owner's WSL host it runs with a cached
Playwright Chromium, a short `TMPDIR`, inside a memory box; the Playwright
installer is not run there.

Once #1 and #2 merge, `make validate` and `make smoke` become the repository's
validation; the acceptance line for later tickets should be "`make validate`
passes" plus `make smoke` where a browser is available. Neither is run by the
`ci` job until a later change adds it (section 7).

### 3.3 Validation of this document's pull request

This pull request adds documentation only. The `ci` job of section 3.1 runs
on it on our Git server and is green for its head. Checks run locally for it:
`git diff --check` on the branch; the three commands the `ci` job runs
(2026-12-11); and `make validate` from PR #1's tooling run against a checkout
of PR #2's head with this `docs/` file added (2026-12-09, result recorded in
the PR body).

## 4. Known gaps

Demo and engineering gaps, from the repository and the two open PRs:

1. **No validation tooling on `main`** until PR #1 merges; no browser test
   until PR #2 merges. The `ci` job (section 3.1) covers only a syntax check
   of `main.js` and a JSON parse of the two data files; even after #1 and #2
   merge, `make validate` and `make smoke` stay local-only until the workflow
   runs them.
2. **No reproducible asset pipeline** in Git (section 2.3). Scene changes
   depend on the owner's PC.
3. **Real-GPU rendering fidelity, `medium` and `full` builds, interaction,
   accessibility and performance budgets** are untested (PR #2 covers only
   the mobile foyer route under software WebGL).
4. **Large binary assets in Git** (162 MB working tree, 92 MB single file) with
   no LFS; every clone and worktree pays for it, and GitHub Pages serves them
   without the intended cache headers.
5. **Pointer lock, WebGL 2 and ES-module import maps** are hard requirements;
   there is no fallback to a 2D gallery or video for unsupported browsers
   beyond an error line.
6. **No analytics, no error reporting, no privacy notice**, and no content
   management: room labels, credits and exposure are hand-edited JSON.
7. **CC BY-SA window imagery** (section 2.2) constrains commercial reuse.
8. **Single apartment type.** Nothing in the viewer is parameterised for
   another unit, building or client; `views.json`/`collision.json` are the
   only per-scene data and have no schema or documentation beyond `main.js`
   comments.

## 5. Boundary: reusable demo versus commissioned delivery

### 5.1 Reusable (demo platform, owner's own work)

- The viewer: `main.js`, `index.html`, the CSS, the quality heuristics,
  controls, collision and minimap code, probes and material classes.
- The data format: `views.json` and `collision.json` conventions.
- The validation tooling on PR #1 and PR #2.
- The vendored three.js r186 and decoders (MIT).

These can be reused for another scene or shown to prospects as a capability
demonstration without any client's permission.

### 5.2 KATHEB-specific demo content

- The Type 01 model, bake, textures, three GLB builds, room data and the
  Riyadh window view. These depict a specific project and were produced as a
  demonstration; the board register lists `katheb-web-tour` as **demo**.

### 5.3 What a commissioned delivery would add (none of it exists here)

A delivery is commissioned only when a client has asked for it and the owner
has agreed terms. The repository contains none of the following, and this
document must not be read as supplying them:

- a client brief, scope and written acceptance criteria;
- client-approved plans, finishes, furniture and branding (logo, copy,
  colours, Arabic/English text);
- licensed or client-owned imagery replacing the CC BY-SA window view where
  the client requires it;
- target devices and browsers, performance budgets and a QA matrix the client
  has signed off;
- hosting the client agreed to (domain, CDN, cache headers, uptime), analytics
  and a privacy notice;
- accessibility requirements, a 2D/video fallback, and handover, support and
  update terms;
- the commercial terms (price SAR, payment, licence of the deliverable).

Rule for this team: **the demo is never represented to a client, a prospect or
the public as a commissioned delivery, and no file in this repository is to be
labelled "delivered" without the owner's record saying so.** Delivery status
lives in the board's portfolio register, which only the owner's record updates.

## 6. Owner approval gates

These follow the team rules every ATO agent works under. The gated actions
are on the team's never list: no agent does them, no agent asks the owner for
them, and no approval, "ok" or order from anyone, the owner included, unlocks
them. A ticket that runs into one is handled like this:

1. the agent first does everything else on the ticket that is safe
   (documentation, code on a `pc/...` branch, local validation, the pull
   request);
2. it comments what is left and why, and sets the ticket `blocked` with an
   unblock action that starts `For a Claude session:` and says in one
   sentence what has to be done and how to check it;
3. the parked part is never marked done and never done another way. A
   Claude session the owner runs himself takes it from there.

The "Who decides" column names where the decision sits; it is never taken on
the board by this team.

| Gate | What triggers it in this project | Who decides |
| --- | --- | --- |
| **Public launch** | The first public launch of a site: a custom domain for the tour, a client-facing or marketed URL, embedding the tour on a business site. The existing GitHub Pages URL is a public demo that has been live since 2026-09-30; it is not a product launch, but anything beyond it is. | Owner, outside the board; parked |
| **Client communication** | Any message to a client, lead or customer about the tour, and anything sent or posted in the owner's name or his businesses' accounts (including sharing the demo link with a prospect). | Owner, outside the board; parked |
| **Domains and accounts** | DNS, domains, GitHub Pages custom domain, CDN or hosting accounts, API keys and tokens (new, changed or removed), repository settings. | Owner, outside the board; parked |
| **Spend** | More than $25 for one action or more than $100 a month across all bots (render farms, GPU time, asset or font licences, ad budgets all count); logged in the shared spend ledger first. | Owner, outside the board; parked (smaller spend is done by the agent and logged first) |
| **Production changes** | Deleting data or assets; anything with no exact undo; any change that does something on the never list once it is live. A pull request itself merges by itself (and republishes the public Pages demo) once the `ci` job is green and both `Claude review: SHIP <sha7>` and `Codex review: SHIP <sha7>` are on it for its head commit; a PR whose live effect is one of these gated actions is opened with `--hold` and parked as above. | Owner, outside the board, for the gated effect; the two reviewers give the verdicts on the pull request |
| **Business data** | Prices, unit availability and listing facts are never written by this team; they come from the businesses' own tools. | Owner / business tools |

Steps that need no approval and are done at once: documentation, code on a
`pc/...` branch, local validation, opening pull requests, and spend under the
limits above (logged in the shared ledger first).

## 7. Suggested next non-public milestones

Not commitments; candidates for the Chief of Staff to turn into tickets:

1. Fresh Claude and Codex verdicts on the current heads of PR #1 then PR #2
   so they merge and `main` carries `make validate` and `make smoke`.
2. Extend the `ci` job in `.forgejo/workflows/ci.yml` to run `make validate`
   (and `make smoke` where the runner has a browser) on pull requests, so the
   checks cover more than syntax and JSON.
3. Document or check in the asset pipeline (Blender → GLB builds → `views.json`
   / `collision.json`) so a second scene can be produced without the owner's
   PC.
4. Decide, with the owner, whether the public Pages demo should keep the
   CC BY-SA window view or switch to owned imagery before any client sees it.
