import * as THREE from 'three';

/**
 * Builds a custom architectural softbox studio scene for PMREM baking.
 * Produces sleek continuous linear highlights on curved black lacquer and titanium
 * without polka-dot point reflections.
 */
function buildStudioSoftboxScene() {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x232528);

  // Broad overcast overhead sky canopy (neutral cool-daylight gray, avoids blue cast on obsidian)
  const canopy = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshBasicMaterial({ color: 0xeaebee, side: THREE.DoubleSide })
  );
  canopy.position.set(0, 7.5, 1.5);
  canopy.rotation.x = Math.PI * 0.5;
  envScene.add(canopy);

  // Left vertical diffused softbox strip (sleek linear temple/brow/cheek highlight)
  const leftStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 11),
    new THREE.MeshBasicMaterial({ color: 0xf4f5f7, side: THREE.DoubleSide })
  );
  leftStrip.position.set(-7.5, 1.4, 4.8);
  leftStrip.lookAt(0, 0, 0);
  envScene.add(leftStrip);

  // Right vertical softbox strip (neutral fill strip)
  const rightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 10),
    new THREE.MeshBasicMaterial({ color: 0xdcdddf, side: THREE.DoubleSide })
  );
  rightStrip.position.set(7.5, 1.6, 4.4);
  rightStrip.lookAt(0, 0, 0);
  envScene.add(rightStrip);

  // Back-left crisp rim edge strip
  const rimStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 8),
    new THREE.MeshBasicMaterial({ color: 0xeaecef, side: THREE.DoubleSide })
  );
  rimStrip.position.set(-4.5, 3.2, -7.2);
  rimStrip.lookAt(0, 0, 0);
  envScene.add(rimStrip);

  // Broad frontal overcast sky reflection card + eye-level soft fill so face bevels catch silky light
  const frontCard = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({ color: 0xd6d8dc, side: THREE.DoubleSide })
  );
  frontCard.position.set(1.0, 1.4, 8.0);
  frontCard.lookAt(0, 0, 0);
  envScene.add(frontCard);

  // Eye/chin level frontal bounce card to cleanly illuminate lower cheek facets, muzzle wedge & chin bevels
  const chinFill = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 6),
    new THREE.MeshBasicMaterial({ color: 0xc4c8ce, side: THREE.DoubleSide })
  );
  chinFill.position.set(-0.6, -0.8, 7.4);
  chinFill.lookAt(0, 0, 0);
  envScene.add(chinFill);

  // Low oblique side fill cards so vertical armor bevels on legs & forearms catch neutral satin gradients
  for (const sx of [-5.5, 5.5]) {
    const sideCard = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 6),
      new THREE.MeshBasicMaterial({ color: 0x5c6066, side: THREE.DoubleSide })
    );
    sideCard.position.set(sx, -2.0, 6.5);
    sideCard.lookAt(0, -1, 0);
    envScene.add(sideCard);
  }

  // Subtle lower bounce card
  const bounce = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: 0x2c3440, side: THREE.DoubleSide })
  );
  bounce.position.set(0, -6.5, 0);
  bounce.rotation.x = -Math.PI * 0.5;
  envScene.add(bounce);

  return envScene;
}

/**
 * Generates studio-grade PBR materials and procedural micro-surface textures
 * for Metazesta's matte felt, waxed canvas, satin ballistic armor, and brushed titanium.
 */
export function createMetazestaMaterials(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = buildStudioSoftboxScene();
  const envMap = pmrem.fromScene(envScene, 0.04).texture;
  envScene.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry.dispose();
      obj.material.dispose();
    }
  });

  // Shared live weather uniforms for world-space snow frost & sandstorm dust accumulation
  const weatherUniforms = {
    uSnowAccum: { value: 0 },
    uSandAccum: { value: 0 },
  };

  function applyWeatherSurface(mat, snowStrength = 0.7, sandStrength = 0.7) {
    mat.customProgramCacheKey = () => 'metazesta-weather-surface-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSnowAccum = weatherUniforms.uSnowAccum;
      shader.uniforms.uSandAccum = weatherUniforms.uSandAccum;
      shader.uniforms.uSnowStrength = { value: snowStrength };
      shader.uniforms.uSandStrength = { value: sandStrength };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vWeatherWorldPos;
varying vec3 vWeatherWorldNormal;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
vWeatherWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWeatherWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uSnowAccum;
uniform float uSandAccum;
uniform float uSnowStrength;
uniform float uSandStrength;
varying vec3 vWeatherWorldPos;
varying vec3 vWeatherWorldNormal;
float weatherHash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float weatherNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(weatherHash3(i), weatherHash3(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(weatherHash3(i + vec3(0.0, 1.0, 0.0)), weatherHash3(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(weatherHash3(i + vec3(0.0, 0.0, 1.0)), weatherHash3(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(weatherHash3(i + vec3(0.0, 1.0, 1.0)), weatherHash3(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float wSnowMask = 0.0;
float wSandMask = 0.0;
vec3 wN = normalize(vWeatherWorldNormal);
if (uSnowAccum > 0.005) {
  float snA = weatherNoise3(vWeatherWorldPos * 42.0);
  float snB = weatherNoise3(vWeatherWorldPos * 128.0);
  float frostTex = snA * 0.52 + snB * 0.48;
  float upCap = smoothstep(0.42, 0.88, wN.y + (frostTex - 0.5) * 0.18);
  float frostGrain = smoothstep(0.74, 0.98, snB) * 0.14 * smoothstep(-0.1, 0.5, wN.y);
  wSnowMask = clamp((upCap * (0.76 + 0.24 * frostTex) + frostGrain) * uSnowAccum * uSnowStrength, 0.0, 0.88);
  vec3 snowCol = mix(vec3(0.54, 0.68, 0.82), vec3(0.92, 0.96, 1.0), smoothstep(0.32, 0.86, frostTex));
  diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, wSnowMask);
}
if (uSandAccum > 0.005) {
  float dnA = weatherNoise3(vWeatherWorldPos * 48.0 + vec3(1.4, 0.0, 0.7));
  float dnB = weatherNoise3(vWeatherWorldPos * 140.0);
  float gritTex = dnA * 0.50 + dnB * 0.50;
  float catchZone = smoothstep(0.28, 0.86, max(wN.y * 0.92, wN.x * 0.65) + (gritTex - 0.5) * 0.18);
  float lowDust = smoothstep(-1.14, -1.58, vWeatherWorldPos.y) * (0.78 + 0.22 * gritTex) * 0.72;
  float speckles = smoothstep(0.78, 0.98, dnB) * 0.12 * smoothstep(-0.2, 0.5, wN.x);
  wSandMask = clamp((catchZone * 0.54 * (0.75 + 0.25 * gritTex) + lowDust + speckles) * uSandAccum * uSandStrength, 0.0, 0.82);
  vec3 sandCol = mix(vec3(0.26, 0.15, 0.06), vec3(0.54, 0.34, 0.16), gritTex);
  diffuseColor.rgb = mix(diffuseColor.rgb, sandCol, wSandMask);
}`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
float weatherMatte = clamp(max(wSnowMask, wSandMask), 0.0, 1.0);
roughnessFactor = mix(roughnessFactor, 0.90, weatherMatte);`
        );
    };
  }

  // Fine condensation / rain micro-droplet bump & roughness map
  const wetCanvas = document.createElement('canvas');
  wetCanvas.width = 512;
  wetCanvas.height = 512;
  const wCtx = wetCanvas.getContext('2d');
  wCtx.fillStyle = '#808080';
  wCtx.fillRect(0, 0, 512, 512);
  let seed = 4219;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  for (let i = 0; i < 620; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 0.7 + Math.pow(rand(), 1.8) * 3.0;
    const g = wCtx.createRadialGradient(x - r * 0.22, y - r * 0.22, r * 0.08, x, y, r);
    g.addColorStop(0, '#a4a4a4');
    g.addColorStop(0.6, '#8e8e8e');
    g.addColorStop(1, '#808080');
    wCtx.fillStyle = g;
    wCtx.beginPath();
    wCtx.ellipse(x, y, r * 0.85, r * (1.0 + rand() * 0.5), 0, 0, Math.PI * 2);
    wCtx.fill();
  }
  const wetBumpTex = new THREE.CanvasTexture(wetCanvas);
  wetBumpTex.wrapS = THREE.RepeatWrapping;
  wetBumpTex.wrapT = THREE.RepeatWrapping;
  wetBumpTex.repeat.set(6, 6);

  // Nano Banana 3 seamless 1024x1024 PBR surface textures
  const texLoader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);
  const setupTileTex = (url, repX, repY, srgb = true) => {
    const t = texLoader.load(url);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    t.anisotropy = maxAniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const armorMicroTex = setupTileTex('./assets/textures/armor-carbon-micro.jpg?v=3', 3.2, 3.2, true);
  const armorNormalTex = setupTileTex('./assets/textures/armor-detail-normal.png?v=3', 3.2, 3.2, false);
  const armorRoughTex = setupTileTex('./assets/textures/armor-detail-roughness.png?v=3', 3.2, 3.2, false);

  const titaniumTex = setupTileTex('./assets/textures/titanium-brushed.jpg?v=3', 3.0, 3.0, true);
  const titaniumNormalTex = setupTileTex('./assets/textures/titanium-normal.png?v=3', 3.0, 3.0, false);

  const woolTex = setupTileTex('./assets/textures/waxed-canvas.jpg?v=3', 6.5, 6.5, true);
  const woolNormalTex = setupTileTex('./assets/textures/waxed-canvas-normal.png?v=3', 6.5, 6.5, false);

  const feltTex = setupTileTex('./assets/textures/weathered-felt.jpg?v=3', 3.2, 3.2, true);
  const feltNormalTex = setupTileTex('./assets/textures/weathered-felt-normal.png?v=3', 3.2, 3.2, false);

  // Deep wet obsidian aerospace armor with crisp studio clearcoat reflections
  const lacquer = new THREE.MeshPhysicalMaterial({
    color: 0x1b1f26,
    map: armorMicroTex,
    normalMap: armorNormalTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: armorRoughTex,
    metalness: 0.60,
    roughness: 0.54,
    clearcoat: 0.50,
    clearcoatRoughness: 0.14,
    bumpMap: wetBumpTex,
    bumpScale: 0.0055,
    envMap,
    envMapIntensity: 1.50,
  });

  // Rich weathered dark charcoal-umber matte wool felt with tactile normal map
  const hatLacquer = new THREE.MeshPhysicalMaterial({
    color: 0x3b332d,
    map: feltTex,
    normalMap: feltNormalTex,
    normalScale: new THREE.Vector2(0.95, 0.95),
    metalness: 0.0,
    roughness: 0.95,
    clearcoat: 0.0,
    sheen: 0.30,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0x544a42),
    envMap,
    envMapIntensity: 0.32,
    side: THREE.DoubleSide,
  });

  const titanium = new THREE.MeshStandardMaterial({
    color: 0xbac0c8,
    map: titaniumTex,
    normalMap: titaniumNormalTex,
    normalScale: new THREE.Vector2(0.50, 0.50),
    metalness: 0.88,
    roughness: 0.28,
    envMap,
    envMapIntensity: 1.40,
  });

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    map: titaniumTex,
    normalMap: titaniumNormalTex,
    normalScale: new THREE.Vector2(0.45, 0.45),
    metalness: 0.68,
    roughness: 0.36,
    envMap,
    envMapIntensity: 1.22,
  });

  // Deep storm-waxed charcoal canvas longcoat with woven normal relief
  const wool = new THREE.MeshPhysicalMaterial({
    color: 0x282c32,
    map: woolTex,
    normalMap: woolNormalTex,
    normalScale: new THREE.Vector2(0.85, 0.85),
    metalness: 0.0,
    roughness: 0.92,
    clearcoat: 0.0,
    sheen: 0.24,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0x444952),
    envMap,
    envMapIntensity: 0.28,
    side: THREE.DoubleSide,
  });

  // Glowing horizontal optical visor shader (hot white-red core tapering to deep crimson edges)
  const visorEmissive = new THREE.ShaderMaterial({
    uniforms: {
      uBoost: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        float hx = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float hy = 1.0 - abs(vUv.y * 2.0 - 1.0);
        float core = pow(clamp(hy, 0.0, 1.0), 1.35) * pow(clamp(hx, 0.0, 1.0), 0.45);
        float hot = pow(clamp(hy, 0.0, 1.0), 3.0) * pow(clamp(hx, 0.0, 1.0), 0.9);
        vec3 deep = vec3(0.40, 0.02, 0.015);
        vec3 mid = vec3(1.0, 0.14, 0.06);
        vec3 bright = vec3(1.0, 0.52, 0.28);
        vec3 col = mix(deep, mid, core) + bright * hot * (0.65 + uBoost * 0.95);
        col *= (1.12 + uBoost * 0.45);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const ocularDark = new THREE.MeshPhysicalMaterial({
    color: 0x090405,
    metalness: 0.15,
    roughness: 0.06,
    clearcoat: 1.0,
    envMap,
    envMapIntensity: 1.8,
  });

  // Dedicated non-emissive recessed intake / acoustic / slot cavity material
  const cavityDark = new THREE.MeshStandardMaterial({
    color: 0x0e1014,
    metalness: 0.22,
    roughness: 0.60,
    envMap,
    envMapIntensity: 0.6,
  });

  const crimsonSeam = new THREE.MeshStandardMaterial({
    color: 0x921914,
    metalness: 0.35,
    roughness: 0.24,
    emissive: new THREE.Color(0x3a0604),
    envMap,
    envMapIntensity: 1.1,
  });

  const waterBead = new THREE.MeshPhysicalMaterial({
    color: 0xdce6f0,
    metalness: 0.10,
    roughness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transmission: 0.78,
    ior: 1.333,
    thickness: 0.04,
    envMap,
    envMapIntensity: 2.8,
    transparent: true,
    opacity: 0.52,
  });

  const snowFlakeMat = new THREE.MeshBasicMaterial({
    color: 0xf4f8ff,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
  });

  const sandGrainMat = new THREE.MeshBasicMaterial({
    color: 0xe3c396,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });

  applyWeatherSurface(hatLacquer, 0.92, 0.78);
  applyWeatherSurface(wool, 0.78, 0.62);
  applyWeatherSurface(lacquer, 0.58, 0.50);
  applyWeatherSurface(titanium, 0.52, 0.48);
  applyWeatherSurface(darkMetal, 0.48, 0.48);

  return {
    envMap,
    lacquer,
    hatLacquer,
    titanium,
    darkMetal,
    wool,
    visorEmissive,
    ocularDark,
    cavityDark,
    crimsonSeam,
    waterBead,
    snowFlakeMat,
    sandGrainMat,
    setWeatherSurface(wetness, snow = 0, sand = 0) {
      this.setWetness(wetness, sand);
      weatherUniforms.uSnowAccum.value = THREE.MathUtils.clamp(snow, 0, 1);
      weatherUniforms.uSandAccum.value = THREE.MathUtils.clamp(sand, 0, 1);
    },
    setLightingMood(envScale = 1.0) {
      const s = THREE.MathUtils.clamp(envScale, 0.3, 1.3);
      lacquer.envMapIntensity = 1.65 * s;
      titanium.envMapIntensity = 1.50 * s;
      darkMetal.envMapIntensity = 1.30 * s;
      hatLacquer.envMapIntensity = 0.32 * s;
      wool.envMapIntensity = 0.28 * s;
    },
    setWetness(wetness, dust = 0) {
      const w = THREE.MathUtils.clamp(wetness, 0, 1);
      const d = THREE.MathUtils.clamp(dust, 0, 1);
      lacquer.roughness = THREE.MathUtils.clamp(THREE.MathUtils.lerp(0.54, 0.28, w) + d * 0.16, 0.22, 0.92);
      lacquer.clearcoat = THREE.MathUtils.clamp(THREE.MathUtils.lerp(0.32, 0.90, w) - d * 0.16, 0.10, 0.96);
      lacquer.clearcoatRoughness = THREE.MathUtils.lerp(0.20, 0.05, w) + d * 0.08;
      lacquer.bumpScale = 0.001 + w * 0.011;
      hatLacquer.roughness = THREE.MathUtils.lerp(0.96, 0.84, w);
      hatLacquer.clearcoat = 0.0;
      wool.roughness = THREE.MathUtils.lerp(0.94, 0.84, w);
      wool.clearcoat = 0.0;
      wool.sheen = THREE.MathUtils.lerp(0.24, 0.44, w) - d * 0.08;
    },
    dispose() {
      pmrem.dispose();
      envMap.dispose();
      wetBumpTex.dispose();
      armorMicroTex.dispose();
      armorNormalTex.dispose();
      armorRoughTex.dispose();
      titaniumTex.dispose();
      titaniumNormalTex.dispose();
      feltTex.dispose();
      feltNormalTex.dispose();
      woolTex.dispose();
      woolNormalTex.dispose();
      [
        lacquer,
        hatLacquer,
        titanium,
        darkMetal,
        wool,
        visorEmissive,
        ocularDark,
        cavityDark,
        crimsonSeam,
        waterBead,
        snowFlakeMat,
        sandGrainMat,
      ].forEach((m) => m.dispose());
    },
  };
}
