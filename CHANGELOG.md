# Changelog

All notable changes to this project are documented here. Format based on [Keep a Changelog](https://keepachangelog.com/), versioning follows [SemVer](https://semver.org/).

## [1.0.0] - 2026-12-08

First public release.

### Added
- Interactive cover with Portrait and Full Figure framing, pointer-follow head and body, drag and arrow-key orbit.
- Three-pass renderer: scene target, hologram-head target, fullscreen post shader (lens refraction, rain impacts, scan projection, ACES tone map).
- Optical-glass UI driven by DOM rect uniforms; rain droplets on controls; button-press release wave.
- Optical scan sequence (`S`): twin eye beams, glass panel, hologram head, `RYUJIN` HUD, azimuth readout.
- Four times of day and four weather states (rain, snow, autumn, clear).
- Scroll chapters: Foundry, Under the Coat (story shell), Archive with lightbox, Field Witnesses (separable prism), Material Notes, closing doorway.
- Procedural Blender generator for the hero model, story shell, witness prism and receiver sheet.
- `scripts/verify.mjs` headless Chrome verification (tracking, brand audit, assets, errors, mobile overflow, screenshots) with a `--fast` mode.
- Documentation set: README, PRD, architecture, asset pipeline, design, storyline, testing, roadmap, contributing, AGENTS.md, llms.txt, llms-full.txt.
- GitHub CI (build plus brand-string guard) and Pages deployment workflows.

### Character
- Ryujin: matte-felt cattleman cowboy hat, faceted cyber-helmet with crimson visor, titanium collar yoke and neck pistons, ballistic chest plates, waxed-canvas longcoat with sleeves, capelet, turn-down collar and notched lapels, gunbelt with cell loops, articulated five-finger hands, split-patella knees, Achilles pistons, split cyber-tabi feet angled slightly outward.
- Head scaled to roughly an 8.3-head figure.

### Changed
- Rebranded from the original study (Exuvia, Ash Veil, kasa hat, pleated cloak) to **Metazesta** and **Ryujin** with a cohesive cyber-western storyline.
- Renamed internals: `createMetazestaMaterials`, `window.__metazestaDebug`, `scripts/build_models.py`, `build_ryujin()`.

### Removed
- Unused legacy assets (`plate-057-ash-veil.png`, `optical-receiver.png`).
