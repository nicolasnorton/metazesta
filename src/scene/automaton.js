import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Clean horizontal topology scanline + Fresnel + velocity-encoded shader
 * for the offscreen scanModel render target.
 */
function createHologramMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uVel: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: true,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec2 uVel;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPos);
        float fresnel = pow(1.0 - max(0.0, abs(dot(N, V))), 2.1);
        float scanlines = smoothstep(0.62, 0.96, sin(vLocalPos.y * 195.0));
        float intensity = clamp(fresnel * 0.88 + scanlines * 0.56, 0.0, 1.0);
        vec2 encVel = vec2(128.0 / 255.0) + clamp(uVel, vec2(-0.48), vec2(0.48));
        gl_FragColor = vec4(intensity, encVel.x, encVel.y, 1.0);
      }
    `,
  });
}

export function createAutomaton(THREE_NS, materials) {
  const root = new THREE.Group();
  const figureGroup = new THREE.Group();
  root.add(figureGroup);

  // Fallback anchors matching compact neck & un-occluded visor before async GLB load completes
  let headPivot = new THREE.Group();
  headPivot.position.set(0, 0.108, 0);
  figureGroup.add(headPivot);

  let leftEye = new THREE.Object3D();
  leftEye.position.set(-0.0290, 0.0222, 0.1112);
  headPivot.add(leftEye);

  let rightEye = new THREE.Object3D();
  rightEye.position.set(0.0290, 0.0222, 0.1112);
  headPivot.add(rightEye);

  const visorLight = new THREE.PointLight(0xff2b1e, 0.014, 0.055, 2);
  visorLight.position.set(0, 0.021, 0.118);
  headPivot.add(visorLight);

  // Hologram scene group & shader (1.0x natural scale inside 512x512 target with generous black margin)
  const hologramMat = createHologramMaterial();
  const hologramHead = new THREE.Group();
  hologramHead.scale.setScalar(1.0);
  hologramHead.position.set(0, -0.015, 0);

  // 34 crystalline water beads hugging the cowboy hat brim underside
  const hatDrips = new THREE.Group();
  const dripGeo = new THREE.SphereGeometry(0.0018, 8, 8);
  const dripData = [];
  for (let i = 0; i < 34; i++) {
    const t = ((i * 0.273) % 1);
    const angle = THREE.MathUtils.lerp(0.14, Math.PI - 0.14, t);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const x = cosA * 0.194;
    const z = sinA * 0.228;
    // Matches cowboy_brim_point + Solidify (-0.0072) so side brim curls align with zero floating gap
    const baseY = 0.049 * cosA * cosA - 0.004 * Math.pow(Math.max(0, sinA), 1.6) - 0.0038;
    const bead = new THREE.Mesh(dripGeo, materials.waterBead);
    const scale = 0.60 + ((i * 41) % 13) / 18;
    bead.scale.set(scale, scale * 1.25, scale);
    bead.position.set(x, baseY, z);
    hatDrips.add(bead);
    dripData.push({
      mesh: bead,
      baseY,
      phase: (i * 0.618034) % 1,
      speed: 0.36 + ((i * 23) % 9) * 0.065,
      scale,
    });
  }

  // 32 delicate 3D snow clumps resting & shedding off the cowboy hat brim
  const hatSnowFlurries = new THREE.Group();
  const snowFlakeGeo = new THREE.IcosahedronGeometry(0.0022, 0);
  const snowFlurryData = [];
  for (let i = 0; i < 32; i++) {
    const t = ((i * 0.317 + 0.07) % 1);
    const angle = THREE.MathUtils.lerp(0.16, Math.PI - 0.16, t);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const baseX = cosA * 0.192;
    const baseZ = sinA * 0.224;
    const baseY = 0.049 * cosA * cosA - 0.004 * Math.pow(Math.max(0, sinA), 1.6) + 0.0042;
    const puff = new THREE.Mesh(snowFlakeGeo, materials.snowFlakeMat);
    const scale = 0.65 + ((i * 31) % 11) / 16;
    puff.scale.setScalar(scale);
    puff.position.set(baseX, baseY, baseZ);
    hatSnowFlurries.add(puff);
    snowFlurryData.push({
      mesh: puff,
      baseX,
      baseY,
      baseZ,
      phase: (i * 0.537) % 1,
      speed: 0.22 + ((i * 17) % 9) * 0.042,
      scale,
    });
  }

  // 36 wind-sheared desert sand grains streaming off the downwind side of hat brim & crown
  const brimSandPlumes = new THREE.Group();
  const sandPlumeGeo = new THREE.BoxGeometry(0.0065, 0.0010, 0.0010);
  const sandPlumeData = [];
  for (let i = 0; i < 36; i++) {
    const isCrown = i % 3 === 0;
    const t = ((i * 0.413) % 1);
    const angle = THREE.MathUtils.lerp(0.18, Math.PI - 0.18, t);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const baseX = isCrown ? cosA * 0.098 : cosA * 0.195;
    const baseZ = isCrown ? sinA * 0.114 : sinA * 0.226;
    const baseY = isCrown ? 0.04 + t * 0.065 : 0.049 * cosA * cosA - 0.004 * Math.pow(Math.max(0, sinA), 1.6) + 0.002;
    const grain = new THREE.Mesh(sandPlumeGeo, materials.sandGrainMat);
    const scale = 0.60 + ((i * 29) % 13) / 18;
    grain.scale.set(scale * 1.4, scale, scale);
    grain.position.set(baseX, baseY, baseZ);
    grain.rotation.z = 0.22;
    brimSandPlumes.add(grain);
    sandPlumeData.push({
      mesh: grain,
      baseX,
      baseY,
      baseZ,
      phase: (i * 0.618) % 1,
      speed: 0.95 + ((i * 19) % 7) * 0.18,
      scale,
    });
  }

  // 28 windblown sand grit grains streaming across shoulders, coat flanks, and lower boot hem
  const bodySandDrift = new THREE.Group();
  const bodySandData = [];
  for (let i = 0; i < 28; i++) {
    const zone = i % 3; // 0 = shoulders/lapels, 1 = torso/coat flanks, 2 = lower coat hem/boots
    const baseY = zone === 0 ? -0.08 - (i % 7) * 0.032 : zone === 1 ? -0.45 - (i % 9) * 0.055 : -1.25 - (i % 8) * 0.045;
    const baseX = 0.24 - (i % 5) * 0.07;
    const baseZ = 0.14 + ((i * 7) % 11 - 5) * 0.025;
    const grit = new THREE.Mesh(sandPlumeGeo, materials.sandGrainMat);
    const scale = 0.75 + ((i * 23) % 11) / 14;
    grit.scale.set(scale * 1.8, scale, scale);
    grit.position.set(baseX, baseY, baseZ);
    grit.rotation.z = 0.24;
    bodySandDrift.add(grit);
    bodySandData.push({
      mesh: grit,
      baseX,
      baseY,
      baseZ,
      phase: (i * 0.371) % 1,
      speed: 1.05 + ((i * 13) % 7) * 0.20,
      scale,
    });
  }
  figureGroup.add(bodySandDrift);

  // Directional grounded contact shadow + wet floor reflection beneath contrapposto boots (y = -1.618)
  const shadowUniforms = {
    uShadowDir: { value: new THREE.Vector2(0.58, -0.81) },
    uWetness: { value: 1.0 },
  };
  const shadowMat = new THREE.ShaderMaterial({
    uniforms: shadowUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec2 uShadowDir;
      uniform float uWetness;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        vec2 worldXZ = p * 1.15;
        // Crisp ambient cloak pool & tight heel/forefoot contact AO calibrated for linear->sRGB output
        float broad = exp(-dot(p * vec2(1.4, 2.1), p * vec2(1.4, 2.1)) * 2.8) * 0.42;
        float heelL = exp(-dot((worldXZ - vec2(-0.14, 0.06)) * vec2(13.0, 11.0), (worldXZ - vec2(-0.14, 0.06)) * vec2(13.0, 11.0))) * 0.88;
        float toeL  = exp(-dot((worldXZ - vec2(-0.15, 0.19)) * vec2(13.0, 9.5),  (worldXZ - vec2(-0.15, 0.19)) * vec2(13.0, 9.5)))  * 0.90;
        float heelR = exp(-dot((worldXZ - vec2(0.13, -0.02)) * vec2(13.0, 11.0), (worldXZ - vec2(0.13, -0.02)) * vec2(13.0, 11.0))) * 0.86;
        float toeR  = exp(-dot((worldXZ - vec2(0.14, 0.10))  * vec2(13.0, 9.5),  (worldXZ - vec2(0.14, 0.10))  * vec2(13.0, 9.5)))  * 0.88;

        // Soft directional cast shadow away from active sun/moon azimuth
        vec2 sDir = normalize(uShadowDir);
        vec2 sPerp = vec2(-sDir.y, sDir.x);
        vec2 castOffset = worldXZ - sDir * 0.36;
        float castShadow = exp(-(dot(castOffset, sDir) * dot(castOffset, sDir) * 3.6 + dot(castOffset, sPerp) * dot(castOffset, sPerp) * 13.0)) * 0.54;

        // Subtle dark forward wet mirror reflection when raining
        float mirrorRefl = exp(-dot((worldXZ - vec2(0.0, 0.36)) * vec2(3.6, 2.1), (worldXZ - vec2(0.0, 0.36)) * vec2(3.6, 2.1))) * 0.42 * uWetness;

        float alpha = clamp(broad + heelL + toeL + heelR + toeR + castShadow + mirrorRefl, 0.0, 0.94) * smoothstep(1.0, 0.58, length(p));
        gl_FragColor = vec4(0.012, 0.015, 0.022, alpha);
      }
    `,
  });
  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI * 0.5),
    shadowMat
  );
  groundShadow.position.y = -1.618;
  groundShadow.renderOrder = -1;
  figureGroup.add(groundShadow);

  const matMap = {
    Mat_KasaLacquer: materials.hatLacquer,
    Mat_Lacquer: materials.lacquer,
    Mat_Titanium: materials.titanium,
    Mat_DarkMetal: materials.darkMetal,
    Mat_PleatedWool: materials.wool,
    Mat_VisorEmissive: materials.visorEmissive,
    Mat_OcularDark: materials.ocularDark,
    Mat_CavityDark: materials.cavityDark,
    Mat_CrimsonSeam: materials.crimsonSeam,
  };

  let cloakMesh = null;
  const clothUniforms = {
    uClothTime: { value: 0 },
    uClothWind: { value: 0.4 },
    uClothSand: { value: 0 },
  };
  let cloakMat = null;
  let loaded = false;
  const idleState = { yaw: 0, pitch: 0, roll: 0, activeIdle: 0 };

  // Articulated arm & blaster spindraw rigs (populated on GLB load)
  const armRigs = { L: null, R: null };
  const DRAW_BEHAVIOR_NAMES = [
    'right-quick-draw',
    'left-double-tap',
    'dual-sync-salvo',
    'dual-alternating-fan',
  ];
  const drawState = {
    active: false,
    behaviorIdx: -1,
    behaviorName: null,
    elapsed: 0,
    duration: 0,
    shotsFired: 0,
    lastBehaviorIdx: -1,
    cooldownUntilIdleSec: 5.0,
    recoilL: 0,
    recoilR: 0,
    visorFlare: 0,
  };
  let firedShotKeys = new Set();

  // DL-44 Blaster Bolt & Muzzle Flash VFX pool
  const vfxGroup = new THREE.Group();
  root.add(vfxGroup);
  const boltOuterGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.36, 8);
  const boltCoreGeo = new THREE.CylinderGeometry(0.0030, 0.0030, 0.33, 8);
  const boltOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff2b16,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const boltCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfff0cc,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashCoreGeo = new THREE.SphereGeometry(0.018, 10, 10);
  const flashSpikeGeo = new THREE.ConeGeometry(0.014, 0.095, 8);
  const flashMatL = new THREE.MeshBasicMaterial({
    color: 0xff5a1f,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashMatR = flashMatL.clone();
  function createFlashGroup(mat) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(flashCoreGeo, mat);
    const spike = new THREE.Mesh(flashSpikeGeo, mat);
    spike.position.y = -0.045;
    spike.rotation.x = Math.PI;
    g.add(core, spike);
    g.visible = false;
    return g;
  }
  const flashMeshL = createFlashGroup(flashMatL);
  const flashMeshR = createFlashGroup(flashMatR);
  vfxGroup.add(flashMeshL, flashMeshR);

  const muzzleLightL = new THREE.PointLight(0xff441a, 0, 2.2, 2);
  const muzzleLightR = new THREE.PointLight(0xff441a, 0, 2.2, 2);
  vfxGroup.add(muzzleLightL, muzzleLightR);

  const activeBolts = [];
  const UP_Y = new THREE.Vector3(0, 1, 0);
  const tmpMuzzlePos = new THREE.Vector3();
  const tmpMuzzleQuat = new THREE.Quaternion();
  const tmpMuzzleDir = new THREE.Vector3();

  function spawnBlasterShot(side) {
    const rig = armRigs[side];
    if (!rig || !rig.muzzleAnchor) return;
    rig.muzzleAnchor.updateWorldMatrix(true, false);
    rig.muzzleAnchor.getWorldPosition(tmpMuzzlePos);
    rig.muzzleAnchor.getWorldQuaternion(tmpMuzzleQuat);
    // In Blender HolsterRig, barrel points -Z -> Three.js local -Y (0, -1, 0)
    tmpMuzzleDir.set(0, -1, 0).applyQuaternion(tmpMuzzleQuat).normalize();
    // Convert world-space muzzle position into vfxGroup (root) local space
    const localPos = vfxGroup.worldToLocal(tmpMuzzlePos.clone());
    const rootQuatInv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
    const localDir = tmpMuzzleDir.clone().applyQuaternion(rootQuatInv).normalize();

    const boltGroup = new THREE.Group();
    boltGroup.position.copy(localPos);
    boltGroup.quaternion.setFromUnitVectors(UP_Y, localDir);
    const outer = new THREE.Mesh(boltOuterGeo, boltOuterMat);
    const core = new THREE.Mesh(boltCoreGeo, boltCoreMat);
    boltGroup.add(outer, core);
    vfxGroup.add(boltGroup);
    activeBolts.push({
      group: boltGroup,
      dir: localDir,
      age: 0,
      maxAge: 0.55,
      speed: 14.5,
    });

    const flashMesh = side === 'L' ? flashMeshL : flashMeshR;
    const flashMat = side === 'L' ? flashMatL : flashMatR;
    const muzzleLight = side === 'L' ? muzzleLightL : muzzleLightR;
    flashMesh.position.copy(localPos);
    flashMesh.quaternion.setFromUnitVectors(UP_Y, localDir.clone().negate());
    flashMesh.scale.setScalar(0.85);
    flashMesh.visible = true;
    flashMat.opacity = 0.95;
    muzzleLight.position.copy(localPos);
    muzzleLight.intensity = 2.8;

    if (side === 'L') drawState.recoilL = 1.0;
    else drawState.recoilR = 1.0;
    drawState.visorFlare = 1.0;
    drawState.shotsFired += 1;
  }

  function setBlasterDrawn(side, drawn) {
    const rig = armRigs[side];
    if (!rig || !rig.blasterRig || rig.drawn === drawn) return;
    rig.drawn = drawn;
    if (drawn) {
      rig.spinPivot.add(rig.blasterRig);
      rig.blasterRig.position.set(0, -0.058, 0.068);
      rig.blasterRig.rotation.set(-0.48, 0, 0);
    } else {
      rig.holsterRig.add(rig.blasterRig);
      rig.blasterRig.position.set(0, 0, 0);
      rig.blasterRig.rotation.set(0, 0, 0);
      rig.spinPivot.rotation.set(0, 0, 0);
    }
  }

  function startDrawBehavior(idx) {
    if (!loaded) return false;
    let chosen = idx;
    if (typeof chosen !== 'number' || chosen < 0 || chosen >= DRAW_BEHAVIOR_NAMES.length) {
      const candidates = [0, 1, 2, 3].filter((i) => i !== drawState.lastBehaviorIdx);
      chosen = candidates[Math.floor(Math.random() * candidates.length)];
    }
    drawState.active = true;
    drawState.behaviorIdx = chosen;
    drawState.behaviorName = DRAW_BEHAVIOR_NAMES[chosen];
    drawState.elapsed = 0;
    drawState.duration = DRAW_BEHAVIORS[chosen].duration;
    drawState.shotsFired = 0;
    drawState.lastBehaviorIdx = chosen;
    firedShotKeys = new Set();
    return true;
  }

  function abortDraw(currentIdleSec = 0) {
    if (!drawState.active) return;
    drawState.active = false;
    drawState.behaviorIdx = -1;
    drawState.behaviorName = null;
    drawState.elapsed = 0;
    setBlasterDrawn('L', false);
    setBlasterDrawn('R', false);
    drawState.cooldownUntilIdleSec = Math.max(5.0, currentIdleSec + 5.0);
  }

  // 4 distinct gunslinger spindraw & shoot behaviors (single-hand & dual-wield)
  // Pose tuple per arm: [shoulderX, shoulderZ, elbowX, blasterSpinX]
  // All firing keyframes use even multiples of PI (2*PI or 4*PI) and natural bent-elbow gunfighter posture.
  const ZERO_ARM = [0, 0, 0, 0];
  const DRAW_BEHAVIORS = [
    // 0: Right-Hand Quick Spindraw & Snap Shot
    {
      duration: 3.5,
      shots: [{ t: 1.25, side: 'R' }],
      frames: [
        { t: 0.00, bodyY: 0.00, headY: 0.00, headX: 0.00, L: ZERO_ARM, R: ZERO_ARM, dL: false, dR: false },
        { t: 0.36, bodyY: -0.14, headY: 0.14, headX: 0.04, L: [0.06, -0.06, -0.10, 0], R: [0.10, -0.22, -0.22, 0], dL: false, dR: true },
        { t: 0.98, bodyY: -0.06, headY: 0.06, headX: 0.00, L: [0.06, -0.06, -0.16, 0], R: [-0.22, 0.03, -0.78, Math.PI * 2.0], dL: false, dR: true },
        { t: 1.90, bodyY: -0.06, headY: 0.06, headX: 0.00, L: [0.06, -0.06, -0.16, 0], R: [-0.22, 0.03, -0.78, Math.PI * 2.0], dL: false, dR: true },
        { t: 2.82, bodyY: -0.10, headY: 0.08, headX: 0.03, L: [0.04, -0.04, -0.08, 0], R: [0.10, -0.22, -0.22, 0], dL: false, dR: false },
        { t: 3.50, bodyY: 0.00, headY: 0.00, headX: 0.00, L: ZERO_ARM, R: ZERO_ARM, dL: false, dR: false },
      ],
    },
    // 1: Left-Hand Double-Spin Cross Draw & Double Tap
    {
      duration: 3.9,
      shots: [{ t: 1.38, side: 'L' }, { t: 1.78, side: 'L' }],
      frames: [
        { t: 0.00, bodyY: 0.00, headY: 0.00, headX: 0.00, L: ZERO_ARM, R: ZERO_ARM, dL: false, dR: false },
        { t: 0.38, bodyY: 0.22, headY: -0.18, headX: 0.05, L: [0.10, 0.22, -0.22, 0], R: [0.06, 0.06, -0.10, 0], dL: true, dR: false },
        { t: 1.12, bodyY: 0.16, headY: -0.14, headX: 0.00, L: [-0.24, 0.06, -0.76, Math.PI * 4.0], R: [0.06, 0.06, -0.16, 0], dL: true, dR: false },
        { t: 2.40, bodyY: 0.16, headY: -0.14, headX: -0.01, L: [-0.26, 0.04, -0.74, Math.PI * 4.0], R: [0.06, 0.06, -0.16, 0], dL: true, dR: false },
        { t: 3.22, bodyY: 0.14, headY: -0.10, headX: 0.02, L: [0.10, 0.22, -0.22, Math.PI * 2.0], R: [0.04, 0.04, -0.08, 0], dL: false, dR: false },
        { t: 3.90, bodyY: 0.00, headY: 0.00, headX: 0.00, L: ZERO_ARM, R: ZERO_ARM, dL: false, dR: false },
      ],
    },
    // 2: Dual-Wield Synchronized Spindraw & Double Salvo
    {
      duration: 4.1,
      shots: [
        { t: 1.38, side: 'L' }, { t: 1.38, side: 'R' },
        { t: 1.88, side: 'L' }, { t: 1.88, side: 'R' },
      ],
      frames: [
        { t: 0.00, bodyY: 0.00, headY: 0.00, headX: 0.00, L: ZERO_ARM, R: ZERO_ARM, dL: false, dR: false },
        { t: 0.40, bodyY: 0.00, headY: 0.00, headX: 0.05, L: [0.10, 0.22, -0.22, 0], R: [0.10, -0.22, -0.22, 0], dL: true, dR: true },
        { t: 1.12, bodyY: 0.00, headY: 0.00, headX: 0.00, L: [-0.22, -0.04, -0.78, Math.PI * 2.0], R: [-0.22, 0.04, -0.78, Math.PI * 2.0], dL: true, dR: true },
        { t: 2.50, bodyY: 0.00, headY: 0.00, headX: 0.00, L: [-0.22, -0.04, -0.78, Math.PI * 2.0], R: [-0.22, 0.04, -0.78, Math.PI * 2.0], dL: true, dR: true },
        { t: 3.38, bodyY: 0.00, headY: 0.00, headX: 0.03, L: [0.10, 0.22, -0.22, 0], R: [0.10, -0.22, -0.22, 0], dL: false, dR: false },
        { t: 4.10, bodyY: 0.00, headY: 0.00, headX: 0.00, L: ZERO_ARM, R: ZERO_ARM, dL: false, dR: false },
      ],
    },
    // 3: Dual-Wield Alternating Cross-Sweep & 4-Shot Fan Volley
    {
      duration: 4.5,
      shots: [
        { t: 1.42, side: 'R' },
        { t: 1.74, side: 'L' },
        { t: 2.06, side: 'R' },
        { t: 2.38, side: 'L' },
      ],
      frames: [
        { t: 0.00, bodyY: 0.00, headY: 0.00, headX: 0.00, L: ZERO_ARM, R: ZERO_ARM, dL: false, dR: false },
        { t: 0.40, bodyY: -0.10, headY: 0.08, headX: 0.04, L: [0.10, 0.22, -0.22, 0], R: [0.10, -0.22, -0.22, 0], dL: true, dR: true },
        { t: 1.18, bodyY: -0.15, headY: 0.15, headX: 0.00, L: [-0.14, -0.04, -0.64, Math.PI * 2.0], R: [-0.26, 0.05, -0.80, Math.PI * 4.0], dL: true, dR: true },
        { t: 1.72, bodyY: 0.15, headY: -0.15, headX: 0.00, L: [-0.26, -0.05, -0.80, Math.PI * 2.0], R: [-0.14, 0.04, -0.64, Math.PI * 4.0], dL: true, dR: true },
        { t: 2.06, bodyY: -0.14, headY: 0.14, headX: 0.00, L: [-0.14, -0.04, -0.64, Math.PI * 2.0], R: [-0.24, 0.05, -0.78, Math.PI * 4.0], dL: true, dR: true },
        { t: 2.48, bodyY: 0.12, headY: -0.12, headX: 0.00, L: [-0.24, -0.05, -0.78, Math.PI * 2.0], R: [-0.14, 0.04, -0.64, Math.PI * 4.0], dL: true, dR: true },
        { t: 3.65, bodyY: 0.00, headY: 0.00, headX: 0.03, L: [0.10, 0.22, -0.22, 0], R: [0.10, -0.22, -0.22, Math.PI * 2.0], dL: false, dR: false },
        { t: 4.50, bodyY: 0.00, headY: 0.00, headX: 0.00, L: ZERO_ARM, R: ZERO_ARM, dL: false, dR: false },
      ],
    },
  ];

  function sampleBehavior(behavior, elapsed) {
    const frames = behavior.frames;
    let f0 = frames[0];
    let f1 = frames[frames.length - 1];
    for (let i = 0; i < frames.length - 1; i++) {
      if (elapsed >= frames[i].t && elapsed <= frames[i + 1].t) {
        f0 = frames[i];
        f1 = frames[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, f1.t - f0.t);
    const u = THREE.MathUtils.clamp((elapsed - f0.t) / span, 0, 1);
    const s = u * u * u * (u * (u * 6 - 15) + 10);
    return {
      bodyY: THREE.MathUtils.lerp(f0.bodyY, f1.bodyY, s),
      headY: THREE.MathUtils.lerp(f0.headY, f1.headY, s),
      headX: THREE.MathUtils.lerp(f0.headX, f1.headX, s),
      L: [0, 1, 2, 3].map((k) => THREE.MathUtils.lerp(f0.L[k], f1.L[k], s)),
      R: [0, 1, 2, 3].map((k) => THREE.MathUtils.lerp(f0.R[k], f1.R[k], s)),
      dL: f0.dL && (f1.dL || u < 0.96) ? true : (!f0.dL && f1.dL && u > 0.04),
      dR: f0.dR && (f1.dR || u < 0.96) ? true : (!f0.dR && f1.dR && u > 0.04),
    };
  }

  // Watchful autonomous sentinel waypoints [yaw, pitch, roll] cycled smoothly when idle
  const IDLE_POSES = [
    [0.0, 0.018, 0.0],
    [-0.24, 0.052, 0.036],
    [-0.14, -0.042, 0.018],
    [0.22, 0.045, -0.040],
    [0.12, -0.058, -0.016],
    [-0.06, 0.030, 0.012],
  ];

  const loader = new GLTFLoader();
  loader.load('./assets/ryujin.glb?v=30', (gltf) => {
    const glbRoot = gltf.scene;

    // Extract HologramHead node cleanly out of glbRoot
    const holoNode = glbRoot.getObjectByName('HologramHead');
    if (holoNode) {
      holoNode.traverse((child) => {
        if (child.isMesh) {
          child.material = hologramMat;
        }
      });
      hologramHead.add(holoNode);
    }

    // Apply upgraded Three.js studio PBR materials to all automaton meshes
    glbRoot.traverse((child) => {
      if (child.isMesh) {
        const mName = child.material?.name;
        if (mName && matMap[mName]) {
          child.material = matMap[mName];
        } else {
          child.material = materials.lacquer;
        }
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    figureGroup.add(glbRoot);

    const hp = glbRoot.getObjectByName('HeadPivot');
    if (hp) {
      headPivot = hp;
      headPivot.add(visorLight);
    }

    const kg = glbRoot.getObjectByName('KasaGroup');
    if (kg) {
      kg.add(hatDrips);
      kg.add(hatSnowFlurries);
      kg.add(brimSandPlumes);
    }

    const le = glbRoot.getObjectByName('LeftEyeAnchor');
    const re = glbRoot.getObjectByName('RightEyeAnchor');
    if (le) leftEye = le;
    if (re) rightEye = re;

    const cloak = glbRoot.getObjectByName('PleatedCloak');
    if (cloak && cloak.isMesh) {
      cloakMesh = cloak;
      cloakMat = materials.wool.clone();
      cloakMat.onBeforeCompile = (shader) => {
        shader.uniforms.uClothTime = clothUniforms.uClothTime;
        shader.uniforms.uClothWind = clothUniforms.uClothWind;
        shader.uniforms.uClothSand = clothUniforms.uClothSand;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uClothTime;
            uniform float uClothWind;
            uniform float uClothSand;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float cWeight = smoothstep(-0.32, -1.44, position.y);
            float cBillow = pow(cWeight, 1.45);
            float cHem = pow(cWeight, 2.2);
            float windAmp = (0.35 + uClothWind * 0.85) * (1.0 + uClothSand * 0.75);
            float spd = 2.4 + uClothSand * 2.1;
            float wave1 = sin(position.y * 3.4 - uClothTime * spd + position.x * 2.2);
            float wave2 = sin(position.x * 9.5 + position.y * 5.2 - uClothTime * (spd * 1.75));
            float hemFlutter = sin(position.x * 16.0 - uClothTime * (spd * 2.6) + position.z * 6.0);
            transformed.z -= (0.018 * windAmp * cBillow) + (wave1 * 0.024 + wave2 * 0.010) * windAmp * cBillow + hemFlutter * 0.011 * windAmp * cHem;
            transformed.x += (-0.016 * uClothSand * cBillow) + (wave1 * 0.014 + wave2 * 0.012 + hemFlutter * 0.008) * windAmp * cBillow;
            transformed.y += abs(wave1) * 0.008 * windAmp * cHem;`
          );
      };
      cloakMat.customProgramCacheKey = () => 'ryujin-pleated-cloth-v1';
      cloakMesh.material = cloakMat;
    }

    // Build articulated arm & blaster spindraw rigs
    glbRoot.updateMatrixWorld(true);
    for (const [sideNum, s] of [[-1, 'L'], [1, 'R']]) {
      const shoulderPivot = new THREE.Group();
      shoulderPivot.name = `ShoulderPivot_${s}`;
      shoulderPivot.position.set(sideNum * 0.208, -0.128, 0);
      glbRoot.add(shoulderPivot);
      shoulderPivot.updateMatrixWorld(true);

      const upperNames = [
        `ShoulderBall_${s}`,
        `Deltoid_${s}_0`,
        `Deltoid_${s}_1`,
        `Deltoid_${s}_2`,
        `ShoulderRail_${s}`,
        `HumerusCore_${s}`,
        `BicepShell_${s}`,
        `TricepShell_${s}`,
        `BicepPiston_${s}`,
        `UpperCoatSleeve_${s}`,
        `ElbowSleeveBall_${s}`,
      ];
      for (const n of upperNames) {
        const obj = glbRoot.getObjectByName(n);
        if (obj) shoulderPivot.attach(obj);
      }

      const elbowPivot = new THREE.Group();
      elbowPivot.name = `ElbowPivot_${s}`;
      elbowPivot.position.set(sideNum * 0.304, -0.385, -0.012);
      glbRoot.add(elbowPivot);
      elbowPivot.updateMatrixWorld(true);
      shoulderPivot.attach(elbowPivot);

      const forearmNames = [
        `ElbowHub_${s}`,
        `ElbowPin_${s}`,
        `ElbowGuard_${s}`,
        `ForearmCore_${s}`,
        `VambraceOuter_${s}`,
        `VambraceInner_${s}`,
        `ForearmRivet_${s}_0`,
        `ForearmRivet_${s}_1`,
        `ForearmRivet_${s}_2`,
        `ForearmCoatSleeve_${s}`,
        `CuffStrap_${s}`,
        `WristClamp_${s}`,
        `WristCuff_${s}`,
      ];
      for (const n of forearmNames) {
        const obj = glbRoot.getObjectByName(n);
        if (obj) elbowPivot.attach(obj);
      }

      const wristPivot = new THREE.Group();
      wristPivot.name = `WristPivot_${s}`;
      wristPivot.position.set(sideNum * 0.324, -0.674, 0.075);
      glbRoot.add(wristPivot);
      wristPivot.updateMatrixWorld(true);
      elbowPivot.attach(wristPivot);

      const handNames = [
        `WristBall_${s}`,
        `WristRod_${s}_0`,
        `WristRod_${s}_1`,
        `WristRod_${s}_2`,
        `Hand_${s}`,
      ];
      for (const n of handNames) {
        const obj = glbRoot.getObjectByName(n);
        if (obj) wristPivot.attach(obj);
      }

      const spinFrame = new THREE.Group();
      spinFrame.name = `BlasterSpinFrame_${s}`;
      spinFrame.position.set(sideNum * -0.008, -0.056, 0.006);
      spinFrame.rotation.set(0, sideNum * 0.24, sideNum * -0.06);
      const handObj = glbRoot.getObjectByName(`Hand_${s}`);
      if (handObj) handObj.add(spinFrame);
      else wristPivot.add(spinFrame);

      const spinPivot = new THREE.Group();
      spinPivot.name = `BlasterSpinPivot_${s}`;
      spinFrame.add(spinPivot);

      // Finger & thumb curl pivots inside Hand_{s} for blaster grip
      const fingerPivots = [];
      const fingerKnuckleY = [-0.084, -0.086, -0.084, -0.079];
      const fingerKnuckleZ = [0.026, 0.009, -0.009, -0.025];
      if (handObj) {
        handObj.updateMatrixWorld(true);
        for (let fi = 0; fi < 4; fi++) {
          const fp = new THREE.Group();
          fp.name = `FingerCurlPivot_${s}_${fi}`;
          fp.position.set(sideNum * 0.004, fingerKnuckleY[fi], fingerKnuckleZ[fi]);
          handObj.add(fp);
          fp.updateMatrixWorld(true);
          for (let si = 0; si < 3; si++) {
            const fc = glbRoot.getObjectByName(`FingerCore_${s}_${fi}_${si}`);
            const fs = glbRoot.getObjectByName(`FingerShell_${s}_${fi}_${si}`);
            if (fc) fp.attach(fc);
            if (fs) fp.attach(fs);
            if (si < 2) {
              const fj = glbRoot.getObjectByName(`FingerJoint_${s}_${fi}_${si}`);
              if (fj) fp.attach(fj);
            }
          }
          const ftip = glbRoot.getObjectByName(`FingerTip_${s}_${fi}`);
          if (ftip) fp.attach(ftip);
          fingerPivots.push(fp);
        }
      }
      let thumbPivot = null;
      if (handObj) {
        thumbPivot = new THREE.Group();
        thumbPivot.name = `ThumbCurlPivot_${s}`;
        thumbPivot.position.set(sideNum * -0.009, -0.031, 0.036);
        handObj.add(thumbPivot);
        thumbPivot.updateMatrixWorld(true);
        for (let ti = 0; ti < 3; ti++) {
          const tc = glbRoot.getObjectByName(`ThumbCore_${s}_${ti}`);
          const ts = glbRoot.getObjectByName(`ThumbShell_${s}_${ti}`);
          if (tc) thumbPivot.attach(tc);
          if (ts) thumbPivot.attach(ts);
          if (ti < 2) {
            const tj = glbRoot.getObjectByName(`ThumbJoint_${s}_${ti}`);
            if (tj) thumbPivot.attach(tj);
          }
        }
        const ttip = glbRoot.getObjectByName(`ThumbTip_${s}`);
        if (ttip) thumbPivot.attach(ttip);
      }

      armRigs[s] = {
        side: sideNum,
        shoulderPivot,
        elbowPivot,
        wristPivot,
        spinPivot,
        fingerPivots,
        thumbPivot,
        grip: 0,
        holsterRig: glbRoot.getObjectByName(`HolsterRig_${s}`),
        blasterRig: glbRoot.getObjectByName(`BlasterRig_${s}`),
        muzzleAnchor: glbRoot.getObjectByName(`MuzzleAnchor_${s}`),
        drawn: false,
      };
    }

    loaded = true;
  });

  return {
    root,
    figureGroup,
    get headPivot() {
      return headPivot;
    },
    get leftEye() {
      return leftEye;
    },
    get rightEye() {
      return rightEye;
    },
    hatDrips,
    hologramHead,
    hologramMat,
    isLoaded() {
      return loaded;
    },
    setGroundLight(keyDir, wetness) {
      if (keyDir) {
        shadowUniforms.uShadowDir.value.set(-keyDir.x, -keyDir.y);
      }
      shadowUniforms.uWetness.value = THREE.MathUtils.clamp(wetness, 0, 1);
    },
    setVisorBoost(boost) {
      const b = THREE.MathUtils.clamp(boost + drawState.visorFlare * 0.65, 0, 1);
      visorLight.intensity = 0.018 + b * 0.09;
      if (materials.visorEmissive.uniforms?.uBoost) {
        materials.visorEmissive.uniforms.uBoost.value = b;
      }
      materials.ocularDark.emissive?.setRGB(b * 0.9, b * 0.08, b * 0.05);
    },
    getIdleState() {
      return { ...idleState };
    },
    triggerDraw(behaviorIndex) {
      return startDrawBehavior(behaviorIndex);
    },
    getDrawState() {
      return {
        active: drawState.active,
        behaviorIdx: drawState.behaviorIdx,
        behaviorName: drawState.behaviorName,
        elapsed: drawState.elapsed,
        duration: drawState.duration,
        shotsFired: drawState.shotsFired,
        activeBolts: activeBolts.length,
        drawnL: Boolean(armRigs.L?.drawn),
        drawnR: Boolean(armRigs.R?.drawn),
      };
    },
    update(dt, time, rainAmount, snowAmount, sandAmount, wind, yaw, pitch, scanTurn, idleWeight = 0, fullFigureIdleSec = 0, canAutoDraw = false, canContinueDraw = canAutoDraw) {
      // Decay blaster recoil, visor flare, muzzle flashes & advance flying bolts
      drawState.recoilL *= Math.exp(-dt * 14);
      drawState.recoilR *= Math.exp(-dt * 14);
      drawState.visorFlare *= Math.exp(-dt * 12);
      if (flashMeshL.visible) {
        flashMatL.opacity = Math.max(0, flashMatL.opacity - dt * 11.0);
        flashMeshL.scale.addScalar(dt * 3.2);
        muzzleLightL.intensity *= Math.exp(-dt * 26);
        if (flashMatL.opacity <= 0.01) {
          flashMeshL.visible = false;
          muzzleLightL.intensity = 0;
        }
      }
      if (flashMeshR.visible) {
        flashMatR.opacity = Math.max(0, flashMatR.opacity - dt * 11.0);
        flashMeshR.scale.addScalar(dt * 3.2);
        muzzleLightR.intensity *= Math.exp(-dt * 26);
        if (flashMatR.opacity <= 0.01) {
          flashMeshR.visible = false;
          muzzleLightR.intensity = 0;
        }
      }
      for (let i = activeBolts.length - 1; i >= 0; i--) {
        const b = activeBolts[i];
        b.age += dt;
        b.group.position.addScaledVector(b.dir, b.speed * dt);
        const fade = Math.max(0, 1 - b.age / b.maxAge);
        b.group.scale.set(fade, 1, fade);
        if (b.age >= b.maxAge) {
          vfxGroup.remove(b.group);
          activeBolts.splice(i, 1);
        }
      }

      // Autonomous Full-Figure Spindraw & Shoot trigger after >5s idle
      if (!canContinueDraw) {
        if (drawState.active) abortDraw(fullFigureIdleSec);
        drawState.cooldownUntilIdleSec = 5.0;
      } else if (!drawState.active && canAutoDraw && fullFigureIdleSec >= drawState.cooldownUntilIdleSec) {
        startDrawBehavior();
      }

      let drawPose = null;
      if (drawState.active) {
        const behavior = DRAW_BEHAVIORS[drawState.behaviorIdx];
        drawState.elapsed += dt;
        drawPose = sampleBehavior(behavior, Math.min(drawState.elapsed, behavior.duration));
        setBlasterDrawn('L', drawPose.dL);
        setBlasterDrawn('R', drawPose.dR);
        behavior.shots.forEach((shot, si) => {
          if (drawState.elapsed >= shot.t && !firedShotKeys.has(si)) {
            firedShotKeys.add(si);
            spawnBlasterShot(shot.side);
          }
        });
        if (drawState.elapsed >= behavior.duration) {
          drawState.active = false;
          drawState.behaviorIdx = -1;
          drawState.behaviorName = null;
          setBlasterDrawn('L', false);
          setBlasterDrawn('R', false);
          drawState.cooldownUntilIdleSec = fullFigureIdleSec + 5.5 + Math.random() * 4.0;
          drawPose = null;
        }
      }

      // Apply arm & spin rotations
      for (const s of ['L', 'R']) {
        const rig = armRigs[s];
        if (!rig) continue;
        const p = drawPose ? drawPose[s] : ZERO_ARM;
        const recoil = s === 'L' ? drawState.recoilL : drawState.recoilR;
        const armDamp = drawPose ? Math.min(1, dt * 16) : Math.min(1, dt * 10);
        const targetShX = p[0] - recoil * 0.08;
        const targetShZ = p[1];
        const targetElbX = p[2] - recoil * 0.18;
        rig.shoulderPivot.rotation.x += (targetShX - rig.shoulderPivot.rotation.x) * armDamp;
        rig.shoulderPivot.rotation.z += (targetShZ - rig.shoulderPivot.rotation.z) * armDamp;
        rig.elbowPivot.rotation.x += (targetElbX - rig.elbowPivot.rotation.x) * armDamp;
        rig.wristPivot.rotation.x += (-recoil * 0.24 - rig.wristPivot.rotation.x) * armDamp;
        rig.spinPivot.rotation.x = p[3];

        const targetGrip = rig.drawn ? 1.0 : 0.0;
        rig.grip += (targetGrip - rig.grip) * Math.min(1, dt * 16);
        for (let fi = 0; fi < rig.fingerPivots.length; fi++) {
          rig.fingerPivots[fi].rotation.z = -rig.side * rig.grip * (1.10 + fi * 0.06);
        }
        if (rig.thumbPivot) {
          rig.thumbPivot.rotation.z = rig.side * rig.grip * 0.56;
        }
      }

      // Quintic waypoint-driven autonomous sentinel head scan when pointer is idle
      const segDur = 3.0;
      const totalPoses = IDLE_POSES.length;
      const cyclePos = (time / segDur) % totalPoses;
      const idx0 = Math.floor(cyclePos);
      const idx1 = (idx0 + 1) % totalPoses;
      const segFrac = cyclePos - idx0;
      // Hold pose cleanly for ~56% of each segment, then glide with quintic smoothstep
      const moveT = THREE.MathUtils.clamp((segFrac - 0.56) / 0.44, 0, 1);
      const ease = moveT * moveT * moveT * (moveT * (moveT * 6 - 15) + 10);
      const p0 = IDLE_POSES[idx0];
      const p1 = IDLE_POSES[idx1];
      const idleYaw = THREE.MathUtils.lerp(p0[0], p1[0], ease) + Math.sin(time * 1.45) * 0.010;
      const idlePitch = THREE.MathUtils.lerp(p0[1], p1[1], ease) + Math.sin(time * 2.15 + 0.7) * 0.008;
      const idleRoll = THREE.MathUtils.lerp(p0[2], p1[2], ease) + Math.cos(time * 1.65) * 0.006;

      const scanSuppress = 1.0 - Math.min(1.0, Math.abs(scanTurn) * 2.5);
      const activeIdle = drawPose ? 0 : idleWeight * scanSuppress;
      idleState.yaw = idleYaw;
      idleState.pitch = idlePitch;
      idleState.roll = idleRoll;
      idleState.activeIdle = activeIdle;

      // Follow mouse in every direction + blend autonomous sentinel scan or gunslinger draw
      const damp = Math.min(1, dt * 8);
      const targetHeadY = drawPose ? drawPose.headY : yaw * 0.42 + idleYaw * activeIdle - scanTurn * 0.30;
      const targetHeadX = drawPose ? drawPose.headX : -pitch * 0.25 - idlePitch * activeIdle;
      const targetHeadZ = idleRoll * activeIdle;
      headPivot.rotation.y += (targetHeadY - headPivot.rotation.y) * damp;
      headPivot.rotation.x += (targetHeadX - headPivot.rotation.x) * damp;
      headPivot.rotation.z += (targetHeadZ - headPivot.rotation.z) * damp;

      const targetBodyY = drawPose ? drawPose.bodyY : yaw * 0.14 + idleYaw * activeIdle * 0.24;
      figureGroup.rotation.y += (targetBodyY - figureGroup.rotation.y) * damp;
      figureGroup.rotation.x += (-pitch * 0.055 - figureGroup.rotation.x) * damp;
      figureGroup.position.y = Math.sin(time * 1.35) * 0.0032 * scanSuppress;

      // Hanging micro water beads & falling droplets along cowboy hat brim
      hatDrips.visible = rainAmount > 0.04;
      if (hatDrips.visible) {
        for (const d of dripData) {
          const cycle = (time * d.speed + d.phase) % 1;
          const swell = Math.min(1, cycle / 0.66);
          const fallT = cycle > 0.72 ? (cycle - 0.72) / 0.28 : 0;
          const dropFall = fallT > 0 ? Math.pow(fallT, 1.85) * 0.18 : 0;
          const fade = cycle > 0.86 ? 1 - (cycle - 0.86) / 0.14 : 1;
          d.mesh.position.y = d.baseY - swell * 0.003 - dropFall;
          const s = d.scale * (0.45 + 0.60 * swell) * fade * rainAmount;
          const stretch = 1.18 + fallT * 2.8;
          d.mesh.scale.set(s * (1.0 - fallT * 0.30), s * stretch, s * (1.0 - fallT * 0.30));
        }
      }

      // 3D snow clumps resting on cowboy brim & shedding in winter breeze
      hatSnowFlurries.visible = snowAmount > 0.04;
      if (hatSnowFlurries.visible) {
        for (const sf of snowFlurryData) {
          const cycle = (time * sf.speed + sf.phase) % 1;
          const shedT = cycle > 0.52 ? (cycle - 0.52) / 0.48 : 0;
          const fade = cycle > 0.86 ? 1 - (cycle - 0.86) / 0.14 : 1;
          sf.mesh.position.x = sf.baseX - shedT * (0.045 + 0.04 * wind) + Math.sin(time * 2.1 + sf.phase * 12) * 0.004 * shedT;
          sf.mesh.position.y = sf.baseY - Math.pow(shedT, 1.45) * 0.11;
          sf.mesh.position.z = sf.baseZ + shedT * 0.014;
          const s = sf.scale * (0.65 + 0.35 * Math.min(1, cycle / 0.4)) * fade * snowAmount;
          sf.mesh.scale.setScalar(s);
        }
      }

      // Wind-sheared desert sand plumes streaming off cowboy hat & coat/boots in Sandstorm
      brimSandPlumes.visible = sandAmount > 0.04;
      if (brimSandPlumes.visible) {
        for (const sp of sandPlumeData) {
          const cycle = (time * sp.speed + sp.phase) % 1;
          const fade = Math.sin(cycle * Math.PI);
          sp.mesh.position.x = sp.baseX - cycle * (0.14 + 0.08 * wind);
          sp.mesh.position.y = sp.baseY - cycle * 0.032 + Math.sin(time * 6.0 + sp.phase * 15) * 0.004;
          sp.mesh.position.z = sp.baseZ;
          const sc = sp.scale * fade * sandAmount;
          sp.mesh.scale.set(sc * 1.45, sc, sc);
        }
      }

      bodySandDrift.visible = sandAmount > 0.04;
      if (bodySandDrift.visible) {
        for (const bs of bodySandData) {
          const cycle = (time * bs.speed + bs.phase) % 1;
          const fade = Math.sin(cycle * Math.PI);
          bs.mesh.position.x = bs.baseX - cycle * 0.48;
          bs.mesh.position.y = bs.baseY - cycle * 0.085;
          bs.mesh.position.z = bs.baseZ;
          const sc = bs.scale * fade * sandAmount;
          bs.mesh.scale.set(sc * 1.85, sc, sc);
        }
      }

      // Cloth-like GPU vertex wave + subtle wind sway on pleated longcoat
      clothUniforms.uClothTime.value = time;
      clothUniforms.uClothWind.value = wind;
      clothUniforms.uClothSand.value = sandAmount;
      if (cloakMesh) {
        const gustFreq = 1.1 + sandAmount * 1.65;
        cloakMesh.rotation.z = -0.008 * sandAmount + Math.sin(time * gustFreq) * 0.003 * wind * (1 + sandAmount * 0.5);
      }
    },
    dispose() {
      dripGeo.dispose();
      snowFlakeGeo.dispose();
      sandPlumeGeo.dispose();
      boltOuterGeo.dispose();
      boltCoreGeo.dispose();
      boltOuterMat.dispose();
      boltCoreMat.dispose();
      flashCoreGeo.dispose();
      flashSpikeGeo.dispose();
      flashMatL.dispose();
      flashMatR.dispose();
      groundShadow.geometry.dispose();
      shadowMat.dispose();
      hologramMat.dispose();
      cloakMat?.dispose();
    },
  };
}
