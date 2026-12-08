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

  // Brushed titanium anisotropic grain texture
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 256;
  metalCanvas.height = 256;
  const mCtx = metalCanvas.getContext('2d');
  mCtx.fillStyle = '#888888';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = Math.floor(105 + rand() * 52);
    mCtx.fillStyle = `rgb(${v},${v},${v})`;
    mCtx.fillRect(0, y, 256, 1);
  }
  const metalRoughTex = new THREE.CanvasTexture(metalCanvas);
  metalRoughTex.wrapS = THREE.RepeatWrapping;
  metalRoughTex.wrapT = THREE.RepeatWrapping;
  metalRoughTex.repeat.set(4, 4);

  // 512x512 fibrous procedural wool-felt grain (normalized ~205 luminance so color * map = weathered #262321)
  const feltCanvas = document.createElement('canvas');
  feltCanvas.width = 512;
  feltCanvas.height = 512;
  const fCtx = feltCanvas.getContext('2d');
  fCtx.fillStyle = '#cec6c0';
  fCtx.fillRect(0, 0, 512, 512);
  // Soft organic mottled felt clouding
  for (let i = 0; i < 240; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 14 + rand() * 36;
    const delta = (rand() - 0.5) * 44;
    const cr = THREE.MathUtils.clamp(Math.round(206 + delta), 145, 245);
    const cg = THREE.MathUtils.clamp(Math.round(198 + delta * 0.95), 138, 238);
    const cb = THREE.MathUtils.clamp(Math.round(192 + delta * 0.9), 132, 232);
    const g = fCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${cr},${cg},${cb},0.28)`);
    g.addColorStop(1, `rgba(${cr},${cg},${cb},0.0)`);
    fCtx.fillStyle = g;
    fCtx.beginPath();
    fCtx.arc(x, y, r, 0, Math.PI * 2);
    fCtx.fill();
  }
  // Fine multi-angle organic wool fibers
  fCtx.lineWidth = 0.95;
  for (let i = 0; i < 7200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 2.0 + rand() * 5.8;
    const ang = rand() * Math.PI * 2;
    const lum = (rand() - 0.45) * 76;
    const cr = THREE.MathUtils.clamp(Math.round(206 + lum), 120, 250);
    const cg = THREE.MathUtils.clamp(Math.round(198 + lum * 0.95), 115, 245);
    const cb = THREE.MathUtils.clamp(Math.round(192 + lum * 0.9), 110, 240);
    fCtx.strokeStyle = `rgba(${cr},${cg},${cb},0.48)`;
    fCtx.beginPath();
    fCtx.moveTo(x, y);
    fCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    fCtx.stroke();
  }
  const feltTex = new THREE.CanvasTexture(feltCanvas);
  feltTex.wrapS = THREE.RepeatWrapping;
  feltTex.wrapT = THREE.RepeatWrapping;
  feltTex.repeat.set(3, 3);
  feltTex.colorSpace = THREE.SRGBColorSpace;

  // 1024x1024 matte weathered waxed-cotton canvas texture (normalized ~208 luminance so color * map = #23272d)
  const woolCanvas = document.createElement('canvas');
  woolCanvas.width = 1024;
  woolCanvas.height = 1024;
  const woolCtx = woolCanvas.getContext('2d');
  const woolImg = woolCtx.createImageData(1024, 1024);
  const wData = woolImg.data;
  for (let y = 0; y < 1024; y++) {
    for (let x = 0; x < 1024; x++) {
      // Fine crisscross plain-weave canvas pattern
      const warp = ((x % 4) < 2) ? 10 : -10;
      const weft = ((y % 4) < 2) ? -8 : 8;
      const checker = (((x >> 1) + (y >> 1)) & 1) ? 14 : -14;
      const patina = Math.sin(x * 0.017 + Math.cos(y * 0.013) * 1.4) * 14.0
                   + Math.cos(y * 0.023 - Math.sin(x * 0.011) * 1.2) * 12.0;
      const grain = (rand() - 0.5) * 28;
      const base = 208 + warp * 0.65 + weft * 0.65 + checker + patina + grain;
      const idx = (y * 1024 + x) * 4;
      wData[idx] = THREE.MathUtils.clamp(Math.round(base), 130, 250);
      wData[idx + 1] = THREE.MathUtils.clamp(Math.round(base + 2), 132, 252);
      wData[idx + 2] = THREE.MathUtils.clamp(Math.round(base + 5), 135, 255);
      wData[idx + 3] = 255;
    }
  }
  woolCtx.putImageData(woolImg, 0, 0);
  // Subtle organic tonal patina & wax crease streaks
  for (let i = 0; i < 110; i++) {
    const x = rand() * 1024;
    const y = rand() * 1024;
    const len = 45 + rand() * 145;
    const ang = (rand() - 0.5) * 0.9 + Math.PI * 0.5;
    const bright = rand() > 0.5 ? 'rgba(242,246,250,0.16)' : 'rgba(120,126,134,0.18)';
    woolCtx.strokeStyle = bright;
    woolCtx.lineWidth = 1.6 + rand() * 3.8;
    woolCtx.beginPath();
    woolCtx.moveTo(x, y);
    woolCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    woolCtx.stroke();
  }
  // Scattered micro rain spots on waxed cotton
  for (let i = 0; i < 420; i++) {
    const x = rand() * 1024;
    const y = rand() * 1024;
    const r = 1.1 + rand() * 3.0;
    woolCtx.fillStyle = rand() > 0.35 ? 'rgba(95,100,108,0.34)' : 'rgba(240,245,250,0.20)';
    woolCtx.beginPath();
    woolCtx.ellipse(x, y, r, r * (1.0 + rand() * 0.45), rand() * Math.PI, 0, Math.PI * 2);
    woolCtx.fill();
  }
  const woolTex = new THREE.CanvasTexture(woolCanvas);
  woolTex.wrapS = THREE.RepeatWrapping;
  woolTex.wrapT = THREE.RepeatWrapping;
  woolTex.repeat.set(7, 7);
  woolTex.colorSpace = THREE.SRGBColorSpace;

  const lacquer = new THREE.MeshPhysicalMaterial({
    color: 0x1e232b,
    metalness: 0.48,
    roughness: 0.27,
    clearcoat: 0.45,
    clearcoatRoughness: 0.17,
    bumpMap: wetBumpTex,
    bumpScale: 0.008,
    envMap,
    envMapIntensity: 1.65,
  });

  const hatLacquer = new THREE.MeshPhysicalMaterial({
    color: 0x35302c,
    map: feltTex,
    bumpMap: feltTex,
    bumpScale: 0.018,
    metalness: 0.0,
    roughness: 0.92,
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
    color: 0x767e88,
    metalness: 0.88,
    roughness: 0.27,
    roughnessMap: metalRoughTex,
    bumpMap: metalRoughTex,
    bumpScale: 0.008,
    envMap,
    envMapIntensity: 1.35,
  });

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    metalness: 0.72,
    roughness: 0.34,
    envMap,
    envMapIntensity: 1.25,
  });

  // Matte weathered waxed-cotton storm canvas longcoat
  const wool = new THREE.MeshPhysicalMaterial({
    color: 0x2a2f36,
    map: woolTex,
    metalness: 0.02,
    roughness: 0.87,
    clearcoat: 0.05,
    clearcoatRoughness: 0.48,
    sheen: 0.55,
    sheenRoughness: 0.64,
    sheenColor: new THREE.Color(0x6a7480),
    bumpMap: woolTex,
    bumpScale: 0.026,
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
    crimsonSeam,
    waterBead,
    setWetness(wetness) {
      const w = THREE.MathUtils.clamp(wetness, 0, 1);
      lacquer.roughness = THREE.MathUtils.lerp(0.29, 0.20, w);
      lacquer.clearcoatRoughness = THREE.MathUtils.lerp(0.20, 0.12, w);
      lacquer.bumpScale = 0.004 + w * 0.006;
      hatLacquer.roughness = THREE.MathUtils.lerp(0.94, 0.84, w);
      hatLacquer.clearcoat = THREE.MathUtils.lerp(0.0, 0.12, w);
      hatLacquer.clearcoatRoughness = THREE.MathUtils.lerp(0.65, 0.42, w);
      hatLacquer.bumpScale = 0.014 + w * 0.008;
      wool.roughness = THREE.MathUtils.lerp(0.90, 0.80, w);
      wool.clearcoat = THREE.MathUtils.lerp(0.02, 0.10, w);
      wool.sheen = THREE.MathUtils.lerp(0.45, 0.58, w);
    },
    dispose() {
      pmrem.dispose();
      envMap.dispose();
      wetBumpTex.dispose();
      metalRoughTex.dispose();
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
        crimsonSeam,
        waterBead,
      ].forEach((m) => m.dispose());
    },
  };
}
