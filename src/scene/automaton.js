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
  let loaded = false;
  const idleState = { yaw: 0, pitch: 0, roll: 0, activeIdle: 0 };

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
  loader.load('./assets/ryujin.glb?v=24', (gltf) => {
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
      const b = THREE.MathUtils.clamp(boost, 0, 1);
      visorLight.intensity = 0.018 + b * 0.09;
      if (materials.visorEmissive.uniforms?.uBoost) {
        materials.visorEmissive.uniforms.uBoost.value = b;
      }
      materials.ocularDark.emissive?.setRGB(b * 0.9, b * 0.08, b * 0.05);
    },
    getIdleState() {
      return { ...idleState };
    },
    update(dt, time, rainAmount, snowAmount, sandAmount, wind, yaw, pitch, scanTurn, idleWeight = 0) {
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
      const activeIdle = idleWeight * scanSuppress;
      idleState.yaw = idleYaw;
      idleState.pitch = idlePitch;
      idleState.roll = idleRoll;
      idleState.activeIdle = activeIdle;

      // Follow mouse in every direction + blend smooth autonomous sentinel scan when idle
      const damp = Math.min(1, dt * 8);
      const targetHeadY = yaw * 0.42 + idleYaw * activeIdle - scanTurn * 0.30;
      const targetHeadX = -pitch * 0.25 - idlePitch * activeIdle;
      const targetHeadZ = idleRoll * activeIdle;
      headPivot.rotation.y += (targetHeadY - headPivot.rotation.y) * damp;
      headPivot.rotation.x += (targetHeadX - headPivot.rotation.x) * damp;
      headPivot.rotation.z += (targetHeadZ - headPivot.rotation.z) * damp;

      figureGroup.rotation.y += (yaw * 0.14 + idleYaw * activeIdle * 0.24 - figureGroup.rotation.y) * damp;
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

      // Wind sway & sandstorm gusting on pleated longcoat (<0.1ms CPU)
      if (cloakMesh) {
        const gustFreq = 1.1 + sandAmount * 1.65;
        const sandLean = -0.018 * sandAmount;
        cloakMesh.rotation.z = sandLean + Math.sin(time * gustFreq) * 0.008 * wind * (1 + sandAmount * 0.75);
        cloakMesh.rotation.x = Math.sin(time * (0.85 + sandAmount * 1.2)) * 0.006 * wind * (1 + sandAmount * 0.65);
      }
    },
    dispose() {
      dripGeo.dispose();
      snowFlakeGeo.dispose();
      sandPlumeGeo.dispose();
      groundShadow.geometry.dispose();
      shadowMat.dispose();
      hologramMat.dispose();
    },
  };
}
