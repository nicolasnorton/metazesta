# Contributing to Metazesta

Thanks for taking an interest. This is a portfolio demo, but clean contributions are welcome.

## Setup

```bash
git clone https://github.com/nicolasnorton/metazesta.git
cd metazesta
npm install
npm run dev
```

Blender 5.2 LTS is only needed if you change the 3D models. Node 22 or newer is recommended.

## Workflow

1. Open an issue first for anything larger than a small fix.
2. Branch from `main`: `feat/short-name` or `fix/short-name`.
3. Make focused changes. One concern per PR.
4. Run `npm run build` and `npm run verify` (see [docs/TESTING.md](docs/TESTING.md)).
5. For visual changes, attach before and after screenshots.
6. Open a PR using the template.

## Commit style

[Conventional Commits](https://www.conventionalcommits.org/):

```
feat(model): add holster strap to right thigh
fix(hero): keep brim droplets on the saddle curve
docs: clarify GLB regeneration steps
```

## Code guidelines

| Area | Guideline |
|---|---|
| JavaScript | ES modules, no framework, no new runtime dependencies without discussion |
| Shaders | Keep uniforms documented in `docs/ARCHITECTURE.md` when you add or change them |
| Python | Prefer small helper functions; geometry as `fn(u, v)` lofts; keep names stable (see node and material contract) |
| CSS | Use existing custom properties; keep the glass controls as real HTML |
| Copy | Follow [docs/STORYLINE.md](docs/STORYLINE.md); no legacy brand strings |

## Changing the 3D model

Follow the checklist in [docs/ASSET_PIPELINE.md](docs/ASSET_PIPELINE.md). The two things people forget: bump the `?v=N` query on the GLB URL, and re-align the brim droplets if the hat changes.

## Adding or changing copy

Edit `index.html` (page) or `src/main.js` (`PLATES`, brief template) and update the copy deck in `docs/STORYLINE.md`.

## Reporting issues

Include browser, OS, GPU if known, viewport size, a screenshot, and console output.

## Licensing of contributions

By contributing you agree your work is released under the repository's [MIT license](LICENSE). Do not submit assets you do not have the right to share, and do not paste code from sources with incompatible licenses.
