# Testing and Verification

## Automated: `scripts/verify.mjs`

A dependency-free Node script that launches headless Chrome with remote debugging and speaks the Chrome DevTools Protocol over Node's built-in `WebSocket`. No Playwright or Puppeteer install is needed.

```bash
npm run dev    # in one terminal (http://localhost:5173)

# macOS example
export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
npm run verify:fast   # 3 screenshots, about 7 seconds
npm run verify        # full suite, about 40 to 60 seconds
```

| Env var | Default | Meaning |
|---|---|---|
| `CHROME_PATH` | macOS Google Chrome | Path to a Chrome or Chromium binary |
| `BASE_URL` | `http://127.0.0.1:5173` | Where the dev or preview server is running |

Node 22 or newer is required (native `WebSocket`).

### What the full suite does

```mermaid
flowchart TD
    A[Launch headless Chrome, 1280x860] --> B[Open page, wait for window.__metazestaDebug]
    B --> C[Screenshot: portrait]
    C --> D[Move cursor: right, left, top, bottom]
    D --> E{Directional assertions}
    E -->|fail| X[Throw with rotation dump]
    E -->|pass| F[Full Figure + 3/4 orbit drag]
    F --> G[Close-ups: hands, feet via camera override]
    G --> H[Press S: laser, then settled HUD]
    H --> I[Brand audit + archive screenshot]
    I --> J[Mobile 390x844: portrait + full figure + overflow]
    J --> K[Report GLB status, console errors, failed requests]
```

### Assertions

| Check | Pass condition |
|---|---|
| `topTiltsUp` | pointer top: `headX < -0.10` and `bodyX < -0.02` |
| `bottomTiltsDown` | pointer bottom: `headX > 0.10` and `bodyX > 0.02` |
| `rightTurnsRight` | pointer right: `headY > 0.02` and `bodyY > 0.05` |
| `leftTurnsLeft` | pointer left: `headY < -0.15` and `bodyY < -0.05` |
| `BRAND_AUDIT` | title contains `Metazesta`, body contains `RYUJIN`, no `exuvia` or `ash veil` (case-insensitive) |
| `ryujin.glb HTTP status` | `200` |
| Mobile overflow | `scrollWidth === innerWidth` at 390 px |
| Console errors | `[]` |
| Failed requests | `[]` |

Screenshots land in `docs/images/verify/` (git-ignored). To refresh the README gallery, copy the shots you want into `docs/images/` under their friendly names.

### Debug hooks

`window.__metazestaDebug` is exposed by `heroRenderer.js` for tests:

| Member | Purpose |
|---|---|
| `getRotations()` | `{ headX, headY, bodyX, bodyY }` |
| `setCameraOverride(pos, target)` | Force the camera, for close-ups |
| `clearCameraOverride()` | Return to normal framing |

### Known quirks

- Right-turn head yaw is intentionally small at a fixed damped sample time; the threshold reflects that.
- If the verify page renders blank, wait for the GLB: the script polls for the debug hook before the first screenshot.
- A stale headless Chrome from a prior run can hold the debugging port: `pkill -f remote-debugging-port=9333`.

## Manual QA checklist

**Cover**
- [ ] Wordmark draws in; statement readable at 1280 and 390 px
- [ ] Head follows the cursor up, down, left, right
- [ ] `S` fires scan; panel shows `RYUJIN`, azimuth updates while dragging
- [ ] Portrait and Full Figure toggle; feet planted, toes slightly outward
- [ ] Each of 4 times of day and 4 weather states renders without artifacts
- [ ] Hat brim never covers the visor slit or scan beam origin

**Chapters**
- [ ] Story shell scrubs with scroll in both directions
- [ ] Plate lightbox opens, prev/next cycle, `Esc` and backdrop close it
- [ ] Prism toggle separates and reassembles
- [ ] Brief form downloads `<name>-metazesta-brief.txt`

**Quality**
- [ ] No console errors, no failed requests
- [ ] No horizontal scroll at 390 px
- [ ] `prefers-reduced-motion` freezes animation

## CI

`.github/workflows/ci.yml` runs `npm ci`, `npm run build`, and a grep that fails the build if legacy brand strings appear in `index.html`, `src/` or `package.json`. The visual suite is not run in CI because it needs a GPU-capable browser; run it locally before releases.
