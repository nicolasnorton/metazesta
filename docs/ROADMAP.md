# Roadmap

```mermaid
timeline
    title Metazesta roadmap
    v1.0 : Procedural Ryujin
         : Three-pass renderer and glass UI
         : Full copy and docs
    v1.1 : Meshopt or Draco GLB compression
         : Plate images regenerated for the cyber-western story
         : Rename legacy KasaGroup node
    v1.2 : Skeletal rig and idle animation
         : Contact-correct feet
         : Sound design
    v2.0 : Multiple units (064, 078) as playable heroes
         : Unit selector
         : CMS-driven dossier
```

## Next up

| Item | Why | Size |
|---|---|---|
| Compress `ryujin.glb` (Meshopt) | 8 MB is the largest first-load cost | S |
| Regenerate plates 064 and 078 for the new story and rename files | Filenames still carry legacy words | S |
| Rename `KasaGroup` to `HatGroup` in script and runtime | Remove legacy naming | XS |
| Lighter mobile preset (lower pixel ratio, fewer particles) | Battery and thermals | M |
| Playwright-based CI visual regression | Catch model regressions automatically | M |
| Skeleton, skinning, idle breathing | Life and a path to more poses | L |
| Ambient audio (rain, wind, servo on scan) | Atmosphere | M |
| Additional playable units | Use the archive as a selector | L |

## Won't do (for now)

- Backend or accounts
- Game logic
- VR/AR
