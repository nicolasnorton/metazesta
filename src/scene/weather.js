import * as THREE from 'three';
import { addSnow } from '../skills/snow.mjs';

export const LIGHTING_PRESETS = {
  sunrise: {
    label: 'Sunrise',
    isDark: false,
    zenith: new THREE.Color('#869ec0'),
    horizon: new THREE.Color('#eadbd0'),
    sideWarm: new THREE.Color('#f7e2c4'),
    sideCool: new THREE.Color('#aebfd8'),
    sunColor: new THREE.Color('#ffdeb0'),
    sunPos: new THREE.Vector2(0.14, 0.44),
    keyColor: new THREE.Color('#ffd3a0'),
    keyIntensity: 3.35,
    keyPos: new THREE.Vector3(-4.6, 2.5, 3.8),
    fillColor: new THREE.Color('#9ab4da'),
    fillIntensity: 1.05,
    fillPos: new THREE.Vector3(4.4, 2.0, 2.8),
    rimColor: new THREE.Color('#ffe4bc'),
    rimIntensity: 3.25,
    rimPos: new THREE.Vector3(-3.6, 3.0, -3.6),
    hemiSky: new THREE.Color('#c4d3e8'),
    hemiGround: new THREE.Color('#bca68e'),
    hemiIntensity: 0.54,
    envScale: 0.72,
    lightMix: new THREE.Vector3(1, 0, 0),
  },
  afternoon: {
    label: 'Afternoon',
    isDark: false,
    zenith: new THREE.Color('#8c9cad'),
    horizon: new THREE.Color('#e6ebee'),
    sideWarm: new THREE.Color('#eff3f5'),
    sideCool: new THREE.Color('#c7d1dc'),
    sunColor: new THREE.Color('#ffffff'),
    sunPos: new THREE.Vector2(0.28, 0.72),
    keyColor: new THREE.Color('#ffffff'),
    keyIntensity: 3.30,
    keyPos: new THREE.Vector3(-3.2, 5.4, 4.4),
    fillColor: new THREE.Color('#a4b4c4'),
    fillIntensity: 0.85,
    fillPos: new THREE.Vector3(4.2, 1.4, 3.0),
    rimColor: new THREE.Color('#ffffff'),
    rimIntensity: 3.45,
    rimPos: new THREE.Vector3(3.2, 3.8, -4.2),
    hemiSky: new THREE.Color('#dce4ec'),
    hemiGround: new THREE.Color('#9aa4ae'),
    hemiIntensity: 0.50,
    envScale: 0.92,
    lightMix: new THREE.Vector3(0, 0, 0),
  },
  sunset: {
    label: 'Sunset',
    isDark: false,
    zenith: new THREE.Color('#4c395f'),
    horizon: new THREE.Color('#df996c'),
    sideWarm: new THREE.Color('#eb9a62'),
    sideCool: new THREE.Color('#6b527c'),
    sunColor: new THREE.Color('#ffa258'),
    sunPos: new THREE.Vector2(0.86, 0.36),
    keyColor: new THREE.Color('#ffaa5c'),
    keyIntensity: 3.75,
    keyPos: new THREE.Vector3(4.8, 2.2, 3.4),
    fillColor: new THREE.Color('#7a689c'),
    fillIntensity: 0.80,
    fillPos: new THREE.Vector3(-4.4, 1.8, 2.8),
    rimColor: new THREE.Color('#ffc478'),
    rimIntensity: 3.80,
    rimPos: new THREE.Vector3(3.8, 2.6, -3.8),
    hemiSky: new THREE.Color('#9a7796'),
    hemiGround: new THREE.Color('#bd8458'),
    hemiIntensity: 0.46,
    envScale: 0.68,
    lightMix: new THREE.Vector3(0, 1, 0),
  },
  night: {
    label: 'Night',
    isDark: true,
    zenith: new THREE.Color('#0f1622'),
    horizon: new THREE.Color('#1d2a3a'),
    sideWarm: new THREE.Color('#233244'),
    sideCool: new THREE.Color('#0e1520'),
    sunColor: new THREE.Color('#4c6b8c'),
    sunPos: new THREE.Vector2(0.74, 0.72),
    keyColor: new THREE.Color('#96c0ec'),
    keyIntensity: 2.75,
    keyPos: new THREE.Vector3(3.4, 5.0, 4.0),
    fillColor: new THREE.Color('#243852'),
    fillIntensity: 0.58,
    fillPos: new THREE.Vector3(-4.2, 1.4, 3.0),
    rimColor: new THREE.Color('#a8d6ff'),
    rimIntensity: 3.85,
    rimPos: new THREE.Vector3(-3.2, 3.4, -4.2),
    hemiSky: new THREE.Color('#344e6e'),
    hemiGround: new THREE.Color('#142030'),
    hemiIntensity: 0.36,
    envScale: 0.62,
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
    uSideWarm: { value: LIGHTING_PRESETS.afternoon.sideWarm.clone() },
    uSideCool: { value: LIGHTING_PRESETS.afternoon.sideCool.clone() },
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
        uniform vec3 uZenith, uHorizon, uSideWarm, uSideCool, uSunColor;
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
          float h = smoothstep(0.04, 0.96, vUv.y);
          float sideT = clamp((vUv.x - 0.15) / 0.70, 0.0, 1.0);
          float sunOnRight = smoothstep(0.35, 0.65, uSunPos.x);
          vec3 sideCol = mix(mix(uSideWarm, uSideCool, sideT), mix(uSideCool, uSideWarm, sideT), sunOnRight);

          // Linear-calibrated weather sky modifiers (scene passes through ACES + gamma 1/2.2)
          vec3 zen = mix(uZenith, vec3(0.42, 0.52, 0.63), uSnow * (1.0 - uNight) * 0.58);
          vec3 hor = mix(uHorizon, vec3(0.56, 0.65, 0.74), uSnow * (1.0 - uNight) * 0.55);
          vec3 sandZen = mix(vec3(0.34, 0.22, 0.12), vec3(0.04, 0.028, 0.020), uNight);
          vec3 sandHor = mix(vec3(0.52, 0.36, 0.20), vec3(0.08, 0.055, 0.036), uNight);
          zen = mix(zen, sandZen, uSand * 0.78);
          hor = mix(hor, sandHor, uSand * 0.82);

          vec3 baseGrad = mix(hor, zen, pow(h, 0.82));
          // Blend directional horizontal wash through lower/mid sky while keeping top zenith coherent
          float dirWeight = (1.0 - smoothstep(0.25, 0.95, vUv.y)) * (1.0 - 0.45 * uSand);
          vec3 col = mix(baseGrad, sideCol, dirWeight * 0.58);

          // 4-octave FBM drifting cloud & storm-mist / blowing alkali dust banks
          float drift = uTime * (0.014 + 0.048 * uSand);
          float bankA = fbm(vec2(vUv.x * (2.2 + uSand * 0.8) + drift, vUv.y * 1.9 + uTime * 0.004));
          float bankB = fbm(vec2(vUv.x * 4.4 - uTime * 0.020 + drift * 0.6, vUv.y * 3.6 - uTime * 0.006));
          col += (bankA * 0.62 + bankB * 0.38 - 0.5) * mix(0.042, 0.015, uNight) * (1.0 + uSand * 0.6);

          // Broad atmospheric sun/moon glow positioned azimuthally to key direction
          float d = length((vUv - uSunPos) * vec2(1.15, 1.0));
          col += uSunColor * exp(-d * 2.5) * max(0.06, 0.28 - 0.14 * uSnow - 0.10 * uSand) * mix(1.0, 0.42, uNight);

          // Luminous low horizon mist seam integrating with the 3D studio floor in Full Figure mode
          float floorMist = (1.0 - smoothstep(0.0, 0.30, vUv.y)) * uFullFigure;
          vec3 mistTone = mix(hor * 1.02 + vec3(0.006), hor * 1.04 + vec3(0.002, 0.004, 0.007), uNight);
          col = mix(col, mistTone, floorMist * (0.48 + 0.18 * uSand));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  skyPlane.frustumCulled = false;
  skyPlane.renderOrder = -10;
  scene.add(skyPlane);

  // --- Studio Lights (Hemisphere + Directional Key / Fill / Rim) ---
  const hemiLight = new THREE.HemisphereLight(
    LIGHTING_PRESETS.afternoon.hemiSky,
    LIGHTING_PRESETS.afternoon.hemiGround,
    LIGHTING_PRESETS.afternoon.hemiIntensity
  );
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, LIGHTING_PRESETS.afternoon.keyIntensity);
  keyLight.position.copy(LIGHTING_PRESETS.afternoon.keyPos);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xa4b4c4, LIGHTING_PRESETS.afternoon.fillIntensity);
  fillLight.position.copy(LIGHTING_PRESETS.afternoon.fillPos);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, LIGHTING_PRESETS.afternoon.rimIntensity);
  rimLight.position.copy(LIGHTING_PRESETS.afternoon.rimPos);
  scene.add(rimLight);

  // --- Seamless 3D Cyclorama Floor Plane with Directional Sheen & Wet Reflections (Full Figure) ---
  const studioFloorGeo = new THREE.PlaneGeometry(24, 24);
  studioFloorGeo.rotateX(-Math.PI * 0.5);
  const studioFloorUniforms = {
    uHorizon: { value: LIGHTING_PRESETS.afternoon.horizon.clone() },
    uSideWarm: { value: LIGHTING_PRESETS.afternoon.sideWarm.clone() },
    uSideCool: { value: LIGHTING_PRESETS.afternoon.sideCool.clone() },
    uSunColor: { value: LIGHTING_PRESETS.afternoon.sunColor.clone() },
    uSunPos: { value: LIGHTING_PRESETS.afternoon.sunPos.clone() },
    uTime: { value: 0 },
    uRain: { value: 1 },
    uSnow: { value: 0 },
    uSand: { value: 0 },
    uNight: { value: 0 },
    uFullFigure: { value: 0 },
  };
  const studioFloorMat = new THREE.ShaderMaterial({
    uniforms: studioFloorUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uHorizon, uSideWarm, uSideCool, uSunColor;
      uniform vec2 uSunPos;
      uniform float uTime, uRain, uSnow, uSand, uNight, uFullFigure;
      varying vec3 vWorldPos;
      float fHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float fNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x),
          mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        if (uFullFigure < 0.02) discard;
        float dist = length(vWorldPos.xz);
        float horizonFade = 1.0 - smoothstep(3.8, 11.2, dist);
        if (horizonFade < 0.004) discard;

        float sideT = clamp(vWorldPos.x / 6.0 * 0.5 + 0.5, 0.0, 1.0);
        float sunRight = smoothstep(0.35, 0.65, uSunPos.x);
        vec3 sideCol = mix(mix(uSideWarm, uSideCool, sideT), mix(uSideCool, uSideWarm, sideT), sunRight);
        vec3 skyFloor = mix(uHorizon, sideCol, 0.46);
        float fgFactor = mix(0.70, 0.78, smoothstep(-1.0, 3.0, vWorldPos.z));
        vec3 baseFloor = mix(skyFloor * fgFactor, skyFloor, smoothstep(2.4, 9.5, dist));

        // Weather surface tones calibrated in linear space
        vec3 snowFloor = mix(vec3(0.46, 0.54, 0.64), vec3(0.04, 0.06, 0.10), uNight);
        vec3 sandFloor = mix(vec3(0.44, 0.30, 0.16), vec3(0.06, 0.04, 0.025), uNight);
        baseFloor = mix(baseFloor, snowFloor, uSnow * 0.42);
        baseFloor = mix(baseFloor, sandFloor, uSand * 0.58);

        // Micro surface puddle ripples & wet specular sheen toward sun azimuth in Rain
        float pNoise = fNoise(vWorldPos.xz * 2.2 + vec2(uTime * 0.02, 0.0));
        float wetPool = mix(0.75, 1.08, smoothstep(0.25, 0.78, pNoise));
        float sunFloorX = mix(-2.2, 2.2, uSunPos.x);
        float sunSheen = exp(-pow((vWorldPos.x - sunFloorX) * 0.46, 2.0)) * smoothstep(2.8, -5.5, vWorldPos.z);
        vec3 floorCol = baseFloor * mix(1.0, 0.88 * wetPool, uRain * 0.75);
        floorCol += uSunColor * sunSheen * (0.045 + 0.14 * uRain) * (1.0 - uSand * 0.7);

        // Subtle mirrored vertical silhouette reflection directly in front of boots when wet
        float refl = exp(-pow(vWorldPos.x * 4.2, 2.0)) * exp(-pow((vWorldPos.z - 0.52) * 1.15, 2.0));
        floorCol *= 1.0 - refl * 0.44 * uRain;

        float alpha = horizonFade * uFullFigure * 0.94;
        gl_FragColor = vec4(floorCol, alpha);
      }
    `,
  });
  const studioFloor = new THREE.Mesh(studioFloorGeo, studioFloorMat);
  studioFloor.position.set(0, -1.622, 0);
  studioFloor.renderOrder = -3;
  scene.add(studioFloor);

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
          vAlpha = (0.08 + 0.16 * seed.z) * (1.0 - smoothstep(spanY * 0.72, spanY, abs(y - camY)));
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
          float nightBoost = mix(1.0, 1.14, uNight);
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
          vec3 darkRim = mix(vec3(0.02, 0.03, 0.05), vec3(0.008, 0.015, 0.028), uNight);
          vec3 glintCol = mix(vec3(0.92, 0.96, 1.0), vec3(0.55, 0.76, 0.98), uNight);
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
        vec3 baseCol = mix(uHorizon * 1.04 + vec3(0.015), uHorizon * 1.15 + vec3(0.005, 0.010, 0.015), uNight);
        vec3 sandCol = mix(vec3(0.52, 0.36, 0.20), vec3(0.08, 0.055, 0.036), uNight);
        vec3 col = mix(baseCol, sandCol, uSand);
        float alpha = horizFade * vertProfile * (0.45 + 0.55 * wisp) * uFullFigure * (0.46 + 0.24 * uSand);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const groundMistFront = new THREE.Mesh(groundMistGeo, groundMistMat);
  groundMistFront.position.set(0, -1.56, 0.42);
  groundMistFront.scale.y = 0.42;
  groundMistFront.renderOrder = 5;
  scene.add(groundMistFront);

  const groundMistBack = new THREE.Mesh(groundMistGeo, groundMistMat);
  groundMistBack.position.set(0, -1.44, -0.52);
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
          vec3 dayCol = mix(vec3(0.58, 0.40, 0.20), vec3(0.78, 0.58, 0.32), fract(vSeed * 4.3));
          vec3 nightCol = mix(vec3(0.14, 0.10, 0.06), vec3(0.24, 0.17, 0.11), fract(vSeed * 4.3));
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
  let currentEnvScale = LIGHTING_PRESETS.afternoon.envScale;
  const keyDirOut = new THREE.Vector2(-0.58, 0.81);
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
      skyUniforms.uSideWarm.value.lerp(lp.sideWarm, k);
      skyUniforms.uSideCool.value.lerp(lp.sideCool, k);
      skyUniforms.uSunColor.value.lerp(lp.sunColor, k);
      skyUniforms.uSunPos.value.lerp(lp.sunPos, k);

      keyLight.color.lerp(lp.keyColor, k);
      keyLight.intensity += (lp.keyIntensity - keyLight.intensity) * k;
      keyLight.position.lerp(lp.keyPos, k);

      fillLight.color.lerp(lp.fillColor, k);
      fillLight.intensity += (lp.fillIntensity - fillLight.intensity) * k;
      fillLight.position.lerp(lp.fillPos, k);

      rimLight.color.lerp(lp.rimColor, k);
      rimLight.intensity += (lp.rimIntensity - rimLight.intensity) * k;
      rimLight.position.lerp(lp.rimPos, k);

      hemiLight.color.lerp(lp.hemiSky, k);
      hemiLight.groundColor.lerp(lp.hemiGround, k);
      hemiLight.intensity += (lp.hemiIntensity - hemiLight.intensity) * k;
      currentEnvScale += (lp.envScale - currentEnvScale) * k;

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

      // Update 3D studio floor plane & ground mist veil
      studioFloorUniforms.uHorizon.value.copy(skyUniforms.uHorizon.value);
      studioFloorUniforms.uSideWarm.value.copy(skyUniforms.uSideWarm.value);
      studioFloorUniforms.uSideCool.value.copy(skyUniforms.uSideCool.value);
      studioFloorUniforms.uSunColor.value.copy(skyUniforms.uSunColor.value);
      studioFloorUniforms.uSunPos.value.copy(skyUniforms.uSunPos.value);
      studioFloorUniforms.uTime.value = elapsed;
      studioFloorUniforms.uRain.value = seasonMix.x;
      studioFloorUniforms.uSnow.value = seasonMix.y;
      studioFloorUniforms.uSand.value = seasonMix.z;
      studioFloorUniforms.uNight.value = lightMix.z;
      studioFloorUniforms.uFullFigure.value = fullBlend;
      studioFloor.visible = fullBlend > 0.02;

      groundMistUniforms.uTime.value = elapsed;
      groundMistUniforms.uFullFigure.value = fullBlend;
      groundMistUniforms.uNight.value = lightMix.z;
      groundMistUniforms.uSand.value = seasonMix.z;
      groundMistUniforms.uHorizon.value.copy(skyUniforms.uHorizon.value);
      const mistOn = fullBlend > 0.02;
      groundMistFront.visible = mistOn && seasonMix.z > 0.04;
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

      keyDirOut.set(keyLight.position.x, keyLight.position.z).normalize();

      return {
        rain: seasonMix.x,
        snow: seasonMix.y,
        sandstorm: seasonMix.z,
        clear: seasonMix.w,
        wind: currentWind,
        envScale: currentEnvScale,
        keyDir: keyDirOut,
      };
    },
    dispose() {
      skyPlane.geometry.dispose();
      skyPlane.material.dispose();
      studioFloorGeo.dispose();
      studioFloorMat.dispose();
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
