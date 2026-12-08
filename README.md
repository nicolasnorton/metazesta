<div align="center">

# METAZESTA

**Field Dossier, Vol. 07: a study in steel and storm.**

An interactive WebGL character showcase starring **Ryujin**, a rain-soaked cyber-western gunslinger robot. Procedural Blender hard-surface modelling, a three-pass Three.js renderer, optical-glass UI, live weather, and a cohesive frontier-lab storyline.

![Three.js](https://img.shields.io/badge/Three.js-0.175-black?logo=threedotjs)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Blender](https://img.shields.io/badge/Blender-5.2_LTS-F5792A?logo=blender&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)
![Build](https://github.com/nicolasnorton/metazesta/actions/workflows/ci.yml/badge.svg)

<img src="docs/images/hero-full-figure.png" alt="Ryujin full figure on the Metazesta cover" width="860" />

</div>

---

## Table of contents

1. [What is this?](#what-is-this)
2. [Gallery](#gallery)
3. [Features](#features)
4. [Quick start](#quick-start)
5. [Controls](#controls)
6. [Project structure](#project-structure)
7. [How it works](#how-it-works)
8. [The Ryujin model](#the-ryujin-model)
9. [Storyline and brand](#storyline-and-brand)
10. [Testing and verification](#testing-and-verification)
11. [Deployment](#deployment)
12. [Documentation index](#documentation-index)
13. [Credits and attribution](#credits-and-attribution)
14. [License](#license)

---

## What is this?

Metazesta is a single-page portfolio demo. It pairs a fully procedural 3D character with an editorial "field dossier" website. The cover shows Ryujin, a matte-felt-hatted, waxed-canvas-coated robot with a glowing crimson visor, standing in live rain. The rest of the page tells the story of the **Metazesta Frontier Lab**, the fictional foundry that builds autonomous walkers for the outer salt flats.

It started as a recreation study of the `threeui.com/exuvia` page using the [MengTo/Skills](https://github.com/MengTo/Skills) technique library, and was then rebranded, re-cast and re-modelled into an original character and story.

```mermaid
flowchart LR
    A[Blender Python<br/>build_models.py] -->|exports| B[ryujin.glb<br/>story-shell.glb<br/>witness-prism.glb]
    B --> C[Three.js scene<br/>heroRenderer.js]
    D[GLSL skills<br/>lens, impacts, projection] --> C
    C --> E[Optical-glass UI<br/>+ scan HUD]
    F[index.html + CSS<br/>editorial copy] --> E
    E --> G[(Static site<br/>dist/)]
```

## Gallery

| Portrait | Full figure | Three-quarter |
|---|---|---|
| ![Portrait](docs/images/hero-portrait.png) | ![Full figure](docs/images/hero-full-figure.png) | ![Three quarter](docs/images/hero-three-quarter.png) |

| Optical scan (laser) | Optical scan (HUD) | Archive |
|---|---|---|
| ![Scan laser](docs/images/optical-scan-laser.png) | ![Scan HUD](docs/images/optical-scan-hud.png) | ![Archive](docs/images/archive.png) |

| Hands | Feet | Mobile |
|---|---|---|
| ![Hands](docs/images/closeup-hands.png) | ![Feet](docs/images/closeup-feet.png) | ![Mobile](docs/images/mobile-full-figure.png) |

## Features

- **Procedural hard-surface robot.** Every part is generated in Python: a cattleman-crease felt hat, faceted cyber-helmet with `JawVent` gills, titanium `CollarYoke` and neck pistons, faceted ballistic chest plates, a tailored duster longcoat with sleeves, capelet, collar and lapels, articulated 5-finger hands, split-patella knees, Achilles pistons and split cyber-tabi feet.
- **Three-pass renderer.** Scene to offscreen target, hologram head to a 512 px target, then one post pass that applies lens refraction, rain impacts and the scan projection.
- **Optical-glass UI.** Nav, tool pills, weather picker and the framing toggle are refractive glass lenses with chromatic dispersion and rain droplets that gather on their edges.
- **Optical scan.** Press `S` and Ryujin fires twin laser beams into a glass panel showing a rotating hologram head, an `RYUJIN` title and a live azimuth readout.
- **Live conditions.** Four times of day (sunrise, afternoon, sunset, night) and four weather states (rain, snow, autumn, clear).
- **Mouse-follow head and body.** Head and torso track the cursor in every direction.
- **Portrait and Full Figure framing** with smooth camera blending, plus drag-to-orbit.
- **Scroll chapters** with a shared exhibit canvas: exploded story shell, separable witness prism, and a 3D closing doorway.
- **Responsive**, with no horizontal overflow at 390 px wide.
- **Accessible.** Real buttons and dialogs, ARIA labels, reduced-motion support.

## Quick start

### Requirements

| Tool | Version | Needed for |
|---|---|---|
| Node.js | 20 or newer (22 recommended) | dev server and build |
| npm | 10 or newer | dependencies |
| Blender | 5.2 LTS (optional) | regenerating the GLB models |
| Chrome or Chromium (optional) | recent | automated visual verification |

### Run it

```bash
git clone https://github.com/nicolasnorton/metazesta.git
cd metazesta
npm install
npm run dev          # http://localhost:5173
```

### Build for production

```bash
npm run build        # outputs dist/
npm run preview      # serve dist/ locally
```

### Regenerate the 3D models (optional)

The compiled `.glb` files are committed, so you only need Blender if you change `scripts/build_models.py`.

```bash
# macOS example: put Blender on your PATH or call it directly
/Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/build_models.py
```

This rewrites `public/assets/ryujin.glb`, `story-shell.glb`, `witness-prism.glb` and `optical-receiver-alpha.png`. After exporting `ryujin.glb`, bump the cache-busting query in `src/scene/automaton.js` (`./assets/ryujin.glb?v=N`).

## Controls

| Input | Action |
|---|---|
| Mouse move | Head and body follow the cursor (up, down, left, right) |
| `S` | Fire the optical scan |
| `Enter` | Toggle Portrait and Full Figure (when nothing is focused) |
| `←` / `→` | Rotate the figure |
| Drag | Orbit the figure; drag the scan panel to rotate the hologram |
| Click the conditions pill | Pick time of day and weather |
| `Esc` | Close the conditions picker |
| `?framing=full` | URL parameter that loads directly in Full Figure |

## Project structure

```text
metazesta/
├── index.html                 # All page copy and markup
├── vite.config.js             # Vite config (relative base for static hosting)
├── package.json
├── public/assets/             # Static runtime assets
│   ├── ryujin.glb             # Hero character (generated)
│   ├── story-shell.glb        # Exploded shell exhibit (generated)
│   ├── witness-prism.glb      # Witness prism exhibit (generated)
│   ├── optical-receiver-alpha.png
│   └── plate-*.png            # Archive specimen images (AI generated)
├── scripts/
│   ├── build_models.py        # Blender Python: procedural modelling and GLB export
│   └── verify.mjs             # Headless Chrome visual and behaviour verification
├── src/
│   ├── main.js                # DOM wiring, modals, weather picker, shortcuts
│   ├── scene/
│   │   ├── heroRenderer.js    # Three-pass renderer, camera, glass UI, scan choreography
│   │   ├── automaton.js       # GLB loading, head tracking, brim droplets, ground shadow
│   │   ├── materials.js       # PBR materials, procedural textures, PMREM studio env
│   │   ├── weather.js         # Sky, lighting presets, rain, snow, autumn leaves
│   │   ├── scanInk.js         # Canvas-drawn scan HUD typography
│   │   └── exhibitsRenderer.js# Story, witness and doorway chapters
│   ├── skills/                # Vendored GLSL and helpers (see Credits)
│   └── styles/                # main.css, guides.css
├── docs/                      # PRD, architecture, design, pipeline, testing
├── llms.txt / llms-full.txt   # LLM-friendly project summaries
├── AGENTS.md                  # Instructions for AI coding agents
└── .github/                   # CI, Pages deploy, issue and PR templates
```

Approximate source composition (lines):

```mermaid
pie showData title Source lines by language
    "Python (Blender)" : 1738
    "JavaScript" : 3349
    "CSS" : 1304
    "GLSL" : 318
    "HTML" : 455
```

## How it works

Each frame of the cover renders in three passes:

```mermaid
flowchart TD
    subgraph Frame
    P1[Pass 1<br/>3D scene to sceneTarget<br/>figure, weather, sky]
    P2[Pass 2<br/>Hologram head to 512px scanModelTarget<br/>only while scanning]
    P3[Pass 3<br/>Fullscreen post shader<br/>lens + impacts + projection + tone map]
    end
    P1 --> P3
    P2 --> P3
    P3 --> Screen[(Canvas)]
    DOM[DOM glass controls<br/>measured to rects] -.uniforms.-> P3
```

The DOM controls stay real HTML. Their bounding rectangles are measured every layout change and passed to the post shader as uniforms, so the shader draws refractive glass exactly under each button while the buttons remain focusable and clickable.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full breakdown, sequence diagrams and data flow.

## The Ryujin model

Ryujin is built entirely by `scripts/build_models.py` using `bmesh` lofted grids, bevel and solidify modifiers, and chained kinematic placement for fingers.

```mermaid
mindmap
  root((Ryujin))
    Head
      Cowboy hat
        Cattleman crown
        Saddle brim
        Leather band
      Cyber helmet
        Visor slit
        Jaw vents
        Ear hubs
    Torso
      Collar yoke
      Neck pistons
      Sternum shield
      Pec and ab plates
      Gunbelt with cell loops
    Coat
      Longcoat with riding vent
      Sleeves
      Capelet
      Turn-down collar
      Notched lapels
    Limbs
      Articulated hands
      Wrist gimbals
      Split-patella knees
      Achilles pistons
      Cyber-tabi feet
```

Scene graph nodes the runtime relies on: `HeadPivot`, `KasaGroup`, `LeftEyeAnchor`, `RightEyeAnchor`, `PleatedCloak` (coat sway) and `HologramHead`. Materials are matched by name (`Mat_KasaLacquer`, `Mat_Lacquer`, `Mat_Titanium`, `Mat_DarkMetal`, `Mat_PleatedWool`, `Mat_VisorEmissive`, `Mat_OcularDark`, `Mat_CrimsonSeam`). Full detail in [docs/ASSET_PIPELINE.md](docs/ASSET_PIPELINE.md).

## Storyline and brand

Metazesta Frontier Lab builds autonomous frontier walkers for the outer salt flats, pairing wet ceramic plating with storm-waxed dusters and cattleman brims so a machine endures both squall and standoff. **Ryujin** (Unit 057) is the scout: still through a whole squall, patient until the draw.

The full voice guide, copy deck, and plate lore live in [docs/STORYLINE.md](docs/STORYLINE.md).

## Testing and verification

`scripts/verify.mjs` drives headless Chrome over the DevTools Protocol. It checks directional mouse tracking, brand copy, asset loading, console and network errors, mobile overflow, and captures screenshots.

```bash
npm run dev                      # terminal 1
CHROME_PATH="/path/to/chrome" npm run verify        # full suite
CHROME_PATH="/path/to/chrome" npm run verify:fast   # 3 screenshots, about 7 s
```

Screenshots are written to `docs/images/verify/` (git-ignored). Details in [docs/TESTING.md](docs/TESTING.md).

## Deployment

The site is fully static (`base: './'`), so it deploys anywhere. A GitHub Pages workflow is included at `.github/workflows/pages.yml`. To enable it, go to **Settings → Pages → Source → GitHub Actions**.

## Documentation index

| Document | Purpose |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Product requirements, goals, scope, acceptance criteria |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Rendering pipeline, modules, data flow, diagrams |
| [docs/ASSET_PIPELINE.md](docs/ASSET_PIPELINE.md) | Blender generation, node and material contract, regeneration |
| [docs/DESIGN.md](docs/DESIGN.md) | Visual language, typography, materials, motion |
| [docs/STORYLINE.md](docs/STORYLINE.md) | Brand voice, narrative, full copy deck |
| [docs/TESTING.md](docs/TESTING.md) | Verification suite and manual QA checklist |
| [docs/ROADMAP.md](docs/ROADMAP.md) | What is next |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute |
| [AGENTS.md](AGENTS.md) | Guidance for AI coding agents |
| [llms.txt](llms.txt), [llms-full.txt](llms-full.txt) | LLM-readable project summaries |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

## Credits and attribution

- **Technique library:** shaders and helpers in `src/skills/` are vendored from [MengTo/Skills](https://github.com/MengTo/Skills) (`project-scan-ui`, `rain-on-controls`, `refract-rain-glass`, `render-depth-snow`, and related skills). Please review the upstream repository's license before redistributing or reusing those files.
- **Inspiration:** the layout and interaction language began as a study of `threeui.com/exuvia`. Metazesta's brand, character, geometry, copy and story are original.
- **Imagery:** archive plates and the optical receiver sheet are AI-generated. Plate `057` (Ryujin) was generated from a written brief; the remaining plate image filenames (`argent-moult`, `cinder-bloom`) predate the rebrand and are kept to avoid breaking references.
- **Fonts:** Encode Sans Expanded, Geist and Geist Mono via Google Fonts.
- **Libraries:** [Three.js](https://threejs.org) (MIT), [Vite](https://vitejs.dev) (MIT).

## License

[MIT](LICENSE) for the code and original assets in this repository, subject to the attribution notes above.
