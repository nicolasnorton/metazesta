# Storyline, Brand and Copy

## Premise

**Metazesta Frontier Lab** builds autonomous walkers for the outer salt flats, a place of alkali grit, crosswind and sudden squalls. Its engineers pair wet ceramic plating with storm-waxed dusters and cattleman brims, because a machine out there has to endure both weather and standoffs.

**Ryujin (Unit 057)** is the lab's scout. It is patient, silent and precise. Rain beads on its felt brim, one crimson optic cuts through the squall, and it waits until the draw.

> Name note: *Ryujin* (龍神, "dragon god") nods to a storm and sea deity, which fits a machine built for rain.

## Narrative arc

```mermaid
flowchart LR
    A[Cover<br/>A field study in steel and storm] --> B[The Foundry<br/>A drifter begins with a chassis]
    B --> C[Under the Coat<br/>Forged from the optic outward]
    C --> D[Dossier 07<br/>Three field units]
    D --> E[Field Witnesses<br/>He stood still through the squall]
    E --> F[Material Notes<br/>Felt, titanium, longcoat]
    F --> G[Commission a unit]
```

## Voice

| Trait | Do | Avoid |
|---|---|---|
| Spare | Short declarative lines | Marketing superlatives |
| Tactile | Name materials: felt, canvas, titanium, grit | Abstract "innovative" language |
| Weathered | Rain, salt, wind, squall | Neon cyberpunk cliches |
| Understated menace | "I waited for him to draw." | Explicit violence |
| Present tense, third person | "Rain beads off the saddle brim." | Second-person hype |

## Glossary

| Term | Meaning |
|---|---|
| Metazesta Frontier Lab | The fictional foundry and the brand |
| Unit 057 / Ryujin | The hero scout |
| Dossier 07 | The seventh volume of unit records (page "Vol. 07") |
| Duster | The waxed-canvas longcoat |
| Plates | Archive specimen images, numbered 057, 064, 078 |
| Optical scan | The laser and hologram sequence on `S` |

## Copy deck

### Cover

| Slot | Copy |
|---|---|
| Title tag | `Metazesta — Field Dossier, Vol. 07` |
| Statement | A FIELD / STUDY IN / STEEL / AND STORM. |
| Wordmark | METAZESTA |
| Corner controls | Cover, Practice, Archive, Plate index, conditions pill, Full figure / Portrait |
| Scan HUD | OPTICAL SCAN, RYUJIN, Drag to rotate, Azimuth |

### The Foundry

- Label: THE FOUNDRY / METAZESTA FRONTIER LAB
- Heading: A DRIFTER / BEGINS WITH / A CHASSIS.
- Body: Metazesta builds autonomous frontier walkers for the outer salt flats. We pair wet ceramic plating with storm-waxed dusters and cattleman brims so a machine endures both squall and standoff.
- Link: Inspect unit archive
- Featured unit 064, **ARGENT SPUR.** Recovered from the northern relay line after three seasons in salt wind. Brushed ribs lock into a weathered frame still poised mid-stride. CTA: Open dossier.

### Under the Coat

- Folio: Metazesta / Origin
- Heading: UNDER / THE / COAT
- Note: We forged Ryujin from the optic outward. The brim and duster went on in the first squall.

### Archive: Dossier 07

Heading UNIT / PLATES. Subline: Three field frames in lacquer, gunmetal, and waxed cloth.

| Plate | Title | Lightbox description |
|---|---|---|
| 057 | RYUJIN | Scout unit 057 beneath its storm-rolled cattleman brim. A single crimson visor cuts through desert rain while waxed lapels frame black ceramic armor. |
| 064 | ARGENT SPUR | Recovered along the northern relay flats. Brushed titanium ribs lock onto a weathered steel spine, poised mid-stride against crosswind grit. |
| 078 | CINDER VEIL | Thermal-shielded vanguard carapace tested in alkali squalls. Black structural ribs divide translucent scarlet armor across the chest. |

### Field Witnesses

| Quote | Credit |
|---|---|
| "HE STOOD STILL THROUGH THE WHOLE SQUALL." | Kira Sato / Range Archivist |
| "I WAITED FOR HIM TO DRAW." | Dax Vance / Telemetry Lead |

### Material Notes

| Term | Note |
|---|---|
| Felt & Brim | Rain beads off the rolled saddle brim while the pinched cattleman crown channels runoff behind the shoulders. |
| Titanium | Gunmetal wrist gimbals, knuckle pins, and ankle drums keep sub-millimeter alignment across miles of alkali grit. |
| Longcoat | Waxed storm canvas parts cleanly along the flanks on draw, keeping chest plates and articulated fingers unobstructed. |

### Footer and brief

- Footer brand: METAZESTA. CTA: Commission a unit. Links: Archive, Back to top.
- Brief modal: kicker "Metazesta Frontier Lab", title MISSION BRIEF.
- Downloaded file header: `METAZESTA FRONTIER LAB — MISSION BRIEF`; filename `<project>-metazesta-brief.txt`.

## Character sheet: Ryujin

| Field | Detail |
|---|---|
| Role | Scout / sentinel |
| Silhouette | Wide felt brim, long duster, narrow waist, split-toe boots |
| Signature | One horizontal crimson visor slit under the brim |
| Materials | Felt, waxed canvas, satin black ceramic, brushed titanium |
| Tells | Head and torso follow you; the scan fires twin beams into glass |
| Weather | Always rain by default; snow, autumn and clear are alternate states |

## Where copy lives

| Surface | File |
|---|---|
| Page copy and metadata | `index.html` |
| Plate lightbox text, brief template | `src/main.js` (`PLATES`, brief submit handler) |
| Scan HUD title (`RYUJIN`) | `src/scene/scanInk.js` |
| Weather and time labels | `src/scene/weather.js` |
