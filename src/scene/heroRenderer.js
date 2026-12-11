import * as THREE from 'three';
import lensGlsl from '../skills/lens.glsl?raw';
import impactsGlsl from '../skills/impacts.glsl?raw';
import projectionGlsl from '../skills/projection.glsl?raw';
import { scanCycle, pickerPose, scanBounds, scanExposure } from '../skills/scan.mjs';
import { createMetazestaMaterials } from './materials.js';
import { createAutomaton } from './automaton.js';
import { createWeatherAndSky } from './weather.js';
import { createScanInk } from './scanInk.js';

// Deduplicate shared declarations present at the top of projection.glsl that lens.glsl already defines
const projectionBody = projectionGlsl.replace(
  /^[\s\S]*?float panelRadius\(vec2 halfSize\)\{\s*return min\(22\.,min\(halfSize\.x,halfSize\.y\)\*\.84\);\s*\}\s*/,
  ''
);

const POST_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const POST_FRAGMENT = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D sceneTex;
  uniform float clock, pressWaveAge;
  uniform vec4 seasonMix, pressWave; // pressWave = (contactU, contactV, controlIdx, active)
  uniform vec2 pressSize;
  uniform float reducedMotion;

  ${lensGlsl}
  ${impactsGlsl}
  ${projectionBody}

  vec3 acesToneMap(vec3 x) {
    const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    vec2 uv = vUv;
    float face, rim;
    vec2 reflection, light;

    float scanOpacity = max(scanShape.w, pickerRect.z > 0.0 ? pickerReveal : 0.0);
    // projectedGlass() supplies (cx, cy, halfW, halfH) expected by glassRay(), whereas scanBox holds full size
    vec4 scanPanel = projectedGlass();
    vec2 q = glassRay(uv, scanPanel, scanOpacity, face, rim, reflection, light);

    // Subtle release wave from shade-glass-button-press on active glass control
    vec2 waveSplit = vec2(0.0);
    float waveRim = 0.0;
    if (pressWave.w > 0.5 && pressWaveAge >= 0.0 && pressWaveAge < 0.85 && reducedMotion < 0.5) {
      int idx = int(pressWave.z + 0.5);
      vec4 targetRect = vec4(0.0);
      if (idx == 1) targetRect = glassRects[0];
      else if (idx == 2) targetRect = glassRects[1];
      else if (idx == 3) targetRect = glassRects[2];
      else if (idx == 4) targetRect = glassRects[3];
      if (targetRect.z > 1.0) {
        vec2 px = uv * glassViewport;
        vec2 local = px - targetRect.xy;
        if (all(lessThanEqual(abs(local), targetRect.zw))) {
          vec2 localUV = (local / targetRect.zw) * 0.5 + 0.5;
          vec2 buttonSize = targetRect.zw * 2.0;
          vec2 delta = (localUV - pressWave.xy) * buttonSize;
          float reach = length(max(pressWave.xy, 1.0 - pressWave.xy) * buttonSize);
          float t = clamp(pressWaveAge / 0.82, 0.0, 1.0);
          float bandWidth = 14.0;
          float travel = (1.0 - pow(1.0 - t, 1.7)) * (reach + bandWidth);
          float d = (length(delta) - travel) / bandWidth;
          float fade = 1.0 - smoothstep(0.68, 1.0, t);
          float crest = exp(-d * d) * fade;
          float wake = exp(-pow((d + 1.1) / 1.6, 2.0)) * (1.0 - t);
          vec2 dir = delta / max(length(delta), 0.001);
          q = clamp(q + dir * (crest * 8.0 - wake * 3.5) / glassViewport, 0.0, 1.0);
          waveSplit = dir * crest * 3.2 / glassViewport;
          waveRim = crest * 0.22;
        }
      }
    }

    // Chromatic dispersion inside beveled glass lip (suppressed on flat interior face)
    vec2 d = (q - uv) * 0.045 + waveSplit;
    vec3 rgb = vec3(
      texture2D(sceneTex, clamp(q + d, 0.0, 1.0)).r,
      texture2D(sceneTex, q).g,
      texture2D(sceneTex, clamp(q - d, 0.0, 1.0)).b
    );

    vec3 reflectedRgb = texture2D(sceneTex, reflection).rgb;
    rgb = mix(rgb, reflectedRgb, rim);

    // Apply display tone mapping + linear-to-sRGB display encoding once before glass tinting & display-space effects
    rgb = acesToneMap(rgb * 1.06);
    rgb = pow(max(rgb, vec3(0.0)), vec3(1.0 / 2.2));

    // Smoked dark glass for lower capsules & picker (face < 0), bright frosted glass for top nav (face > 0)
    if (abs(face) > 0.001) {
      if (face > 0.0) {
        rgb = mix(rgb, vec3(0.92, 0.95, 0.98), 0.20 * face);
      } else {
        rgb = mix(rgb, vec3(0.055, 0.075, 0.095), 0.44 * (-face));
      }
    }

    // Specular rim strips & inner return shadow from lens.glsl
    rgb *= 1.0 - light.y * 0.55;
    rgb += vec3(0.92, 0.97, 1.0) * (light.x * 1.15 + waveRim);

    // Weather droplets, snowdrifts & windblown sand on glass controls
    if (reducedMotion < 0.5) {
      glassShower(uv * glassViewport, rgb);
      glassSnow(uv * glassViewport, rgb);
      glassSand(uv * glassViewport, rgb);
    } else if (seasonMix.x > 0.05) {
      // Static subtle wet film highlight under reduced motion
      float f, r2; vec2 rf, lt;
      glassRay(uv, vec4(0.0), 0.0, f, r2, rf, lt);
      rgb += vec3(0.7, 0.85, 0.95) * lt.x * 0.35 * seasonMix.x;
    }

    // Optical scan laser beams, sweeping edge, shutter blur & hologram HUD (project-scan-ui)
    projectStudy(uv * glassViewport, rgb);

    gl_FragColor = vec4(rgb, 1.0);
  }
`;

export function createHeroRenderer(coverEl, canvas, controls, onStateChange) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  renderer.toneMapping = THREE.NoToneMapping; // Tone mapping happens once in the unified post pass
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  // Telephoto 25-degree lens compresses kasa brim perspective like an editorial 85mm portrait
  const camera = new THREE.PerspectiveCamera(25, 1, 0.1, 40);
  camera.position.set(0, 0.29, 1.54);

  const materials = createMetazestaMaterials(renderer);
  const automaton = createAutomaton(THREE, materials);
  scene.add(automaton.root);

  const weather = createWeatherAndSky(scene);
  const scanInk = createScanInk();

  // Offscreen scene render target (HDR HalfFloat when WebGL2 is available, linear)
  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthBuffer: true,
  });

  // Offscreen hologram render target (512x512 transparent black clear)
  const scanModelTarget = new THREE.WebGLRenderTarget(512, 512, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
  });
  const holoScene = new THREE.Scene();
  holoScene.add(automaton.hologramHead);
  const holoCamera = new THREE.PerspectiveCamera(34, 1, 0.1, 15);
  holoCamera.position.set(0, 0.02, 0.72);

  // Fullscreen post-processing quad
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    sceneTex: { value: sceneTarget.texture },
    clock: { value: 0 },
    seasonMix: { value: weather.seasonMix },
    glassViewport: { value: new THREE.Vector2(1, 1) },
    glassRects: {
      value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()],
    },
    glassContact: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
    pickerRect: { value: new THREE.Vector4(0, 0, 0, 0) },
    pickerTiles: {
      value: Array.from({ length: 8 }, () => new THREE.Vector4()),
    },
    pickerReveal: { value: 0 },
    scanBox: { value: new THREE.Vector4(0, 0, 0, 0) },
    scanEyes: { value: new THREE.Vector4(0, 0, 0, 0) },
    scanShape: { value: new THREE.Vector4(0, 0, 0, 0) },
    scanShutter: { value: new THREE.Vector3(0, 0, 0) },
    scanDetail: { value: 0 },
    scanModel: { value: scanModelTarget.texture },
    scanInk: { value: scanInk.texture },
    pressWave: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
    pressWaveAge: { value: -1 },
    reducedMotion: { value: 0 },
  };

  const postMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: POST_VERTEX,
    fragmentShader: POST_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
  postScene.add(postQuad);

  // --- Interaction & Animation State ---
  const cycle = scanCycle();
  let pickerOpen = false;
  let pickerOpenAt = -1;
  let pickerElapsed = 0;

  let fullFigure = false;
  let framingBlend = 0; // 0 = Portrait, 1 = Full figure

  let azimuth = -5 * (Math.PI / 180); // Slight initial editorial angle (-5 deg)
  let targetAzimuth = azimuth;
  let holoAzimuth = -5 * (Math.PI / 180);
  let targetHoloAzimuth = holoAzimuth;
  let prevHoloAzimuth = holoAzimuth;

  let pointerX = 0;
  let pointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;
  let lastPointerMoveAt = -1e9;
  let idleWeight = 1;
  let cameraOverride = null;

  let scanHeld = false;
  let pressTargetWeight = 0;
  let pressWeight = 0;
  let pressReleaseAt = -1;

  let prevWidth = 0;
  let prevReveal = 0;
  let resetShutter = true;

  let cssWidth = 1280;
  let cssHeight = 800;
  let isVisible = true;
  let disposed = false;

  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scanTargetVec = new THREE.Vector4();
  const eyeProjA = new THREE.Vector3();
  const eyeProjB = new THREE.Vector3();

  // Measure DOM rects into bottom-left CSS pixels
  function toBottomLeftRect(rect, viewRect, target) {
    if (!rect || rect.width < 1 || rect.height < 1) {
      target.set(0, 0, 0, 0);
      return;
    }
    target.set(
      rect.left - viewRect.left + rect.width * 0.5,
      viewRect.bottom - rect.bottom + rect.height * 0.5,
      rect.width * 0.5,
      rect.height * 0.5
    );
  }

  function measureControls() {
    const viewRect = coverEl.getBoundingClientRect();
    cssWidth = Math.max(1, viewRect.width);
    cssHeight = Math.max(1, viewRect.height);
    uniforms.glassViewport.value.set(cssWidth, cssHeight);

    const pills = [controls.nav, controls.plateTools, controls.conditionsTrigger, controls.framingBtn];
    pills.forEach((el, idx) => {
      if (!el) {
        uniforms.glassRects.value[idx].set(0, 0, 0, 0);
        return;
      }
      toBottomLeftRect(el.getBoundingClientRect(), viewRect, uniforms.glassRects.value[idx]);
    });

    if (pickerOpen && controls.popover) {
      toBottomLeftRect(controls.popover.getBoundingClientRect(), viewRect, uniforms.pickerRect.value);
      controls.tiles.forEach((tile, idx) => {
        if (idx < 8) {
          toBottomLeftRect(tile.getBoundingClientRect(), viewRect, uniforms.pickerTiles.value[idx]);
        }
      });
    } else {
      uniforms.pickerRect.value.set(0, 0, 0, 0);
      uniforms.pickerTiles.value.forEach((v) => v.set(0, 0, 0, 0));
    }
  }

  function resize() {
    const rect = coverEl.getBoundingClientRect();
    cssWidth = Math.max(1, rect.width);
    cssHeight = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(1, Math.round(cssWidth * dpr));
    const h = Math.max(1, Math.round(cssHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(cssWidth, cssHeight, false);
      renderer.setPixelRatio(dpr);
      sceneTarget.setSize(w, h);
    }
    camera.aspect = cssWidth / cssHeight;
    camera.updateProjectionMatrix();
    measureControls();
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(coverEl);
  if (document.fonts?.ready) {
    document.fonts.ready.then(measureControls);
  }

  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
      if (isVisible) resetShutter = true;
    },
    { threshold: 0.02 }
  );
  io.observe(coverEl);

  // Project 3D eye anchor to bottom-left CSS pixels
  function projectEye(obj, outVec) {
    obj.getWorldPosition(outVec);
    outVec.project(camera);
    if (outVec.z > 1) return false;
    outVec.x = (outVec.x * 0.5 + 0.5) * cssWidth;
    outVec.y = (outVec.y * 0.5 + 0.5) * cssHeight;
    return outVec.x >= -120 && outVec.x <= cssWidth + 120 && outVec.y >= -120 && outVec.y <= cssHeight + 120;
  }

  // --- Control Wiring ---
  function bindGlassPress(el, controlIndex) {
    if (!el) return;
    let activePtr = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const r = el.getBoundingClientRect();
      const u = THREE.MathUtils.clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
      const v = THREE.MathUtils.clamp(1 - (e.clientY - r.top) / Math.max(1, r.height), 0, 1);
      uniforms.glassContact.value.set(u, v, controlIndex, 1);
      pressTargetWeight = 1;
      activePtr = e.pointerId;
    });
    const release = (e, canceled) => {
      if (activePtr !== null && e.pointerId !== activePtr) return;
      activePtr = null;
      pressTargetWeight = 0;
      if (!canceled) {
        uniforms.pressWave.value.set(
          uniforms.glassContact.value.x,
          uniforms.glassContact.value.y,
          controlIndex,
          1
        );
        pressReleaseAt = performance.now();
      }
    };
    el.addEventListener('pointerup', (e) => release(e, false));
    el.addEventListener('pointercancel', (e) => release(e, true));
    el.addEventListener('lostpointercapture', (e) => release(e, true));
    el.addEventListener('pointerleave', () => {
      pressTargetWeight = 0;
    });
  }

  bindGlassPress(controls.nav, 1);
  bindGlassPress(controls.plateTools, 2);
  bindGlassPress(controls.conditionsTrigger, 3);
  bindGlassPress(controls.framingBtn, 4);
  controls.tiles.forEach((tile, idx) => bindGlassPress(tile, 5 + idx));

  // Drag-to-rotate automaton on cover
  let coverDragPtr = null;
  let lastDragX = 0;
  coverEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a, .conditions-popover, .scan-hit')) return;
    coverDragPtr = e.pointerId;
    lastDragX = e.clientX;
    coverEl.setPointerCapture(coverDragPtr);
  });
  window.addEventListener('pointermove', (e) => {
    const rect = coverEl.getBoundingClientRect();
    pointerX = THREE.MathUtils.clamp(((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, -1, 1);
    pointerY = THREE.MathUtils.clamp(-(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1), -1, 1);
    lastPointerMoveAt = performance.now();
    if (coverDragPtr === e.pointerId) {
      const dx = e.clientX - lastDragX;
      lastDragX = e.clientX;
      targetAzimuth = THREE.MathUtils.clamp(targetAzimuth + dx * 0.007, -1.35, 1.35);
    }
  });
  const endCoverDrag = (e) => {
    if (coverDragPtr === e.pointerId) {
      coverDragPtr = null;
    }
  };
  coverEl.addEventListener('pointerup', endCoverDrag);
  coverEl.addEventListener('pointercancel', endCoverDrag);
  coverEl.addEventListener('lostpointercapture', endCoverDrag);

  // Interactive drag-to-rotate inside Optical Scan HUD
  if (controls.scanHit) {
    let scanDragPtr = null;
    let lastScanX = 0;
    controls.scanHit.addEventListener('pointerenter', () => {
      scanHeld = true;
    });
    controls.scanHit.addEventListener('pointerleave', () => {
      if (scanDragPtr === null) scanHeld = false;
    });
    controls.scanHit.addEventListener('focus', () => {
      scanHeld = true;
    });
    controls.scanHit.addEventListener('blur', () => {
      if (scanDragPtr === null) scanHeld = false;
    });
    controls.scanHit.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      scanDragPtr = e.pointerId;
      lastScanX = e.clientX;
      scanHeld = true;
      controls.scanHit.setPointerCapture(scanDragPtr);
    });
    controls.scanHit.addEventListener('pointermove', (e) => {
      if (scanDragPtr !== e.pointerId) return;
      const dx = e.clientX - lastScanX;
      lastScanX = e.clientX;
      targetHoloAzimuth += dx * 0.014;
    });
    const endScanDrag = (e) => {
      if (scanDragPtr === e.pointerId) {
        scanDragPtr = null;
        scanHeld = controls.scanHit.matches(':hover') || document.activeElement === controls.scanHit;
      }
    };
    controls.scanHit.addEventListener('pointerup', endScanDrag);
    controls.scanHit.addEventListener('pointercancel', endScanDrag);
    controls.scanHit.addEventListener('lostpointercapture', endScanDrag);
  }

  // --- Main Render Loop ---
  let lastNow = performance.now();
  let animId = 0;
  let clockTime = 0;

  resize();

  function frame(now) {
    if (disposed) return;
    window.__metazestaDebug = {
    isLoaded: () => automaton.isLoaded(),
    getRotations: () => ({
      headX: automaton.headPivot.rotation.x,
      headY: automaton.headPivot.rotation.y,
      headZ: automaton.headPivot.rotation.z,
      bodyX: automaton.figureGroup.rotation.x,
      bodyY: automaton.figureGroup.rotation.y,
    }),
    getIdleState: () => ({
      idleWeight,
      ...automaton.getIdleState(),
    }),
    forceIdle: (sec = 5) => {
      lastPointerMoveAt = performance.now() - sec * 1000;
    },
    triggerDraw: (idx) => automaton.triggerDraw(idx),
    getDrawState: () => automaton.getDrawState(),
    triggerDraw: (idx) => automaton.triggerDraw(idx),
    getDrawState: () => automaton.getDrawState(),
    setCameraOverride: (pos, target) => {
      cameraOverride = { pos, target };
    },
    clearCameraOverride: () => {
      cameraOverride = null;
    },
    setWeather: (key) => {
      weather.setWeather(key);
    },
    setTimeOfDay: (key) => {
      weather.setTimeOfDay(key);
    },
  };

  animId = requestAnimationFrame(frame);
    if (!isVisible || document.hidden) {
      lastNow = now;
      return;
    }

    const rawDt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    const reduced = reducedQuery.matches;
    const dt = reduced ? 0 : rawDt;
    clockTime += dt;

    uniforms.clock.value = clockTime;
    uniforms.reducedMotion.value = reduced ? 1 : 0;

    // Smooth press weight & wave clock
    pressWeight += (pressTargetWeight - pressWeight) * (1 - Math.exp(-rawDt * 22));
    uniforms.glassContact.value.w = pressWeight;
    if (pressReleaseAt > 0) {
      const age = (now - pressReleaseAt) / 1000;
      uniforms.pressWaveAge.value = age;
      if (age >= 0.85) {
        pressReleaseAt = -1;
        uniforms.pressWaveAge.value = -1;
        uniforms.pressWave.value.w = 0;
      }
    }

    // Smooth camera framing between Portrait (0) and Full Figure (1) at ~8.3-head scale
    const targetBlend = fullFigure ? 1 : 0;
    framingBlend += (targetBlend - framingBlend) * (reduced ? 1 : 1 - Math.exp(-rawDt * 5.2));
    const isNarrow = cssWidth < 680;
    const portraitZ = isNarrow ? 1.88 : 1.50;
    const portraitY = isNarrow ? 0.19 : 0.175;
    const fullZ = isNarrow ? 7.35 : 5.20;
    const fullY = isNarrow ? -0.64 : -0.61;

    camera.position.set(
      -smoothPointerX * 0.035 * (1 - framingBlend * 0.2),
      THREE.MathUtils.lerp(portraitY, fullY, framingBlend) - smoothPointerY * 0.015,
      THREE.MathUtils.lerp(portraitZ, fullZ, framingBlend)
    );
    camera.lookAt(
      0,
      THREE.MathUtils.lerp(isNarrow ? 0.14 : 0.135, isNarrow ? -0.66 : -0.63, framingBlend),
      0
    );
    if (cameraOverride) {
      camera.position.set(...cameraOverride.pos);
      camera.lookAt(...cameraOverride.target);
    }

    // Smooth pointer, autonomous idle onset & azimuth damping
    const idleSec = Math.max(0, (now - lastPointerMoveAt) / 1000);
    const targetIdle = reduced ? 0 : THREE.MathUtils.smoothstep(idleSec, 1.8, 3.6);
    const idleRate = targetIdle > idleWeight ? 2.6 : 14.0;
    idleWeight += (targetIdle - idleWeight) * (1 - Math.exp(-rawDt * idleRate));
    if (idleSec > 1.8 && coverDragPtr === null) {
      const relax = 1 - Math.exp(-rawDt * 1.6);
      pointerX *= (1 - relax);
      pointerY *= (1 - relax);
    }

    const damp = 1 - Math.exp(-rawDt * 6);
    smoothPointerX += (pointerX - smoothPointerX) * damp;
    smoothPointerY += (pointerY - smoothPointerY) * damp;
    azimuth += (targetAzimuth - azimuth) * damp;
    holoAzimuth += (targetHoloAzimuth - holoAzimuth) * damp;

    // Picker vs Optical Scan choreography (active in BOTH Portrait & Full Figure modes)
    const isDrawing = automaton.getDrawState().active;
    let pose = null;
    let currentPickerPose = null;
    if (pickerOpen) {
      pickerElapsed = (now - pickerOpenAt) / 1000;
      currentPickerPose = pickerPose(pickerElapsed, reduced);
      uniforms.pickerReveal.value = currentPickerPose.reveal;
      pose = cycle.tick(rawDt, true, reduced, false); // blocked while picker open
    } else {
      uniforms.pickerReveal.value = 0;
      const blocked = Math.abs(framingBlend - targetBlend) > 0.12 || isDrawing;
      pose = cycle.tick(rawDt, blocked, reduced, scanHeld);
    }

    const activePose = currentPickerPose || pose;
    const scanTurn = activePose ? activePose.turn : 0;
    const beamAmount = activePose ? activePose.beam : 0;

    // Update weather & automaton (map focusDist into snow.mjs 5.0..9.5 depth range)
    const rawFocus = camera.position.distanceTo(new THREE.Vector3(0, 0.18, 0));
    const focusDist = THREE.MathUtils.clamp(rawFocus * (fullFigure ? 1.25 : 4.2), 5.0, 9.5);
    const wState = weather.update(rawDt, canvas.width, canvas.height, focusDist, reduced, framingBlend);
    materials.setWeatherSurface(wState.rain, wState.snow, wState.sandstorm);
    materials.setLightingMood(wState.envScale);
    automaton.setGroundLight(wState.keyDir, wState.rain);
    automaton.setVisorBoost(beamAmount);
    automaton.root.rotation.y = azimuth;
    const canContinueDraw =
      fullFigure &&
      framingBlend > 0.85 &&
      !pickerOpen &&
      !scanHeld &&
      !reduced;
    const canAutoDraw = canContinueDraw && !(activePose && activePose.beam > 0.05);
    automaton.update(
      rawDt,
      clockTime,
      wState.rain,
      wState.snow,
      wState.sandstorm,
      wState.wind,
      smoothPointerX,
      smoothPointerY,
      scanTurn,
      idleWeight,
      idleSec,
      canAutoDraw,
      canContinueDraw
    );

    // Update matrices and project eye emitters to bottom-left CSS pixels
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);

    const leftOk = projectEye(automaton.leftEye, eyeProjA);
    const rightOk = projectEye(automaton.rightEye, eyeProjB);
    if (leftOk && rightOk) {
      uniforms.scanEyes.value.set(eyeProjA.x, eyeProjA.y, eyeProjB.x, eyeProjB.y);
    } else {
      uniforms.scanEyes.value.set(-999, -999, -999, -999);
    }

    // Update scan uniforms & offscreen hologram target
    if (currentPickerPose) {
      uniforms.scanShape.value.set(
        currentPickerPose.beam,
        currentPickerPose.width,
        currentPickerPose.reveal,
        0
      );
      uniforms.scanDetail.value = 0;
      resetShutter = true;
      onStateChange?.({ scanActive: false, pickerOpen: true, fullFigure });
    } else if (pose && leftOk && rightOk) {
      // Compute scanBox anchored above bottom-right framing button
      const framingRect = uniforms.glassRects.value[3];
      const buttonOrigin = new THREE.Vector4(
        framingRect.x - framingRect.z,
        framingRect.y - framingRect.w,
        framingRect.z * 2,
        framingRect.w * 2
      );
      scanBounds(new THREE.Vector2(cssWidth, cssHeight), buttonOrigin, scanTargetVec);
      uniforms.scanBox.value.copy(scanTargetVec);

      // Compute directional shutter blur from consecutive normalized deltas
      if (resetShutter || rawDt <= 0) {
        uniforms.scanShutter.value.set(0, 0, 0);
        resetShutter = false;
      } else {
        const [sx, sy, dur] = scanExposure(
          rawDt,
          pose.width - prevWidth,
          pose.reveal - prevReveal
        );
        uniforms.scanShutter.value.set(sx, sy, dur);
      }
      prevWidth = pose.width;
      prevReveal = pose.reveal;

      uniforms.scanShape.value.set(pose.beam, pose.width, pose.reveal, pose.alpha);
      uniforms.scanDetail.value = pose.detail;

      // Rotate hologram head (combine automatic scan sweep angle + user drag azimuth)
      const totalHoloY = holoAzimuth + pose.angle * 0.65;
      const velY = totalHoloY - prevHoloAzimuth;
      prevHoloAzimuth = totalHoloY;
      automaton.hologramHead.rotation.y = totalHoloY;
      automaton.hologramMat.uniforms.uVel.value.set(
        THREE.MathUtils.clamp(-velY * 2.4, -0.45, 0.45),
        0
      );
      automaton.hologramMat.uniforms.uTime.value = clockTime;

      // Update scanInk canvas overlay
      const deg = THREE.MathUtils.radToDeg(totalHoloY);
      scanInk.update(pose.detail, deg);

      // Sync accessible hit area over the projected scan panel
      if (controls.scanHit) {
        const visible = pose.reveal > 0.35 && pose.alpha > 0.35;
        controls.scanHit.style.display = visible ? 'block' : 'none';
        if (visible) {
          controls.scanHit.style.width = `${scanTargetVec.z}px`;
          controls.scanHit.style.height = `${scanTargetVec.w}px`;
          controls.scanHit.style.left = `${scanTargetVec.x - scanTargetVec.z * 0.5}px`;
          controls.scanHit.style.bottom = `${scanTargetVec.y - scanTargetVec.w * 0.5}px`;
        }
      }

      onStateChange?.({
        scanActive: pose.alpha > 0.12 && pose.reveal > 0.08,
        pickerOpen: false,
        fullFigure,
      });
    } else {
      uniforms.scanShape.value.set(0, 0, 0, 0);
      uniforms.scanDetail.value = 0;
      uniforms.scanShutter.value.set(0, 0, 0);
      resetShutter = true;
      if (controls.scanHit) controls.scanHit.style.display = 'none';
      onStateChange?.({ scanActive: false, pickerOpen: false, fullFigure });
    }

    // --- Pass 1: Render 3D scene to offscreen texture ---
    renderer.setRenderTarget(sceneTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    // --- Pass 2: Render Hologram Head to scanModelTarget when scan active ---
    if (pose && !currentPickerPose && pose.reveal > 0.01) {
      renderer.setRenderTarget(scanModelTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.render(holoScene, holoCamera);
    }

    // --- Pass 3: Render unified lens + impacts + projection shader to screen ---
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
  }

  window.__metazestaDebug = {
    isLoaded: () => automaton.isLoaded(),
    getRotations: () => ({
      headX: automaton.headPivot.rotation.x,
      headY: automaton.headPivot.rotation.y,
      headZ: automaton.headPivot.rotation.z,
      bodyX: automaton.figureGroup.rotation.x,
      bodyY: automaton.figureGroup.rotation.y,
    }),
    getIdleState: () => ({
      idleWeight,
      ...automaton.getIdleState(),
    }),
    forceIdle: (sec = 5) => {
      lastPointerMoveAt = performance.now() - sec * 1000;
    },
    triggerDraw: (idx) => automaton.triggerDraw(idx),
    getDrawState: () => automaton.getDrawState(),
    triggerDraw: (idx) => automaton.triggerDraw(idx),
    getDrawState: () => automaton.getDrawState(),
    setCameraOverride: (pos, target) => {
      cameraOverride = { pos, target };
    },
    clearCameraOverride: () => {
      cameraOverride = null;
    },
    setWeather: (key) => {
      weather.setWeather(key);
    },
    setTimeOfDay: (key) => {
      weather.setTimeOfDay(key);
    },
  };

  animId = requestAnimationFrame(frame);

  return {
    setTimeOfDay(key) {
      weather.setTimeOfDay(key);
    },
    setWeather(key) {
      weather.setWeather(key);
    },
    setPickerOpen(open) {
      pickerOpen = Boolean(open);
      if (pickerOpen) {
        pickerOpenAt = performance.now();
      }
      measureControls();
    },
    toggleFraming() {
      fullFigure = !fullFigure;
      resetShutter = true;
      return fullFigure;
    },
    setFullFigure(val) {
      fullFigure = Boolean(val);
      resetShutter = true;
    },
    requestScan() {
      if (!pickerOpen) {
        cycle.request();
      }
    },
    nudgeAzimuth(deltaRad) {
      targetAzimuth = THREE.MathUtils.clamp(targetAzimuth + deltaRad, -1.35, 1.35);
    },
    remeasure: measureControls,
    dispose() {
      disposed = true;
      cancelAnimationFrame(animId);
      ro.disconnect();
      io.disconnect();
      sceneTarget.dispose();
      scanModelTarget.dispose();
      postQuad.geometry.dispose();
      postMat.dispose();
      scanInk.dispose();
      weather.dispose();
      automaton.dispose();
      materials.dispose();
      renderer.dispose();
    },
  };
}
