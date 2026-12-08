import * as THREE from 'three';
import { addSnow } from '../skills/snow.mjs';

export const LIGHTING_PRESETS = {
  sunrise: {
    label: 'Sunrise',
    isDark: false,
    zenith: new THREE.Color('#8e9dae'),
    horizon: new THREE.Color('#e6c2a8'),
    sunColor: new THREE.Color('#ffd3a8'),
    sunPos: new THREE.Vector2(0.76, 0.44),
    keyColor: new THREE.Color('#ffd0a3'),
    keyIntensity: 2.85,
    keyPos: new THREE.Vector3(4.5, 4.2, 3.6),
    fillColor: new THREE.Color('#8fa8c2'),
    fillIntensity: 1.05,
    rimColor: new THREE.Color('#ffe0be'),
    rimIntensity: 2.1,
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
    rimIntensity: 1.9,
    fogColor: new THREE.Color('#dde1e2'),
    ambientIntensity: 0.92,
    lightMix: new THREE.Vector3(0, 0, 0),
  },
  sunset: {
    label: 'Sunset',
    isDark: false,
    zenith: new THREE.Color('#6f5e76'),
    horizon: new THREE.Color('#e4b28a'),
    sunColor: new THREE.Color('#ffb076'),
    sunPos: new THREE.Vector2(0.82, 0.36),
    keyColor: new THREE.Color('#ffaa74'),
    keyIntensity: 2.95,
    keyPos: new THREE.Vector3(5.2, 2.8, 3.2),
    fillColor: new THREE.Color('#7f7598'),
    fillIntensity: 0.98,
    rimColor: new THREE.Color('#ffc492'),
    rimIntensity: 2.35,
    fogColor: new THREE.Color('#bd9385'),
    ambientIntensity: 0.68,
    lightMix: new THREE.Vector3(0, 1, 0),
  },
  night: {
    label: 'Night',
    isDark: true,
    zenith: new THREE.Color('#162130'),
    horizon: new THREE.Color('#2c3c4f'),
    sunColor: new THREE.Color('#7aa3cc'),
    sunPos: new THREE.Vector2(0.72, 0.72),
    keyColor: new THREE.Color('#97bce3'),
    keyIntensity: 2.25,
    keyPos: new THREE.Vector3(3.6, 5.2, 3.8),
    fillColor: new THREE.Color('#27384d'),
    fillIntensity: 0.82,
    rimColor: new THREE.Color('#8ec5f8'),
    rimIntensity: 2.55,
    fogColor: new THREE.Color('#212f40'),
    ambientIntensity: 0.48,
    lightMix: new THREE.Vector3(0, 0, 1),
  },
};

export const WEATHER_PRESETS = {
  rain: { label: 'Rain', mix: new THREE.Vector4(1, 0, 0, 0), wind: 0.25 },
  snow: { label: 'Snow', mix: new THREE.Vector4(0, 1, 0, 0), wind: 0.62 },
  autumn: { label: 'Autumn', mix: new THREE.Vector4(0, 0, 1, 0), wind: 0.85 },
  clear: { label: 'Clear', mix: new THREE.Vector4(0, 0, 0, 1), wind: 0.12 },
};

/**
 * Creates the dynamic sky backdrop, studio lighting rig, falling rain streaks,
 * depth-occluded snow (via render-depth-snow skill), and tumbling autumn maple leaves.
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
        uniform float uTime, uFullFigure;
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
          float h = smoothstep(0.05, 0.95, vUv.y);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.85));
          // Soft misty drift
          float mist = noise(vec2(vUv.x * 2.4 + uTime * 0.015, vUv.y * 1.8));
          float mist2 = noise(vec2(vUv.x * 4.5 - uTime * 0.022, vUv.y * 3.1));
          col += (mist * 0.6 + mist2 * 0.4 - 0.5) * 0.065;
          // Broad atmospheric sun/moon bloom
          float d = length((vUv - uSunPos) * vec2(1.4, 1.0));
          col += uSunColor * exp(-d * 3.4) * 0.34;
          // Subtle misty floor clearing fade in Full Figure mode
          float floorMist = (1.0 - smoothstep(0.0, 0.26, vUv.y)) * uFullFigure;
          col = mix(col, uHorizon * 0.94 + 0.04, floorMist * 0.55);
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
  const rainCount = 360;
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
  };
  const rainMesh = new THREE.Mesh(
    rainGeo,
    new THREE.ShaderMaterial({
      uniforms: rainUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime, uWind;
        attribute vec4 seed;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vUv = position.xy + 0.5;
          float speed = (1.65 + seed.w * 0.95);
          float y = fract(seed.y - uTime * speed) * 8.5 - 4.2;
          float x = fract(seed.x - uTime * speed * uWind * 0.12) * 11.0 - 5.5;
          float z = mix(-3.6, 2.2, seed.z);
          float tilt = -0.11 - uWind * 0.08;
          vec3 center = vec3(x + y * tilt, y, z);
          float width = 0.0042 + 0.0025 * seed.z;
          float len = (0.36 + 0.42 * seed.w) * (0.75 + 0.35 * seed.z);
          vec2 local = vec2(position.x * width, position.y * len);
          // Rotate along slant angle
          float c = cos(tilt), sn = sin(tilt);
          vec2 rot = vec2(local.x * c - local.y * sn, local.x * sn + local.y * c);
          vAlpha = (0.08 + 0.16 * seed.z) * (1.0 - smoothstep(3.0, 4.2, abs(y)));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(center.xy + rot, center.z, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uAmount, uNight;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          float core = exp(-pow((vUv.x - 0.5) * 3.8, 2.0));
          float taper = smoothstep(0.0, 0.3, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
          vec3 col = mix(vec3(0.95, 0.98, 1.0), vec3(0.62, 0.78, 0.96), uNight);
          gl_FragColor = vec4(col, core * taper * vAlpha * uAmount);
        }
      `,
    })
  );
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 6;
  scene.add(rainMesh);

  // --- Depth Snow (from render-depth-snow skill) ---
  const snowCtrl = addSnow(THREE, scene, 57);
  // Patch snow vertex shader per render-depth-snow/SKILL.md for perspective camera depth testing
  snowCtrl.snow.material.vertexShader = snowCtrl.snow.material.vertexShader.replace(
    'gl_Position=vec4((center*2.-1.)*1.08+2.*offset/resolution,projected.z,1.);',
    'gl_Position=vec4(((center*2.-1.)*1.08+2.*offset/resolution)*projected.w,projected.z,projected.w);'
  );
  snowCtrl.snow.material.needsUpdate = true;
  snowCtrl.snow.material.depthTest = true;

  // --- Autumn Falling Maple Leaves ---
  const leafCount = 52;
  const leafGeo = new THREE.InstancedBufferGeometry();
  leafGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  leafGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const leafSeeds = new Float32Array(leafCount * 4);
  for (let i = 0; i < leafSeeds.length; i += 4) {
    leafSeeds[i] = rand();
    leafSeeds[i + 1] = rand();
    leafSeeds[i + 2] = rand();
    leafSeeds[i + 3] = 0.5 + rand() * 0.9;
  }
  leafGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(leafSeeds, 4));

  const leafUniforms = {
    uTime: { value: 0 },
    uAmount: { value: 0 },
    uWind: { value: 0.85 },
  };
  const leafMesh = new THREE.Mesh(
    leafGeo,
    new THREE.ShaderMaterial({
      uniforms: leafUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        uniform float uTime, uWind;
        attribute vec4 seed;
        varying vec2 vUv;
        varying float vDepth;
        varying float vSeed;
        void main() {
          vUv = position.xy + 0.5;
          vDepth = seed.z;
          vSeed = seed.w;
          float speed = 0.08 + seed.w * 0.075;
          float t = uTime * speed + seed.y;
          float y = fract(1.0 - t) * 7.2 - 3.6;
          float x = fract(seed.x + uTime * (0.04 + 0.05 * uWind) * seed.w + 0.08 * sin(uTime * 1.4 + seed.x * 12.0)) * 9.5 - 4.75;
          float z = mix(-2.8, 2.3, seed.z);
          float spin = uTime * (1.2 + seed.w * 1.8) + seed.x * 14.0;
          float tumble = uTime * (1.7 + seed.z * 1.5) + seed.y * 9.0;
          float size = mix(0.055, 0.135, seed.z) * (0.85 + 0.3 * seed.w);
          vec3 local = vec3(position.x * size, position.y * size, 0.0);
          // 3D tumble + spin
          float ct = cos(tumble), st = sin(tumble);
          local.yz = vec2(local.y * ct, local.y * st);
          float cs = cos(spin), ss = sin(spin);
          local.xy = vec2(local.x * cs - local.y * ss, local.x * ss + local.y * cs);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(x, y, z) + local, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uAmount;
        varying vec2 vUv;
        varying float vDepth;
        varying float vSeed;
        void main() {
          if (uAmount < 0.01) discard;
          vec2 p = vUv * 2.0 - 1.0;
          // Stylized 5-lobe Japanese maple leaf SDF
          float r = length(p);
          float a = atan(p.x, p.y);
          float lobe = 0.45 + 0.32 * cos(a * 5.0) + 0.12 * cos(a * 10.0);
          float stem = step(abs(p.x), 0.05) * step(p.y, -0.25) * step(-0.92, p.y);
          float edgeSoft = mix(0.18, 0.04, smoothstep(0.25, 0.85, vDepth));
          float leaf = max(1.0 - smoothstep(lobe - edgeSoft, lobe + edgeSoft, r), stem);
          vec3 redA = vec3(0.78, 0.18, 0.09);
          vec3 redB = vec3(0.92, 0.42, 0.13);
          vec3 col = mix(redA, redB, fract(vSeed * 3.7));
          float alpha = leaf * uAmount * mix(0.45, 0.92, vDepth);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  leafMesh.frustumCulled = false;
  leafMesh.renderOrder = 7;
  scene.add(leafMesh);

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

      // Update rain
      rainUniforms.uTime.value = elapsed;
      rainUniforms.uAmount.value = seasonMix.x;
      rainUniforms.uWind.value = currentWind;
      rainUniforms.uNight.value = lightMix.z;
      rainMesh.visible = seasonMix.x > 0.005;

      // Update depth snow
      snowCtrl.step(reducedMotion ? 0 : dt, width, height, {
        wind: currentWind,
        focus: focusDist,
        amount: seasonMix.y,
        zoom: 0,
        night: lightMix.z,
      });
      // Sync snow's internal lightMix with our interpolated lightMix
      snowCtrl.uniforms.lightMix.value.copy(lightMix);

      // Update autumn leaves
      leafUniforms.uTime.value = elapsed;
      leafUniforms.uAmount.value = seasonMix.z;
      leafUniforms.uWind.value = currentWind;
      leafMesh.visible = seasonMix.z > 0.005;

      return {
        rain: seasonMix.x,
        snow: seasonMix.y,
        autumn: seasonMix.z,
        clear: seasonMix.w,
        wind: currentWind,
      };
    },
    dispose() {
      skyPlane.geometry.dispose();
      skyPlane.material.dispose();
      rainGeo.dispose();
      rainMesh.material.dispose();
      leafGeo.dispose();
      leafMesh.material.dispose();
      snowCtrl.dispose();
    },
  };
}
