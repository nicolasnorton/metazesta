import * as THREE from 'three';

/**
 * Builds a custom architectural softbox studio scene for PMREM baking.
 * Produces sleek continuous linear highlights on curved black lacquer and titanium
 * without polka-dot point reflections.
 */
function buildStudioSoftboxScene() {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x202731);

  // Broad overcast overhead sky canopy
  const canopy = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshBasicMaterial({ color: 0xe6ecf2, side: THREE.DoubleSide })
  );
  canopy.position.set(0, 7.5, 1.5);
  canopy.rotation.x = Math.PI * 0.5;
  envScene.add(canopy);

  // Left vertical diffused softbox strip (sleek linear temple/brow highlight)
  const leftStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 11),
    new THREE.MeshBasicMaterial({ color: 0xf4f8fc, side: THREE.DoubleSide })
  );
  leftStrip.position.set(-7.5, 1.5, 4.5);
  leftStrip.lookAt(0, 0, 0);
  envScene.add(leftStrip);

  // Right vertical softbox strip (warm-neutral fill strip)
  const rightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 10),
    new THREE.MeshBasicMaterial({ color: 0xd9e1e8, side: THREE.DoubleSide })
  );
  rightStrip.position.set(7.5, 1.8, 4.0);
  rightStrip.lookAt(0, 0, 0);
  envScene.add(rightStrip);

  // Back-left crisp rim edge strip
  const rimStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 8),
    new THREE.MeshBasicMaterial({ color: 0xe6eff8, side: THREE.DoubleSide })
  );
  rimStrip.position.set(-4.5, 3.2, -7.2);
  rimStrip.lookAt(0, 0, 0);
  envScene.add(rimStrip);

  // Broad frontal overcast sky reflection card so anatomical torso/arms/thighs catch crisp highlights
  const frontCard = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 7),
    new THREE.MeshBasicMaterial({ color: 0x9aa4b0, side: THREE.DoubleSide })
  );
  frontCard.position.set(0.8, 2.6, 8.5);
  frontCard.lookAt(0, 0, 0);
  envScene.add(frontCard);

  // Low oblique side fill cards so vertical armor bevels on legs & forearms catch soft cool gradients
  for (const sx of [-5.5, 5.5]) {
    const sideCard = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 6),
      new THREE.MeshBasicMaterial({ color: 0x4c5868, side: THREE.DoubleSide })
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

  const armorMicroTex = setupTileTex('./assets/textures/armor-carbon-micro.jpg?v=1', 3.5, 3.5, true);
  const titaniumTex = setupTileTex('./assets/textures/titanium-brushed.jpg?v=1', 3.0, 3.0, true);
  const woolTex = setupTileTex('./assets/textures/waxed-canvas.jpg?v=1', 6.0, 6.0, true);
  const feltTex = setupTileTex('./assets/textures/weathered-felt.jpg?v=1', 3.2, 3.2, true);

  const lacquer = new THREE.MeshPhysicalMaterial({
    color: 0x383e48,
    map: armorMicroTex,
    roughnessMap: armorMicroTex,
    metalness: 0.56,
    roughness: 0.36,
    clearcoat: 0.40,
    clearcoatRoughness: 0.18,
    bumpMap: armorMicroTex,
    bumpScale: 0.015,
    envMap,
    envMapIntensity: 1.65,
  });

  const hatLacquer = new THREE.MeshPhysicalMaterial({
    color: 0x524942,
    map: feltTex,
    bumpMap: feltTex,
    bumpScale: 0.024,
    metalness: 0.0,
    roughness: 0.93,
    clearcoat: 0.04,
    clearcoatRoughness: 0.55,
    sheen: 0.60,
    sheenRoughness: 0.70,
    sheenColor: new THREE.Color(0x706a65),
    envMap,
    envMapIntensity: 0.65,
    side: THREE.DoubleSide,
  });

  const titanium = new THREE.MeshStandardMaterial({
    color: 0xa2aab4,
    map: titaniumTex,
    metalness: 0.90,
    roughness: 0.30,
    roughnessMap: titaniumTex,
    bumpMap: titaniumTex,
    bumpScale: 0.012,
    envMap,
    envMapIntensity: 1.40,
  });

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x424a56,
    map: titaniumTex,
    bumpMap: titaniumTex,
    bumpScale: 0.010,
    metalness: 0.78,
    roughness: 0.38,
    envMap,
    envMapIntensity: 1.28,
  });

  // Matte weathered waxed-cotton storm canvas longcoat
  const wool = new THREE.MeshPhysicalMaterial({
    color: 0x464c54,
    map: woolTex,
    roughnessMap: woolTex,
    metalness: 0.02,
    roughness: 0.89,
    clearcoat: 0.05,
    clearcoatRoughness: 0.48,
    sheen: 0.55,
    sheenRoughness: 0.64,
    sheenColor: new THREE.Color(0x6a7480),
    bumpMap: woolTex,
    bumpScale: 0.028,
    envMap,
    envMapIntensity: 0.72,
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
        float core = pow(clamp(hy, 0.0, 1.0), 1.6) * pow(clamp(hx, 0.0, 1.0), 0.55);
        float hot = pow(clamp(hy, 0.0, 1.0), 3.6) * pow(clamp(hx, 0.0, 1.0), 1.1);
        vec3 deep = vec3(0.28, 0.015, 0.012);
        vec3 mid = vec3(1.0, 0.13, 0.07);
        vec3 bright = vec3(1.0, 0.48, 0.34);
        vec3 col = mix(deep, mid, core) + bright * hot * (0.55 + uBoost * 0.95);
        col *= (1.0 + uBoost * 0.45);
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
    color: 0xf4faff,
    metalness: 0.0,
    roughness: 0.01,
    transmission: 0.96,
    ior: 1.333,
    thickness: 0.08,
    envMap,
    envMapIntensity: 2.2,
    transparent: true,
    opacity: 0.9,
  });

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
    setWetness(wetness) {
      const w = THREE.MathUtils.clamp(wetness, 0, 1);
      lacquer.roughness = THREE.MathUtils.lerp(0.38, 0.25, w);
      lacquer.clearcoatRoughness = THREE.MathUtils.lerp(0.22, 0.13, w);
      lacquer.bumpScale = 0.012 + w * 0.008;
      hatLacquer.roughness = THREE.MathUtils.lerp(0.94, 0.84, w);
      hatLacquer.clearcoat = THREE.MathUtils.lerp(0.0, 0.12, w);
      hatLacquer.clearcoatRoughness = THREE.MathUtils.lerp(0.65, 0.42, w);
      hatLacquer.bumpScale = 0.018 + w * 0.008;
      wool.roughness = THREE.MathUtils.lerp(0.90, 0.80, w);
      wool.clearcoat = THREE.MathUtils.lerp(0.02, 0.10, w);
      wool.sheen = THREE.MathUtils.lerp(0.45, 0.58, w);
    },
    dispose() {
      pmrem.dispose();
      envMap.dispose();
      wetBumpTex.dispose();
      armorMicroTex.dispose();
      titaniumTex.dispose();
      feltTex.dispose();
      woolTex.dispose();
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
      ].forEach((m) => m.dispose());
    },
  };
}
