# Design Language

## Principles

1. **The interface is part of the scene.** Controls refract the render and collect rain.
2. **Quiet editorial typography over a loud 3D subject.** Light weights, wide tracking, lots of air.
3. **Matte against gloss.** Felt and canvas are matte; armor is satin; the visor is the only emissive element.
4. **One accent.** Crimson `#fa4f43` appears only for the visor, scan beams, markers and active states.
5. **Weather is a material, not an effect.** Rain changes roughness and sheen and lands on glass.

## Palette

| Role | Hex | Notes |
|---|---|---|
| Studio fog (light theme) | `#eaeceb` | Page and sky tint, `theme-color` |
| Ink | `#10181e` / `#161d22` | Text on light |
| Glass tint (smoked) | approx `#0e131a` | Lower pills and picker |
| Glass tint (frosted) | approx `#ebf2fa` | Top nav |
| Crimson accent | `#fa4f43` | Visor, scan dot, tick center, diamonds |
| Felt | `#262321` | Cowboy hat |
| Waxed canvas | `#1b1e22` | Longcoat |
| Ballistic armor | `#181c22` | Plates |
| Gunmetal | `#767e88` | Titanium parts |

## Typography

| Use | Face | Weight | Notes |
|---|---|---|---|
| Display, headings, HUD title | Encode Sans Expanded | 200 to 300 | All caps, wide tracking |
| Body, UI | Geist | 300 to 500 | |
| Labels, HUD micro-copy | Geist Mono | 400 | Uppercase labels, numerals |

The cover wordmark `METAZESTA` is not a font. It is a nine-path SVG of single strokes that draw on with staggered `stroke-dashoffset` animation (`--d` index 0 to 8).

## Layout

- Cover: framed by guide lines and diagonals (`.guides`), statement at the left margin, wordmark centered, controls in the four corners.
- Sections use a thin rule with a diamond marker and a mono label on each side.
- Archive and witness chapters invert to dark; Foundry and Material Notes stay light.
- Chamfered corners on cards and notes echo the armor facets.

## Motion

| Element | Motion |
|---|---|
| Wordmark | Stroke draw, 1.35 s, 90 ms stagger per letter |
| Camera | Exponential damping between Portrait and Full Figure |
| Head and body | Damped follow, `1 - exp(-dt * 8)` |
| Scan | Scripted cycle: beam, panel reveal, HUD word-by-word, hold, release |
| Glass press | Radial release wave across the pressed control, 0.85 s |
| Material Notes | Opacity driven by scroll position |
| Reduced motion | Time freezes; static wet-film highlight replaces animated droplets |

## Materials and lighting

- Studio environment is a code-built softbox scene (overhead canopy, left and right strips, rim, front card, side fills) baked through PMREM.
- Armor uses broad flat reflections so facets and bevel seams read; felt and canvas use sheen rather than specular.
- Visor shader: hot core that tapers to deep crimson at the edges, boosted during scans.

## Imagery

Archive plates are cool, overcast, seamless-backdrop editorial photographs (AI generated). New plates should match: soft diffused light, pale cool-gray backdrop, no text or logos.

## Accessibility

- Native `<dialog>` for lightbox and brief form, with labelled close buttons.
- Real `<button>` and `<a>` elements under every glass control.
- `prefers-reduced-motion` supported across the shader, wordmark and weather.
- Mobile layout verified at 390 px with zero horizontal overflow.
