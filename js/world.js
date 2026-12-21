// The sky: day and night, sun, moon, stars and drifting clouds.
// One number controls it all: the time of day in hours (12 = midday, 0 = midnight, 6 = sunrise, 18 = sunset).
// Two looks: "realistic" (General and Roblox: light scattered by the air like the real sky, soft clouds,
// a glowing moon, twinkling stars and the Milky Way at night) and blocky (Minecraft: flat colours, square sun, block clouds).
import * as THREE from 'three';
import { setNightGlow } from './houses.js';
const _sd = new THREE.Vector3(), _sr = new THREE.Vector3(), _su = new THREE.Vector3(), _sp = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0); // shadow follow (no new objects every frame)

const C = (h) => new THREE.Color(h);
// sky colors by how high the sun is (-1 = deep night, 1 = sun straight up)
const SKY = [
  [-1.0, C('#03050f'), C('#0b1026')],
  [-0.25, C('#060b1f'), C('#18204a')],
  [-0.08, C('#1a2350'), C('#5a3f6e')],
  [0.0, C('#33427a'), C('#f08a5a')],
  [0.12, C('#4a76c4'), C('#ffbf80')],
  [0.3, C('#3f8ee0'), C('#b5ddf5')],
  [1.0, C('#2f7fdc'), C('#a8d8f2')],
];
function skyColors(s) {
  let i = 0; while (i < SKY.length - 2 && s > SKY[i + 1][0]) i++;
  const [a, ta, ha] = SKY[i], [b, tb, hb] = SKY[i + 1];
  const t = THREE.MathUtils.clamp((s - a) / (b - a), 0, 1);
  return [ta.clone().lerp(tb, t), ha.clone().lerp(hb, t)];
}
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const VERT = `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`;
const FRAG = `
uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor; uniform float stars; uniform float sunUp;
uniform float real; uniform float clock; uniform float cloudy;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
// how much air the light goes through, looking up at this angle (1 = straight up)
float airmass(float c) { c = clamp(c, 0.0, 1.0); return 1.0 / (c + 0.15 * pow(max(93.885 - degrees(acos(c)), 0.01), -1.253)); }
const vec3 BR = vec3(5.5e-3, 13.0e-3, 22.4e-3); // how strongly the air scatters red, green, blue (blue the most: the sky is blue)
const vec3 BM = vec3(4.0e-3);                    // haze
// the light the air sends toward the eye, from a light coming from direction L
vec3 scatter(vec3 d, vec3 L, float power) {
  float mu = dot(d, L);
  float pR = 0.0596831 * (1.0 + mu * mu);
  float g = 0.8, pM = 0.1193662 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  float vh = max(d.y, 0.0) + 0.002;
  vec3 ext = BR * 8.0 * airmass(vh) + BM * 1.2 * airmass(vh);
  float lh = max(L.y + 0.08, 0.0) / 1.08;            // the light still lights the high air a little after it sets
  vec3 sunlit = power * exp(-(BR * 8.0 * airmass(lh) + BM * 1.2 * airmass(lh)));
  vec3 lin = sunlit * (BR * pR + BM * pM) / (BR + BM) * (1.0 - exp(-ext));
  lin += sunlit * 0.012 * (1.0 - exp(-ext));          // light bounced around more than once
  return lin;
}
vec3 realSky(vec3 d) {
  float sunVis = smoothstep(-0.16, 0.0, sunDir.y);
  vec3 moonDir = normalize(vec3(-sunDir.x, max(-sunDir.y, 0.0) * 0.55 + 0.22, -sunDir.z - 0.2));
  float low = 1.0 - smoothstep(0.0, 0.35, sunDir.y); // the sun near the horizon: a bigger, warmer glow
  vec3 col = scatter(d, sunDir, 22.0 * sunVis * (1.0 + 1.6 * low));
  float night = 1.0 - smoothstep(-0.12, 0.04, sunDir.y);
  col += scatter(d, moonDir, 1.1 * night) * vec3(0.8, 0.88, 1.0);
  col += vec3(0.0035, 0.0055, 0.012) * night;           // the night sky's own faint glow
  float h = d.y;
  // stars that twinkle, and the Milky Way (a faint band of light), only on clear dark nights
  float dark = 1.0 - smoothstep(-0.2, -0.06, sunDir.y); // stars only once the sky is really dark
  if (h > 0.0 && dark > 0.0) {
    vec3 g = floor(d * 260.0); float r = hash(g);
    vec3 c = fract(d * 260.0) - 0.5; float dotS = smoothstep(0.35, 0.0, length(c));
    float tw = 0.6 + 0.4 * sin(clock * (2.0 + 6.0 * hash(g + 7.0)) + r * 40.0);
    float star = step(0.991, r) * dotS * (0.4 + 1.6 * hash(g + 3.1)) * tw;
    vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.85, 0.7), hash(g + 11.0));
    vec3 band = normalize(vec3(0.35, 0.25, 0.9));
    float mw = exp(-pow(dot(d, band) * 3.2, 2.0)) * (0.35 + 0.65 * fbm(d.xz * 6.0 + d.y * 3.0));
    col += (tint * star * 0.7 + vec3(0.05, 0.05, 0.065) * mw) * dark * smoothstep(0.0, 0.25, h);
  }
  // the moon: a glowing disc with darker patches, and a soft halo
  float md = dot(d, moonDir);
  float disc = smoothstep(0.99975, 0.9998, md);
  vec3 mp = d - moonDir * md;
  float spots = 0.75 + 0.25 * fbm(mp.xy * 900.0 + mp.z * 400.0);
  col += (vec3(0.95, 0.95, 0.9) * disc * spots * 1.6 + vec3(0.25, 0.3, 0.4) * pow(max(md, 0.0), 600.0) * 0.6 + vec3(0.08, 0.1, 0.14) * pow(max(md, 0.0), 40.0) * 0.3) * night;
  // the sun: a bright round disc, reddened by the air near the horizon
  float sd = dot(d, sunDir);
  vec3 sunCol = exp(-(BR * 8.0 * airmass(max(sunDir.y, 0.0) + 0.002) + BM * 1.2 * airmass(max(sunDir.y, 0.0) + 0.002)));
  col += sunCol * 30.0 * smoothstep(0.99996, 0.99998, sd) * smoothstep(-0.02, 0.01, h);
  // soft clouds on a layer high above, lit by the sun from the side, moving slowly with the wind
  if (h > 0.0 && cloudy > 0.0) {
    vec2 uv = d.xz / (h + 0.06) * 0.9 + vec2(clock * 0.012, clock * 0.004);
    float n = fbm(uv);
    float cov = smoothstep(0.5, 0.78, n) * smoothstep(0.0, 0.18, h) * cloudy;
    float lit = clamp(0.5 + (n - fbm(uv + sunDir.xz * 0.08)) * 3.0, 0.0, 1.0);
    vec3 sunlight = 22.0 * sunVis * exp(-(BR * 8.0 * airmass(max(sunDir.y, 0.0) + 0.05) + BM * 1.2 * airmass(max(sunDir.y, 0.0) + 0.05)));
    vec3 ambient = scatter(vec3(0.0, 1.0, 0.0), sunDir, 22.0 * sunVis) * 2.5 + vec3(0.01, 0.012, 0.02) * night;
    vec3 cc = ambient + sunlight * 0.04 * (0.35 + 0.65 * lit) + vec3(0.02, 0.025, 0.035) * night * lit;
    col = mix(col, cc, cov * 0.92);
  }
  // below the horizon: a hazy far ground
  col = mix(col, scatter(vec3(d.x, 0.0, d.z), sunDir, 22.0 * sunVis) * 0.6 + vec3(0.002, 0.003, 0.006) * night, smoothstep(0.0, -0.08, h));
  col = 1.0 - exp(-col * 1.6);                         // bright light softly squeezed into what a screen can show
  return pow(col, vec3(1.0 / 1.25));
}
void main() {
  vec3 d = normalize(vDir);
  if (real > 0.5) { gl_FragColor = vec4(realSky(d), 1.0); return; }
  float h = clamp(d.y, -1.0, 1.0);
  vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.55));
  col = mix(col, horizon * 0.55, smoothstep(0.0, -0.25, h));            // below the horizon
  // sun: a square-ish bright disc with a soft glow
  float sd = dot(d, sunDir);
  col += sunColor * (pow(max(sd, 0.0), 900.0) * 6.0 + pow(max(sd, 0.0), 12.0) * 0.35) * sunUp;
  // moon on the other side
  float md = dot(d, -sunDir);
  col += vec3(0.85, 0.9, 1.0) * smoothstep(0.9993, 0.9996, md) * stars * 1.3;
  // stars at night
  if (stars > 0.0 && h > 0.0) {
    vec3 g = floor(d * 160.0);
    float r = hash(g);
    col += vec3(step(0.9965, r) * (0.6 + 0.4 * hash(g + 3.1))) * stars * smoothstep(0.0, 0.2, h);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

// the same air model as the sky shader, worked out here for the lights and the fog
const BR = [5.5e-3, 13.0e-3, 22.4e-3], BM = 4.0e-3;
function airmass(c) { c = Math.min(1, Math.max(0, c)); return 1 / (c + 0.15 * Math.pow(Math.max(93.885 - THREE.MathUtils.radToDeg(Math.acos(c)), 0.01), -1.253)); }
function transmit(y) { const a = airmass(Math.max(y, 0) + 0.002); return BR.map((b) => Math.exp(-(b * 8 * a + BM * 1.2 * a))); }
const realFogColor = new THREE.Color();
let realLight = () => {};

export function createSky(scene, { sun, hemi, renderer }) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: C('#2f7fdc') }, horizon: { value: C('#a8d8f2') }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: C('#fff3d6') }, stars: { value: 0 }, sunUp: { value: 1 }, real: { value: 0 }, clock: { value: 0 }, cloudy: { value: 1 } },
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
  dome.frustumCulled = false; dome.renderOrder = -10;
  dome.onBeforeRender = (r, s, cam) => { dome.position.copy(cam.position); dome.scale.setScalar(Math.max(1, cam.far * 0.8 / 400)); dome.updateMatrixWorld(); }; // always just inside the far edge, however far you zoom out
  scene.add(dome);

  // blocky clouds, high up, that drift slowly while the animation plays
  const clouds = new THREE.Group(); // switched on and off as a whole ("Clouds" tick); the block clouds are inside, the soft ones are in the sky itself
  const blocks = new THREE.Group(); clouds.add(blocks);
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92, emissive: 0xffffff, emissiveIntensity: 0.25, fog: false });
  const rand = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();
  const unit = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 22; i++) {
    const c = new THREE.Group();
    const w = 6 + Math.floor(rand() * 10), d = 4 + Math.floor(rand() * 8);
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(unit, cloudMat);
      m.scale.set(w - k * 2 * rand(), 1.6, d - k * 2 * rand()); m.position.set((rand() - 0.5) * 4, 0, (rand() - 0.5) * 4);
      c.add(m);
    }
    c.position.set((rand() - 0.5) * 300, 24 + rand() * 8, (rand() - 0.5) * 300);
    c.userData.x0 = c.position.x;
    blocks.add(c);
  }
  scene.add(clouds);

  const sunDir = new THREE.Vector3();
  const world = {
    time: 12, fog: 0, dome, clouds, real: false,
    // realistic sky (General, Roblox) or the blocky one (Minecraft)
    setRealistic(on) {
      world.real = !!on; mat.uniforms.real.value = on ? 1 : 0; blocks.visible = !on;
      renderer.toneMapping = on ? THREE.NeutralToneMapping : THREE.NoToneMapping;
      scene.traverse((m) => { if (m.material) [].concat(m.material).forEach((x) => { x.needsUpdate = true; }); });
      world.setTime(world.time);
    },
    // the shadows follow the part of the world being looked at (a big city has shadows everywhere you go)
    follow(p) {
      if (!world.real) return;
      // move the shadow picture only in whole shadow-pixel steps, so shadows stay still (no shimmer) when the view moves
      const dir = _sd.copy(sun.userData.dir || _up).normalize(), cam = sun.shadow.camera;
      const texel = (cam.right - cam.left) / sun.shadow.mapSize.x;
      _sr.crossVectors(_up, dir); if (_sr.lengthSq() < 1e-6) _sr.set(1, 0, 0); _sr.normalize(); _su.crossVectors(dir, _sr);
      _sp.set(p.x, 0, p.z);
      const u = Math.round(_sp.dot(_sr) / texel) * texel, v = Math.round(_sp.dot(_su) / texel) * texel, w = _sp.dot(dir);
      sun.target.position.copy(_sr).multiplyScalar(u).addScaledVector(_su, v).addScaledVector(dir, w); sun.target.updateMatrixWorld();
      sun.position.copy(dir).multiplyScalar(30).add(sun.target.position);
    },
    // hours: any number (it wraps around every 24)
    setTime(hours) {
      world.time = hours;
      const h = ((hours % 24) + 24) % 24;
      const a = (h - 6) / 12 * Math.PI; // 6h = sunrise (0), 12h = up (π/2), 18h = sunset (π)
      sunDir.set(Math.cos(a), Math.sin(a) * 0.8, 0.55).normalize(); // a slanted path, so midday still has shadows
      const s = sunDir.y;
      const [top, horizon] = skyColors(s);
      mat.uniforms.top.value.copy(top); mat.uniforms.horizon.value.copy(horizon);
      mat.uniforms.sunDir.value.copy(sunDir);
      const warm = 1 - smooth(0.05, 0.35, s);
      mat.uniforms.sunColor.value.set('#fff3d6').lerp(C('#ff8a3d'), warm);
      mat.uniforms.sunUp.value = smooth(-0.08, 0.02, s);
      mat.uniforms.stars.value = smooth(0.0, -0.2, s);
      // the light in the scene: the sun by day, the moon (weak and blue) by night
      const day = smooth(-0.04, 0.25, s);
      if (s > -0.02) {
        sun.position.copy(sunDir).multiplyScalar(30); sun.color.set('#ffffff').lerp(C('#ffb070'), warm);
        sun.intensity = 2.0 * day;
      } else {
        sun.position.copy(sunDir).multiplyScalar(-30); sun.color.set('#9db4ff');
        sun.intensity = 0.35 * smooth(-0.02, -0.25, s);
      }
      sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld();
      hemi.intensity = 0.25 + 1.2 * day;
      hemi.color.copy(top).lerp(C('#ffffff'), 0.5); hemi.groundColor.set('#556644').multiplyScalar(0.3 + 0.7 * day);
      cloudMat.color.set('#ffffff').lerp(C('#ffc0a0'), warm * day).multiplyScalar(0.25 + 0.75 * day);
      cloudMat.emissive.copy(cloudMat.color); cloudMat.emissiveIntensity = 0.15 + 0.2 * day;
      renderer.toneMappingExposure = 1;
      if (world.real) realLight(sunDir); else setNightGlow(1 - smooth(-0.1, 0.12, s)); // lit windows follow the time of day in every sky
      sun.userData.dir = sun.position.clone().normalize();
      if (scene.fog) scene.fog.color.copy(world.real ? realFogColor : horizon);
      world.applyFog();
    },
    setFog(amount) { world.fog = amount; world.applyFog(); },
    applyFog() {
      // realistic: a light haze far away, so the ground melts into the sky at the horizon
      if (world.fog <= 0 && world.real) { if (!scene.fog) scene.fog = new THREE.Fog(realFogColor.clone(), 90, 480); scene.fog.color.copy(realFogColor); scene.fog.near = 90; scene.fog.far = 480; return; }
      if (world.fog <= 0) { scene.fog = null; return; }
      const fc = world.real ? realFogColor : mat.uniforms.horizon.value;
      if (!scene.fog) scene.fog = new THREE.Fog(fc.clone(), 10, 100);
      scene.fog.color.copy(fc);
      scene.fog.near = THREE.MathUtils.lerp(40, 2, world.fog); scene.fog.far = THREE.MathUtils.lerp(160, 22, world.fog);
    },
    // clouds move with the animation's clock, so the video always matches the editor
    drift(seconds) {
      mat.uniforms.clock.value = seconds; mat.uniforms.cloudy.value = clouds.visible ? 1 : 0;
      for (const c of blocks.children) { let x = c.userData.x0 + seconds * 1.2; x = ((x + 150) % 300 + 300) % 300 - 150; c.position.x = x; }
    },
    label(hours) {
      const h = ((hours % 24) + 24) % 24, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
      const name = h < 4.5 || h >= 20.5 ? 'Night 🌙' : h < 7 ? 'Sunrise 🌅' : h < 10.5 ? 'Morning 🌤️' : h < 14.5 ? 'Midday ☀️' : h < 17.5 ? 'Afternoon 🌤️' : 'Sunset 🌇';
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${name}`;
    },
    isNight(hours) { const h = ((hours % 24) + 24) % 24; return h < 5.9 || h >= 18.1; },
  };
  // realistic light: sunlight reddened by the air at sunrise and sunset, a blue sky light, soft blue moonlight at night
  realLight = (dir) => {
    const y = dir.y, day = smooth(-0.06, 0.2, y), night = 1 - smooth(-0.12, 0.04, y);
    const t = transmit(y);
    if (y > -0.04) {
      sun.position.copy(dir).multiplyScalar(30); sun.color.setRGB(t[0], t[1], t[2]).multiplyScalar(1 / Math.max(t[0], t[1], t[2], 1e-3));
      sun.intensity = 3.0 * smooth(-0.04, 0.12, y) * (0.35 + 0.65 * t[1] / Math.max(t[0], 1e-3));
    } else {
      const moon = new THREE.Vector3(-dir.x, Math.max(-dir.y, 0) * 0.55 + 0.22, -dir.z - 0.2).normalize();
      sun.position.copy(moon).multiplyScalar(30); sun.color.set('#d4defa'); sun.intensity = 0.8 * night;
    }
    // the sky light: blue by day, deep blue at night, warm at sunset
    const skyC = new THREE.Color().setRGB(0.32 + 0.1 * t[0], 0.45 + 0.05 * t[1], 0.75);
    const warm = 1 - smooth(0.02, 0.3, y);
    skyC.lerp(new THREE.Color('#ffb48a'), warm * day * 0.5);
    hemi.color.copy(skyC.clone().lerp(new THREE.Color('#5a6680'), night));
    hemi.groundColor.set('#5a5246').multiplyScalar(0.25 + 0.75 * day);
    hemi.intensity = 0.4 + 0.85 * day + 0.35 * (1 - day) * (1 - night); // a little light stays in the air at dusk
    setNightGlow(1 - smooth(-0.1, 0.12, y)); // lit windows in the town at dusk and night
    // haze colour near the ground (also the fog colour)
    realFogColor.setRGB(0.62 + 0.3 * warm, 0.72 + 0.05 * warm, 0.86 - 0.25 * warm).multiplyScalar(0.08 + 0.92 * day).lerp(new THREE.Color('#0b1222'), night * 0.9);
  };
  world.setTime(12);
  return world;
}
