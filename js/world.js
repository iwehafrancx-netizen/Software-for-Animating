// The sky: day and night, sun, moon, stars and drifting clouds.
// One number controls it all: the time of day in hours (12 = midday, 0 = midnight, 6 = sunrise, 18 = sunset).
import * as THREE from 'three';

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
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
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

export function createSky(scene, { sun, hemi, renderer }) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: C('#2f7fdc') }, horizon: { value: C('#a8d8f2') }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: C('#fff3d6') }, stars: { value: 0 }, sunUp: { value: 1 } },
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
  dome.frustumCulled = false; dome.renderOrder = -10;
  dome.onBeforeRender = (r, s, cam) => { dome.position.copy(cam.position); dome.scale.setScalar(Math.max(1, cam.far * 0.8 / 400)); dome.updateMatrixWorld(); }; // always just inside the far edge, however far you zoom out
  scene.add(dome);

  // blocky clouds, high up, that drift slowly while the animation plays
  const clouds = new THREE.Group();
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
    clouds.add(c);
  }
  scene.add(clouds);

  const sunDir = new THREE.Vector3();
  const world = {
    time: 12, fog: 0, dome, clouds,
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
      if (scene.fog) scene.fog.color.copy(horizon);
      world.applyFog();
    },
    setFog(amount) { world.fog = amount; world.applyFog(); },
    applyFog() {
      if (world.fog <= 0) { scene.fog = null; return; }
      if (!scene.fog) scene.fog = new THREE.Fog(mat.uniforms.horizon.value.clone(), 10, 100);
      scene.fog.color.copy(mat.uniforms.horizon.value);
      scene.fog.near = THREE.MathUtils.lerp(40, 2, world.fog); scene.fog.far = THREE.MathUtils.lerp(160, 22, world.fog);
    },
    // clouds move with the animation's clock, so the video always matches the editor
    drift(seconds) {
      for (const c of clouds.children) { let x = c.userData.x0 + seconds * 1.2; x = ((x + 150) % 300 + 300) % 300 - 150; c.position.x = x; }
    },
    label(hours) {
      const h = ((hours % 24) + 24) % 24, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
      const name = h < 4.5 || h >= 20.5 ? 'Night 🌙' : h < 7 ? 'Sunrise 🌅' : h < 10.5 ? 'Morning 🌤️' : h < 14.5 ? 'Midday ☀️' : h < 17.5 ? 'Afternoon 🌤️' : 'Sunset 🌇';
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${name}`;
    },
    isNight(hours) { const h = ((hours % 24) + 24) % 24; return h < 5.9 || h >= 18.1; },
  };
  world.setTime(12);
  return world;
}
