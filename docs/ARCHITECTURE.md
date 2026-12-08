# Architecture

## 1. System overview

```mermaid
flowchart TB
    subgraph Authoring[Offline authoring]
        PY[scripts/build_models.py<br/>Blender 5.2 + bmesh]
        PY --> G1[ryujin.glb]
        PY --> G2[story-shell.glb]
        PY --> G3[witness-prism.glb]
        PY --> P1[optical-receiver-alpha.png]
    end

    subgraph Runtime[Browser runtime]
        HTML[index.html<br/>copy + markup]
        MAIN[src/main.js<br/>DOM wiring]
        HERO[heroRenderer.js<br/>cover canvas]
        EXH[exhibitsRenderer.js<br/>chapter canvas]
        AUTO[automaton.js]
        MAT[materials.js]
        WX[weather.js]
        INK[scanInk.js]
        GLSL[skills/*.glsl]
    end

    G1 --> AUTO
    G2 --> EXH
    G3 --> EXH
    HTML --> MAIN
    MAIN --> HERO
    MAIN --> EXH
    HERO --> AUTO
    HERO --> WX
    HERO --> INK
    HERO --> GLSL
    AUTO --> MAT
    EXH --> MAT
```

Two WebGL canvases exist: the **cover canvas** (`.portrait-gl`, inside `#cover`) and a **fixed exhibit canvas** (`.exhibit-gl`) that draws the story, witness and doorway chapters with scissor-clipped viewports so only visible sections cost GPU time.

## 2. Cover render pipeline

```mermaid
sequenceDiagram
    participant RAF as requestAnimationFrame
    participant HR as heroRenderer
    participant AU as automaton
    participant WX as weather
    participant GPU
    RAF->>HR: frame(now)
    HR->>HR: damp pointer, azimuth, framing blend
    HR->>HR: scan cycle tick, picker pose
    HR->>WX: update(dt, focusDist, framingBlend)
    HR->>AU: update(yaw, pitch, scanTurn, wind)
    HR->>GPU: Pass 1 render scene to sceneTarget
    alt scan active and reveal gt 0.01
        HR->>GPU: Pass 2 render hologram head to scanModelTarget
    end
    HR->>GPU: Pass 3 fullscreen post shader to canvas
```

### Pass details

| Pass | Target | Contents | Notes |
|---|---|---|---|
| 1 | `sceneTarget` (RGBA8, linear, device-pixel size) | Sky, weather particles, Ryujin, ground shadow | `NoToneMapping`; tone mapping happens once in pass 3 |
| 2 | `scanModelTarget` (512 x 512, transparent) | `HologramHead` with a custom hologram shader | Only while the scan is revealing |
| 3 | Screen | Lens refraction, rain impacts, glass tint, scan projection | ACES tone map, glass tint, rain `glassShower`, `projectStudy` |

### Post shader composition

```mermaid
flowchart LR
    UV[uv] --> GR[glassRay<br/>lens.glsl]
    GR --> Q[refracted uv q]
    Q --> CD[chromatic dispersion<br/>R, G, B taps]
    CD --> REF[blend rim reflection]
    REF --> ACES[ACES tone map]
    ACES --> TINT[smoked or frosted glass tint]
    TINT --> RAIN[glassShower<br/>impacts.glsl]
    RAIN --> PROJ[projectStudy<br/>projection.glsl]
    PROJ --> OUT[gl_FragColor]
```

## 3. DOM-to-shader glass contract

The glass is drawn by the post shader but the controls are real HTML.

1. `measureControls()` reads each control's `getBoundingClientRect()`.
2. Rects convert to bottom-left CSS pixels and pack as `vec4(cx, cy, halfW, halfH)`.
3. Arrays `glassRects[4]` (nav, plate tools, conditions trigger, framing button), `pickerRect` and `pickerTiles[8]` are uploaded as uniforms.
4. A `ResizeObserver`, `document.fonts.ready` and the picker open state trigger re-measurement.

| Uniform | Meaning |
|---|---|
| `glassViewport` | Cover size in CSS px |
| `glassRects[0..3]` | Nav, Plate index, conditions pill, framing button |
| `pickerRect`, `pickerTiles[]` | Conditions popover and its eight tiles |
| `scanShape`, `scanDetail`, `scanShutter` | Scan panel geometry, HUD reveal, motion blur |
| `pressWave`, `pressWaveAge`, `glassContact` | Button-press release wave |
| `clock`, `reducedMotion` | Time and accessibility |

## 4. Module responsibilities

| Module | Responsibility | Key exports |
|---|---|---|
| `src/main.js` | DOM queries, event wiring, plate lightbox, brief download, weather picker, keyboard shortcuts | none (entry) |
| `scene/heroRenderer.js` | Renderer, camera, passes, pointer and scan choreography, post material | `createHeroRenderer` |
| `scene/automaton.js` | GLB load and material mapping, head and body tracking, brim droplets, ground shadow, hologram material | `createAutomaton` |
| `scene/materials.js` | PMREM studio environment, procedural textures, PBR materials, wetness | `createMetazestaMaterials` |
| `scene/weather.js` | Lighting presets, sky, rain, snow, leaves, focus-depth mapping | `createWeatherAndSky`, `LIGHTING_PRESETS`, `WEATHER_PRESETS` |
| `scene/scanInk.js` | Canvas texture for HUD typography and signal ticks | `createScanInk` |
| `scene/exhibitsRenderer.js` | Story shell, witness prism, 3D doorway letters, scroll sync | `createExhibitsRenderer` |
| `skills/*` | Vendored GLSL and cycle logic (lens, impacts, projection, scan timing, snow) | see files |

## 5. Interaction model

```mermaid
stateDiagram-v2
    [*] --> Portrait
    Portrait --> FullFigure: Toggle / Enter
    FullFigure --> Portrait: Toggle / Enter
    state Portrait {
        [*] --> Idle
        Idle --> Scanning: S key
        Scanning --> Idle: cycle ends
        Idle --> Picker: open conditions
        Picker --> Idle: close / Esc
    }
```

### Pointer to pose

| Input | Result (Three.js, figure faces +Z) |
|---|---|
| Pointer up (`pointerY > 0`) | `headPivot.rotation.x < 0`, `figureGroup.rotation.x < 0` (tilts up) |
| Pointer down | positive `rotation.x` (tilts down) |
| Pointer right | positive `rotation.y` (turns right) |
| Pointer left | negative `rotation.y` (turns left) |

Targets: head `x = -pitch * 0.25`, `y = yaw * 0.42 - scanTurn * 0.30`; body `x = -pitch * 0.055`, `y = yaw * 0.14`. Values are damped with `1 - exp(-dt * k)`.

## 6. Camera presets

| State | Desktop z / y | Narrow z / y | Look-at y |
|---|---|---|---|
| Portrait | 1.50 / 0.175 | 1.88 / 0.19 | 0.125 (desktop) |
| Full Figure | 5.20 / -0.61 | 7.35 / -0.64 | -0.63 (desktop) |

Camera position blends with `framingBlend` and gets a slight opposing parallax from the pointer.

## 7. Materials

| Material | Look | Used for |
|---|---|---|
| `hatLacquer` | Matte felt with fibrous texture, damp response under rain | Cowboy crown and brim |
| `wool` | Waxed canvas, 1024 px weave and patina texture | Longcoat, sleeves, capelet, collar, lapels |
| `lacquer` | Satin ballistic black, clearcoat | Armor plates |
| `titanium` | Brushed gunmetal | Yoke, pistons, pins, hinges |
| `darkMetal` | Dark mechanical metal | Chassis, joints |
| `visorEmissive` | UV gradient shader with `uBoost` uniform | Crimson visor slit |
| `ocularDark`, `crimsonSeam`, `waterBead` | Eye wells, accents, droplets | Details |

`setWetness(w)` blends roughness, clearcoat and bump so rain darkens and sheens materials without turning felt into plastic. Environment lighting comes from a PMREM-baked softbox studio scene built in code.

## 8. Weather and lighting

`weather.js` exposes `LIGHTING_PRESETS` (sunrise, afternoon, sunset, night) and `WEATHER_PRESETS` (rain, snow, autumn, clear). `update()` returns a state object (for example `wState.rain`) that drives material wetness, droplet visibility on the hat brim and the visor light.

## 9. Build and deploy

```mermaid
flowchart LR
    SRC[src + index.html] --> VITE[vite build]
    ASSETS[public/assets] --> VITE
    VITE --> DIST[dist/]
    DIST --> PAGES[GitHub Pages]
    DIST --> ANY[Any static host]
```

Vite is configured with `base: './'`, so the output works from a repo sub-path or any CDN without changes.

## 10. Design decisions

| # | Decision | Why |
|---|---|---|
| D1 | Procedural modelling in Python | Reproducible, reviewable diffs, no binary source file to track |
| D2 | Glass drawn in a post shader, controls stay HTML | Keeps accessibility and focus behavior while getting true refraction |
| D3 | Single post pass for lens, rain and projection | One fullscreen draw; tone mapping applied exactly once |
| D4 | Shared exhibit canvas with scissor viewports | One WebGL context for all chapters |
| D5 | Node and material name contract | Lets the runtime re-skin and anchor to the GLB without a manifest |
| D6 | Query-string cache busting on the GLB | Browsers aggressively cache `.glb`; bump `?v=N` after export |
| D7 | Hologram head at a separate scale (`head_scale 0.36`) | Keeps the HUD viewfinder framing independent of the in-world head size |
