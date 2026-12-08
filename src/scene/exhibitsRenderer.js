import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createMetazestaMaterials } from './materials.js';

/**
 * Helper to build monolithic beveled 3D architectural letter extrusions for OPEN.
 */
function extrudeLetter(shape, depth = 0.065) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.013,
    bevelSize: 0.010,
    bevelSegments: 4,
    curveSegments: 32,
  });
}

function buildLetterP() {
  const s = new THREE.Shape();
  const h = 1.12;
  const t = 0.064;
  const rOut = 0.32;
  const rIn = rOut - t;
  const cx = 0.08;
  const cy = h * 0.5 - rOut;

  // Outer profile clockwise
  s.moveTo(-0.24, -h * 0.5);
  s.lineTo(-0.24, h * 0.5);
  s.lineTo(cx, h * 0.5);
  s.absarc(cx, cy, rOut, Math.PI * 0.5, -Math.PI * 0.5, true);
  s.lineTo(-0.24 + t, cy - rOut);
  s.lineTo(-0.24 + t, -h * 0.5);
  s.closePath();

  // Inner counter hole
  const hole = new THREE.Path();
  hole.moveTo(-0.24 + t, cy + rIn);
  hole.lineTo(cx, cy + rIn);
  hole.absarc(cx, cy, rIn, Math.PI * 0.5, -Math.PI * 0.5, true);
  hole.lineTo(-0.24 + t, cy - rIn);
  hole.closePath();
  s.holes.push(hole);

  return extrudeLetter(s);
}

function buildLetterE() {
  const s = new THREE.Shape();
  const h = 1.12;
  const w = 0.64;
  const t = 0.064;
  s.moveTo(-w * 0.5, -h * 0.5);
  s.lineTo(-w * 0.5, h * 0.5);
  s.lineTo(w * 0.5, h * 0.5);
  s.lineTo(w * 0.5, h * 0.5 - t);
  s.lineTo(-w * 0.5 + t, h * 0.5 - t);
  s.lineTo(-w * 0.5 + t, t * 0.5);
  s.lineTo(w * 0.42, t * 0.5);
  s.lineTo(w * 0.42, -t * 0.5);
  s.lineTo(-w * 0.5 + t, -t * 0.5);
  s.lineTo(-w * 0.5 + t, -h * 0.5 + t);
  s.lineTo(w * 0.5, -h * 0.5 + t);
  s.lineTo(w * 0.5, -h * 0.5);
  s.closePath();
  return extrudeLetter(s);
}

function buildLetterN() {
  const s = new THREE.Shape();
  const h = 1.12;
  const w = 0.70;
  const t = 0.064;
  s.moveTo(-w * 0.5, -h * 0.5);
  s.lineTo(-w * 0.5, h * 0.5);
  s.lineTo(-w * 0.5 + t * 1.1, h * 0.5);
  s.lineTo(w * 0.5 - t, -h * 0.5 + t * 2.1);
  s.lineTo(w * 0.5 - t, h * 0.5);
  s.lineTo(w * 0.5, h * 0.5);
  s.lineTo(w * 0.5, -h * 0.5);
  s.lineTo(w * 0.5 - t * 1.1, -h * 0.5);
  s.lineTo(-w * 0.5 + t, h * 0.5 - t * 2.1);
  s.lineTo(-w * 0.5 + t, -h * 0.5);
  s.closePath();
  return extrudeLetter(s);
}

/**
 * Renders the continuous 3D chapter exhibits (#story, #witnesses, #open)
 * onto a single fixed transparent WebGL canvas using scissor-clipped viewports
 * so only visible sections consume GPU work.
 */
export function createExhibitsRenderer(canvas, sections) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);

  const materials = createMetazestaMaterials(renderer);
  const gltfLoader = new GLTFLoader();
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  // =========================================================================
  // EXHIBIT 1: #story — Sculpted Blender Exploded Shell Assembly + Survey
  // =========================================================================
  const storyScene = new THREE.Scene();
  const storyCam = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
  storyCam.position.set(0.10, 0.15, 4.9);

  storyScene.add(new THREE.AmbientLight(0xd9dde0, 1.05));

  const storyKey = new THREE.DirectionalLight(0xffffff, 2.6);
  storyKey.position.set(-2.8, 3.8, 4.4);
  storyKey.castShadow = true;
  storyKey.shadow.mapSize.set(1024, 1024);
  storyKey.shadow.camera.near = 0.5;
  storyKey.shadow.camera.far = 14;
  storyKey.shadow.camera.left = -2.6;
  storyKey.shadow.camera.right = 2.6;
  storyKey.shadow.camera.top = 2.6;
  storyKey.shadow.camera.bottom = -2.6;
  storyKey.shadow.bias = -0.0005;
  storyScene.add(storyKey);

  const storyRim = new THREE.DirectionalLight(0xd0d8e0, 1.35);
  storyRim.position.set(3.2, -1.5, 2.5);
  storyScene.add(storyRim);

  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9),
    new THREE.ShadowMaterial({ opacity: 0.22 })
  );
  shadowCatcher.position.set(0.35, 0, -1.2);
  shadowCatcher.receiveShadow = true;
  storyScene.add(shadowCatcher);

  const storyGroup = new THREE.Group();
  storyGroup.position.set(0.18, -0.06, 0);
  storyScene.add(storyGroup);

  const surveyFront = { value: 0.5 };
  const surveyMat = new THREE.ShaderMaterial({
    uniforms: { uFront: surveyFront },
    transparent: true,
    depthWrite: false,
    wireframe: true,
    vertexShader: `
      varying float vSurveyCoord;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vSurveyCoord = (wp.y * 0.72 + wp.x * 0.45) * 0.5 + 0.5;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uFront;
      varying float vSurveyCoord;
      void main() {
        float dist = abs(vSurveyCoord - uFront);
        float band = exp(-pow(dist / 0.13, 2.0));
        if (band < 0.03) discard;
        gl_FragColor = vec4(0.98, 0.31, 0.26, band * 0.46);
      }
    `,
  });

  let fanLayer = null;
  let cageLayer = null;
  let shellLayer = null;

  gltfLoader.load('./assets/story-shell.glb', (gltf) => {
    const root = gltf.scene;
    const matMap = {
      Mat_Lacquer: materials.lacquer,
      Mat_Titanium: materials.titanium,
      Mat_PleatedWool: materials.wool,
    };

    const fan = root.getObjectByName('StoryCollarFan');
    const cage = root.getObjectByName('StoryTitaniumCage');
    const shell = root.getObjectByName('StoryChinShell');

    const attachSurvey = (groupNode, defaultMat, forceDoubleSide = false) => {
      const meshes = [];
      groupNode.traverse((c) => {
        if (c.isMesh) meshes.push(c);
      });
      for (const c of meshes) {
        c.material = matMap[c.material?.name] || defaultMat;
        if (forceDoubleSide) c.material.side = THREE.DoubleSide;
        c.castShadow = true;
        c.add(new THREE.Mesh(c.geometry, surveyMat));
      }
    };

    if (fan) {
      attachSurvey(fan, materials.wool);
      fanLayer = new THREE.Group();
      fanLayer.add(fan);
      fanLayer.scale.setScalar(0.84);
      fanLayer.position.set(0.76, 0.44, -0.35);
      fanLayer.rotation.set(0.32, -0.25, 0.42);
      storyGroup.add(fanLayer);
    }

    if (cage) {
      attachSurvey(cage, materials.titanium);
      cageLayer = new THREE.Group();
      cageLayer.add(cage);
      cageLayer.position.set(0.22, 0.04, 0.10);
      cageLayer.rotation.set(0.14, -0.30, -0.04);
      storyGroup.add(cageLayer);
    }

    if (shell) {
      attachSurvey(shell, materials.lacquer, true);
      shellLayer = new THREE.Group();
      shellLayer.add(shell);
      shellLayer.position.set(-0.32, -0.50, 0.36);
      shellLayer.rotation.set(0.22, 0.32, 0.12);
      storyGroup.add(shellLayer);
    }
  });

  // =========================================================================
  // EXHIBIT 2: #witnesses — Beveled Jewel-Cut Crystal Prism Shards
  // =========================================================================
  const witnessScene = new THREE.Scene();
  const witnessCam = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
  witnessCam.position.set(0, 0.04, 5.2);

  witnessScene.add(new THREE.AmbientLight(0xffffff, 1.1));

  const witnessKey = new THREE.DirectionalLight(0xffffff, 2.8);
  witnessKey.position.set(-2.6, 3.4, 4.4);
  witnessKey.castShadow = true;
  witnessKey.shadow.mapSize.set(1024, 1024);
  witnessKey.shadow.camera.near = 0.5;
  witnessKey.shadow.camera.far = 14;
  witnessKey.shadow.camera.left = -2.2;
  witnessKey.shadow.camera.right = 2.2;
  witnessKey.shadow.camera.top = 2.2;
  witnessKey.shadow.camera.bottom = -2.2;
  witnessScene.add(witnessKey);

  const texLoader = new THREE.TextureLoader();
  const prismBackdropTex = texLoader.load('./assets/plate-057-ryujin.png');
  prismBackdropTex.colorSpace = THREE.SRGBColorSpace;

  const witnessShadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 6),
    new THREE.ShadowMaterial({ opacity: 0.20 })
  );
  witnessShadowPlane.position.set(2.25, 0, -1.35);
  witnessShadowPlane.receiveShadow = true;
  witnessScene.add(witnessShadowPlane);

  // Subtle white caustic flare glow behind the prism on the seam
  const causticMat = new THREE.ShaderMaterial({
    uniforms: { uSpread: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uSpread;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p);
        float edgeMask = smoothstep(0.48, 0.14, r);
        float streak1 = exp(-pow(p.y * 8.0 + p.x * 3.5, 2.0)) * exp(-r * 5.0);
        float streak2 = exp(-pow(p.y * 6.0 - p.x * 5.0, 2.0)) * exp(-r * 5.2);
        float core = exp(-dot(p, p) * 22.0);
        float a = (streak1 * 0.42 + streak2 * 0.32 + core * 0.44) * edgeMask * (uSpread * 0.35);
        gl_FragColor = vec4(1.0, 0.99, 0.98, a);
      }
    `,
  });
  const causticPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), causticMat);
  causticPlane.position.set(0.28, 0.02, -1.1);
  witnessScene.add(causticPlane);

  const crystalMat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: prismBackdropTex },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vViewDir = normalize(-mv.xyz);
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        vec3 R = refract(-V, N, 1.0 / 1.56);
        // Zoomed specimen crop centering on Ash Veil's crimson visor & titanium ear drum
        vec2 uv = vec2(0.56, 0.50) + vWorldPos.xy * 0.24 + R.xy * 0.16;
        vec2 disp = R.xy * 0.015;
        vec3 refracted = vec3(
          texture2D(uTex, clamp(uv + disp, 0.04, 0.96)).r,
          texture2D(uTex, clamp(uv, 0.04, 0.96)).g,
          texture2D(uTex, clamp(uv - disp, 0.04, 0.96)).b
        );
        // Dark obsidian tint + razor-sharp crystal Fresnel & specular bevel edges
        float fresnel = 0.08 + 0.92 * pow(1.0 - max(0.0, dot(N, V)), 2.5);
        vec3 L = normalize(vec3(-0.55, 0.72, 0.85));
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), 56.0);
        vec3 col = mix(refracted * 1.12, vec3(0.92, 0.96, 1.0), fresnel * 0.54);
        col += vec3(1.0, 0.98, 0.96) * spec * 1.05;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const prismGroup = new THREE.Group();
  prismGroup.scale.setScalar(0.84);
  witnessScene.add(prismGroup);

  const shardTransforms = [
    { restPos: new THREE.Vector3(0, 0, 0), splitPos: new THREE.Vector3(-0.12, 0.42, 0.16), splitRot: new THREE.Euler(-0.18, 0.45, 0.24) },
    { restPos: new THREE.Vector3(0, 0, 0), splitPos: new THREE.Vector3(-0.44, 0.04, 0.24), splitRot: new THREE.Euler(0.32, -0.35, 0.34) },
    { restPos: new THREE.Vector3(0, 0, 0), splitPos: new THREE.Vector3(0.46, -0.08, 0.18), splitRot: new THREE.Euler(-0.28, -0.52, -0.32) },
    { restPos: new THREE.Vector3(0, 0, 0), splitPos: new THREE.Vector3(-0.14, -0.44, 0.12), splitRot: new THREE.Euler(0.24, 0.48, -0.26) },
  ];

  const shardMeshes = [];
  gltfLoader.load('./assets/witness-prism.glb', (gltf) => {
    for (let i = 0; i < 4; i++) {
      const shard = gltf.scene.getObjectByName(`Shard_${i}`);
      if (!shard) continue;
      shard.traverse((c) => {
        if (c.isMesh) {
          c.material = crystalMat;
          c.castShadow = true;
        }
      });
      prismGroup.add(shard);
      shardMeshes.push({ mesh: shard, spec: shardTransforms[i] });
    }
  });

  let prismSeparated = false;
  let prismSepBlend = 0;

  // =========================================================================
  // EXHIBIT 3: #open — Chiaroscuro Wet-Crimson Room & Monolithic Extruded OPEN
  // =========================================================================
  const openScene = new THREE.Scene();
  const openCam = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
  openCam.position.set(0, 0.05, 5.4);

  openScene.add(new THREE.AmbientLight(0x8a1c19, 0.95));

  const openKey = new THREE.DirectionalLight(0xffbca8, 2.35);
  openKey.position.set(3.0, 3.4, 4.2);
  openScene.add(openKey);

  const openRim = new THREE.DirectionalLight(0xff4a38, 1.15);
  openRim.position.set(-2.5, -1.2, 2.8);
  openScene.add(openRim);

  // Painterly smoky wet-crimson wall & soft reflective floor (no harsh seam line)
  const openRoomMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        return noise(p) * 0.55 + noise(p * 2.1 + 3.1) * 0.30 + noise(p * 4.3 + 7.4) * 0.15;
      }
      void main() {
        float horizon = 0.28;
        vec3 darkOxblood = vec3(0.11, 0.014, 0.018);
        vec3 deepCrimson = vec3(0.46, 0.09, 0.085);
        vec3 brightSmoke = vec3(0.72, 0.26, 0.22);

        float smoke = fbm(vec2(vUv.x * 2.6 + uTime * 0.02, vUv.y * 2.2 - uTime * 0.015));
        float keyGlow = exp(-length((vUv - vec2(0.76, 0.72)) * vec2(1.0, 1.2)) * 2.0);
        vec3 wall = mix(darkOxblood, deepCrimson, keyGlow * 0.65 + smoke * 0.45);
        wall += brightSmoke * pow(keyGlow * smoke, 1.35) * 0.65;

        // Soft floor blend near y = horizon
        float floorMask = 1.0 - smoothstep(horizon - 0.045, horizon + 0.025, vUv.y);
        if (floorMask > 0.001) {
          float depth = max(0.0, (horizon - vUv.y) / horizon);
          float ripple = sin(vUv.y * 165.0 + uTime * 2.2 + smoke * 5.0) * 0.035 * (1.0 - depth);
          float oRefl = exp(-pow((vUv.x - 0.24) / 0.085, 2.0)) * (0.45 + ripple);
          float lightPool = exp(-pow((vUv.x - 0.55) / 0.45, 2.0)) * (1.0 - depth * 0.7);
          vec3 floorCol = mix(deepCrimson * 0.72, darkOxblood, pow(depth, 0.72));
          floorCol += vec3(0.78, 0.28, 0.25) * (oRefl * 0.8 + lightPool * 0.25);
          wall = mix(wall, floorCol, floorMask);
        }
        gl_FragColor = vec4(wall, 1.0);
      }
    `,
  });
  const openBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), openRoomMat);
  openBackdrop.frustumCulled = false;
  openBackdrop.renderOrder = -5;
  openScene.add(openBackdrop);

  const openGroup = new THREE.Group();
  openScene.add(openGroup);

  // Stormy night portal inside the "O"
  const portalMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        if (r > 1.0) discard;
        float cloud = noise(vec2(vUv.x * 4.0 + uTime * 0.07, vUv.y * 3.5));
        float mist = noise(vec2(vUv.x * 9.0 - uTime * 0.12, vUv.y * 7.0));
        vec3 nightSky = mix(vec3(0.03, 0.045, 0.07), vec3(0.24, 0.29, 0.33), smoothstep(0.15, 0.65, 1.0 - vUv.y) * 0.65 + cloud * 0.42);
        float moon = exp(-length((vUv - vec2(0.5, 0.36)) * vec2(1.1, 1.7)) * 4.5);
        nightSky += vec3(0.82, 0.85, 0.82) * moon * (0.58 + 0.42 * mist);
        float rim = smoothstep(0.72, 1.0, r);
        nightSky = mix(nightSky, vec3(0.015, 0.015, 0.02), rim * 0.9);
        gl_FragColor = vec4(nightSky, 1.0);
      }
    `,
  });
  const portalDisc = new THREE.Mesh(new THREE.CircleGeometry(0.56, 48), portalMat);
  portalDisc.position.set(-1.58, 0.06, -0.05);
  openGroup.add(portalDisc);

  // Beveled dark-crimson/obsidian "O" ring
  const oRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.57, 0.068, 20, 64),
    materials.lacquer
  );
  oRing.position.set(-1.58, 0.06, 0.02);
  openGroup.add(oRing);

  const oInnerCrimsonRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.532, 0.018, 12, 64),
    materials.crimsonSeam
  );
  oInnerCrimsonRim.position.set(-1.58, 0.06, 0.05);
  openGroup.add(oInnerCrimsonRim);

  // Monolithic beveled extruded P E N meshes
  const strokeMat = new THREE.MeshPhysicalMaterial({
    color: 0x07090b,
    metalness: 0.36,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMap: materials.envMap,
    envMapIntensity: 1.65,
  });

  const pGeo = buildLetterP();
  const eGeo = buildLetterE();
  const nGeo = buildLetterN();

  const meshP = new THREE.Mesh(pGeo, strokeMat);
  meshP.position.set(-0.46, 0.06, -0.02);
  const meshE = new THREE.Mesh(eGeo, strokeMat);
  meshE.position.set(0.62, 0.06, -0.02);
  const meshN = new THREE.Mesh(nGeo, strokeMat);
  meshN.position.set(1.68, 0.06, -0.02);
  openGroup.add(meshP, meshE, meshN);

  // Micro dripping water beads falling delicately from the bottom rim of the "O"
  const openDrips = [];
  const openDripGeo = new THREE.SphereGeometry(0.011, 8, 8);
  for (let i = 0; i < 16; i++) {
    const bead = new THREE.Mesh(openDripGeo, materials.waterBead);
    const angle = THREE.MathUtils.lerp(-Math.PI * 0.72, -Math.PI * 0.28, i / 15);
    openGroup.add(bead);
    openDrips.push({
      mesh: bead,
      startX: -1.58 + Math.cos(angle) * 0.56,
      startY: 0.06 + Math.sin(angle) * 0.56,
      phase: (i * 0.43) % 1,
      speed: 0.44 + (i % 5) * 0.08,
    });
  }

  // --- Shared Resize & Render Loop ---
  let cssWidth = window.innerWidth;
  let cssHeight = window.innerHeight;
  let pointerX = 0;
  let pointerY = 0;
  let smoothX = 0;
  let smoothY = 0;
  let lastNow = performance.now();
  let time = 0;
  let animId = 0;
  let disposed = false;
  let hasClearedEmpty = false;

  function isSectionVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return !(rect.bottom < 0 || rect.top > cssHeight || rect.height < 2 || rect.width < 2);
  }

  function resize() {
    cssWidth = window.innerWidth;
    cssHeight = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(cssWidth, cssHeight, false);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', (e) => {
    pointerX = (e.clientX / Math.max(1, cssWidth)) * 2 - 1;
    pointerY = -((e.clientY / Math.max(1, cssHeight)) * 2 - 1);
  });
  resize();

  function renderSection(el, scene, cam, setupFn) {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > cssHeight || rect.height < 2 || rect.width < 2) return;

    const visibleTop = Math.max(0, rect.top);
    const visibleBottom = Math.min(cssHeight, rect.bottom);
    const h = visibleBottom - visibleTop;
    if (h <= 1) return;

    const yBottom = cssHeight - rect.bottom;
    const fullH = rect.height;
    const fullW = rect.width;

    cam.aspect = fullW / fullH;
    cam.updateProjectionMatrix();

    setupFn(rect);

    renderer.setScissorTest(true);
    renderer.setViewport(rect.left, yBottom, fullW, fullH);
    renderer.setScissor(
      Math.max(0, rect.left),
      Math.max(0, cssHeight - visibleBottom),
      Math.min(cssWidth, rect.right) - Math.max(0, rect.left),
      h
    );
    renderer.render(scene, cam);
  }

  function frame(now) {
    if (disposed) return;
    animId = requestAnimationFrame(frame);
    if (document.hidden) {
      lastNow = now;
      return;
    }

    const rawDt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    const reduced = reducedQuery.matches;
    const dt = reduced ? 0 : rawDt;
    time += dt;

    smoothX += (pointerX - smoothX) * (1 - Math.exp(-rawDt * 5));
    smoothY += (pointerY - smoothY) * (1 - Math.exp(-rawDt * 5));

    const anyVisible =
      isSectionVisible(sections.story) ||
      isSectionVisible(sections.witnesses) ||
      isSectionVisible(sections.open);

    if (!anyVisible) {
      if (!hasClearedEmpty) {
        renderer.setScissorTest(false);
        renderer.clear(true, true, false);
        hasClearedEmpty = true;
      }
      return;
    }
    hasClearedEmpty = false;

    renderer.setScissorTest(false);
    renderer.clear(true, true, false);

    // 1) Story Exhibit
    renderSection(sections.story, storyScene, storyCam, (rect) => {
      const progress = THREE.MathUtils.clamp(
        (cssHeight - rect.top) / (cssHeight + rect.height),
        0,
        1
      );
      const explode = reduced ? 0.5 : progress;
      surveyFront.value = reduced ? 0.5 : progress * 1.15 - 0.05;
      storyCam.position.z = rect.width < 760 ? 6.4 : 4.9;

      if (fanLayer) {
        fanLayer.position.set(0.74 + explode * 0.12, 0.42 + explode * 0.12, -0.35);
        fanLayer.rotation.y = -0.25 + smoothX * 0.12 + explode * 0.18;
      }
      if (cageLayer) {
        cageLayer.position.set(0.22, 0.04 + Math.sin(progress * Math.PI) * 0.05, 0.10 + explode * 0.10);
        cageLayer.rotation.y = -0.30 + smoothX * 0.16 + (explode - 0.5) * 0.25;
      }
      if (shellLayer) {
        shellLayer.position.set(-0.30 - explode * 0.08, -0.48 - explode * 0.14, 0.36 + explode * 0.14);
        shellLayer.rotation.y = 0.32 + smoothX * 0.18 + (explode - 0.5) * 0.22;
      }
    });

    // 2) Witnesses Crystal Prism Exhibit
    renderSection(sections.witnesses, witnessScene, witnessCam, (rect) => {
      const progress = THREE.MathUtils.clamp(
        (cssHeight - rect.top) / (cssHeight + rect.height),
        0,
        1
      );
      const scrollFracture = THREE.MathUtils.smoothstep(progress, 0.62, 0.96) * 0.55;
      const targetSep = prismSeparated ? 1 : scrollFracture;
      prismSepBlend += (targetSep - prismSepBlend) * (reduced ? 1 : 1 - Math.exp(-rawDt * 6.5));
      causticMat.uniforms.uSpread.value = prismSepBlend;

      witnessCam.position.z = rect.width < 760 ? 6.4 : 5.2;

      prismGroup.rotation.y = smoothX * 0.16 + Math.sin(time * 0.55) * 0.05;
      prismGroup.rotation.x = smoothY * 0.08;

      for (const { mesh, spec } of shardMeshes) {
        mesh.position.lerpVectors(spec.restPos, spec.splitPos, prismSepBlend);
        mesh.rotation.x = THREE.MathUtils.lerp(0, spec.splitRot.x, prismSepBlend);
        mesh.rotation.y = THREE.MathUtils.lerp(0, spec.splitRot.y, prismSepBlend);
        mesh.rotation.z = THREE.MathUtils.lerp(0, spec.splitRot.z, prismSepBlend);
      }
    });

    // 3) Open Closing Doorway Exhibit
    renderSection(sections.open, openScene, openCam, (rect) => {
      openRoomMat.uniforms.uTime.value = time;
      portalMat.uniforms.uTime.value = time;
      openCam.position.z = rect.width < 760 ? 7.6 : 5.4;
      openCam.position.x = smoothX * 0.14;
      openCam.position.y = 0.05 + smoothY * 0.07;
      openCam.lookAt(0, 0.05, 0);

      for (const d of openDrips) {
        const cyc = (time * d.speed + d.phase) % 1;
        const fall = cyc > 0.45 ? Math.pow((cyc - 0.45) / 0.55, 2) * 0.85 : 0;
        const swell = Math.min(1, cyc / 0.45);
        d.mesh.position.set(d.startX, d.startY - swell * 0.02 - fall, 0.04);
        const s = (0.55 + 0.45 * swell) * (cyc > 0.92 ? 1 - (cyc - 0.92) / 0.08 : 1);
        d.mesh.scale.set(s, s * (1.3 + fall * 2.2), s);
      }
    });
  }

  animId = requestAnimationFrame(frame);

  return {
    setPrismSeparated(val) {
      prismSeparated = Boolean(val);
    },
    isPrismSeparated() {
      return prismSeparated;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      surveyMat.dispose();
      causticMat.dispose();
      crystalMat.dispose();
      prismBackdropTex.dispose();
      openRoomMat.dispose();
      portalMat.dispose();
      strokeMat.dispose();
      pGeo.dispose();
      eGeo.dispose();
      nGeo.dispose();
      openDripGeo.dispose();
      materials.dispose();
      renderer.dispose();
    },
  };
}
