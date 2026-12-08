# Product Requirements Document: Metazesta Field Dossier

| | |
|---|---|
| **Status** | v1.0 shipped |
| **Owner** | Nicolas Norton |
| **Last updated** | 2026-12-08 |
| **Type** | Portfolio demo / interactive web experience |

## 1. Summary

Metazesta is a single-page interactive showcase that presents **Ryujin**, a procedurally modelled cyber-western robot, inside an editorial "field dossier" website. It demonstrates advanced real-time web graphics (custom post-processing, refractive UI, live weather) and a complete creative direction (brand, character, copy) in a static, dependency-light package.

## 2. Problem and opportunity

Most 3D portfolio pieces are either a model in a viewer or a flat page with a decorative canvas. Few integrate the 3D scene with the UI itself. Metazesta explores a page where the interface is part of the scene: glass controls refract the render, rain lands on buttons, and the character reacts to the user.

## 3. Goals and non-goals

### Goals

| ID | Goal | Measure |
|---|---|---|
| G1 | Present a convincing, detailed humanoid robot with a clear character silhouette | Reviewed against reference portraits; no toy-like proportions |
| G2 | UI is part of the render (refraction, droplets, scan projection) | Post shader draws glass under every DOM control |
| G3 | Every interaction feels responsive | Head and body follow the cursor in all four directions |
| G4 | Coherent brand and story across every surface | Zero stale legacy strings; one voice across copy, HUD and metadata |
| G5 | Fully static, trivially deployable | `npm run build` produces a host-anywhere `dist/` |
| G6 | Reproducible assets | All 3D geometry regenerates from one Python script |

### Non-goals

- No backend, accounts, CMS or analytics.
- No glTF animation or skeletal rig (the character poses via transforms only).
- No VR/AR mode.
- Not a general-purpose character viewer or editor.

## 4. Users and scenarios

| Persona | Need | Scenario |
|---|---|---|
| **Recruiter / art director** | Judge craft quickly | Lands on the cover, sees the figure, presses `S` for the scan, scrolls the chapters |
| **Graphics developer** | Learn the techniques | Reads `ARCHITECTURE.md`, studies the post shader and glass uniform plumbing |
| **3D artist** | Reuse the procedural approach | Reads `ASSET_PIPELINE.md`, tweaks `build_models.py`, re-exports |
| **AI coding agent** | Modify safely | Reads `AGENTS.md` and `llms.txt` for conventions and the node and material contract |

## 5. User journey

```mermaid
journey
    title First visit
    section Cover
      Land and see Ryujin in the rain: 5: Visitor
      Move the mouse, the head follows: 5: Visitor
      Press S, laser scan fires: 5: Visitor
      Toggle Full figure: 4: Visitor
    section Chapters
      Read the Foundry intro: 4: Visitor
      Open a plate in the lightbox: 4: Visitor
      Separate the witness prism: 5: Visitor
    section Conversion
      Open Commission a unit and download a brief: 3: Visitor
```

## 6. Functional requirements

### 6.1 Cover (hero)

| ID | Requirement | Priority |
|---|---|---|
| F1 | Render Ryujin at Portrait and Full Figure framings with smooth camera blending | Must |
| F2 | Head and torso follow the pointer: up tilts up, down tilts down, left and right turn | Must |
| F3 | Animated `METAZESTA` single-stroke wordmark draws on load and fades in Full Figure | Must |
| F4 | `S` key or hold fires the optical scan: twin beams, glass panel, hologram head, `RYUJIN` title, azimuth readout | Must |
| F5 | Arrow keys and drag rotate the figure; drag on the scan panel rotates the hologram | Should |
| F6 | Time-of-day (4) and weather (4) picker with live lighting, rain, snow or leaves | Must |
| F7 | Rain droplets on glass controls and the hat brim; wet-material response | Should |
| F8 | `?framing=full` deep link | Could |

### 6.2 Chapters

| ID | Requirement | Priority |
|---|---|---|
| F9 | **The Foundry:** intro copy plus a featured unit card | Must |
| F10 | **Under the Coat:** exploded story shell scrubs with scroll | Should |
| F11 | **Archive:** three plates open in an accessible lightbox with prev/next | Must |
| F12 | **Field Witnesses:** two quotes and a "Separate prism" toggle | Should |
| F13 | **Material Notes:** scroll-revealed rows | Should |
| F14 | **Commission a unit:** modal form generates a downloadable `.txt` brief | Could |

### 6.3 Cross-cutting

| ID | Requirement |
|---|---|
| X1 | No horizontal overflow at 390 px viewport width |
| X2 | Respect `prefers-reduced-motion` |
| X3 | Graceful `no-webgl` fallback styling |
| X4 | Keyboard operable; dialogs use native `<dialog>`; controls have ARIA labels |
| X5 | Zero console errors and zero failed network requests on load |

## 7. Character requirements: Ryujin

| Area | Requirement |
|---|---|
| Proportion | About 8.3 heads tall; head sized to shoulders (not toy-like) |
| Hat | Matte weathered felt cattleman cowboy hat with crease, pinched temples, saddle brim, leather band; sits over the brow without blocking the visor or scan beams |
| Head | Faceted cyber-helmet, glowing crimson slit, jaw vent gills, ear hubs |
| Neck and chest | Titanium collar yoke, slanted pistons, faceted ballistic plates |
| Coat | Tailored waxed-canvas longcoat with sleeves, capelet, turn-down collar, notched lapels, rear riding vent; open front so chest armor and hands read |
| Limbs | Articulated five-finger hands with wrist gimbals; split-patella knees; Achilles pistons |
| Feet | Cyber-tabi split-toe feet, toes angled slightly **outward**, flat contact at `Z = -1.62` |

## 8. Non-functional requirements

| Category | Target |
|---|---|
| Performance | Pixel ratio capped at 1.75; offscreen scene target; hologram pass only while scanning; off-screen sections skip rendering |
| Bundle | One JS chunk (~684 kB, ~184 kB gzip) plus assets; no runtime dependencies beyond Three.js |
| Asset weight | `ryujin.glb` about 8 MB; images about 1.3 to 2.1 MB each |
| Compatibility | Evergreen desktop and mobile browsers with WebGL2 |
| Maintainability | All geometry from one script; documented node and material contract |

## 9. Success metrics

```mermaid
xychart-beta
    title "Release acceptance checks (1 = pass)"
    x-axis ["Tracking", "Brand audit", "GLB 200", "No overflow", "No console errors", "No failed requests"]
    y-axis "Pass" 0 --> 1
    bar [1, 1, 1, 1, 1, 1]
```

All six must pass on `npm run verify` before release.

## 10. Scope and milestones

```mermaid
gantt
    title Delivery history
    dateFormat  YYYY-MM-DD
    section Foundation
    Recreation study of reference page :done, a1, 2026-12-07, 1d
    Hero renderer and glass UI         :done, a2, 2026-12-07, 1d
    section Character
    Hard-surface humanoid robot        :done, b1, 2026-12-08, 1d
    Limbs, hands, feet, proportions    :done, b2, 2026-12-08, 1d
    section Rebrand
    Metazesta / Ryujin, cowboy hat, duster :done, c1, 2026-12-08, 1d
    Reference-matched look-dev         :done, c2, 2026-12-08, 1d
    section Release
    Docs and repository                :done, d1, 2026-12-08, 1d
```

## 11. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Large GLB (8 MB) slows first load | Medium | Static caching; future Draco or Meshopt compression (see roadmap) |
| Vendored shader license unclear | Medium | Attribution and upstream license note in README |
| AI-generated imagery provenance | Low | Documented as AI-generated; replaceable assets |
| Browser GPU variance in post shader | Medium | Pixel-ratio cap, `no-webgl` fallback |
| Cached GLB after model changes | Low | Cache-busting query string on the loader URL |

## 12. Open questions

1. Should the three plate images be regenerated to match the cyber-western story (they still carry legacy filenames)?
2. Compress the GLB with Meshopt for faster loads?
3. Add a real skeletal rig and idle animation?

## 13. Acceptance criteria

- [ ] `npm run build` succeeds
- [ ] `npm run verify` passes all checks listed in section 9
- [ ] Cover shows Ryujin with the cowboy hat and longcoat in Portrait and Full Figure
- [ ] No occurrence of legacy brand strings in rendered page text
- [ ] README renders correctly on GitHub with all images
