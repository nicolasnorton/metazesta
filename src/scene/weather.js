import * as THREE from 'three';
import { addSnow } from '../skills/snow.mjs';

export const LIGHTING_PRESETS = {
  sunrise: {
    label: 'Sunrise',
    isDark: false,
    zenith: new THREE.Color('#8898ae'),
    horizon: new THREE.Color('#ecd0b2'),
    sunColor: new THREE.Color('#ffd3a8'),
    sunPos: new THREE.Vector2(0.76, 0.44),
    keyColor: new THREE.Color('#ffd0a3'),
    keyIntensity: 2.85,
    keyPos: new THREE.Vector3(4.5, 4.2, 3.6),
    fillColor: new THREE.Color('#8fa8c2'),
    fillIntensity: 1.05,
    rimColor: new THREE.Color('#ffe0be'),
    rimIntensity: 2.15,
    fogColor: new THREE.Color('#cbb8ac'),
    ambientIntensity: 0.72,
    lightMix: new THREE.Vector3(1, 0, 0),
  },
  afternoon: {
    label: 'Afternoon',
    isDark: false,
    zenith: new THREE.Color('#cdd4d9'),
    horizon: new THREE.Color('#e6e8e7'),
    sunColor: new THREE.Color('#ffffff'),
    sunPos: new THREE.Vector2(0.66, 0.74),
    keyColor: new THREE.Color('#f7fafc'),
    keyIntensity: 2.65,
    keyPos: new THREE.Vector3(3.4, 5.6, 4.2),
    fillColor: new THREE.Color('#b6c2cc'),
    fillIntensity: 1.35,
    rimColor: new THREE.Color('#ffffff'),
    rimIntensity: 1.95,
    fogColor: new THREE.Color('#dde1e2'),
    ambientIntensity: 0.92,
    lightMix: new THREE.Vector3(0, 0, 0),
  },
  sunset: {
    label: 'Sunset',
    isDark: false,
    zenith: new THREE.Color('#6c5678'),
    horizon: new THREE.Color('#eab082'),
    sunColor: new THREE.Color('#ffac68'),
    sunPos: new THREE.Vector2(0.82, 0.36),
    keyColor: new THREE.Color('#ffb074'),
    keyIntensity: 3.05,
    keyPos: new THREE.Vector3(5.2, 2.8, 3.2),
    fillColor: new THREE.Color('#7f7598'),
    fillIntensity: 1.02,
    rimColor: new THREE.Color('#ffc492'),
    rimIntensity: 2.45,
    fogColor: new THREE.Color('#bd9385'),
    ambientIntensity: 0.68,
    lightMix: new THREE.Vector3(0, 1, 0),
  },
  night: {
    label: 'Night',
    isDark: true,
    zenith: new THREE.Color('#121c2b'),
    horizon: new THREE.Color('#25364c'),
    sunColor: new THREE.Color('#7aa3cc'),
    sunPos: new THREE.Vector2(0.72, 0.72),
    keyColor: new THREE.Color('#97bce3'),
    keyIntensity: 2.35,
    keyPos: new THREE.Vector3(3.6, 5.2, 3.8),
    fillColor: new THREE.Color('#27384d'),
    fillIntensity: 0.85,
    rimColor: new THREE.Color('#92c9ff'),
    rimIntensity: 2.85,
    fogColor: new THREE.Color('#1d2a3a'),
    ambientIntensity: 0.48,
    lightMix: new THREE.Vector3(0, 0, 1),
  },
};

export const WEATHER_PRESETS = {
  rain: { label: 'Rain', mix: new THREE.Vector4(1, 0, 0, 0), wind: 0.25 },
  snow: { label: 'Snow', mix: new THREE.Vector4(0, 1, 0, 0), wind: 0.62 },
  sandstorm: { label: 'Sandstorm', mix: new THREE.Vector4(0, 0, 1, 0), wind: 1.35 },
  clear: { label: 'Clear', mix: new THREE.Vector4(0, 0, 0, 1), wind: 0.12 },
};

/**
 * Creates the dynamic sky backdrop, studio lighting rig, falling rain streaks,
 * depth-occluded snow (via render-depth-snow skill), and windblown alkali sandstorm.
 */
export function createWeatherAndSky(scene) {
  // --- Fullscreen Atmospheric Sky Dome ---
  const skyUniforms = {
    uZenith: { value: LIGHTING_PRESETS.afternoon.zenith.clone() },
    uHorizon: { value: LIGHTING_PRESETS.afternoon.horizon.clone() },
    uSunColor: { value: LIGHTING_PRESETS.afternoon.sunColor.clone() },
    uSunPos: { value: LIGHTING_PRESETS.afternoon.sunPos.clone() },
    uTime: { value: 0 },
    uFullFigure: { value: 0 },
    uSnow: { value: 0 },
    uSand: { value: 0 },
    uNight: { value: 0 },
  };
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.9999, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith, uHorizon, uSunColor;
        uniform vec2 uSunPos;
        uniform float uTime, uFullFigure, uSnow, uSand, uNight;
        varying vec2 vUv;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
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
          float sum = 0.0;
          float amp = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            sum += amp * noise(p);
            p = rot * p * 2.05 + vec2(17.3, 9.1);
            amp *= 0.5;
          }
          return sum;
        }
        void main() {
          float h = smoothstep(0.05, 0.95, vUv.y);
          vec3 zen = mix(uZenith, vec3(0.66, 0.72, 0.78), uSnow * (1.0 - uNight) * 0.55);
          vec3 hor = mix(uHorizon, vec3(0.75, 0.80, 0.85), uSnow * (1.0 - uNight) * 0.55);
          vec3 sandZen = mix(vec3(0.64, 0.52, 0.40), vec3(0.16, 0.13, 0.11), uNight);
          vec3 sandHor = mix(vec3(0.78, 0.66, 0.51), vec3(0.24, 0.19, 0.15), uNight);
          zen = mix(zen, sandZen, uSand * 0.74);
          hor = mix(hor, sandHor, uSand * 0.78);
          vec3 col = mix(hor, zen, pow(h, 0.85));
          // 4-octave FBM drifting cloud & storm-mist / blowing alkali dust banks
          float drift = uTime * (0.014 + 0.048 * uSand);
          float bankA = fbm(vec2(vUv.x * (2.2 + uSand * 0.8) + drift, vUv.y * 1.9 + uTime * 0.004));
          float bankB = fbm(vec2(vUv.x * 4.4 - uTime * 0.020 + drift * 0.6, vUv.y * 3.6 - uTime * 0.006));
          col += (bankA * 0.62 + bankB * 0.38 - 0.5) * (0.095 + 0.065 * uSand);
          // Broad atmospheric sun/moon bloom (diffused slightly in dense sandstorm)
          float d = length((vUv - uSunPos) * vec2(1.4, 1.0));
          col += uSunColor * exp(-d * 3.2) * max(0.08, 0.36 - 0.14 * uSnow - 0.12 * uSand);
          // Luminous low horizon mist clearing fade in Full Figure mode
          float floorMist = (1.0 - smoothstep(0.0, 0.32, vUv.y)) * uFullFigure;
          vec3 mistTone = mix(hor + vec3(0.11, 0.13, 0.15), hor * 1.25 + vec3(0.02, 0.03, 0.05), uNight);
          col = mix(col, mistTone, floorMist * (0.72 + 0.14 * uSand));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  skyPlane.frustumCulled = false;
  skyPlane.renderOrder = -10;
  scene.add(skyPlane);

  // --- Lights ---
  const ambientLight = new THREE.AmbientLight(0xd8e0e6, 0.92);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xf7fafc, 2.65);
  keyLight.position.copy(LIGHTING_PRESETS.afternoon.keyPos);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xb6c2cc, 1.35);
  fillLight.position.set(-4.2, 1.4, 3.0);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, 1.9);
  rimLight.position.set(-2.5, 3.6, -4.5);
  scene.add(rimLight);

  // --- Rain Streaks (3D instanced quads) ---
  const rainCount = 1400;
  const rainGeo = new THREE.InstancedBufferGeometry();
  rainGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  rainGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const rainSeeds = new Float32Array(rainCount * 4);
  let s = 9183;
  const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < rainSeeds.length; i += 4) {
    rainSeeds[i] = rand();     // x
    rainSeeds[i + 1] = rand(); // y
    rainSeeds[i + 2] = rand(); // depth z
    rainSeeds[i + 3] = 0.65 + rand() * 0.7; // speed/length multiplier
  }
  rainGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(rainSeeds, 4));

  const rainUniforms = {
    uTime: { value: 0 },
    uAmount: { value: 1 },
    uWind: { value: 0.25 },
    uNight: { value: 0 },
    uFullFigure: { value: 0 },
  };
  const rainMesh = new THREE.Mesh(
    rainGeo,
    new THREE.ShaderMaterial({
      uniforms: rainUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime, uWind, uFullFigure;
        attribute vec4 seed;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vUv = position.xy + 0.5;
          float speed = (1.72 + seed.w * 1.05);
          float spanX = mix(0.88, 3.6, uFullFigure);
          float spanY = mix(0.68, 2.7, uFullFigure);
          float camY = mix(0.16, -0.62, uFullFigure);
          float y = (fract(seed.y - uTime * speed) * 2.0 - 1.0) * spanY + camY;
          float x = (fract(seed.x - uTime * speed * (0.10 + uWind * 0.14)) * 2.0 - 1.0) * spanX;
          float maxZ = mix(0.62, 3.6, uFullFigure);
          float z = mix(-2.6, maxZ, seed.z);
          float tilt = -0.10 - uWind * 0.08;
          vec3 center = vec3(x, y, z);
          float width = mix(0.0014, 0.0040, uFullFigure) * (0.65 + 0.55 * seed.z);
          float len = mix(0.085, 0.34, uFullFigure) * (0.72 + 0.60 * seed.w);
          vec2 local = vec2(position.x * width, position.y * len);
          float c = cos(tilt), sn = sin(tilt);
          vec2 rot = vec2(local.x * c - local.y * sn, local.x * sn + local.y * c);
          vAlpha = (0.16 + 0.28 * seed.z) * (1.0 - smoothstep(spanY * 0.72, spanY, abs(y - camY)));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(center.xy + rot, center.z, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uAmount, uNight;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          float core = exp(-pow((vUv.x - 0.5) * 3.0, 2.0));
          float taper = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
          vec3 col = mix(vec3(0.95, 0.98, 1.0), vec3(0.76, 0.90, 1.0), uNight);
          float nightBoost = mix(1.0, 1.75, uNight);
          gl_FragColor = vec4(col, core * taper * vAlpha * uAmount * nightBoost);
        }
      `,
    })
  );
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 6;
  scene.add(rainMesh);

  // --- Foreground Lens Bokeh Raindrops (Crisp Exuvia-Style Refractive Water Pearls) ---
  const fgDropCount = 56;
  const fgDropGeo = new THREE.InstancedBufferGeometry();
  fgDropGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  fgDropGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const fgSeeds = new Float32Array(fgDropCount * 4);
  for (let i = 0; i < fgSeeds.length; i += 4) {
    fgSeeds[i] = rand();
    fgSeeds[i + 1] = rand();
    fgSeeds[i + 2] = rand();
    fgSeeds[i + 3] = 0.7 + rand() * 0.75;
  }
  fgDropGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(fgSeeds, 4));
  const fgDropUniforms = {
    uTime: { value: 0 },
    uAmount: { value: 1 },
    uWind: { value: 0.25 },
    uNight: { value: 0 },
    uFullFigure: { value: 0 },
  };
  const fgDropMesh = new THREE.Mesh(
    fgDropGeo,
    new THREE.ShaderMaterial({
      uniforms: fgDropUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime, uWind, uFullFigure;
        attribute vec4 seed;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vUv = position.xy + 0.5;
          float speed = 0.85 + seed.w * 0.65;
          float spanX = mix(0.42, 1.85, uFullFigure);
          float spanY = mix(0.30, 1.35, uFullFigure);
          float camY = mix(0.16, -0.62, uFullFigure);
          float y = (fract(seed.y - uTime * speed) * 2.0 - 1.0) * spanY + camY;
          float x = (fract(seed.x - uTime * speed * uWind * 0.14) * 2.0 - 1.0) * spanX;
          float z = mix(0.62, 1.06, seed.z) + uFullFigure * 2.55;
          float size = mix(0.0036, 0.0092, seed.z) * seed.w * (1.0 + uFullFigure * 1.45);
          vec2 local = vec2(position.x * size * 0.86, position.y * size * (1.18 + 0.16 * seed.w));
          float centerFade = mix(0.20, 1.0, smoothstep(0.08, 0.24, length(vec2(x, y - camY))));
          vAlpha = (0.24 + 0.30 * (1.0 - seed.z)) * centerFade;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(x + local.x, y + local.y, z), 1.0);
        }
      `,
      fragmentShader: `
        uniform float uAmount, uNight;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          if (uAmount < 0.005) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float disc = 1.0 - smoothstep(0.70, 1.0, r);
          float meniscus = smoothstep(0.66, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r));
          float catchlight = exp(-14.0 * dot(p - vec2(-0.30, 0.35), p - vec2(-0.30, 0.35)));
          float lowerRefract = exp(-10.0 * dot(p - vec2(0.10, -0.46), p - vec2(0.10, -0.46)));
          vec3 darkRim = mix(vec3(0.12, 0.16, 0.22), vec3(0.04, 0.08, 0.14), uNight);
          vec3 glintCol = mix(vec3(0.97, 0.99, 1.0), vec3(0.76, 0.90, 1.0), uNight);
          vec3 col = mix(darkRim, glintCol, clamp(catchlight * 1.3 + lowerRefract * 0.8 + (1.0 - meniscus) * 0.30, 0.0, 1.0));
          float alpha = (disc * 0.28 + meniscus * 0.38 + catchlight * 0.72) * vAlpha * uAmount;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  fgDropMesh.frustumCulled = false;
  fgDropMesh.renderOrder = 9;
  scene.add(fgDropMesh);

  // --- Low-Lying Ground Mist Veil around Boots (Full Figure mode) ---
  const groundMistGeo = new THREE.PlaneGeometry(5.6, 1.10);
  const groundMistUniforms = {
    uTime: { value: 0 },
    uFullFigure: { value: 0 },
    uNight: { value: 0 },
    uSand: { value: 0 },
    uHorizon: { value: LIGHTING_PRESETS.afternoon.horizon.clone() },
  };
  const groundMistMat = new THREE.ShaderMaterial({
    uniforms: groundMistUniforms,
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
      uniform float uTime, uFullFigure, uNight, uSand;
      uniform vec3 uHorizon;
      varying vec2 vUv;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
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
        if (uFullFigure < 0.01) discard;
        float horizFade = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
        float vertProfile = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.24, 1.0, vUv.y));
        float flow = uTime * (0.06 + 0.34 * uSand);
        float w1 = noise(vec2(vUv.x * 5.2 + flow, vUv.y * 3.0));
        float w2 = noise(vec2(vUv.x * 10.5 + flow * 1.4, vUv.y * 5.8));
        float wisp = w1 * 0.65 + w2 * 0.35;
        vec3 baseCol = mix(uHorizon + vec3(0.11, 0.13, 0.15), uHorizon * 1.35 + vec3(0.03, 0.05, 0.08), uNight);
        vec3 sandCol = mix(vec3(0.78, 0.64, 0.46), vec3(0.32, 0.25, 0.19), uNight);
        vec3 col = mix(baseCol, sandCol, uSand);
        float alpha = horizFade * vertProfile * (0.45 + 0.55 * wisp) * uFullFigure * (0.52 + 0.22 * uSand);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const groundMistFront = new THREE.Mesh(groundMistGeo, groundMistMat);
  groundMistFront.position.set(0, -1.48, 0.34);
  groundMistFront.renderOrder = 5;
  scene.add(groundMistFront);

  const groundMistBack = new THREE.Mesh(groundMistGeo, groundMistMat);
  groundMistBack.position.set(0, -1.44, -0.34);
  groundMistBack.renderOrder = -2;
  scene.add(groundMistBack);

  // --- Depth Snow (from render-depth-snow skill) ---
  const snowCtrl = addSnow(THREE, scene, 57);
  snowCtrl.snow.material.depthTest = true;

  // --- Windblown Alkali Sandstorm Particles & Grit Streaks ---
  const sandCount = 1100;
  const sandGeo = new THREE.InstancedBufferGeometry();
  sandGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  sandGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const sandSeeds = new Float32Array(sandCount * 4);
  for (let i = 0; i < sandSeeds.length; i += 4) {
    sandSeeds[i] = rand();
    sandSeeds[i + 1] = rand();
    sandSeeds[i + 2] = rand();
    sandSeeds[i + 3] = rand();
  }
  sandGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(sandSeeds, 4));

  const sandUniforms = {
    uTime: { value: 0 },
    uAmount: { value: 0 },
    uWind: { value: 1.35 },
    uNight: { value: 0 },
    uFullFigure: { value: 0 },
  };
  const sandMesh = new THREE.Mesh(
    sandGeo,
    new THREE.ShaderMaterial({
      uniforms: sandUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime, uWind, uFullFigure;
        attribute vec4 seed;
        varying vec2 vUv;
        varying float vDepth;
        varying float vSeed;
        varying float vStreak;
        void main() {
          vUv = position.xy + 0.5;
          vDepth = seed.z;
          vSeed = seed.w;
          float speed = 0.65 + seed.w * 1.15;
          float spanX = mix(1.05, 4.4, uFullFigure);
          float spanY = mix(0.75, 3.0, uFullFigure);
          float camY = mix(0.16, -0.62, uFullFigure);
          float x = (fract(seed.x - uTime * speed * (0.48 + 0.36 * uWind)) * 2.0 - 1.0) * spanX;
          float yBase = seed.y - uTime * (0.045 + 0.055 * seed.w) + 0.035 * sin(uTime * 2.4 + seed.x * 16.0);
          float y = (fract(yBase) * 2.0 - 1.0) * spanY + camY;
          float z = mix(-2.2, 0.65, seed.z) + uFullFigure * 2.6;
          float isStreak = step(0.45, seed.w);
          vStreak = isStreak;
          float len = mix(0.0022, 0.028, isStreak) * (0.65 + 0.70 * seed.z) * (1.0 + uFullFigure * 1.4);
          float thick = mix(0.0018, 0.0038, seed.z) * (1.0 + uFullFigure * 1.35);
          vec2 local = vec2(position.x * len, position.y * thick);
          float tilt = -0.24 - 0.04 * (seed.x - 0.5);
          float c = cos(tilt), sn = sin(tilt);
          vec2 rot = vec2(local.x * c - local.y * sn, local.x * sn + local.y * c);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(x + rot.x, y + rot.y, z), 1.0);
        }
      `,
      fragmentShader: `
        uniform float uAmount, uNight;
        varying vec2 vUv;
        varying float vDepth;
        varying float vSeed;
        varying float vStreak;
        void main() {
          if (uAmount < 0.005) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float r = mix(length(p), max(abs(p.x), abs(p.y) * 1.8), vStreak * 0.55);
          float mask = 1.0 - smoothstep(mix(0.35, 0.25, vStreak), 1.0, r);
          float edgeSoft = mix(0.65, 1.0, smoothstep(0.15, 0.85, vDepth));
          vec3 dayCol = mix(vec3(0.84, 0.69, 0.49), vec3(0.95, 0.82, 0.61), fract(vSeed * 4.3));
          vec3 nightCol = mix(vec3(0.42, 0.34, 0.25), vec3(0.56, 0.46, 0.35), fract(vSeed * 4.3));
          vec3 col = mix(dayCol, nightCol, uNight);
          float alpha = mask * edgeSoft * uAmount * mix(0.34, 0.72, vDepth);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  sandMesh.frustumCulled = false;
  sandMesh.renderOrder = 7;
  scene.add(sandMesh);

  // State targets & live interpolated values
  const seasonMix = new THREE.Vector4(1, 0, 0, 0);
  const lightMix = new THREE.Vector3(0, 0, 0);
  let targetTimeKey = 'afternoon';
  let targetWeatherKey = 'rain';
  let currentWind = WEATHER_PRESETS.rain.wind;
  let elapsed = 0;

  return {
    seasonMix,
    lightMix,
    setTimeOfDay(key) {
      if (LIGHTING_PRESETS[key]) targetTimeKey = key;
    },
    setWeather(key) {
      if (WEATHER_PRESETS[key]) targetWeatherKey = key;
    },
    getPresetState() {
      return { timeKey: targetTimeKey, weatherKey: targetWeatherKey };
    },
    update(dt, width, height, focusDist, reducedMotion, fullBlend = 0) {
      const k = 1 - Math.exp(-dt * 4.2);
      const lp = LIGHTING_PRESETS[targetTimeKey];
      const wp = WEATHER_PRESETS[targetWeatherKey];

      if (!reducedMotion) elapsed += dt;
      skyUniforms.uTime.value = elapsed;
      skyUniforms.uFullFigure.value = fullBlend;
      skyUniforms.uSnow.value = seasonMix.y;
      skyUniforms.uSand.value = seasonMix.z;
      skyUniforms.uNight.value = lightMix.z;
      skyUniforms.uZenith.value.lerp(lp.zenith, k);
      skyUniforms.uHorizon.value.lerp(lp.horizon, k);
      skyUniforms.uSunColor.value.lerp(lp.sunColor, k);
      skyUniforms.uSunPos.value.lerp(lp.sunPos, k);

      keyLight.color.lerp(lp.keyColor, k);
      keyLight.intensity += (lp.keyIntensity - keyLight.intensity) * k;
      keyLight.position.lerp(lp.keyPos, k);

      fillLight.color.lerp(lp.fillColor, k);
      fillLight.intensity += (lp.fillIntensity - fillLight.intensity) * k;

      rimLight.color.lerp(lp.rimColor, k);
      rimLight.intensity += (lp.rimIntensity - rimLight.intensity) * k;

      ambientLight.intensity += (lp.ambientIntensity - ambientLight.intensity) * k;

      lightMix.lerp(lp.lightMix, k);
      seasonMix.lerp(wp.mix, k);
      currentWind += (wp.wind - currentWind) * k;

      // Update rain & foreground lens bokeh drops
      rainUniforms.uTime.value = elapsed;
      rainUniforms.uAmount.value = seasonMix.x;
      rainUniforms.uWind.value = currentWind;
      rainUniforms.uNight.value = lightMix.z;
      rainUniforms.uFullFigure.value = fullBlend;
      rainMesh.visible = seasonMix.x > 0.005;

      fgDropUniforms.uTime.value = elapsed;
      fgDropUniforms.uAmount.value = seasonMix.x;
      fgDropUniforms.uWind.value = currentWind;
      fgDropUniforms.uNight.value = lightMix.z;
      fgDropUniforms.uFullFigure.value = fullBlend;
      fgDropMesh.visible = seasonMix.x > 0.005;

      // Update ground mist veil
      groundMistUniforms.uTime.value = elapsed;
      groundMistUniforms.uFullFigure.value = fullBlend;
      groundMistUniforms.uNight.value = lightMix.z;
      groundMistUniforms.uSand.value = seasonMix.z;
      groundMistUniforms.uHorizon.value.copy(skyUniforms.uHorizon.value);
      const mistOn = fullBlend > 0.02;
      groundMistFront.visible = mistOn;
      groundMistBack.visible = mistOn;

      // Update depth snow
      snowCtrl.step(reducedMotion ? 0 : dt, width, height, {
        wind: currentWind,
        focus: focusDist,
        amount: seasonMix.y,
        zoom: 0,
        night: lightMix.z,
        full: fullBlend,
      });
      // Sync snow's internal lightMix with our interpolated lightMix
      snowCtrl.uniforms.lightMix.value.copy(lightMix);

      // Update sandstorm particles
      sandUniforms.uTime.value = elapsed;
      sandUniforms.uAmount.value = seasonMix.z;
      sandUniforms.uWind.value = currentWind;
      sandUniforms.uNight.value = lightMix.z;
      sandUniforms.uFullFigure.value = fullBlend;
      sandMesh.visible = seasonMix.z > 0.005;

      return {
        rain: seasonMix.x,
        snow: seasonMix.y,
        sandstorm: seasonMix.z,
        clear: seasonMix.w,
        wind: currentWind,
      };
    },
    dispose() {
      skyPlane.geometry.dispose();
      skyPlane.material.dispose();
      rainGeo.dispose();
      rainMesh.material.dispose();
      fgDropGeo.dispose();
      fgDropMesh.material.dispose();
      groundMistGeo.dispose();
      groundMistMat.dispose();
      sandGeo.dispose();
      sandMesh.material.dispose();
      snowCtrl.dispose();
    },
  };
}
