// 3D Animator — main program.
// A tiny 3D animator for Minecraft-style and Roblox-style videos. Runs fully in the browser.
// Guide for people and AI tools: AI_GUIDE.md
import * as THREE from 'three';
import { OrbitControls } from '../lib/addons/controls/OrbitControls.js';
import { TransformControls } from '../lib/addons/controls/TransformControls.js';
import { GLTFLoader } from '../lib/addons/loaders/GLTFLoader.js';
import { TGALoader } from '../lib/addons/loaders/TGALoader.js';
import { MeshoptDecoder } from '../lib/addons/libs/meshopt_decoder.module.js';
import { tex, blockMaterials, TEXTURES, textureThumb, setTexturePack, textureMode } from './textures.js';
import { canvasTexture } from './textures.js';
import { MC_BLOCKS } from './mcblocks.js';
import { officialPicture, loadOfficialBlocks, officialSkin, playerSkin, villagerSkin, MOB_SKINS, PLAYER_SKINS, PROFESSIONS, BIOMES } from './mcpack.js';
import { MOBS, buildMobRig } from './mobs.js';
import { OFFICIAL_MOBS, loadOfficialModel, loadOverlay, buildOfficialMob } from './mcgeo.js';
import { ACCESSORIES, dressUp, HAIR_COLORS } from './accessories.js';
import { applyClothes, blankTemplate, OUTFITS, outfitPictures, TORSO, RIGHT as RBX_RIGHT, LEFT as RBX_LEFT } from './roblox.js';
import { makeItem, clearItemCache, ALL_ITEMS, BOX_ITEMS } from './items.js';
import { applyLook, applyGlow, FACE_NAMES, faceThumb, shrinkPicture as shrinkTexPicture } from './look.js';
import { createSky } from './world.js';
import { village, town } from './worlds.js';
import { bigVillage } from './bigvillage.js';
import { hugeVillage } from './hugevillage.js';
import { robloxCity } from './robloxcity.js';
import { lowCity, CITY, CARS } from './lowcity.js';
import { buildHouse, KINDS as HOUSE_KINDS } from './houses.js';
import { skinLook, buildPixelGuy, buildBlockyGuy, setPixelSkin, setBlockyColor, setShirtPicture, applyFace, composeSkin, colorKey, drawBlockyFace } from './characters.js';
import { EXPRESSIONS, EYES, BROWS, MOUTHS, DEFAULT_FACE, normalizeFace, expressionFace, matchExpression } from './faces.js';
import { PRESETS, presetsFor, findPreset, FAMILY_LABEL } from './presets.js';
import { scanModel, applyRig, islandsOf, FAMILY_ROLES, defaultParent, ANIMAL_LABEL } from './scanner.js';
import { openSkinEditor, initSkinEditor } from './skineditor.js';
import { AudioMix, blobToDataURL, clipLen, peaks } from './sound.js';
import { SFX, sfxDataURL } from './sfx.js';
import { drawTexts, TEXT_STYLES } from './captions.js';
import { QUALITIES, SHAPES, videoSize, canWebCodecs, exportMP4, exportRecorder } from './exporter.js';
import { buildPrompt, parseReply, runActions, COMMANDS } from './ai.js';
import { ask, tell, saveFile, initDialog, dialogOpen } from './dialog.js';
import * as cloud from './cloud.js';
import { startAiLink } from './ailink.js';
import { createSculpt, geoToJSON, geoFromJSON } from './sculpt.js';
import { startTour, tourIsOpen } from './tour.js';
import { RIG_TYPES, RIG_ORDER, allPoints, allBones, isLeft, twin, autoFit, buildArmature, boneAtFace, buildMannequin, MANNEQUIN_POINTS, boneChain, addBoneShapes, defaultPoints, rigFamily, baseRig, RIG_GROUPS, derivePoints, carriedPoints, handPoints, lastFit } from './armature.js';

const $ = (id) => document.getElementById(id);
const VIDEO_ASPECT = 16 / 9;
const deg = THREE.MathUtils.degToRad;
const UP = new THREE.Vector3(0, 1, 0);

// ===========================================================================
// 3D setup
// ===========================================================================
const canvas = $('canvas');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
catch (err) {
  // this computer or browser cannot draw 3D: say so plainly instead of leaving dead buttons
  const box = document.createElement('div'); box.className = 'no3d';
  box.innerHTML = '<div><b>😕 3D is switched off in this browser</b><p>3▶ Animator needs 3D graphics (WebGL) to work.</p>' +
    '<p>Try this:</p><ol><li>Open the app in <b>Chrome</b> or <b>Edge</b>.</li>' +
    '<li>In the browser settings, turn on <b>"Use graphics acceleration when available"</b>, then restart the browser.</li>' +
    '<li>Update your browser and your computer\'s graphics driver.</li></ol></div>';
  document.body.appendChild(box);
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#87ceeb');
const hemi = new THREE.HemisphereLight(0xffffff, 0x556644, 1.4); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(8, 14, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 70 });
scene.add(sun); scene.add(sun.target);
// the sky: day and night, sun, moon, stars, clouds (see world.js)
const world = createSky(scene, { sun, hemi, renderer });

const editCam = new THREE.PerspectiveCamera(50, 1, 0.05, 500);
editCam.position.set(5, 4, 7);
const shotCam = new THREE.PerspectiveCamera(45, VIDEO_ASPECT, 0.05, 5000);
shotCam.position.set(0, 1.4, 6); shotCam.lookAt(0, 1, 0);
scene.add(shotCam);

const orbit = new OrbitControls(editCam, canvas);
orbit.target.set(0, 1, 0); orbit.update();
// zoom has no limit: it zooms towards the mouse, and close to the point it turns around it keeps going ("zoom through")
orbit.minDistance = 0; orbit.maxDistance = Infinity; orbit.zoomToCursor = true;
// The turning point follows what you look at (like Blender's "auto depth"): zoom in on a small thing and
// turning goes around that thing, close by, not around the whole world far behind it.
const _ndc = new THREE.Vector2(), _fwd = new THREE.Vector3();
function depthAt(e) {
  // how far in front of the camera the thing under the mouse is (null: only sky there)
  const r = canvas.getBoundingClientRect(), cam = orbit.object;
  _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(_ndc, cam);
  const list = ground.visible ? [ground] : [];
  for (const o of objects) if (o.type !== 'light' && o.root.visible) o.root.traverse((m) => { if (m.isMesh && m.visible && !m.userData.boneShape && !m.isSkinnedMesh) list.push(m); });
  const h = raycaster.intersectObjects(list, false)[0];
  return h ? h.point.sub(cam.position).dot(cam.getWorldDirection(_fwd)) : null;
}
function pivotAt(e) {
  // keep looking exactly the same way; only move the turning point to the depth of that thing
  const d = depthAt(e); if (d === null || d <= 0) return null;
  const cam = orbit.object; orbit.target.copy(cam.position).addScaledVector(cam.getWorldDirection(_fwd), d);
  return d;
}
// Mouse-wheel zoom (the app's own, smooth). Each notch glides toward what is under the mouse, a part of the
// way there, but never less than a small step: so it does not brake in front of a wall, it keeps going in
// and through. Zooming out takes bigger steps the farther away you are. The turning point moves along too.
const zoomGlide = new THREE.Vector3(); let zoomBurst = false, zoomLast = 0, zoomT = 0, zoomSpeed = 0, zoomDir = 0, depthCache = { t: 0, d: null, x: -1, y: -1 };
function depthUnder(e) { // the same as depthAt, but not worked out again for every tiny trackpad scroll
  const now = performance.now();
  if (now - depthCache.t > 90 || Math.abs(e.clientX - depthCache.x) + Math.abs(e.clientY - depthCache.y) > 6) depthCache = { t: now, d: depthAt(e), x: e.clientX, y: e.clientY };
  return depthCache.d;
}
canvas.addEventListener('wheel', (e) => {
  if (fly.on) return;
  e.preventDefault(); e.stopImmediatePropagation(); // the orbit controls' own jumpy wheel zoom is not used
  if (!orbit.enabled) return;
  const cam = orbit.object;
  let dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
  if (e.ctrlKey) dy *= 2.5; // a trackpad pinch
  const notches = THREE.MathUtils.clamp(-dy / 100, -2, 2); // more than 0 = closer
  if (!notches) return;
  if (state.view === 'shot' && !zoomBurst) pushUndo();
  zoomBurst = true; const now = performance.now();
  const r = canvas.getBoundingClientRect();
  _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(_ndc, cam);
  const shot = state.view === 'shot'; // the video camera: it moves straight ahead, calmly
  if (shot) raycaster.ray.direction.copy(cam.getWorldDirection(_fwd));
  const toPivot = cam.position.distanceTo(orbit.target), d = shot ? null : depthUnder(e);
  // keep the speed you had while you keep scrolling the same way (it does not brake in front of a wall)
  const going = now - zoomLast < 400 && Math.sign(notches) === zoomDir ? zoomSpeed * 0.9 : 0;
  const least = THREE.MathUtils.clamp(toPivot * 0.04, 0.12, 2);
  let per;
  if (shot) per = Math.max(Math.min(toPivot, 12) * 0.12, 0.08, going);
  else if (notches > 0) per = Math.max((d !== null && d > 0 ? d : toPivot) * 0.2, least, going); // d: how far the thing under the mouse is
  else per = Math.max(Math.max(toPivot, d !== null && d > 0 ? d : 0) * 0.15, least, going);
  zoomSpeed = per; zoomDir = Math.sign(notches); zoomLast = now;
  zoomGlide.addScaledVector(raycaster.ray.direction, per * notches);
}, { capture: true, passive: false });
// each frame: glide part of the way (about a tenth of a second for the whole move)
function glideZoom() {
  const now = performance.now(), dt = Math.min(0.1, (now - (zoomT || now)) / 1000); zoomT = now;
  if (zoomGlide.lengthSq() > 1e-12) {
    const cam = orbit.object, k = 1 - Math.exp(-dt / 0.06);
    const step = zoomGlide.lengthSq() < 1e-8 ? zoomGlide.clone() : zoomGlide.clone().multiplyScalar(k);
    cam.position.add(step); orbit.target.add(step); zoomGlide.sub(step);
    orbit.update();
  } else if (zoomBurst && now - zoomLast > 250) {
    zoomBurst = false;
    if (state.view === 'shot') { if (state.autoKey) saveKey(state.frame, ['camera']); else changed(); }
  }
}
canvas.addEventListener('pointerdown', (e) => {
  // left button turns the view: turn around the thing under the mouse
  if (fly.on || e.button !== 0 || !orbit.enabled || gizmo.axis || state.view !== 'free') return;
  pivotAt(e);
}, { capture: true });

// ---- Walk & fly (like Minecraft creative): W A S D or arrows move, Space goes up, Shift goes down,
// drag with the mouse to look around, the mouse wheel sets the speed, Esc stops ----
const fly = { on: false, keys: new Set(), speed: 5, drag: null };
const FLY_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift', 'q', 'e']);
function setFly(on) {
  if (on === fly.on) return;
  if (on && state.view !== 'free') setView('free');
  fly.on = on; fly.keys.clear(); orbit.enabled = !on;
  $('viewFly').classList.toggle('on', on); canvas.classList.toggle('flying', on);
  if (on) toast('🕹️ Walk & fly: W A S D or arrows move · Space up · Shift down · drag to look · wheel = speed · Esc to stop', 5000);
  else { editCam.up.set(0, 1, 0); orbit.target.copy(editCam.position).addScaledVector(editCam.getWorldDirection(_fwd), 3); orbit.update(); }
}
window.addEventListener('keydown', (e) => {
  if (!fly.on || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { setFly(false); e.stopImmediatePropagation(); return; }
  if (FLY_KEYS.has(k)) { fly.keys.add(k); e.preventDefault(); e.stopImmediatePropagation(); }
}, { capture: true });
window.addEventListener('keyup', (e) => { fly.keys.delete(e.key.toLowerCase()); if (e.key === 'Shift') fly.keys.delete('shift'); }, { capture: true });
window.addEventListener('blur', () => fly.keys.clear());
canvas.addEventListener('pointerdown', (e) => { if (fly.on && !gizmo.axis) fly.drag = { x: e.clientX, y: e.clientY }; });
window.addEventListener('pointermove', (e) => {
  if (!fly.on || !fly.drag) return;
  const dx = e.clientX - fly.drag.x, dy = e.clientY - fly.drag.y; fly.drag = { x: e.clientX, y: e.clientY };
  const eu = new THREE.Euler().setFromQuaternion(editCam.quaternion, 'YXZ');
  eu.y -= dx * 0.004; eu.x = THREE.MathUtils.clamp(eu.x - dy * 0.004, -1.55, 1.55); eu.z = 0;
  editCam.quaternion.setFromEuler(eu);
});
window.addEventListener('pointerup', () => { fly.drag = null; });
canvas.addEventListener('wheel', (e) => {
  if (!fly.on) return;
  fly.speed = THREE.MathUtils.clamp(fly.speed * (e.deltaY < 0 ? 1.25 : 0.8), 0.05, 400);
  toast('🕹️ Speed: ' + (fly.speed < 1 ? fly.speed.toFixed(2) : Math.round(fly.speed)) + ' blocks a second');
}, { passive: true });
function flyStep(dt) {
  if (!fly.on || !fly.keys.size) return;
  const K = fly.keys, f = editCam.getWorldDirection(new THREE.Vector3()); f.y = 0;
  if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
  const right = new THREE.Vector3(-f.z, 0, f.x), m = new THREE.Vector3();
  if (K.has('w') || K.has('arrowup')) m.add(f);
  if (K.has('s') || K.has('arrowdown')) m.sub(f);
  if (K.has('d') || K.has('arrowright')) m.add(right);
  if (K.has('a') || K.has('arrowleft')) m.sub(right);
  if (K.has(' ') || K.has('e')) m.y += 1;
  if (K.has('shift') || K.has('q')) m.y -= 1;
  if (m.lengthSq() === 0) return;
  editCam.position.addScaledVector(m.normalize(), fly.speed * Math.min(dt, 0.1));
  orbit.target.copy(editCam.position).addScaledVector(editCam.getWorldDirection(_fwd), 3);
}
// near and far edges follow the zoom, so nothing gets cut off close up or far away
function fitCamRange(cam, d) {
  // a near edge that is not too tiny keeps far-away things from flickering
  const near = THREE.MathUtils.clamp(d * 0.008, 0.02, 100), far = Math.max(1000, d * 200);
  if (Math.abs(cam.near - near) / near > 0.2 || cam.far !== far) { cam.near = near; cam.far = far; cam.updateProjectionMatrix(); }
}
// back home: show the whole scene (or the starting view when it is empty)
function homeView() {
  if (state.view !== 'free') setView('free');
  const box = new THREE.Box3();
  for (const o of objects) if (o.type !== 'light' && o.root.visible) box.expandByObject(o.root);
  if (box.isEmpty() || box.getSize(new THREE.Vector3()).length() > 400) { editCam.position.set(5, 4, 7); orbit.target.set(0, 1, 0); }
  else {
    const c = box.getCenter(new THREE.Vector3()), size = Math.max(3, box.getSize(new THREE.Vector3()).length());
    orbit.target.copy(c); editCam.position.copy(c).add(new THREE.Vector3(0.55, 0.45, 0.75).normalize().multiplyScalar(size * 1.1));
  }
  editCam.up.set(0, 1, 0); orbit.update(); fitCamRange(editCam, editCam.position.distanceTo(orbit.target));
  toast('⌂ Back to your scene');
}
// far from everything (or under the ground)? offer the way back
let lostShown = false;
function checkLost() {
  const cam = orbit.object, far = cam.position.length() > 300 || orbit.target.length() > 300 || cam.position.y < -2;
  if (far !== lostShown) { lostShown = far; $('lostPill').hidden = !far; }
}
const gizmo = new TransformControls(editCam, canvas);
gizmo.setSize(0.85);
const gizmoHelper = gizmo.getHelper ? gizmo.getHelper() : gizmo;
scene.add(gizmoHelper);

// things only shown while editing (never in the video)
const editorOnly = new THREE.Group(); scene.add(editorOnly);
const grid = new THREE.GridHelper(60, 60, 0x000000, 0x000000);
grid.material.opacity = 0.12; grid.material.transparent = true; grid.position.y = 0.002;
editorOnly.add(grid);
const pathGroup = new THREE.Group(); editorOnly.add(pathGroup);
const selBoxes = new THREE.Group(); editorOnly.add(selBoxes);
// rig controls (see 'Rig controls' below)
const ctl = { show: false, ik: null, byObj: new Map() }; // the old pose boxes stay off: parts are posed like in Blender (click, then turn or move)
const ctlGroup = new THREE.Group(); ctlGroup.name = 'rig-controls'; editorOnly.add(ctlGroup);
const ikProxy = new THREE.Object3D(); ikProxy.name = 'ik-target'; editorOnly.add(ikProxy);

const groundTex = tex('grassTop').clone();
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(1000, 1000); groundTex.needsUpdate = true;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })); // always drawn just under roads and floors laid on it (no flicker)
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
scene.add(ground);

const camGizmo = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.35), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  body.position.z = 0.17;
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0x111111 }));
  lens.rotation.x = Math.PI / 2; lens.position.z = -0.06;
  const rec = new THREE.Mesh(new THREE.SphereGeometry(0.035), new THREE.MeshBasicMaterial({ color: 0xff3333 }));
  rec.position.set(0.1, 0.13, 0.25);
  const d = 1.2, h = Math.tan(deg(shotCam.fov / 2)) * d, w = h * VIDEO_ASPECT;
  const p = [[-w, h], [w, h], [w, -h], [-w, -h]].map(([x, y]) => new THREE.Vector3(x, y, -d));
  const o = new THREE.Vector3();
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([o, p[0], o, p[1], o, p[2], o, p[3], p[0], p[1], p[1], p[2], p[2], p[3], p[3], p[0]]),
    new THREE.LineBasicMaterial({ color: 0xffd23f }));
  [body, lens, rec].forEach((m) => { m.userData.pick = { objId: 'camera', nodeId: 'camera' }; });
  camGizmo.add(body, lens, rec, lines);
}
shotCam.add(camGizmo);

// helper the gizmo holds when several things are picked
const groupPivot = new THREE.Object3D(); scene.add(groupPivot);

// ===========================================================================
// Things in the scene
// ===========================================================================
const objects = [];
const nodes = new Map();     // nodeId → 3D piece that can be animated
const restPose = new Map();  // nodeId → its normal pose
let nextId = 1;
nodes.set('camera', shotCam);
// the time of day is stored like a thing's position (x = hours), so it can be saved on the timeline
const skyNode = new THREE.Object3D(); skyNode.position.x = 12;

const pack = (o) => [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()];
const unpack = (o, a) => { o.position.fromArray(a, 0); o.quaternion.fromArray(a, 3); o.scale.fromArray(a, 7); };
function registerNode(id, o) { nodes.set(id, o); restPose.set(id, pack(o)); }
registerNode('sky', skyNode);
function markPick(root, objId, nodeId) {
  root.traverse((m) => { if (m.isMesh) { m.userData.pick = { objId, nodeId }; m.castShadow = true; m.receiveShadow = true; } });
}
const objectById = (id) => objects.find((o) => o.id === id);
const isCharacter = (o) => !!o && (o.type === 'pixel' || o.type === 'blocky' || o.type === 'mob' || o.type === 'armature' || (o.type === 'model' && o.kind !== 'object'));
const hasFace = (o) => !!o && (o.type === 'pixel' || o.type === 'blocky');

const JOINT_LABEL = {
  root: 'Whole body', body: 'Body', head: 'Head', armL: 'Left arm', forearmL: 'Left elbow', armR: 'Right arm', forearmR: 'Right elbow',
  legL: 'Left leg', shinL: 'Left knee', legR: 'Right leg', shinR: 'Right knee',
};
// any other joint name gets a plain name: legFL → "Front left leg", leg2L → "Left leg 2", seg3 → "Body 3"
const WORD = { leg: 'leg', shin: 'lower leg', knee: 'lower leg', arm: 'arm', forearm: 'elbow', wing: 'wing', fin: 'fin', tail: 'tail', neck: 'neck',
  seg: 'body', abdomen: 'back end', ear: 'ear', foot: 'foot', paw: 'paw', jaw: 'jaw', antenna: 'feeler', spine: 'back', hip: 'hip', hand: 'hand', toe: 'toe',
  chest: 'chest', shoulder: 'collarbone', thumb: 'thumb', index: 'pointing finger', middle: 'middle finger', ring: 'ring finger', pinky: 'little finger', fingers: 'fingers' };
function jointLabel(name) {
  if (JOINT_LABEL[name]) return JOINT_LABEL[name];
  if (name.startsWith('🦴')) return name;
  let m = name.match(/^([a-zA-Z]+?)(F|B)(L|R)$/);
  if (m && WORD[m[1]]) return (m[2] === 'F' ? 'Front ' : 'Back ') + (m[3] === 'L' ? 'left ' : 'right ') + WORD[m[1]];
  m = name.match(/^([a-zA-Z]+?)(\d*)(L|R)?(\d*)$/);
  if (m && WORD[m[1]]) {
    const side = m[3] ? (m[3] === 'L' ? 'Left ' : 'Right ') : '', num = m[2] || m[4];
    const w = WORD[m[1]];
    return (side ? side + w : w[0].toUpperCase() + w.slice(1)) + (num ? ' ' + num : '');
  }
  return name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
}
const familyLabel = (f) => (f === 'humanoid' ? '🧑 Character' : ANIMAL_LABEL[f] || '🐾 Animal');
// which family of moves a character uses: humanoid, quad, bird, fish, snake, spider, insect
const familyOf = (o) => (o && o.family) || 'humanoid';
const mouthOnly = (o) => familyOf(o) !== 'humanoid';

function setupJoints(obj, jointObjs, pickMode = 'pieces') {
  obj.joints = {}; obj.parts = [];
  for (const [name, o] of Object.entries(jointObjs)) {
    const id = obj.id + '/' + name;
    registerNode(id, o); obj.joints[name] = id;
    obj.parts.push({ nodeId: id, label: jointLabel(name) });
  }
  if (pickMode === 'near') markPick(obj.root, obj.id, '@near');
  else repick(obj);
  computeNeutral(obj);
}
function repick(obj) {
  markPick(obj.root, obj.id, obj.joints.root);
  // every joint can be clicked; a part's own pieces win over its parent's (so mark parents first)
  const depth = (o) => { let d = 0; while (o && o !== obj.root) { o = o.parent; d++; } return d; };
  const list = Object.entries(obj.joints).filter(([n]) => n !== 'root').map(([n, id]) => [id, nodes.get(id)]).filter(([, o]) => o);
  list.sort((a, b) => depth(a[1]) - depth(b[1]));
  for (const [id, o] of list) markPick(o, obj.id, id);
  // the chest picks the whole body (click again for just the body)
  if (obj.joints.body) obj.root.traverse((m) => { if (m.isMesh && m.userData.pick.nodeId === obj.joints.body) m.userData.pick = { objId: obj.id, nodeId: obj.joints.root }; });
}

// how each joint sits when standing normally; moves are measured from this
function computeNeutral(obj) {
  obj.root.updateMatrixWorld(true);
  const rootInv = obj.root.getWorldQuaternion(new THREE.Quaternion()).invert();
  obj.neutral = {};
  for (const [name, id] of Object.entries(obj.joints)) {
    const o = nodes.get(id);
    const w = rootInv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()));
    obj.neutral[name] = { q: o.quaternion.clone(), p: o.position.clone(), s: o.scale.clone(), w, wInv: w.clone().invert() };
  }
  obj.F = obj.F || new THREE.Quaternion();
  obj.k = obj.k || 1;
}

async function buildCharacter(obj) {
  const rig = obj.type === 'pixel' ? buildPixelGuy(obj) : buildBlockyGuy(obj);
  obj.root = rig.root;
  obj.kind = obj.type === 'pixel' ? 'minecraft' : 'roblox';
  dressUp(obj); // hair, hats, glasses… (obj.data.wear)
  setupJoints(obj, rig.J);
  if (obj.type === 'blocky' && (obj.data.shirt || obj.data.pants)) await applyClothes(obj); // Roblox-style Shirt and Pants
  if (obj.type === 'pixel' && obj.data.skin) { await setPixelSkin(obj, obj.data.skin); repick(obj); }
  obj.data.faceKeys = (obj.data.faceKeys || []).map(([f, fc]) => [f, normalizeFace(fc)]);
}

// animals and mobs (dog, iron golem, villager): box models with joints, see js/mobs.js
async function buildMob(obj) {
  // the game's own model (fetched from the official sample pack) when there is one; the app's copy when offline
  let rig = null;
  if (obj.data.geo && OFFICIAL_MOBS[obj.data.geo] && obj.data.skin) {
    try { rig = await officialMobRig(obj); } catch (e) { console.warn('official model not loaded, using the built-in one', e); }
  }
  obj.official = !!rig;
  if (!rig) rig = buildMobRig(obj);
  const M = MOBS[obj.data.mob] || MOBS.dog;
  obj.root = rig.root; obj.kind = 'mob'; obj.family = M.body || (rig.J.legFL ? 'quad' : 'humanoid'); obj.quad = obj.family === 'quad';
  // bigger animals take longer steps: size moves by how high the body is (a cat = 1)
  if (M.shape) obj.k = Math.max(0.6, Math.min(2.2, rig.J.body.userData.abs.y / (10 / 16)));
  setupJoints(obj, rig.J);
}

const skinPics = new Map();
function skinPicture(url) {
  if (!skinPics.has(url)) skinPics.set(url, new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); res(canvasTexture(c)); };
    img.onerror = () => { skinPics.delete(url); rej(new Error('bad skin picture')); };
    img.src = url;
  }));
  return skinPics.get(url);
}
async function officialMobRig(obj) {
  const key = obj.data.geo, M = OFFICIAL_MOBS[key];
  const [model, pic] = await Promise.all([loadOfficialModel(key), skinPicture(obj.data.skin)]);
  let overlay = null, overlayPic = null;
  if (M.overlay) {
    try { overlay = await loadOverlay(key); const c = await officialPicture(M.overlay[2]); overlayPic = canvasTexture(c); } catch (e) { overlay = null; }
  }
  return buildOfficialMob(key, model, pic, overlay, overlayPic);
}

// general shapes (box, ball, cylinder…) in one plain color
const SHAPE_GEOS = {
  cube: () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), sphere: () => new THREE.SphereGeometry(0.5, 40, 24).translate(0, 0.5, 0),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 40).translate(0, 0.5, 0), cone: () => new THREE.ConeGeometry(0.5, 1, 40).translate(0, 0.5, 0),
  capsule: () => new THREE.CapsuleGeometry(0.35, 0.6, 8, 24).translate(0, 0.65, 0), torus: () => new THREE.TorusGeometry(0.4, 0.14, 20, 48).rotateX(-Math.PI / 2).translate(0, 0.14, 0),
  plane: () => new THREE.BoxGeometry(4, 0.04, 4).translate(0, 0.02, 0),
};
const SHAPE_NAMES = { cube: 'Box', sphere: 'Ball', cylinder: 'Cylinder', cone: 'Cone', capsule: 'Capsule', torus: 'Ring', plane: 'Floor' };
function buildShape(obj) {
  const mesh = new THREE.Mesh((SHAPE_GEOS[obj.data.shape] || SHAPE_GEOS.cube)(), new THREE.MeshStandardMaterial({ color: obj.data.color || '#8a9bb5', roughness: 0.6 }));
  obj.root = new THREE.Group(); obj.root.add(mesh);
  obj.kind = 'object';
  registerNode(obj.id + '/root', obj.root);
  obj.joints = { root: obj.id + '/root' };
  obj.parts = [{ nodeId: obj.id + '/root', label: 'Whole thing' }];
  markPick(obj.root, obj.id, obj.id + '/root');
}
function buildBlock(obj) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), blockMaterials(obj.data.blockType));
  mesh.position.y = 0.5;
  obj.root = new THREE.Group(); obj.root.add(mesh);
  obj.kind = 'object';
  registerNode(obj.id + '/root', obj.root);
  obj.joints = { root: obj.id + '/root' };
  obj.parts = [{ nodeId: obj.id + '/root', label: 'Block' }];
  markPick(obj.root, obj.id, obj.id + '/root');
}

// ---- texture pack: the project's own block pictures (name → picture), saved inside the project ----
let texturePack = {};   // name → data URL
let officialPack = null; // the real Minecraft pictures (name → canvas) when "Real Minecraft textures" is on; never saved, fetched again
async function useTexturePack(p) {
  texturePack = { ...(p || {}) };
  const canv = {};
  await Promise.all(Object.entries(texturePack).map(([name, url]) => new Promise((res) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.width; c.getContext('2d').drawImage(img, 0, 0); canv[name] = c; res(); }; // tall strips (animated water…) use their first square
    img.onerror = () => res(); img.src = url;
  })));
  setTexturePack({ ...(officialPack || {}), ...canv }); // the project's own pictures win over the official ones
  // the big grass ground uses the pack's grass too
  const g = tex('grassTop'); groundTex.image = g.image; groundTex.needsUpdate = true;
  clearItemCache();
  for (const o of objects) if (o._held) { for (const h of Object.values(o._held)) if (h) h.group.parent && h.group.parent.remove(h.group); o._held = {}; }
}
// rebuild every block and build so a new pack shows straight away
async function applyTexturePack(p) {
  await useTexturePack(p);
  const picked = selected && selected.nodeId; clearBlockPick(); // (the arrows must go on the new block, not the old one)
  for (const o of objects.filter((o) => o.type === 'block' || o.type === 'build')) {
    const pose = pack(o.root); scene.remove(o.root);
    if (o.type === 'block') buildBlock(o); else buildBuild(o);
    unpack(o.root, pose); if (o.data.faces || o.data.glow) applyLook(o); scene.add(o.root);
  }
  if (picked && nodes.has(picked)) selectNode(picked);
  tracksDirty = true; evaluate(state.frame); changed();
}

// ---- "Real Minecraft textures": fetched from Mojang's official sample pack, under the project's own pack ----
let realTexOn = false;
async function setRealTextures(on, quiet = false) {
  realTexOn = !!on; $('realTex').checked = realTexOn;
  if (!realTexOn) { officialPack = null; $('realTexState').textContent = ''; }
  else {
    $('realTexState').textContent = '(loading…)';
    try { officialPack = await loadOfficialBlocks((d, n) => { $('realTexState').textContent = `(loading ${Math.round((100 * d) / n)}%)`; }); $('realTexState').textContent = '(on)'; }
    catch (e) {
      officialPack = null; realTexOn = false; $('realTex').checked = false; $('realTexState').textContent = '(no internet)';
      if (!quiet) toast('🌐 Could not reach the official textures (no internet?). The app\'s own look-alikes stay on.');
      return false;
    }
  }
  plantMats.clear();
  await applyTexturePack(texturePack);
  refreshTexThumbs();
  if (!quiet) toast(realTexOn ? '🧱 Real Minecraft textures on' : '🎨 Back to the app\'s own look');
  return true;
}
$('realTex').onchange = (e) => setRealTextures(e.target.checked);

// ---- builds: many blocks that are picked and moved as one thing (a house, a tree, a well…) ----
// a texture name starting with "+" is a plant: two crossed see-through sheets (flowers, grass, torches)
const crossGeo = (() => {
  const a = new THREE.PlaneGeometry(1, 1), b = new THREE.PlaneGeometry(1, 1);
  a.rotateY(Math.PI / 4); b.rotateY(-Math.PI / 4);
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const A = a.attributes[k].array, B = b.attributes[k].array; const arr = new Float32Array(A.length + B.length); arr.set(A); arr.set(B, A.length); g.setAttribute(k, new THREE.BufferAttribute(arr, a.attributes[k].itemSize)); }
  const ia = a.index.array, ib = b.index.array; g.setIndex([...ia, ...[...ib].map((i) => i + 4)]);
  return g;
})();
const plantMats = new Map();
function plantMaterial(t) {
  if (!plantMats.has(t)) {
    const m = blockMaterials(t)[0].clone(); m.side = THREE.DoubleSide; m.alphaTest = 0.4; m.userData.selfLit = m.userData.selfLit;
    plantMats.set(t, m);
  }
  return plantMats.get(t);
}
const unitBox = new THREE.BoxGeometry(1, 1, 1);
// a stretched block (slab, fence post, glass pane…) shows its picture at true size instead of squashed,
// like the blocky game does: a half-high slab shows the bottom half of the picture
const fitBoxes = new Map();
function fitBox(sx, sy, sz) {
  if (sx === 1 && sy === 1 && sz === 1) return unitBox;
  const k = sx + ',' + sy + ',' + sz;
  if (!fitBoxes.has(k)) {
    const g = new THREE.BoxGeometry(1, 1, 1), uv = g.attributes.uv;
    const span = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]]; // faces: +x -x +y -y +z -z → (u, v) sizes
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      const n = f * 4 + i, [su, sv] = span[f];
      // keep the picture centred across (u) and sitting on the bottom (v), as slabs and posts do
      uv.setXY(n, 0.5 + (uv.getX(n) - 0.5) * su, uv.getY(n) * sv);
    }
    fitBoxes.set(k, g);
  }
  return fitBoxes.get(k);
}
function buildBuild(obj) {
  obj.root = new THREE.Group(); obj.kind = 'object';
  // grouped by texture and size: each group is drawn in one go
  // an entry can end with a turn in degrees (a furnace facing the room, a bed along a wall…)
  const byTex = new Map(); const add = (x, y, z, t, sx = 1, sy = 1, sz = 1, turn = 0) => {
    const plant = t[0] === '+', k = plant ? t : t + '|' + sx + ',' + sy + ',' + sz;
    if (!byTex.has(k)) byTex.set(k, { t, size: plant ? null : [sx, sy, sz], list: [] });
    byTex.get(k).list.push([x, y + sy / 2, z, sx, sy, sz, turn]);
  };
  for (const e of obj.data.blocks || []) {
    if (e[0] === 'fill') {
      const [, x0, y0, z0, x1, y1, z1, t, h] = e;
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) add(x, y, z, t, 1, h || 1, 1);
    } else add(...e);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (const { t, size, list } of byTex.values()) {
    const plant = t[0] === '+';
    const mats = plant ? [plantMaterial(t.slice(1))] : blockMaterials(t), same = mats.every((m) => m === mats[0]);
    const mesh = new THREE.InstancedMesh(plant ? crossGeo : fitBox(...size), same ? mats[0] : mats, list.length); // one material = one draw, much faster
    mesh.userData.tex = t;
    if (plant) mesh.userData.plant = true;
    if (/water|lava/i.test(t)) mesh.userData.liquid = true; // you can stand in these
    list.forEach(([x, y, z, sx, sy, sz, turn], i) => mesh.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromAxisAngle(UP, (turn || 0) * Math.PI / 180), sc.set(sx, sy, sz))));
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.computeBoundingBox();
    mesh.userData.flat = plant || list.every(([, y, , , sy]) => y + sy / 2 < 0.25); // paths, floors and plants: no shadow to cast
    obj.root.add(mesh);
  }
  for (const [x, y, z, color, power, reach] of obj.data.lights || []) {
    const l = new THREE.PointLight(color, 6 * power * power, reach, 2); l.position.set(x, y, z); obj.root.add(l);
  }
  registerNode(obj.id + '/root', obj.root);
  obj.joints = { root: obj.id + '/root' };
  obj.parts = [{ nodeId: obj.id + '/root', label: obj.name }];
  markPick(obj.root, obj.id, obj.id + '/root');
  for (const m of obj.root.children) if (m.userData.flat) m.castShadow = false;
}

// ---- ⛏️ single blocks inside a build (break, place, take out, split) ----
let blockPick = null; // { objId, t, c (centre, in the build), s (size), q (turn), n (side clicked) }
const blockMark = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)), new THREE.LineBasicMaterial({ color: 0xffd23f, depthTest: false }));
blockMark.renderOrder = 40; blockMark.userData.helper = true;
function pickBlock(obj, hit) {
  const m = hit.object, M = new THREE.Matrix4(); m.getMatrixAt(hit.instanceId, M);
  const c = new THREE.Vector3(), q = new THREE.Quaternion(), sz = new THREE.Vector3(); M.decompose(c, q, sz);
  const n = hit.face ? hit.face.normal.clone().applyQuaternion(q) : new THREE.Vector3(0, 1, 0);
  blockPick = { objId: obj.id, t: m.userData.tex, c, s: sz, q, n: new THREE.Vector3(Math.round(n.x), Math.round(n.y), Math.round(n.z)) };
  blockMark.position.copy(c); blockMark.quaternion.copy(q); blockMark.scale.copy(sz);
  obj.root.add(blockMark);
}
function clearBlockPick() { blockPick = null; if (blockMark.parent) blockMark.parent.remove(blockMark); }
const bkName = (t) => (t[0] === '+' ? t.slice(1) : t).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
function updateBlockUI(obj) {
  const has = blockPick && blockPick.objId === obj.id;
  $('bkTip').innerHTML = has ? '🟨 Picked: one <b>' + bkName(blockPick.t) + '</b> block. Break it, place a block on the side you clicked, or take it out to animate it on its own.'
    : 'This build is made of single blocks, like in Minecraft. Click any block of it in the 3D view to pick just that block.';
  for (const id of ['bkBreak', 'bkPlace', 'bkTake']) $(id).disabled = !has;
  if (!$('bkType').options.length) for (const o of $('blockType').options) $('bkType').appendChild(new Option(o.textContent, o.value));
  if (has && blockPick.t[0] !== '+' && [...$('bkType').options].some((o) => o.value === blockPick.t)) $('bkType').value = blockPick.t;
}
// every entry as one block: [x, bottom y, z, texture, size x, size y, size z, turn]
function flatBlocks(list) {
  const out = [];
  for (const e of list || []) {
    if (e[0] !== 'fill') { out.push(e); continue; }
    const [, x0, y0, z0, x1, y1, z1, t, h] = e;
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) out.push([x, y, z, t, 1, h || 1, 1]);
  }
  return out;
}
const near = (a, b) => Math.abs(a - b) < 1e-3;
function findBlock(list, p) {
  return list.findIndex((e) => e[3] === p.t && near(e[0], p.c.x) && near(e[1] + (e[5] || 1) / 2, p.c.y) && near(e[2], p.c.z));
}
function rebuildBuild(obj) {
  const pose = pack(obj.root), wasPicked = selected && selected.objId === obj.id;
  clearBlockPick(); scene.remove(obj.root);
  buildBuild(obj); unpack(obj.root, pose);
  if (obj.data.faces || obj.data.glow) applyLook(obj);
  scene.add(obj.root); obj.root.updateMatrixWorld(true);
  if (wasPicked) selectNode(obj.joints.root);
  tracksDirty = true; evaluate(state.frame); changed();
}
function breakBlock() {
  const obj = blockPick && objectById(blockPick.objId); if (!obj) return;
  const list = flatBlocks(obj.data.blocks), i = findBlock(list, blockPick);
  if (i < 0) { toast('Could not find that block'); return; }
  pushUndo(); const t = blockPick.t;
  list.splice(i, 1); obj.data = { ...obj.data, blocks: list };
  rebuildBuild(obj); toast('⛏️ Broke one ' + bkName(t) + ' block');
}
function placeBlock() {
  const obj = blockPick && objectById(blockPick.objId); if (!obj) return;
  const t = $('bkType').value, n = blockPick.n, c = blockPick.c, s = blockPick.s;
  // the new block sits right against the side that was clicked
  const x = Math.round(c.x + n.x * (s.x / 2 + 0.5)), z = Math.round(c.z + n.z * (s.z / 2 + 0.5));
  const y = n.y ? Math.round(c.y + n.y * (s.y / 2 + 0.5) - 0.5) : Math.round(c.y - s.y / 2);
  const list = flatBlocks(obj.data.blocks);
  if (list.some((e) => e[0] === x && e[2] === z && near(e[1], y) && (e[4] || 1) === 1)) { toast('There is already a block there'); return; }
  pushUndo(); list.push([x, y, z, t]); obj.data = { ...obj.data, blocks: list };
  rebuildBuild(obj); toast('➕ Placed a ' + bkName(t) + ' block');
}
async function takeOutBlock() {
  const obj = blockPick && objectById(blockPick.objId); if (!obj) return;
  if (blockPick.t[0] === '+') { toast('Plants stay in the build: use ⛏️ Break to remove them'); return; }
  const p = blockPick, list = flatBlocks(obj.data.blocks), i = findBlock(list, p);
  if (i < 0) return;
  pushUndo();
  list.splice(i, 1); obj.data = { ...obj.data, blocks: list };
  obj.root.updateMatrixWorld(true);
  const at = obj.root.localToWorld(p.c.clone().add(new THREE.Vector3(0, -p.s.y / 2, 0)));
  rebuildBuild(obj);
  const b = await addObject('block', { blockType: p.t, name: bkName(p.t) + ' block' }, null, false);
  b.root.position.copy(at); b.root.quaternion.copy(obj.root.quaternion).multiply(p.q); b.root.scale.copy(p.s).multiply(obj.root.scale);
  for (const pp of b.parts) restPose.set(pp.nodeId, pack(nodes.get(pp.nodeId)));
  selectNode(b.joints.root); tracksDirty = true; changed();
  toast('✋ The block is on its own now: move it and save poses to animate it');
}
async function splitBuild() {
  const obj = selObj(); if (!obj || obj.type !== 'build') return;
  const list = flatBlocks(obj.data.blocks), solid = list.filter((e) => e[3][0] !== '+');
  if (solid.length > 600 && !await ask('This build has ' + solid.length + ' blocks. Splitting it makes ' + solid.length + ' separate things, which can make the app slow. Split anyway?', { yes: 'Split', title: 'Split into blocks' })) return;
  pushUndo(); obj.root.updateMatrixWorld(true);
  const gid = 'g' + Date.now().toString(36), gname = obj.name;
  const made = [];
  for (const e of solid) {
    const [x, y, z, t, sx = 1, sy = 1, sz = 1, turn = 0] = e;
    const b = await addObject('block', { blockType: t, name: bkName(t) + ' block', group: gid, groupName: gname }, null, false);
    b.root.position.copy(obj.root.localToWorld(new THREE.Vector3(x, y, z)));
    b.root.quaternion.copy(obj.root.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(UP, turn * Math.PI / 180));
    b.root.scale.set(sx, sy, sz).multiply(obj.root.scale);
    restPose.set(b.joints.root, pack(b.root));
    // the build's moves go to each block, so an animated build keeps moving after it is split
    const local = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn * Math.PI / 180), new THREE.Vector3(sx, sy, sz));
    for (const k of keys.values()) {
      const a = k[obj.joints.root]; if (!a) continue;
      const t = new THREE.Object3D(); unpack(t, a); t.updateMatrix();
      t.matrix.clone().multiply(local).decompose(t.position, t.quaternion, t.scale);
      const out = pack(t); if (a.length > 10) out.push(...a.slice(10)); k[b.joints.root] = out;
    }
    made.push(b);
  }
  const plants = list.filter((e) => e[3][0] === '+');
  if (plants.length) { obj.data = { ...obj.data, blocks: plants, group: gid, groupName: gname }; rebuildBuild(obj); }
  else removeObject(obj);
  selectMany(made.map((b) => b.id).concat(plants.length ? [obj.id] : []));
  tracksDirty = true; changed();
  toast('🧱 Split into ' + made.length + ' blocks. Click once for the whole thing, click again for one block.');
}
$('bkBreak').onclick = breakBlock;
$('bkPlace').onclick = placeBlock;
$('bkTake').onclick = () => takeOutBlock();
$('bkSplit').onclick = () => splitBuild();

// ---- lights: invisible in the video, only their light shows ----
// brightness is the light's size (so it can be animated with keyframes like moving things)
const bulbs = new Set();
function buildLight(obj) {
  const d = obj.data; d.kind = d.kind || 'lamp'; d.color = d.color || '#ffd9a0'; d.range = d.range || 14;
  obj.root = new THREE.Group(); obj.kind = 'object';
  const bulb = new THREE.Mesh(d.kind === 'spot' ? new THREE.ConeGeometry(0.14, 0.3, 16) : new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshBasicMaterial({ color: d.color }));
  bulb.userData.bulb = true; bulbs.add(bulb); obj.root.add(bulb);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  ring.userData.bulb = true; bulbs.add(ring); obj.root.add(ring);
  if (d.kind === 'spot') {
    obj.light = new THREE.SpotLight(d.color, 10, d.range, 0.55, 0.45, 2);
    obj.light.castShadow = true; obj.light.shadow.mapSize.set(1024, 1024); obj.light.shadow.bias = -0.001;
    obj.light.target.position.set(0, -1, 0); obj.root.add(obj.light.target);
    bulb.rotation.x = Math.PI; // the cone points the way the light shines
  } else obj.light = new THREE.PointLight(d.color, 10, d.range, 2);
  obj.root.add(obj.light);
  registerNode(obj.id + '/root', obj.root);
  obj.joints = { root: obj.id + '/root' };
  obj.parts = [{ nodeId: obj.id + '/root', label: 'Light' }];
  markPick(obj.root, obj.id, obj.id + '/root');
  bulb.castShadow = ring.castShadow = false; bulb.receiveShadow = ring.receiveShadow = false;
  obj.light.intensity = lightIntensity(obj);
}
const lightBrightness = (o) => Math.max(0, o.root.scale.x * 3); // 0 – 10 on the slider
function lightIntensity(o) { const b = lightBrightness(o); return (o.data.kind === 'spot' ? 12 : 5) * b * b; }
function updateLightLook(o) {
  o.light.color.set(o.data.color); o.light.distance = o.data.range;
  for (const m of o.root.children) if (m.userData.bulb && m.geometry.type !== 'TorusGeometry') m.material.color.set(o.data.color);
  o.light.intensity = lightIntensity(o);
}

function dataURLToBuffer(url) {
  const bin = atob(url.split(',')[1]); const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}
// 🧩 a model taken apart reads the same file many times: read it once and copy it
const pieceSrc = new Map();
async function pieceSource(data) {
  if (typeof data.model !== 'string') return loadModelRaw(data);
  let pr = pieceSrc.get(data.model);
  if (!pr) { pr = loadModelRaw(data); pieceSrc.set(data.model, pr); pr.catch(() => pieceSrc.delete(data.model)); if (pieceSrc.size > 2) pieceSrc.delete(pieceSrc.keys().next().value); }
  const src = await pr;
  let skinned = false; src.traverse((m) => { if (m.isSkinnedMesh) skinned = true; });
  if (skinned) return loadModelRaw(data); // bones do not copy well: read it again
  const c = src.clone(true);
  c.traverse((m) => { if (m.isMesh) { m.geometry = m.geometry.clone(); m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); } });
  return c;
}
async function loadModelFile(data) {
  const model = (data.piece != null || data.hidePieces) ? await pieceSource(data) : await loadModelRaw(data);
  // every piece gets a name that stays the same (m0, m1…), then sculpting done in the app is put on top
  let i = 0; model.traverse((m) => { if (m.isMesh) m.userData.sculptKey = 'm' + i++; });
  if (data.sculpted) applySculpted(model, data.sculpted);
  return model;
}
// the loaders for uploaded 3D files are fetched the first time someone opens one (the page starts faster without them)
let fileLoaders = null;
function loadersFor() {
  const A = '../lib/addons/';
  return fileLoaders || (fileLoaders = Promise.all(['loaders/FBXLoader.js', 'loaders/OBJLoader.js', 'loaders/MTLLoader.js', 'loaders/ColladaLoader.js', 'loaders/STLLoader.js', 'loaders/PLYLoader.js', 'loaders/3MFLoader.js', 'loaders/TDSLoader.js', 'loaders/DRACOLoader.js', 'loaders/KTX2Loader.js'].map((f) => import(A + f)))
    .then((m) => Object.assign({}, ...m)).catch((e) => { fileLoaders = null; throw e; }));
}
async function loadModelRaw(data) {
  if (data.builtin === 'mannequin') return buildMannequin(data.color, data.accent);
  if (data.builtin === 'combo') return comboModel(data);
  if (data.builtin === 'animal') return loadAnimal(data.animal);
  if (data.builtin === 'person') return loadPerson(data.person);
  if (data.builtin === 'city') return loadCityPiece(data.item);
  if (data.builtin === 'house') return buildHouse(data);
  const fmt = data.format || 'glb';
  const { FBXLoader, OBJLoader, MTLLoader, ColladaLoader, STLLoader, PLYLoader, ThreeMFLoader, TDSLoader, DRACOLoader, KTX2Loader } = await loadersFor();
  const buf = dataURLToBuffer(data.model);
  const manager = fileManager(data.files);
  const text = () => new TextDecoder().decode(buf);
  const plain = (geo) => { if (!geo.attributes.normal) geo.computeVertexNormals(); const g = new THREE.Group(); g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: geo.attributes.color ? 0xffffff : 0xb8b8c0, vertexColors: !!geo.attributes.color }))); return g; };
  if (fmt === 'fbx') return new FBXLoader(manager).parse(buf, '');
  if (fmt === 'obj') {
    const loader = new OBJLoader(manager);
    const mtlName = data.mtl || (data.files && Object.keys(data.files).find((n) => /\.mtl$/i.test(n)));
    if (mtlName && data.files[mtlName]) {
      try { const mats = new MTLLoader(manager).parse(new TextDecoder().decode(dataURLToBuffer(data.files[mtlName])), ''); mats.preload(); loader.setMaterials(mats); } catch (e) { console.warn('materials file could not be read', e); }
    }
    return loader.parse(text());
  }
  if (fmt === 'dae') return new ColladaLoader(manager).parse(text(), '').scene;
  if (fmt === 'stl') return plain(new STLLoader(manager).parse(buf));
  if (fmt === 'ply') return plain(new PLYLoader(manager).parse(buf));
  if (fmt === '3mf') return new ThreeMFLoader(manager).parse(buf);
  if (fmt === '3ds') return new TDSLoader(manager).parse(buf, '');
  const gl = new GLTFLoader(manager);
  gl.setDRACOLoader(new DRACOLoader(manager).setDecoderPath('lib/addons/libs/draco/gltf/'));
  gl.setMeshoptDecoder(MeshoptDecoder);
  try { gl.setKTX2Loader(new KTX2Loader(manager).setTranscoderPath('lib/addons/libs/basis/').detectSupport(renderer)); } catch (e) { /* no picture-squeezing support here */ }
  const gltf = await new Promise((res, rej) => gl.parse(buf, '', res, rej));
  return gltf.scene;
}
// extra files that came with a model (pictures, .bin, .mtl): the loaders ask for them by name, we hand over the saved copy
function fileManager(files) {
  const manager = new THREE.LoadingManager();
  manager.addHandler(/\.tga$/i, new TGALoader(manager));
  if (!files) return manager;
  const byName = new Map();
  for (const [n, url] of Object.entries(files)) byName.set(n.toLowerCase(), url);
  manager.setURLModifier((url) => {
    if (url.startsWith('data:') || url.startsWith('blob:')) return url;
    let name = url.split(/[\\/]/).pop().split('?')[0];
    try { name = decodeURIComponent(name); } catch (e) { /* keep it */ }
    return byName.get(name.toLowerCase()) || url;
  });
  return manager;
}
// ---- real animals (General mode): free CC0 models shipped with the app, rigged by the app itself ----
// (makers and licences: models/animals/CREDITS.txt)
const ANIMALS = {
  // long: how long it is from nose to tail (or tall: how tall) (metres, a little bigger than life for the small ones so they are easy to see)
  cat: { type: 'quad', name: 'Cat', long: 0.8 },
  horse: { type: 'quad', name: 'Horse', tint: '#7b4a2c', long: 2.5 },
  bird: { type: 'bird', name: 'Raven', tint: '#24262c', long: 0.6, pose: 'stand', face: Math.PI },
  chicken: { type: 'bird', name: 'Chicken', tall: 0.5, pose: 'Idle' },
  fish: { type: 'fish', name: 'Fish', picture: 'fish.jpg', long: 0.6 },
  snake: { type: 'snake', name: 'Cobra', tint: '#6e6233', long: 2.4 },
  spider: { type: 'spider', name: 'Spider', tint: '#2e2520', long: 0.5 },
  bee: { type: 'insect', name: 'Bee', tint: '#c8921c', long: 0.4 },
};
const animalFiles = new Map();
async function loadAnimal(name) {
  const A = ANIMALS[name]; if (!A) throw new Error('No such animal: ' + name);
  if (!animalFiles.has(name)) animalFiles.set(name, fetch('models/animals/' + name + '.glb').then((r) => { if (!r.ok) throw new Error('no glb'); return r.arrayBuffer(); })
    // hosts that cannot serve .glb files get the same model packed in a .js file (models/animals/<name>.glb.js)
    .catch(async () => { const m = await import('../models/animals/' + name + '.glb.js'); return dataURLToBuffer('data:model/gltf-binary;base64,' + m.default); }));
  const buf = await animalFiles.get(name);
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf.slice(0), '', res, rej));
  const model = gltf.scene;
  // some come in a flying or odd pose: use their standing pose instead
  const clip = A.pose && gltf.animations.find((a) => a.name === A.pose);
  if (clip) { const mx = new THREE.AnimationMixer(model); mx.clipAction(clip).play(); mx.update(0); model.updateMatrixWorld(true); }
  let pic = null;
  if (A.picture) { pic = await new THREE.TextureLoader().loadAsync('models/animals/' + A.picture); pic.flipY = false; pic.colorSpace = THREE.SRGBColorSpace; }
  model.traverse((m) => {
    if (!m.isMesh) return;
    const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => {
      const c = x.clone();
      if (pic) { c.map = pic; c.color.set('#ffffff'); }
      else if (A.tint && !c.map) c.color.set(A.tint);
      if ('roughness' in c) c.roughness = Math.max(0.55, c.roughness ?? 1); if ('metalness' in c) c.metalness = 0;
      c.needsUpdate = true; return c;
    });
    m.material = Array.isArray(m.material) ? mats : mats[0];
  });
  return model;
}
// a model file shipped with the app; hosts that cannot serve .glb files get the same model packed in a .js file
function glbBytes(folder, name) {
  return fetch('models/' + folder + '/' + name + '.glb').then((r) => { if (!r.ok) throw new Error('no glb'); return r.arrayBuffer(); })
    .catch(async () => { const m = await import('../models/' + folder + '/' + name + '.glb.js'); return dataURLToBuffer('data:model/gltf-binary;base64,' + m.default); });
}
// ---- the low-poly city's buildings, cars, trees and roads (free CC0 models in models/city/) ----
const cityFiles = new Map();
async function loadCityPiece(item) {
  if (!CITY[item]) throw new Error('No such city piece: ' + item);
  if (!cityFiles.has(item)) {
    const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
    cityFiles.set(item, glbBytes('city', item).then((buf) => new Promise((res, rej) => gl.parse(buf, 'models/city/', res, rej))).catch((e) => { cityFiles.delete(item); throw e; }));
  }
  const scene = (await cityFiles.get(item)).scene.clone(true);
  scene.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); if ('metalness' in m.material) m.material.metalness = Math.min(m.material.metalness, 0.1); } });
  return scene;
}
// ---- real people (General mode): free CC0 low-poly people with hair, clothes and their own skin weights ----
// (maker and licence: models/people/CREDITS.txt)
const PEOPLE = {
  crowd_spectator_man_blue_tshirt: { name: 'Sam', h: 1.77 },
  crowd_spectator_woman_purple_jacket: { name: 'Maya', h: 1.68 },
  crowd_spectator_man_gray_jacket: { name: 'Leo', h: 1.87 },
  crowd_spectator_woman_green_polo: { name: 'Ana', h: 1.64 },
  crowd_spectator_man_white_tshirt_beard: { name: 'Jay', h: 1.85 },
  crowd_spectator_woman_pink_tshirt: { name: 'Bella', h: 1.63 },
  radio_host_lu: { name: 'Lu', h: 1.69 },
  crowd_spectator_man_red_shirt_cap: { name: 'Rob', h: 1.82 },
  mentor_zelia: { name: 'Zelia', h: 1.63 },
  crowd_spectator_man_navy_suit_tie: { name: 'Mr. Grant', h: 1.77 },
  crowd_spectator_old_man_straw_hat: { name: 'Grandpa', h: 1.76 },
  crowd_spectator_old_woman_headscarf: { name: 'Grandma', h: 1.57 },
};
const PEOPLE_IDS = Object.keys(PEOPLE);
// the file's own bones (Portuguese names: E = left, D = right) and the app's bones they become
const PERSON_BONES = { Quadril: 'body', Coluna: 'body', Peito: 'chest', Pescoco: 'head', Cabeca: 'head' };
for (const [pt, en] of [['Ombro', 'shoulder'], ['Braco', 'arm'], ['Antebraco', 'forearm'], ['Mao', 'hand'], ['Coxa', 'leg'], ['Canela', 'shin'], ['Pe', 'foot']]) { PERSON_BONES[pt + '_E'] = en + 'L'; PERSON_BONES[pt + '_D'] = en + 'R'; }
const personFiles = new Map();
async function loadPerson(id) {
  if (!PEOPLE[id]) throw new Error('No such person: ' + id);
  if (!personFiles.has(id)) personFiles.set(id, glbBytes('people', id));
  const buf = await personFiles.get(id).catch((e) => { personFiles.delete(id); throw e; });
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf.slice(0), '', res, rej));
  gltf.scene.traverse((m) => { if (m.isMesh) { m.material.metalness = 0; m.material.roughness = 0.85; } });
  return gltf.scene;
}
// where the app's bones go: read straight from the person's own skeleton (so they sit exactly in the joints)
function personPoints(obj) {
  const model = obj._model; model.updateMatrixWorld(true);
  const at = (name) => { const b = model.getObjectByName(name); return b && model.worldToLocal(b.getWorldPosition(new THREE.Vector3())); };
  const holder = rigHolder(obj), verts = modelVerts(obj), v = new THREE.Vector3(), local = [];
  for (let i = 0; i < verts.length; i += 3) local.push(model.worldToLocal(holder.localToWorld(v.set(verts[i], verts[i + 1], verts[i + 2]))).clone());
  const box = new THREE.Box3().setFromPoints(local), H = box.max.y - box.min.y;
  const pts = { body: at('Quadril'), chest: at('Peito'), head: at('Pescoco') };
  const neck = at('Cabeca') || pts.head;
  pts.headTop = new THREE.Vector3(neck.x, box.max.y, neck.z);
  // which side is the character's left: the one on +x when it faces +z
  const flip = at('Braco_E').x < 0;
  for (const [S, F] of [['L', flip ? 'D' : 'E'], ['R', flip ? 'E' : 'D']]) {
    pts['shoulder' + S] = at('Ombro_' + F); pts['arm' + S] = at('Braco_' + F); pts['forearm' + S] = at('Antebraco_' + F); pts['hand' + S] = at('Mao_' + F);
    pts['handEnd' + S] = pts['hand' + S].clone().add(pts['hand' + S].clone().sub(pts['forearm' + S]).setLength(H * 0.1));
    pts['leg' + S] = at('Coxa_' + F); pts['shin' + S] = at('Canela_' + F); pts['foot' + S] = at('Pe_' + F);
    // toes: the front-most bit of skin below that ankle
    const ank = pts['foot' + S]; let toe = null;
    for (const p of local) if (p.y < ank.y && Math.sign(p.x - pts.body.x) === Math.sign(ank.x - pts.body.x) && (!toe || p.z > toe.z)) toe = p;
    pts['toe' + S] = toe ? new THREE.Vector3(ank.x, box.min.y + H * 0.01, toe.z - H * 0.01) : ank.clone().add(new THREE.Vector3(0, -ank.y * 0.7, H * 0.07));
  }
  const out = {}, map = { ...PERSON_BONES };
  if (flip) for (const k of Object.keys(map)) map[k] = map[k].replace(/L$/, '#').replace(/R$/, 'L').replace(/#$/, 'R');
  for (const [k, p] of Object.entries(pts)) if (p) out[k] = p.toArray().map((x) => +x.toFixed(5));
  return { points: out, boneMap: map };
}
const personRig = new Map();
let personNext = 0;
async function addRealPerson(id = null, pos = null, name = null, select = true) {
  id = id || PEOPLE_IDS[personNext++ % PEOPLE_IDS.length];
  const P = PEOPLE[id], known = personRig.get(id);
  const armature = { type: 'humanoid', face: 0, mirror: true, ...(known || {}) };
  const data = { builtin: 'person', person: id, name: name || P.name, armature };
  const obj = select ? await addAndPlace('model', data, pos) : await addObject('model', data, null, false);
  if (!known) {
    const rig = personPoints(obj); personRig.set(id, rig);
    obj.data = { ...obj.data, armature: { ...armature, ...rig } };
    await rebuildModelObj(obj);
    for (const p of obj.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
    tracksDirty = true;
  }
  return obj;
}
// things joined to bones (Ctrl+G): the pieces of several things in one model, each where it was
// data.parts: [{ type: 'model' | 'shape' | 'block', data, m: [16 numbers: where it sits, in the bones' space] }]
async function comboModel(data) {
  const g = new THREE.Group();
  for (const p of data.parts || []) {
    let c = null;
    if (p.type === 'model') c = await loadModelFile(p.data);
    else if (p.type === 'shape') c = new THREE.Mesh((SHAPE_GEOS[p.data.shape] || SHAPE_GEOS.cube)(), new THREE.MeshStandardMaterial({ color: p.data.color || '#8a9bb5', roughness: 0.6 }));
    else if (p.type === 'block') c = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), blockMaterials(p.data.blockType));
    if (!c) continue;
    const wrap = new THREE.Group(); wrap.matrixAutoUpdate = false; wrap.matrix.fromArray(p.m); wrap.add(c); g.add(wrap);
  }
  return g;
}
// sculpted pieces are kept in the model's own space: { meshes: { m0: geometry, m3: { removed: true }, add1: { …, color } } }
function applySculpted(model, patch) {
  model.updateMatrixWorld(true);
  const byKey = new Map(); model.traverse((m) => { if (m.isMesh) byKey.set(m.userData.sculptKey, m); });
  const home = piecesHome(model); // new pieces go next to the model's own pieces
  const modelInv = model.matrixWorld.clone().invert();
  for (const [key, j] of Object.entries(patch.meshes || {})) {
    const old = byKey.get(key);
    const par = old ? old.parent : home, at = old ? par.children.indexOf(old) : -1;
    if (old) par.remove(old);
    if (j.removed) continue;
    let mat = old ? old.material : new THREE.MeshStandardMaterial({ color: j.color || '#c9a58a', roughness: 0.6 });
    if (j.painted) { const fix = (x) => { const c = x.clone(); c.vertexColors = true; if (!c.map) c.color.set(0xffffff); c.needsUpdate = true; return c; }; mat = Array.isArray(mat) ? mat.map(fix) : fix(mat); }
    // the shape was saved in the model's own space: put it in the space of the place it goes
    const geo = geoFromJSON(j);
    geo.applyMatrix4(modelInv.clone().multiply(par.matrixWorld).invert());
    const m = new THREE.Mesh(geo, mat); m.name = old ? old.name : j.name || key;
    m.userData.sculptKey = key; par.add(m);
    if (at >= 0) { par.children.splice(par.children.indexOf(m), 1); par.children.splice(at, 0, m); } // same place in the list, so pieces stay the same
  }
}
// the model's pieces as they look now, in the model's own space (for sculpting)
function modelPieces(model) {
  model.updateMatrixWorld(true);
  const inv = model.matrixWorld.clone().invert(), out = [], v = new THREE.Vector3();
  model.traverse((m) => {
    if (!m.isMesh) return;
    const g = new THREE.BufferGeometry(), src = m.geometry;
    for (const [k, a] of Object.entries(src.attributes)) if (!['skinIndex', 'skinWeight'].includes(k)) g.setAttribute(k, a.clone());
    if (src.index) g.setIndex(src.index.clone()); else g.setIndex([...Array(src.attributes.position.count).keys()]);
    for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    if (m.isSkinnedMesh) { m.skeleton.update(); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(src.attributes.position, i); m.applyBoneTransform(i, v); P.setXYZ(i, v.x, v.y, v.z); } }
    g.applyMatrix4(inv.clone().multiply(m.matrixWorld));
    if (!g.attributes.normal) g.computeVertexNormals();
    // its colours, one per point, so they show while sculpting and painting (white where a picture covers it)
    const n = g.attributes.position.count, col = new Float32Array(n * 3).fill(1);
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const tint = (mt) => (mt && !mt.map && mt.color ? mt.color : null);
    const vc = src.attributes.color;
    if (vc && mats.some((mt) => mt && mt.vertexColors)) for (let i = 0; i < n; i++) { col[i * 3] = vc.getX(i); col[i * 3 + 1] = vc.getY(i); col[i * 3 + 2] = vc.getZ(i); }
    if (!Array.isArray(m.material)) { const c = tint(m.material); if (c) for (let i = 0; i < n; i++) { col[i * 3] *= c.r; col[i * 3 + 1] *= c.g; col[i * 3 + 2] *= c.b; } }
    else {
      const I = g.index.array, seen = new Uint8Array(n);
      for (const gr of g.groups) { const c = tint(mats[gr.materialIndex]); if (!c) continue; for (let t = gr.start; t < Math.min(I.length, gr.start + gr.count); t++) { const i = I[t]; if (seen[i]) continue; seen[i] = 1; col[i * 3] *= c.r; col[i * 3 + 1] *= c.g; col[i * 3 + 2] *= c.b; } }
    }
    out.push({ key: m.userData.sculptKey, geo: g, name: m.name || 'Piece', colors: col });
  });
  return out;
}
// ---- 🧩 Pieces inside one imported model (a house: door, windows, roof, chairs…) ----
// The model comes in as one group. The pieces its maker kept separate can be clicked, and one piece
// can be taken out of the group: then it is a thing of its own (move, turn, size, animate it).
const cleanName = (t) => (t || '').replace(/_+/g, ' ').replace(/\.\d{3}$/, '').replace(/\s+/g, ' ').trim();
const dullName = (t) => !t || /^(mesh|object|node|group|geometry|polysurface|default|scene|root|model)?[\s_-]*\d*$/i.test(t);
function hasMeshIn(n) { let y = false; n.traverse((m) => { if (m.isMesh) y = true; }); return y; }
function pathIn(model, node) { const p = []; for (let n = node; n && n !== model; n = n.parent) p.unshift(n.parent.children.indexOf(n)); return p.join('/'); }
function nodeAt(model, path) { let n = model; for (const i of String(path).split('/')) n = n && n.children[+i]; return n || null; }
function piecesHome(model) {
  let n = model;
  for (let g = 0; g < 30; g++) { const kids = n.children.filter(hasMeshIn); if (kids.length === 1 && !kids[0].isMesh) n = kids[0]; else break; }
  return n;
}
// keep only one piece, or leave out the pieces that were taken out of the model
function trimPieces(model, data) {
  if (data.piece != null) {
    const keep = nodeAt(model, data.piece);
    if (keep) for (let n = keep; n !== model; n = n.parent) for (const s of [...n.parent.children]) if (s !== n && hasMeshIn(s)) n.parent.remove(s);
    return null;
  }
  const all = findPieces(model), out = new Set(data.hidePieces || []);
  for (const p of all) if (out.has(p.path) && p.node.parent) p.node.parent.remove(p.node);
  return all.filter((p) => !out.has(p.path));
}
function findPieces(model) {
  const n = piecesHome(model);
  const kids = n.children.filter(hasMeshIn);
  if (kids.length < 2) return []; // one single piece: its maker joined everything
  const count = {};
  return kids.slice(0, 500).map((c, i) => {
    let name = cleanName(c.name);
    if (dullName(name)) { let mn = ''; c.traverse((m) => { if (!mn && m.isMesh && !dullName(cleanName(m.name))) mn = cleanName(m.name); }); name = mn || 'Piece ' + (i + 1); }
    count[name] = (count[name] || 0) + 1;
    return { node: c, path: pathIn(model, c), name, n: count[name] };
  }).map((p, i, all) => { if (all.filter((q) => q.name === p.name).length > 1) p.name += ' ' + p.n; return p; });
}
async function buildModel(obj) {
  const model = await loadModelFile(obj.data);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false; } });
  // a rig can turn the model so its front faces +z (the "which way is front" step)
  const arm = obj.data.armature;
  if (arm && arm.face) { model.rotation.y = arm.face; model.updateMatrixWorld(true); }
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const big = Math.max(size.x, size.y, size.z) || 1;
  const An = obj.data.builtin === 'animal' ? ANIMALS[obj.data.animal] : obj.data.builtin === 'person' && PEOPLE[obj.data.person] && { tall: 2 * PEOPLE[obj.data.person].h / 1.8 };
  const k = An && An.tall ? An.tall / (size.y || 1) : An && An.long ? An.long / Math.max(size.x, size.z, 1e-6) : 2 / (size.y > big * 0.3 ? size.y : big);
  const C = obj.data.builtin === 'city' && CITY[obj.data.item];
  const holder = new THREE.Group(); holder.scale.setScalar(obj.data.natural || obj.data.builtin === 'house' ? 1 : C ? C.k : k);
  // "natural": kept at its own size and place (the city's streets); everything else stands in the middle, on the floor
  if (!obj.data.natural && obj.data.builtin !== 'house') model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  holder.add(model);
  obj.root = new THREE.Group(); obj.root.add(holder);
  let texSize = 0;
  model.traverse((o) => { const m = o.isMesh && (Array.isArray(o.material) ? o.material[0] : o.material); if (m && m.map && m.map.image && !texSize) texSize = m.map.image.width; });
  // number the pieces and bones as they are in the file, so joints set by hand find them again next time
  let ri = 0, rb = 0;
  model.traverse((o) => { if (o.isMesh) o.userData.rawIndex = ri++; if (o.isBone) o.userData.rawBone = rb++; });
  obj._pieces = null; obj.pieceOffset = null;
  const kept = trimPieces(model, obj.data);
  if (obj.data.piece != null) {
    // a piece taken out of a model: only that piece is kept, and it turns around its own middle
    obj.root.updateMatrixWorld(true);
    const pb = new THREE.Box3().setFromObject(model);
    if (!pb.isEmpty()) { const c = new THREE.Vector3((pb.min.x + pb.max.x) / 2, pb.min.y, (pb.min.z + pb.max.z) / 2); holder.position.sub(c); obj.pieceOffset = c.toArray(); }
  } else obj._pieces = kept; // pieces taken out are things of their own now
  obj._model = model; obj.armature = false;
  // rigged with an armature (bones placed step by step): the model is tied to real bones
  if (arm && arm.points && !arm.editing && RIG_TYPES[arm.type]) {
    const r = buildArmature(holder, model, arm);
    obj.kind = 'rigged'; obj.family = rigFamily(arm.type); obj.quad = baseRig(arm.type) === 'quad'; obj.F = new THREE.Quaternion(); obj.armature = true;
    obj.k = 1;
    if (r.joints.body && (baseRig(arm.type) === 'quad' || baseRig(arm.type) === 'bird')) { r.joints.body.updateWorldMatrix(true, false); obj.k = Math.max(0.6, Math.min(2.2, r.joints.body.getWorldPosition(new THREE.Vector3()).y / 0.9)); }
    obj.scanLabel = RIG_TYPES[arm.type].icon + ' ' + RIG_TYPES[arm.type].label + ' rig · ' + Object.keys(r.joints).length + ' bones';
    setupJoints(obj, { root: obj.root, ...r.joints }, 'near');
    markPick(obj.root, obj.id, '@skin');
    markBoneShapes(obj, r.joints);
    return;
  }
  const rig = obj.data.rig;
  // no bones, and its separate pieces are not body parts (door, roof, wheel…): it is a thing, not a creature
  const looksLikeThing = () => { let bones = false; model.traverse((o) => { if (o.isBone || o.isSkinnedMesh) bones = true; }); if (bones) return false; const pcs = findPieces(model); return pcs.length >= 3 && !pcs.some((q) => /head|arm|leg|torso|body|hand|foot|feet|tail|wing|neck|spine|hip|pelvis|shoulder|chest|fin|paw|thigh|shin|elbow|knee|skull|eye|ear|nose|mouth/i.test(q.name)); };
  // (but boxes standing like a body, as Minecraft and Roblox characters are made, are a character)
  let early = null, thing = false;
  if (!obj.data.asObject && !obj.data.builtin && !rig && !arm && obj.data.piece == null && looksLikeThing()) {
    // tried on a copy first (the check splits boxes apart), and only a whole body counts: head, body, two arms, two legs
    const whole = (sc) => sc.kind !== 'object' && ['head', 'body', 'armL', 'armR', 'legL', 'legR'].every((j) => sc.joints && sc.joints[j]);
    const copy = model.clone(true); holder.add(copy); copy.updateMatrixWorld(true);
    let ok = false; try { ok = whole(scanModel(copy, { texSize, peopleOnly: true })); } catch (e) { /* not a body */ }
    holder.remove(copy);
    if (ok) early = scanModel(model, { texSize, peopleOnly: true });
    if (!early || !whole(early)) { early = null; thing = true; }
  }
  const asObject = obj.data.asObject || thing || obj.data.builtin === 'city' || obj.data.builtin === 'house' || obj.data.natural || (arm && (!arm.points || arm.editing));
  const scan = asObject ? { kind: 'object', label: '📦 Object', F: new THREE.Quaternion() } : early || (rig && rig.joints ? applyRig(model, rig) : scanModel(model, { texSize }));
  // the joint tool can also just change the body type or which way is front
  if (rig && !rig.joints && scan.kind !== 'object') {
    if (rig.family) { scan.family = rig.family; scan.label = familyLabel(rig.family); }
    if (rig.face !== undefined) scan.F = new THREE.Quaternion().setFromAxisAngle(UP, rig.face);
  }
  obj.kind = scan.kind === 'object' ? 'object' : scan.kind;
  obj.scanLabel = scan.label; obj.F = scan.F; obj.k = 1;
  obj.family = scan.family || 'humanoid'; obj.quad = obj.family === 'quad';
  if (scan.kind === 'object') {
    registerNode(obj.id + '/root', obj.root);
    obj.joints = { root: obj.id + '/root' };
    obj.parts = [{ nodeId: obj.id + '/root', label: 'Whole thing' }];
    markPick(obj.root, obj.id, obj.id + '/root');
  } else {
    setupJoints(obj, { root: obj.root, ...scan.joints }, scan.mode === 'bones' ? 'near' : 'pieces');
    obj.scanLabel += ' · ' + Object.keys(scan.joints).length + ' joints';
  }
  const used = new Set(Object.values(obj.joints).map((id) => nodes.get(id)));
  let i = 0;
  model.traverse((o) => {
    if (o.isBone && !used.has(o) && i < 150) {
      const id = obj.id + '/b' + i++;
      registerNode(id, o); obj.parts.push({ nodeId: id, label: '🦴 ' + (o.name || 'Bone ' + i) });
    }
  });
}

async function addObject(type, data = {}, id = null, select = true) {
  if (id) { const n = +String(id).replace(/^o/, ''); if (n >= nextId) nextId = n + 1; }
  const obj = { id: id || ('o' + nextId++), type, data: { ...data }, name: '' };
  const n = objects.filter((o) => o.type === type).length + 1;
  if (type === 'pixel') { obj.name = data.name || 'Minecraft guy ' + n; await buildCharacter(obj); }
  if (type === 'blocky') { obj.name = data.name || 'Roblox guy ' + n; await buildCharacter(obj); }
  if (type === 'block') { obj.name = data.name || 'Block'; buildBlock(obj); }
  if (type === 'shape') { obj.name = data.name || SHAPE_NAMES[data.shape] || 'Shape'; buildShape(obj); }
  if (type === 'model') { obj.name = data.name || 'Model'; await buildModel(obj); applyModelPaint(obj); }
  if (type === 'armature') { obj.name = data.name || (RIG_TYPES[data.rigType] || RIG_TYPES.humanoid).label + ' bones'; buildArmatureObj(obj); }
  if (type === 'mob') { obj.data.mob = obj.data.mob || 'dog'; obj.name = data.name || MOBS[obj.data.mob].label; await buildMob(obj); applyModelPaint(obj); }
  if (type === 'build') { obj.name = data.name || 'Build'; buildBuild(obj); }
  if (type === 'light') { obj.name = data.name || (obj.data.kind === 'spot' ? 'Spotlight' : 'Lamp light'); buildLight(obj); }
  obj.data.name = obj.name;
  if (obj.data.faces || obj.data.glow) applyLook(obj);
  scene.add(obj.root);
  objects.push(obj);
  if (select) selectNode(obj.joints.root);
  refreshFollowList();
  return obj;
}

function removeObject(obj) {
  if (selected && selected.objId === obj.id) selectNode(null);
  multi = multi.filter((id) => id !== obj.id);
  scene.remove(obj.root); obj.root.traverse((m) => bulbs.delete(m));
  for (const p of obj.parts) { nodes.delete(p.nodeId); restPose.delete(p.nodeId); }
  for (const k of keys.values()) for (const n of Object.keys(k)) if (n.startsWith(obj.id + '/')) delete k[n];
  for (const [f, k] of [...keys]) if (!Object.keys(k).length) keys.delete(f);
  objects.splice(objects.indexOf(obj), 1);
  tracksDirty = true; drawKeyDots(); refreshFollowList(); changed();
}

function spawnSpot() {
  const p = orbit.target.clone(); p.x = Math.round(p.x); p.z = Math.round(p.z);
  const from = Math.max(0, p.y) + 2; p.y = 0;
  const gap = (o) => (o.type === 'mob' && o.data.mob === 'golem') ? 2 : o.type === 'build' ? 0 : 1.2;
  for (let i = 0; i < 40 && objects.some((o) => o.root.position.distanceTo(p) < gap(o)); i++) p.x += 1;
  if (snapOn) p.y = surfaceAt(p.x, p.z, from); // with 🧲 on: stands on the floor, the table, the hill… under it
  return p;
}

// ===========================================================================
// 🧲 Surfaces: every solid thing (an imported model, a building, blocks, shapes, the ground) has a surface
// that characters and things stand on, like Blender's "snap to face". Used when adding, dragging,
// walking a path, ready-made moves that go forward and the AI's "place".
// ===========================================================================
let snapOn = false; try { snapOn = localStorage.getItem('animator-snap2') === '1'; } catch (e) { /* private mode */ } // off until you press 🧲
const downRay = new THREE.Raycaster(); downRay.far = 1000;
const DOWN = new THREE.Vector3(0, -1, 0);
// what can be stood on: not characters, lights or the camera (and not the things in "except")
function surfaceMeshes(except = null) {
  const out = []; if (ground.visible) out.push(ground);
  for (const o of objects) {
    if (except && (except === o || (except.has && except.has(o)))) continue;
    const solid = ['block', 'build', 'shape'].includes(o.type) || (o.type === 'model' && o.kind === 'object');
    if (!solid || !o.root.visible) continue;
    o.root.traverse((m) => { if ((m.isMesh || m.isInstancedMesh) && m.visible && !m.userData.noSurface) out.push(m); });
  }
  return out;
}
// the height of the highest surface under (x, z) that is not above "fromY" (so a roof over a room is not used)
function surfaceAt(x, z, fromY = 1000, except = null) {
  downRay.set(new THREE.Vector3(x, fromY, z), DOWN);
  for (const h of downRay.intersectObjects(surfaceMeshes(except), false)) {
    if (h.object !== ground && h.face) { const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.y < 0.35) continue; } // a wall, not a floor
    return h.object === ground ? Math.max(0, h.point.y) : h.point.y;
  }
  return 0;
}
// how high a character or thing can step up onto (a stair, a pavement), from its own size
function stepUp(o) { return Math.max(0.35, 0.45 * (o.k || 1) * (o.root.scale.y || 1)); }
function setSnap(v) { snapOn = v; try { localStorage.setItem('animator-snap2', v ? '1' : '0'); } catch (e) { /* ignore */ } $('snapBtn').classList.toggle('on', v); }

// ===========================================================================
// Animation: saved poses on frames, frames in between filled in
// ===========================================================================
const state = { fps: 30, seconds: 5, frame: 0, playing: false, view: 'free', autoKey: true, ease: 'smooth', repeat: 2 };
const keys = new Map();   // frame → { nodeId: pose }   (pose[10] = 1 means "straight in-between")
let tracks = new Map(), tracksDirty = true;
const totalFrames = () => Math.round(state.fps * state.seconds);
const sound = new AudioMix();   // music, voices, sound effects
const texts = [];               // words on the video: {id, text, start, secs, style}

function nodesOfObjs(list) { return list.flatMap((o) => o.parts.map((p) => p.nodeId)); }
function nodesOfSelection() {
  if (multi.length) return nodesOfObjs(selObjs());
  if (!selected) return [...nodes.keys()];
  if (selected.objId === 'camera') return ['camera'];
  const o = selObj(); return o ? o.parts.map((p) => p.nodeId) : [];
}
function saveKey(frame = state.frame, ids = nodesOfSelection()) {
  const k = keys.get(frame) || {};
  for (const id of ids) { const o = nodes.get(id); if (!o) continue; const flag = k[id] && k[id][10]; k[id] = pack(o); if (flag === 1 || flag === 3) k[id][10] = flag; }
  keys.set(frame, k); tracksDirty = true; drawKeyDots(); changed();
}
const saveKeyNow = (frame, ids) => saveKey(frame, ids);
function deleteKey(frame = state.frame, ids = null) {
  const k = keys.get(frame); if (!k) return false;
  let did = false;
  if (!ids) { keys.delete(frame); did = true; }
  else { for (const id of ids) if (k[id]) { delete k[id]; did = true; } if (!Object.keys(k).length) keys.delete(frame); }
  if (did) { tracksDirty = true; drawKeyDots(); evaluate(state.frame); changed(); }
  return did;
}
function clearKeysOf(ids, from, to) {
  const set = new Set(ids);
  for (const [f, k] of [...keys]) if (f > from && f <= to) { for (const id of Object.keys(k)) if (set.has(id)) delete k[id]; if (!Object.keys(k).length) keys.delete(f); }
}
function putKey(frame, id, arr) { const k = keys.get(frame) || {}; k[id] = arr; keys.set(frame, k); }
function rebuildTracks() {
  tracks = new Map();
  for (const f of [...keys.keys()].sort((a, b) => a - b)) for (const [id, t] of Object.entries(keys.get(f))) {
    if (!tracks.has(id)) tracks.set(id, []); tracks.get(id).push([f, t]);
  }
  tracksDirty = false;
}

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
// a smooth curve (Hermite) from pose i-1 to pose i, using the poses on both sides to set the speed
function curveBetween(o, list, i, t) {
  const a = list[i - 1], b = list[i];
  // poses on the other side of a camera cut do not bend this move
  const z = a[1][10] === 3 ? a : list[Math.max(0, i - 2)], w0 = list[Math.min(list.length - 1, i + 1)], w = w0[1][10] === 3 ? b : w0;
  const fa = a[0], fb = b[0], span = fb - fa;
  const t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  const A = a[1], B = b[1], Z = z === a ? A : z[1], W = w === b ? B : w[1];
  const dz = z === a ? 1 : fb - z[0], dw = w === b ? 1 : w[0] - fa;
  const val = (k, Ak, Bk, Zk, Wk) => {
    const m1 = z === a ? 0 : (Bk - Zk) / dz * span, m2 = w === b ? 0 : (Wk - Ak) / dw * span;
    return h00 * Ak + h10 * m1 + h01 * Bk + h11 * m2;
  };
  o.position.set(val(0, A[0], B[0], Z[0], W[0]), val(1, A[1], B[1], Z[1], W[1]), val(2, A[2], B[2], Z[2], W[2]));
  o.scale.set(val(7, A[7], B[7], Z[7], W[7]), val(8, A[8], B[8], Z[8], W[8]), val(9, A[9], B[9], Z[9], W[9]));
  // turning: the same curve on the four numbers of the turn (all on the same side), then made a proper turn again
  _qa.fromArray(A, 3); _qb.fromArray(B, 3); _q0.fromArray(Z, 3); _q3.fromArray(W, 3);
  if (_qa.dot(_qb) < 0) _qb.set(-_qb.x, -_qb.y, -_qb.z, -_qb.w);
  if (_q0.dot(_qa) < 0) _q0.set(-_q0.x, -_q0.y, -_q0.z, -_q0.w);
  if (_q3.dot(_qb) < 0) _q3.set(-_q3.x, -_q3.y, -_q3.z, -_q3.w);
  const c = ['x', 'y', 'z', 'w'].map((k) => val(0, _qa[k], _qb[k], _q0[k], _q3[k]));
  o.quaternion.set(c[0], c[1], c[2], c[3]).normalize();
}
function evaluate(frame) {
  if (tracksDirty) rebuildTracks();
  for (const [id, list] of tracks) {
    const o = nodes.get(id); if (!o) continue;
    let i = 0; while (i < list.length && list[i][0] <= frame) i++;
    const a = list[Math.max(0, i - 1)], b = list[Math.min(list.length - 1, i)];
    if (a === b || frame <= a[0]) { unpack(o, a[1]); continue; }
    if (frame >= b[0]) { unpack(o, b[1]); continue; }
    if (b[1][10] === 3) { unpack(o, a[1]); continue; } // a camera cut: keep the old shot, then jump
    let t = (frame - a[0]) / (b[0] - a[0]);
    const A = a[1], B = b[1];
    // "Extra smooth": a curve through the poses before and after, so the movement never stops and starts suddenly at a pose
    if (state.ease === 'curve' && A[10] !== 1 && list.length > 2) { curveBetween(o, list, i, t); continue; }
    if (state.ease === 'smooth' && A[10] !== 1) t = t * t * (3 - 2 * t);
    o.position.set(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
    _qa.fromArray(A, 3); _qb.fromArray(B, 3); o.quaternion.slerpQuaternions(_qa, _qb, t);
    o.scale.set(A[7] + (B[7] - A[7]) * t, A[8] + (B[8] - A[8]) * t, A[9] + (B[9] - A[9]) * t);
  }
  // things brought in partway through appear at their first keyframe (and are not there before it)
  for (const obj of objects) if (obj.data.enters && obj.type !== 'armature' && !(rw.obj && rw.hidden && rw.hidden.includes(obj))) {
    const list = tracks.get(obj.joints.root); obj.root.visible = !list || frame >= list[0][0];
  }
  for (const obj of objects) {
    if (!hasFace(obj)) continue;
    const f = faceAt(obj, frame), s = JSON.stringify(f);
    if (obj._faceShown !== s) { obj._faceShown = s; applyFace(obj, f); }
  }
  for (const obj of objects) if ((obj.data.holdKeys && obj.data.holdKeys.length) || (obj._held && Object.values(obj._held).some(Boolean))) showHeld(obj, frame);
  for (const obj of objects) if (obj.data.skinKeys && obj.data.skinKeys.length) showSkinAt(obj, frame);
  updateWorld(frame);
}
// sky, clouds and lights follow the animation
let shownTime = null;
function updateWorld(frame) {
  if (shownTime !== skyNode.position.x) { shownTime = skyNode.position.x; world.setTime(shownTime); updateDial(); }
  world.drift(frame / state.fps);
  for (const o of objects) if (o.type === 'light') o.light.intensity = lightIntensity(o);
}
// 🚫 Discard changes: where the undo history stood when you came to this frame
let frameMark = { frame: 0, at: 0 };
function setFrame(f) {
  const nf = Math.max(0, Math.min(totalFrames() - 1, Math.round(f)));
  if (nf !== state.frame && typeof undoStack !== 'undefined') { frameMark = { frame: nf, at: undoStack.length }; }
  state.frame = nf;
  evaluate(state.frame); updateTimelineUI();
}
function ensureLength(endFrame) {
  if (endFrame > totalFrames() - 1) { state.seconds = Math.ceil((endFrame + 1) / state.fps); syncLen(); drawTicks(); }
}

// ===========================================================================
// Held things: obj.data.holdKeys = [[frame, hand, item, grip]] — from that frame on, the hand holds the item (null = empty)
//   hand: R, L or mouth · grip: forward (default), up, down
// ===========================================================================
const HAND_JOINT = { R: ['forearmR', 'armR', 'arms'], L: ['forearmL', 'armL', 'arms'], mouth: ['head', 'body'] };
function heldAt(obj, hand, frame) {
  let k = null;
  for (const e of obj.data.holdKeys || []) if (e[1] === hand && e[0] <= frame && (!k || e[0] >= k[0])) k = e;
  return k && k[2] ? k : null;
}
function showHeld(obj, frame) {
  obj._held = obj._held || {};
  for (const hand of ['R', 'L', 'mouth']) {
    const k = heldAt(obj, hand, frame), want = k ? k[2] + '|' + (k[3] || 'forward') : null;
    const cur = obj._held[hand];
    if ((cur ? cur.key : null) === want) continue;
    if (cur) cur.group.parent && cur.group.parent.remove(cur.group);
    obj._held[hand] = null;
    if (!k) continue;
    const jn = HAND_JOINT[hand].find((j) => obj.joints[j]); if (!jn) continue;
    const joint = nodes.get(obj.joints[jn]), item = makeItem(k[2]); if (!item) continue;
    const mesh = joint.userData.mesh, bb = mesh ? new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position) : null;
    const box = !!BOX_ITEMS[k[2]], grip = k[3] || 'forward';
    if (hand === 'mouth') {
      // across the mouth, at the front bottom of the head
      // find the snout: the head's box that sticks out furthest at the front
      let snout = null, front = -Infinity;
      for (const c of joint.children) if (c.isMesh) { const b = new THREE.Box3().setFromBufferAttribute(c.geometry.attributes.position); const z = c.position.z + b.max.z * c.scale.z; if (z > front) { front = z; snout = [c, b]; } }
      if (snout) { const [c, b] = snout; item.position.set(0, c.position.y + b.min.y * c.scale.y + 0.03, front - 0.1); }
      // flat things lie across the mouth with their picture facing forward; long props sideways
      if (box) item.rotation.set(0, 0, -Math.PI / 2); else item.rotation.set(Math.PI / 4, Math.PI / 2, 0, 'YXZ');
      item.scale.setScalar(box ? 0.8 : 0.55);
      if (box) item.children.forEach((m) => { m.position.y -= 0.6; }); else item.children[0].position.set(0, -0.5, -0.5); // held by the middle
    } else {
      // in the hand, at the end of the arm
      if (bb) item.position.set(0, mesh.position.y + bb.min.y + 0.07, 0);
      const ang = { forward: box ? Math.PI / 2 : Math.PI / 4, up: box ? 0 : -Math.PI / 4, down: box ? Math.PI : Math.PI * 3 / 4 }[grip] ?? Math.PI / 4;
      item.rotation.set(ang, 0, 0);
      item.scale.setScalar(box ? 1 : obj.type === 'blocky' ? 0.8 : 0.7);
    }
    item.traverse((m) => { if (m.isMesh) m.userData.pick = { objId: obj.id, nodeId: obj.joints[jn] }; });
    joint.add(item);
    obj._held[hand] = { key: want, group: item };
  }
}
function setHold(o, frame, hand, item, grip) {
  o.data.holdKeys = (o.data.holdKeys || []).filter((e) => !(e[0] === frame && e[1] === hand));
  o.data.holdKeys.push(grip ? [frame, hand, item || null, grip] : [frame, hand, item || null]);
  o.data.holdKeys.sort((a, b) => a[0] - b[0]);
  showHeld(o, state.frame); changed();
}

// ===========================================================================
// Faces over time
// ===========================================================================
function faceAt(obj, frame) {
  let face = DEFAULT_FACE;
  for (const [f, fc] of obj.data.faceKeys || []) if (f <= frame) face = fc; else break;
  return face;
}
function putFace(obj, frame, face) {
  obj.data.faceKeys = obj.data.faceKeys.filter(([f]) => f !== frame).concat([[frame, normalizeFace(face)]]).sort((a, b) => a[0] - b[0]);
}
function setFaceOn(list, frame, patch, replace = false) {
  for (const obj of list) {
    if (!hasFace(obj)) continue;
    const base = replace ? DEFAULT_FACE : faceAt(obj, frame);
    putFace(obj, frame, { ...base, ...patch });
  }
}
function setFace(patch, replace = false) {
  { const o = selObj(); if (o && o.type === 'pixel' && o.skinCanvas.width > 64 && !o._hdFaceTold) { o._hdFaceTold = true;
    toast('🎨 This is a detailed (hand-drawn) skin, so face moves do not paint over it (they would make it blocky). To change the face at a moment: 🎨 Skin → change the face → 🎬 Done: change it from frame … (keyframe).', 9000); } }
  const list = selObjs().filter(hasFace); if (!list.length) return;
  pushUndo();
  setFaceOn(list, state.frame, patch, replace);
  evaluate(state.frame); drawKeyDots(); updateFaceUI(); changed();
}
// mouth moves like talking; follows the sound's loudness if there is a sound
function autoTalk(list, start, secs) {
  const end = start + Math.max(2, Math.round(secs * state.fps));
  ensureLength(end);
  const useSound = sound.loaded && sound.loudness(start / state.fps, end / state.fps) > 0.005;
  let peak = 0;
  if (useSound) for (let f = start; f < end; f += 2) peak = Math.max(peak, sound.loudness(f / state.fps, (f + 2) / state.fps));
  for (const obj of list) {
    if (!hasFace(obj)) continue;
    const before = faceAt(obj, start), after = faceAt(obj, end);
    obj.data.faceKeys = obj.data.faceKeys.filter(([f]) => f < start || f > end);
    let last = null, f = start, i = 0;
    const pattern = ['talk', 'closed', 'O', 'talk', 'flat', 'talk', 'closed', 'grin'];
    while (f < end) {
      let mouth;
      if (useSound) {
        const v = sound.loudness(f / state.fps, (f + 2) / state.fps) / (peak || 1);
        mouth = v > 0.55 ? 'talk' : v > 0.3 ? 'O' : v > 0.12 ? 'flat' : 'closed';
      } else mouth = pattern[i++ % pattern.length];
      if (mouth !== last) { putFace(obj, f, { ...before, mouth }); last = mouth; }
      f += useSound ? 2 : 3 + (i % 2);
    }
    putFace(obj, end, after);
  }
}
function autoBlink(list) {
  for (const obj of list) {
    if (!hasFace(obj)) continue;
    let f = 20 + Math.floor(Math.random() * 30);
    while (f < totalFrames() - 4) {
      const now = faceAt(obj, f), after = faceAt(obj, f + 3);
      if (!['closed', 'happy', 'hearts', 'dizzy'].includes(now.eyes) && !obj.data.faceKeys.some(([k]) => k > f && k <= f + 3)) {
        putFace(obj, f, { ...now, eyes: 'closed' });
        putFace(obj, f + 3, after);
      }
      f += Math.round(state.fps * (2.2 + Math.random() * 2.5));
    }
  }
}

// ===========================================================================
// Moving joints: everything is measured from the normal standing pose
// ===========================================================================
// local rotation for a joint, from a rotation in "character space"
function localFromQ(obj, name, Q) {
  const n = obj.neutral[name];
  const Qf = obj.F.clone().multiply(Q).multiply(obj.F.clone().invert());
  return n.q.clone().multiply(n.wInv.clone().multiply(Qf).multiply(n.w));
}
const qFromDeg = (e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(e[0] || 0), deg(e[1] || 0), deg(e[2] || 0)));
// the opposite: what a joint's current rotation is in "character space"
function charQ(obj, name) {
  const n = obj.neutral[name], local = nodes.get(obj.joints[name]).quaternion;
  const Qf = n.w.clone().multiply(n.q.clone().invert().multiply(local)).multiply(n.wInv);
  return obj.F.clone().invert().multiply(Qf).multiply(obj.F);
}
function jointKey(obj, name, Q) { const n = obj.neutral[name]; return [...n.p.toArray(), ...localFromQ(obj, name, Q).toArray(), ...n.s.toArray(), 1]; }

// ---- ready-made moves ----
function applyPreset(obj, P, opts = {}) {
  let nf = Math.max(2, Math.round(P.frames * state.fps / 30));
  const times = opts.times ?? state.repeat;
  let start = opts.start ?? state.frame;
  // follow the beat of the music: start on a beat, one move = a whole number of beats
  const bpm = sound.bpm();
  if (bpm && (opts.beat ?? $('beatSync').checked)) {
    const beatF = state.fps * 60 / bpm;
    const b = nearestBeatFrame(start); if (b !== null) start = b;
    if (P.loop) nf = Math.max(2, Math.round(Math.max(1, Math.round(nf / beatF)) * beatF));
  }
  const total = P.loop ? nf * times : nf;
  const end = start + total;
  ensureLength(end);
  evaluate(start);
  const rootNode = nodes.get(obj.joints.root);
  const bp = rootNode.position.clone(), bq = rootNode.quaternion.clone(), bs = rootNode.scale.clone();
  clearKeysOf(obj.parts.map((p) => p.nodeId), start, end);
  const forward = opts.forward ?? $('moveForward').checked;
  let lastFloor = null;
  const frames = []; for (let f = 0; f < total; f += 2) frames.push(f); frames.push(total);
  for (const f of frames) {
    const t = P.loop ? (f % nf) / nf : Math.min(1, f / nf);
    const pose = P.fn(t);
    for (const [name, id] of Object.entries(obj.joints)) if (name !== 'root') putKey(start + f, id, jointKey(obj, name, qFromDeg(pose.j[name] || [0, 0, 0])));
    const r = pose.r || {};
    const dist = forward && P.move ? P.move * (f / nf) * obj.k : 0;
    const off = new THREE.Vector3((r.x || 0) * obj.k, (r.y || 0) * obj.k, (r.z || 0) * obj.k + dist).applyQuaternion(obj.F).applyQuaternion(bq);
    const q = bq.clone().multiply(obj.F.clone().multiply(qFromDeg([r.rx, r.ry, r.rz])).multiply(obj.F.clone().invert()));
    const at = bp.clone().add(off);
    if (snapOn && dist && rootNode.parent === scene) { // walking forward: up and down with the surface under the feet
      const flat = bp.clone().add(new THREE.Vector3(0, 0, dist).applyQuaternion(obj.F).applyQuaternion(bq));
      at.y += surfaceAt(flat.x, flat.z, (lastFloor ?? bp.y) + stepUp(obj), obj) - bp.y;
      lastFloor = at.y - (r.y || 0) * obj.k;
    }
    putKey(start + f, obj.joints.root, [...at.toArray(), ...q.toArray(), ...bs.toArray(), 1]);
  }
  tracksDirty = true;
  return [start, end];
}
function presetOnSelection(P) {
  const list = selObjs().filter(isCharacter);
  if (!list.length) { toast('Pick a character first'); return; }
  pushUndo();
  let range;
  for (const o of list) range = applyPreset(o, findPreset(familyOf(o), P.id) || P);
  drawKeyDots(); changed();
  toast(`${P.emoji} ${P.label}${list.length > 1 ? ' × ' + list.length : ''}: frames ${range[0]} → ${range[1]}`);
  setFrame(range[0]); play();
}

// ---- path: walk along a line ----
const SPEEDS = { slow: 0.65, normal: 1, fast: 1.5 };
function makeCurve(points) { return new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal'); }
function followPath(obj, moveId = 'walk', speedName = 'normal', start = state.frame) {
  const pts = obj.data.path || [];
  if (pts.length < 2) throw new Error('Draw a path with at least 2 points first');
  const curve = makeCurve(pts), L = curve.getLength();
  const speed = SPEEDS[speedName] || 1;
  const P = isCharacter(obj) && moveId !== 'glide' ? findPreset(familyOf(obj), moveId) || findPreset(familyOf(obj), 'walk') : null;
  const nf = P ? Math.max(4, Math.round(P.frames * state.fps / 30 / speed)) : state.fps;
  const D = P ? P.move * obj.k : 2.5 * speed; // distance per cycle
  const total = Math.max(2, Math.round(L / D * nf));
  const end = start + total + 8;
  ensureLength(end);
  evaluate(start);
  const rootNode = nodes.get(obj.joints.root), bs = rootNode.scale.clone();
  clearKeysOf(obj.parts.map((p) => p.nodeId), start - 1, end);
  const Finv = obj.F.clone().invert();
  const frames = []; for (let f = 0; f < total; f += 2) frames.push(f); frames.push(total);
  let lastQ = null, lastP = null, floorY = null;
  for (const f of frames) {
    const u = Math.min(1, f / total);
    const p = curve.getPointAt(u), tg = curve.getTangentAt(u);
    const yaw = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(tg.x, tg.z));
    const pose = P ? P.fn((f % nf) / nf) : { j: {}, r: {} };
    if (P) for (const [name, id] of Object.entries(obj.joints)) if (name !== 'root') putKey(start + f, id, jointKey(obj, name, qFromDeg(pose.j[name] || [0, 0, 0])));
    const r = pose.r || {};
    if (snapOn) { p.y = surfaceAt(p.x, p.z, Math.max(p.y, floorY ?? p.y) + stepUp(obj), obj); floorY = p.y; } // up the stairs, over the hill
    const pos = p.clone().add(new THREE.Vector3((r.x || 0) * obj.k, (r.y || 0) * obj.k, 0).applyQuaternion(yaw));
    const q = yaw.clone().multiply(qFromDeg([r.rx, r.ry, r.rz])).multiply(Finv);
    putKey(start + f, obj.joints.root, [...pos.toArray(), ...q.toArray(), ...bs.toArray(), 1]);
    lastQ = yaw.clone().multiply(Finv); lastP = p;
  }
  // come to a stop and stand normally
  if (P) for (const [name, id] of Object.entries(obj.joints)) if (name !== 'root') putKey(end, id, jointKey(obj, name, new THREE.Quaternion()));
  putKey(end, obj.joints.root, [...lastP.toArray(), ...lastQ.toArray(), ...bs.toArray()]);
  tracksDirty = true;
  return [start, end];
}

// ---- camera moves ----
const CAM_MOVES = [
  { id: 'zoomIn', emoji: '🔍', label: 'Zoom in' }, { id: 'zoomOut', emoji: '🔭', label: 'Zoom out' },
  { id: 'orbit', emoji: '🔄', label: 'Go around' }, { id: 'panLeft', emoji: '⬅️', label: 'Pan left' },
  { id: 'panRight', emoji: '➡️', label: 'Pan right' }, { id: 'shake', emoji: '💥', label: 'Shake' },
  { id: 'follow', emoji: '🎯', label: 'Follow' },
];
function lookQuat(eye, target) { const m = new THREE.Matrix4().lookAt(eye, target, UP); return new THREE.Quaternion().setFromRotationMatrix(m); }
function cameraMove(kind, secs, start = state.frame, followObj = null) {
  const n = Math.max(2, Math.round(secs * state.fps)), end = start + n;
  ensureLength(end);
  evaluate(start);
  const p0 = shotCam.position.clone(), q0 = shotCam.quaternion.clone();
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(q0);
  // how far away the action is: the nearest character in front of the camera
  let d = 5;
  for (const o of objects) { const v = o.root.position.clone().add(new THREE.Vector3(0, 1, 0)).sub(p0); const along = v.dot(dir); if (along > 0.5 && v.length() < d * 1.6) d = Math.min(d, along); }
  const center = p0.clone().addScaledVector(dir, d);
  clearKeysOf(['camera'], start, end);
  const ease = (t) => t * t * (3 - 2 * t);
  let offset = null;
  if (kind === 'follow') { if (!followObj) throw new Error('Pick who to follow'); offset = p0.clone().sub(followObj.root.position); }
  const step = kind === 'shake' ? 1 : 2;
  for (let f = 0; f <= n; f += step) {
    const t = f / n, e = ease(t);
    let p = p0.clone(), q = q0.clone();
    if (kind === 'zoomIn') p.addScaledVector(dir, d * 0.45 * e);
    if (kind === 'zoomOut') p.addScaledVector(dir, -d * 0.6 * e);
    if (kind === 'orbit') { p = p0.clone().sub(center).applyAxisAngle(UP, deg(90) * e).add(center); q = lookQuat(p, center); }
    if (kind === 'panLeft' || kind === 'panRight') q = new THREE.Quaternion().setFromAxisAngle(UP, deg(kind === 'panLeft' ? 25 : -25) * e).multiply(q0);
    if (kind === 'shake' && f < n) {
      const a = 1.6 * (1 - t);
      q = q0.clone().multiply(qFromDeg([(Math.random() - 0.5) * a * 2, (Math.random() - 0.5) * a * 2, (Math.random() - 0.5) * a]));
    }
    if (kind === 'follow') { evaluate(start + f); p = followObj.root.position.clone().add(offset); }
    putKey(start + f, 'camera', [...p.toArray(), ...q.toArray(), 1, 1, 1, 1]);
  }
  if (kind === 'follow' && n % 2) { evaluate(end); putKey(end, 'camera', [...followObj.root.position.clone().add(offset).toArray(), ...q0.toArray(), 1, 1, 1, 1]); }
  tracksDirty = true;
  return [start, end];
}

// ===========================================================================
// Undo
// ===========================================================================
const undoStack = [], redoStack = [];
function snapshot() {
  return { keys: JSON.stringify([...keys]), pose: Object.fromEntries([...nodes].map(([id, o]) => [id, pack(o)])),
    faces: objects.map((o) => [o.id, JSON.stringify(o.data.faceKeys || [])]), paths: objects.map((o) => [o.id, JSON.stringify(o.data.path || null)]),
    seconds: state.seconds, fps: state.fps, texts: JSON.stringify(texts), clips: sound.clips.map((c) => ({ ...c })), picked: [...selKeys], groups: objects.map((o) => [o.id, o.data.group || null, o.data.groupName || null]),
    // the things themselves, so adding, copying and deleting can be undone too.
    // (big pictures and models inside data are shared, not copied, so this stays small)
    objs: objects.map((o) => ({ id: o.id, type: o.type, data: { ...o.data, faceKeys: o.data.faceKeys && JSON.parse(JSON.stringify(o.data.faceKeys)), path: o.data.path && JSON.parse(JSON.stringify(o.data.path)) } })),
    rest: Object.fromEntries(restPose) };
}
// make the list of things match a snapshot: remove new ones, bring back deleted ones
async function restoreObjects(u) {
  if (!u.objs) return;
  const want = new Set(u.objs.map((r) => r.id));
  for (const o of [...objects]) if (!want.has(o.id)) {
    scene.remove(o.root); o.root.traverse((m) => bulbs.delete(m)); for (const p of o.parts) { nodes.delete(p.nodeId); restPose.delete(p.nodeId); }
    objects.splice(objects.indexOf(o), 1);
  }
  if (multi.some((id) => !want.has(id))) { const keep = multi.filter((id) => want.has(id)); if (keep.length > 1) selectMany(keep); else selectNode(null); }
  else if (selected && selected.objId !== 'camera' && !want.has(selected.objId)) selectNode(null);
  for (const r of u.objs) {
    const o = objectById(r.id);
    if (!o) { try { await addObject(r.type, { ...r.data }, r.id, false); } catch (e) { console.error('Could not bring back', r.type, e); } continue; }
    // textures, glow and light settings come back too
    let look = false;
    for (const k of ['faces', 'glow', 'color', 'range']) if (o.data[k] !== r.data[k]) { o.data[k] = r.data[k]; look = true; }
    if (look) { if (o.type === 'light') updateLightLook(o); else applyLook(o); }
    // skin keyframes
    if (o.data.skinKeys !== r.data.skinKeys || o.data.skinBase !== r.data.skinBase) {
      if (o.data.skinBase && !r.data.skinBase) applySkinUrls(o, o.data.skinBase, true);
      for (const k of ['skinKeys', 'skinBase']) { if (r.data[k] !== undefined) o.data[k] = r.data[k]; else delete o.data[k]; }
      o._skinIdx = undefined;
    }
    // clothes, things worn and hair colour
    if (['shirt', 'pants'].some((k) => o.data[k] !== r.data[k])) { for (const k of ['shirt', 'pants']) { if (r.data[k] !== undefined) o.data[k] = r.data[k]; else delete o.data[k]; } if (o.type === 'blocky') await applyClothes(o); }
    if (['wear', 'hairColor'].some((k) => o.data[k] !== r.data[k])) { for (const k of ['wear', 'hairColor']) { if (r.data[k] !== undefined) o.data[k] = r.data[k]; else delete o.data[k]; } if (hasFace(o)) { dressUp(o); repick(o); } }
    // held things (sword, torch…)
    if (o.data.holdKeys !== r.data.holdKeys) { if (r.data.holdKeys) o.data.holdKeys = r.data.holdKeys; else delete o.data.holdKeys; }
    // joints changed with the joint tool
    if (o.type === 'armature' && ['points', 'rigType', 'mirror'].some((k) => o.data[k] !== r.data[k])) {
      for (const k of ['points', 'rigType', 'mirror']) o.data[k] = r.data[k];
      await rebuildModelObj(o, false);
    }
    // blocks broken, placed or taken out of a build
    if (o.type === 'build' && o.data.blocks !== r.data.blocks) { o.data.blocks = r.data.blocks; rebuildBuild(o); }
    if (o.type === 'model' && ['rig', 'armature', 'asObject', 'model', 'format', 'sculpted', 'hidePieces', 'piece'].some((k) => o.data[k] !== r.data[k])) {
      for (const k of ['rig', 'armature', 'asObject', 'model', 'format', 'sculpted', 'hidePieces', 'piece']) { if (r.data[k] !== undefined) o.data[k] = r.data[k]; else delete o.data[k]; }
      await rebuildModelObj(o, false);
    }
  }
  const order = u.objs.map((r) => r.id); objects.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  for (const [id, t] of Object.entries(u.rest || {})) if (nodes.has(id)) restPose.set(id, t);
  refreshFollowList();
}
function restore(u) {
  keys.clear(); for (const [f, k] of JSON.parse(u.keys)) keys.set(f, k);
  for (const [id, t] of Object.entries(u.pose)) { const o = nodes.get(id); if (o) unpack(o, t); }
  for (const [id, f] of u.faces) { const o = objectById(id); if (o && o.data.faceKeys) o.data.faceKeys = JSON.parse(f); }
  for (const [id, p] of u.paths) { const o = objectById(id); if (o) o.data.path = JSON.parse(p) || undefined; }
  if (u.texts) { texts.length = 0; texts.push(...JSON.parse(u.texts)); }
  if (u.groups) for (const [id, g, gn] of u.groups) { const o = objectById(id); if (!o) continue; if (g) { o.data.group = g; o.data.groupName = gn; } else { delete o.data.group; delete o.data.groupName; } }
  if (u.clips) { sound.stop(); sound.clips = u.clips.map((c) => ({ ...c })); if (selClip && !sound.byId(selClip)) selClip = null; drawLanes(); }
  if (u.fps && u.fps !== state.fps) { state.fps = u.fps; $('fps').value = u.fps; }
  state.seconds = u.seconds; syncLen(); drawTicks();
  tracksDirty = true;
  selKeys.clear(); const still = keyFramesShown(); for (const f of u.picked || []) if (still.has(f)) selKeys.add(f); // picks come back too
  tracksDirty = true; drawKeyDots(); evaluate(state.frame); updateSelUI(); updateFaceUI(); updateClipUI(); updateTextUI(); drawPath(); changed();
}
// call this BEFORE changing something, so it can be undone
function pushUndo() {
  undoStack.push(snapshot()); redoStack.length = 0;
  if (undoStack.length > 80) { undoStack.shift(); frameMark.at = Math.max(0, frameMark.at - 1); }
  updateUndoButtons();
}
let undoBusy = false;
async function undo() {
  if (undoBusy) return; const u = undoStack.pop(); if (!u) { toast('Nothing to undo'); return; }
  undoBusy = true; redoStack.push(snapshot());
  try { await restoreObjects(u); restore(u); updateSelUI(); } finally { undoBusy = false; }
  updateUndoButtons(); toast('↩️ Undone');
}
async function redo() {
  if (undoBusy) return; const u = redoStack.pop(); if (!u) { toast('Nothing to redo'); return; }
  undoBusy = true; undoStack.push(snapshot());
  try { await restoreObjects(u); restore(u); updateSelUI(); } finally { undoBusy = false; }
  updateUndoButtons(); toast('↪️ Redone');
}
function forgetHistory() { undoStack.length = 0; redoStack.length = 0; updateUndoButtons(); }
function updateUndoButtons() {
  $('btnUndo').disabled = !undoStack.length; $('btnRedo').disabled = !redoStack.length;
  if (frameMark.at > undoStack.length) frameMark.at = undoStack.length; // (undone past it)
  $('keyDiscard').disabled = undoStack.length <= frameMark.at;
}
// throw away every change made since you came to this frame (then you can move on along the timeline)
async function discardHere() {
  if (undoBusy || undoStack.length <= frameMark.at) { toast('No changes here to discard'); return; }
  const n = undoStack.length - frameMark.at;
  undoStack.length = frameMark.at + 1; // keep only the picture of how it was before the first change
  await undo();
  toast(n > 1 ? `🚫 ${n} changes here discarded` : '🚫 Change discarded');
}

// ===========================================================================
// Picking (one thing, or several with Shift)
// ===========================================================================
let selected = null;  // { objId, nodeId } — the main picked thing
let multi = [];       // object ids when more than one thing is picked
const selObj = () => selected && objectById(selected.objId);
function selObjs() { if (multi.length) return multi.map(objectById).filter(Boolean); const o = selObj(); return o ? [o] : []; }
const raycaster = new THREE.Raycaster();

function selectNode(nodeId) {
  multi = []; ctl.ik = null;
  if (!nodeId) { selected = null; gizmo.detach(); afterSelect(); return; }
  const objId = nodeId === 'camera' ? 'camera' : nodeId.split('/')[0];
  selected = { objId, nodeId };
  if (state.view === 'shot' && nodeId === 'camera') gizmo.detach(); else gizmo.attach(nodes.get(nodeId));
  const obj = selObj();
  setMode(nodeId === 'camera' || (obj && nodeId === obj.joints.root) ? 'translate' : 'rotate');
  afterSelect();
}
function selectMany(ids) {
  ids = [...new Set(ids)].filter((id) => objectById(id));
  if (ids.length <= 1) { selectNode(ids.length ? objectById(ids[0]).joints.root : null); return; }
  multi = ids;
  selected = { objId: ids[0], nodeId: objectById(ids[0]).joints.root };
  placePivot(); gizmo.attach(groupPivot); setMode('translate');
  afterSelect();
}
function placePivot() {
  const c = new THREE.Vector3(); for (const o of selObjs()) c.add(o.root.position); c.divideScalar(Math.max(1, multi.length));
  groupPivot.position.copy(c); groupPivot.quaternion.identity(); groupPivot.scale.set(1, 1, 1); groupPivot.updateMatrixWorld(true);
}
let lastPickedWho = '';
function afterSelect() {
  // picked keyframes belong to what was picked before: let go of them when something else is picked
  const who = JSON.stringify([selected && selected.objId, multi]);
  if (who !== lastPickedWho) { lastPickedWho = who; if (selKeys.size || (selMark && selMark.type === 'skin')) { selKeys.clear(); selMark = null; } }
  if (drawingPath && (!selected || selected.objId !== drawingPath)) stopPathDrawing();
  updateSelUI(); drawKeyDots(); drawPath(); updateSelBoxes();
  if (selected || multi.length) showTab('edit'); // on phones, show what you picked
}
// the box around a picked thing hugs what you can see, like Blender: only its visible surfaces (not hidden
// parts, bones, rig handles or helpers), and for a bending (skinned) model the shape as it is posed right now
const _fv = new THREE.Vector3(), _fb = new THREE.Box3();
function seenBox(root, box = new THREE.Box3()) {
  box.makeEmpty(); root.updateMatrixWorld(true);
  root.traverseVisible((m) => {
    if (!m.isMesh) return;
    for (let a = m; a && a !== root.parent; a = a.parent) if (a.userData.boneShape || a.userData.helper || a.userData.ctl) return; // bones, rig handles, helpers
    const g = m.geometry, pos = g && g.attributes.position; if (!pos) return;
    if (m.isInstancedMesh) { _fb.setFromObject(m); box.union(_fb); return; }
    if (m.isSkinnedMesh || (m.morphTargetInfluences && m.morphTargetInfluences.length)) {
      const step = Math.max(1, Math.floor(pos.count / 3000)); // enough points to be exact to the eye, fast enough for every frame
      for (let i = 0; i < pos.count; i += step) { m.getVertexPosition(i, _fv); box.expandByPoint(_fv.applyMatrix4(m.matrixWorld)); }
      return;
    }
    if (!g.boundingBox) g.computeBoundingBox();
    box.union(_fb.copy(g.boundingBox).applyMatrix4(m.matrixWorld));
  });
  if (box.isEmpty()) box.setFromObject(root); // (a light or an empty thing: its own small shape)
  return box;
}
function selBox(target, color) {
  const b = new THREE.Box3Helper(new THREE.Box3(), color); b.userData.target = target;
  b.update = () => { let on = true; for (let a = target; a; a = a.parent) if (!a.visible && a !== selBoxes) on = false; b.visible = on; if (on) seenBox(target, b.box); }; b.update();
  return b;
}
function updateSelBoxes() {
  for (const c of [...selBoxes.children]) { selBoxes.remove(c); c.geometry.dispose(); }
  for (const o of selObjs()) { const b = selBox(o.root, multi.length ? 0xffd23f : 0xffffff); b.material.transparent = true; b.material.opacity = multi.length ? 0.9 : 0.35; selBoxes.add(b); }
  const pc = currentPiece();
  if (pc) { const b = selBox(pc.node, 0xffd23f); b.material.depthTest = false; selBoxes.add(b); }
}
// ---- 🧩 the Pieces section ----
let pickedPiece = null; // { objId, path } of the piece last clicked inside a model
function currentPiece() {
  if (!pickedPiece || multi.length || !selected || selected.objId !== pickedPiece.objId) return null;
  const o = selObj(); return (o && o._pieces && o._pieces.find((p) => p.path === pickedPiece.path)) || null;
}
function updatePiecesUI() {
  const o = !multi.length && selected && selected.objId !== 'camera' ? selObj() : null;
  const isPiece = !!(o && o.type === 'model' && o.data.piece != null);
  const show = !!(o && o.type === 'model' && (isPiece || o.kind === 'object'));
  $('secPieces').hidden = !show; if (!show) return;
  $('piecesMain').hidden = isPiece; $('piecesBack').hidden = !isPiece;
  if (isPiece) {
    const from = objectById(o.data.pieceOf);
    $('pieceBack').disabled = !from;
    $('pieceFrom').textContent = from ? `This piece came out of “${from.name}”.` : 'The model it came out of is gone, so it stays on its own.';
    return;
  }
  const list = o._pieces || [];
  $('pieceNone').hidden = list.length > 0; $('pieceSome').hidden = !list.length;
  if (!list.length) return;
  const sel = $('pieceList'), sig = o.id + ':' + list.map((p) => p.path).join(',');
  if (sel.dataset.sig !== sig) {
    sel.dataset.sig = sig; sel.innerHTML = '';
    const head = document.createElement('option'); head.value = ''; head.textContent = `— ${list.length} pieces: click one on the model, or pick it here —`; sel.appendChild(head);
    for (const p of list) { const op = document.createElement('option'); op.value = p.path; op.textContent = '🧩 ' + p.name; sel.appendChild(op); }
  }
  const cur = currentPiece();
  sel.value = cur ? cur.path : '';
  $('pieceOut').disabled = !cur;
  $('pieceOut').textContent = cur ? `✂️ Take “${cur.name}” out of the group` : '✂️ Take the piece out of the group';
}
async function takePieceOut(o, path) {
  const pc = o && o._pieces && o._pieces.find((q) => q.path === path); if (!pc) return null;
  pushUndo();
  const data = { ...o.data, piece: path, pieceOf: o.id, asObject: true, name: pc.name };
  for (const k of ['hidePieces', 'rig', 'armature', 'group', 'groupName', 'path', 'paint', 'skinKeys', 'skinBase', 'faceKeys', 'holdKeys']) delete data[k];
  o.data.hidePieces = [...(o.data.hidePieces || []), path];
  const n = await addObject('model', data, null, false);
  await rebuildModelObj(o, false);
  // it stays exactly where it was, and it keeps the model's moves (then it can get its own)
  const off = new THREE.Matrix4().makeTranslation(...(n.pieceOffset || [0, 0, 0]));
  const t = new THREE.Object3D();
  const place = (a) => { unpack(t, a); t.updateMatrix(); t.matrix.clone().multiply(off).decompose(t.position, t.quaternion, t.scale); const out = pack(t); if (a.length > 10) out.push(...a.slice(10)); return out; };
  const rid = o.joints.root, nid = n.joints.root;
  unpack(n.root, place(pack(o.root)));
  for (const k of keys.values()) if (k[rid]) k[nid] = place(k[rid]);
  restPose.set(nid, restPose.has(rid) ? place(restPose.get(rid)) : pack(n.root));
  tracksDirty = true; evaluate(state.frame);
  pickedPiece = null; selectNode(nid); changed();
  toast(`✂️ “${pc.name}” is on its own now: move it, turn it, size it or animate it`, 3500);
  return n;
}
async function putPieceBack(n) {
  const o = n && objectById(n.data.pieceOf); if (!o) return;
  pushUndo();
  const path = n.data.piece;
  o.data.hidePieces = (o.data.hidePieces || []).filter((x) => x !== path); if (!o.data.hidePieces.length) delete o.data.hidePieces;
  removeObject(n);
  await rebuildModelObj(o, false);
  pickedPiece = { objId: o.id, path }; selectNode(o.joints.root);
  toast('↩️ The piece is back in the model');
}
// 📏 Size works on whole things (an imported model, a block, a shape, a character…), never on one body part, the camera or a light
function sizeTargets() {
  if (!selected && !multi.length) return [];
  if (!multi.length && (selected.objId === 'camera' || pickedPart())) return [];
  const o = selObj(); if (!multi.length && o && selected.nodeId !== o.joints.root) return [];
  return selObjs().filter((x) => x.type !== 'light');
}
function updateSizeUI() {
  const list = sizeTargets(), can = list.length > 0;
  const one = !multi.length && selected && selected.objId !== 'camera' ? selObj() : null;
  if ($('modeSize')) $('modeSize').hidden = !(can || (one && one.type !== 'light'));
  if (!$('sizeRow')) return;
  $('sizeRow').hidden = !(can && gizmo.mode === 'scale');
  if (can) { const s = list[0].root.scale; $('sizeNum').textContent = Math.round(((s.x + s.y + s.z) / 3) * 100) + '%'; }
}
function resizeBy(f, reset) {
  const list = sizeTargets(); if (!list.length) return;
  pushUndo();
  for (const o of list) { if (reset) o.root.scale.set(1, 1, 1); else { o.root.scale.multiplyScalar(f); const m = Math.max(o.root.scale.x, o.root.scale.y, o.root.scale.z); if (m < 0.01) o.root.scale.multiplyScalar(0.01 / m); if (m > 100) o.root.scale.multiplyScalar(100 / m); } o.root.updateMatrixWorld(true); }
  if (multi.length) placePivot();
  if (state.autoKey) saveKey(); else changed();
  updateSelBoxes(); updateSizeUI();
}
function setMode(mode) {
  if (mode === 'scale' && !sizeTargets().length) {
    // a body part was picked: size the whole character instead (body parts have no size)
    const o = !multi.length && selected && selected.objId !== 'camera' ? selObj() : null;
    if (o && o.type !== 'light' && selected.nodeId !== o.joints.root) { selected = { objId: o.id, nodeId: o.joints.root }; ctl.ik = null; gizmo.attach(nodes.get(o.joints.root)); afterSelect(); }
    if (!sizeTargets().length) mode = 'translate';
  }
  if (ctl && ctl.ik && mode !== 'translate' && selected) { ctl.ik = null; gizmo.attach(nodes.get(selected.nodeId)); }
  gizmo.setMode(mode);
  gizmo.setSpace(mode === 'translate' || multi.length ? 'world' : 'local');
  for (const [id, m] of [['modeMove', 'translate'], ['modeTurn', 'rotate'], ['modeSize', 'scale']]) $(id).classList.toggle('on', m === mode);
  updateSizeUI();
  placeHandle();
  updateHint();
}
// ---- Move and Turn on a body part: the handles sit on the joint that was clicked (every character, every mode) ----
//   🔄 Turn: the coloured rings sit on the joint (shoulder, elbow, wrist, knee, neck…) and turn that part
//   ✋ Move: the arrows sit on the joint too —
//       a hand or foot: it goes where you drag it and the elbow or knee bends by itself
//       an elbow or knee: the upper arm or thigh swings so the elbow or knee goes where you drag (the hand or foot comes along)
//       the hips: the body moves and the feet stay on the ground
//       any other part (head, chest, shoulder…): the whole character moves
const moveProxy = new THREE.Object3D(); moveProxy.name = 'move-handle'; editorOnly.add(moveProxy);
let moveJob = null;
function pickedPart() {
  if (!selected || multi.length || drawingPath) return null;
  const o = selObj(); if (!o || !o.joints || !isCharacter(o) || selected.nodeId === o.joints.root) return null;
  const name = Object.keys(o.joints).find((k) => o.joints[k] === selected.nodeId);
  return name ? { o, name } : null;
}
function placeHandle() {
  moveJob = null;
  const pp = pickedPart(); if (!pp) return;
  const { o, name } = pp, node = nodes.get(o.joints[name]);
  if (gizmo.mode !== 'translate') { if (gizmo.object !== node && !ctl.ik) gizmo.attach(node); return; }
  const chains = limbChains(o);
  const side = name.replace(/^(hand|foot|paw)/, '');
  const endOf = /^(hand|foot|paw)/.test(name) ? chains.find((c) => c.chain[1] === 'forearm' + side || c.chain[1] === 'shin' + side) : null;
  const mid = chains.find((c) => c.chain[1] === name);
  node.updateWorldMatrix(true, false);
  if (endOf) {
    const L = nodes.get(o.joints[endOf.chain[1]]); L.updateWorldMatrix(true, false);
    moveJob = { kind: 'ik', c: endOf, o }; moveProxy.position.copy(endOf.tip).applyMatrix4(L.matrixWorld);
  } else if (mid) {
    moveJob = { kind: 'pole', c: mid, o }; node.getWorldPosition(moveProxy.position);
  } else if (name === 'body') {
    moveJob = { kind: 'hips', o }; node.getWorldPosition(moveProxy.position);
  } else {
    moveJob = { kind: 'whole', o }; node.getWorldPosition(moveProxy.position);
  }
  moveProxy.quaternion.identity(); moveProxy.updateMatrixWorld(true);
  gizmo.attach(moveProxy); gizmo.setSpace('world');
}
// the arms and legs of a character (upper bone, lower bone and where the hand or foot is), for moving a hand, foot, elbow or knee
function limbChains(o) {
  return controlSpecs(o).filter((c) => c.shape === 'box' && c.chain && o.joints[c.chain[0]] && o.joints[c.chain[1]])
    .map((c) => ({ ...c, o, tip: jointTip(o, c.chain[1]) }));
}
function startMoveJob() {
  const j = moveJob; if (!j || gizmo.object !== moveProxy) return;
  const root = nodes.get(j.o.joints.root);
  j.start = moveProxy.position.clone(); j.rootPos = root.position.clone();
  j.pins = j.kind === 'hips' ? footPins(j.o) : null;
  if (j.kind === 'pole') { const U = nodes.get(j.o.joints[j.c.chain[0]]); U.updateWorldMatrix(true, false); j.q0 = U.quaternion.clone(); }
}
function runMoveJob() {
  const j = moveJob; if (!j || !j.start || gizmo.object !== moveProxy) return false;
  if (j.kind === 'ik') solveIK(j.c, moveProxy.position);
  else if (j.kind === 'pole') {
    // swing the upper bone from where it was, so its end (the elbow or knee) points at the handle
    const U = nodes.get(j.o.joints[j.c.chain[0]]), L = nodes.get(j.o.joints[j.c.chain[1]]);
    U.quaternion.copy(j.q0); U.updateWorldMatrix(true, true);
    const A = U.getWorldPosition(new THREE.Vector3()), B = L.getWorldPosition(new THREE.Vector3());
    const from = B.sub(A), to = moveProxy.position.clone().sub(A);
    if (from.lengthSq() > 1e-10 && to.lengthSq() > 1e-10) {
      const q = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
      const wq = U.getWorldQuaternion(new THREE.Quaternion()), pq = U.parent.getWorldQuaternion(new THREE.Quaternion());
      U.quaternion.copy(pq.invert().multiply(q.multiply(wq))); U.updateWorldMatrix(false, true);
    }
  }
  else {
    const root = nodes.get(j.o.joints.root), par = root.parent; par.updateWorldMatrix(true, false);
    const a = par.worldToLocal(j.start.clone()), b = par.worldToLocal(moveProxy.position.clone());
    root.position.copy(j.rootPos).add(b.sub(a)); root.updateWorldMatrix(false, true);
    if (j.pins) keepFeet(j.pins);
  }
  return true;
}

const CHILD = { body: 'head', armL: 'forearmL', armR: 'forearmR', legL: 'shinL', legR: 'shinR' };
function nearestJoint(obj, p) {
  let best = null, bd = Infinity;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), seg = new THREE.Line3();
  for (const [name, id] of Object.entries(obj.joints)) {
    if (name === 'root') continue;
    const o = nodes.get(id); o.getWorldPosition(a);
    const child = CHILD[name] && obj.joints[CHILD[name]] ? nodes.get(obj.joints[CHILD[name]]) : o.children.find((c) => c.isBone);
    if (child) child.getWorldPosition(b); else b.copy(a).add(new THREE.Vector3(0, name === 'head' ? 0.35 : -0.3, 0));
    seg.set(a, b);
    const d = seg.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p);
    if (d < bd) { bd = d; best = name; }
  }
  return best;
}

function viewRect() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (state.view !== 'shot') return { x: 0, y: 0, w, h };
  let vw = w, vh = w / VIDEO_ASPECT; if (vh > h) { vh = h; vw = h * VIDEO_ASPECT; }
  return { x: (w - vw) / 2, y: (h - vh) / 2, w: vw, h: vh };
}
const activeCam = () => (state.view === 'shot' ? shotCam : editCam);
function isShown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
function rayFrom(e) {
  const r = canvas.getBoundingClientRect(), v = viewRect();
  raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left - v.x) / v.w) * 2 - 1, -((e.clientY - r.top - v.y) / v.h) * 2 + 1), activeCam());
}

let downAt = null;
canvas.addEventListener('pointerdown', (e) => { downAt = gizmo.axis ? null : { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || gizmo.dragging) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y); downAt = null;
  if (moved > 6 || e.button !== 0) return;
  rayFrom(e);
  if (drawingPath) { addPathPoint(); return; }
  if (rw.obj) return; // the rig steps handle their own clicks
  if (jt.mode && jtObj()) {
    // the joint tool waits for a click on the model
    const obj = jtObj(), list = []; obj.root.traverse((m) => { if (m.isMesh) { if (m.isSkinnedMesh) { m.boundingSphere = null; m.boundingBox = null; } list.push(m); } });
    const h = raycaster.intersectObjects(list, false)[0];
    if (h) jointToolClick(h); else toast('Click on the model itself');
    return;
  }
  if (ctlClick(e)) return; // a rig control (ring, box, arrows) was clicked
  const targets = [];
  scene.traverse((o) => { if (o.isMesh && o.userData.pick && isShown(o)) { if (o.isSkinnedMesh) { o.boundingSphere = null; o.boundingBox = null; } targets.push(o); } });
  const hits = raycaster.intersectObjects(targets, false);
  const hit = hits.find((h) => h.object.userData.boneShape) || hits[0]; // bones are seen through things, so they are clicked first
  if (!hit) { if (!e.shiftKey) selectNode(null); return; }
  let { objId, nodeId } = hit.object.userData.pick;
  const obj = objectById(objId);
  if (e.shiftKey && obj) {
    // Shift+click: add or remove whole things (a grouped thing brings its whole group)
    const now = multi.length ? [...multi] : (selected && selected.objId !== 'camera' ? [selected.objId] : []);
    const them = groupMembers(obj).map((o) => o.id);
    selectMany(now.includes(objId) ? now.filter((id) => !them.includes(id)) : [...now, ...them]);
    toast(multi.length ? `👥 ${multi.length} things picked` : 'Picked 1 thing');
    return;
  }
  // a block that is already picked: clicking it picks the face you clicked (for textures)
  if (obj && obj.type === 'block' && selected && !multi.length && selected.objId === obj.id && !$('secTex').hidden && hit.face) {
    pickFace(hit.face.materialIndex, e.ctrlKey || e.metaKey); $('secTex').open = true;
    toast('🖼️ ' + FACE_NAMES[hit.face.materialIndex] + ' face picked — now click a texture'); return;
  }
  // a thing in a group: the first click picks the whole group, the next click goes inside it
  if (obj && obj.data.group && !e.altKey) {
    const them = groupMembers(obj).map((o) => o.id);
    const wholeGroupPicked = multi.length === them.length && them.every((id) => multi.includes(id));
    const insideAlready = selected && !multi.length && them.includes(selected.objId);
    if (!wholeGroupPicked && !insideAlready && them.length > 1) { selectMany(them); return; }
  }
  // a build: remember which single block was clicked (for ⛏️ Break / ➕ Place / ✋ Take out)
  if (obj && obj.type === 'build' && hit.instanceId != null) {
    pickBlock(obj, hit);
    if (selected && !multi.length && selected.objId === obj.id) { updateSelUI(); return; }
  } else clearBlockPick();
  if (nodeId === '@near') { const j = nearestJoint(obj, hit.point); nodeId = (!j || j === 'body') ? obj.joints.root : obj.joints[j]; }
  if (nodeId === '@skin') { const j = boneAtFace(hit.object, hit.face); nodeId = (!j || j === 'body') ? obj.joints.root : obj.joints[j]; }
  if (obj && selected && !multi.length && selected.nodeId === nodeId && nodeId === obj.joints.root && obj.joints.body) nodeId = obj.joints.body;
  pickedPiece = null;
  if (obj && obj._pieces && obj._pieces.length) for (let n = hit.object; n; n = n.parent) { const pc = obj._pieces.find((q) => q.node === n); if (pc) { pickedPiece = { objId: obj.id, path: pc.path }; break; } }
  selectNode(nodeId);
});

// moving several things together
let groupStart = null;
let snapStartY = null, snapReach = 0.5, lastPtr = null;
canvas.addEventListener('pointermove', (e) => { lastPtr = { clientX: e.clientX, clientY: e.clientY }; });
gizmo.addEventListener('mouseDown', () => {
  startMoveJob();
  { const o = selObj(); snapStartY = o ? o.root.position.y : null; // it can be dragged up onto things lower than about 60% of its height (a table, a step), not onto a roof above it
    if (o) { const h = new THREE.Box3().setFromObject(o.root).getSize(new THREE.Vector3()).y; snapReach = Math.max(stepUp(o), 0.6 * h); } }
  if (!multi.length) return;
  groupPivot.updateMatrixWorld(true);
  groupStart = { inv: groupPivot.matrixWorld.clone().invert(), mats: selObjs().map((o) => [o, o.root.matrix.clone()]) };
});
gizmo.addEventListener('objectChange', () => {
  if (gizmo.mode === 'scale') updateSizeUI();
  if (runMoveJob()) return;
  if (snapOn && gizmo.mode === 'translate' && !multi.length && selected && gizmo.axis && !/Y/.test(gizmo.axis)) {
    const o = selObj();
    if (o && o.type !== 'light' && selected.nodeId === o.joints.root && o.root.parent === scene && !o.data.natural) {
      const p = o.root.position;
      // like Blender's snap to face: the surface the mouse points at (a high platform, a table top)…
      let y = null;
      if (lastPtr) {
        rayFrom(lastPtr);
        const size = Math.max(0.6, snapReach / 0.6 * 0.5);
        for (const h of raycaster.intersectObjects(surfaceMeshes(o), false)) {
          const up = h.object === ground || (h.face && h.face.normal.clone().transformDirection(h.object.matrixWorld).y > 0.35);
          if (up && Math.hypot(h.point.x - p.x, h.point.z - p.z) < size) { y = h.object === ground ? Math.max(0, h.point.y) : h.point.y; }
          break;
        }
      }
      // …or else the surface straight under it that it can step onto
      p.y = y ?? surfaceAt(p.x, p.z, (snapStartY ?? p.y) + snapReach, o);
    }
  }
  if (!multi.length || !groupStart) return;
  groupPivot.updateMatrixWorld(true);
  const delta = groupPivot.matrixWorld.clone().multiply(groupStart.inv);
  for (const [o, m] of groupStart.mats) delta.clone().multiply(m).decompose(o.root.position, o.root.quaternion, o.root.scale);
});
let gizmoBefore = null;
const gizmoPoses = () => JSON.stringify(nodesOfSelection().map((id) => { const o = nodes.get(id); return o ? pack(o) : null; }));
gizmo.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !e.value;
  if (e.value) { gizmoBefore = { snap: snapshot(), poses: gizmoPoses() }; }
  else {
    groupStart = null;
    const was = gizmoBefore; gizmoBefore = null;
    if (was && was.poses === gizmoPoses()) return; // just a click, nothing moved: no keyframe (like Blender)
    if (was) { undoStack.push(was.snap); redoStack.length = 0; if (undoStack.length > 80) { undoStack.shift(); frameMark.at = Math.max(0, frameMark.at - 1); } updateUndoButtons(); }
    if (state.autoKey) { saveKey(); firstKeyHint(); } else changed();
    if (multi.length) placePivot();
    if (moveJob) placeHandle(); // the arrows go to where the joint is now
  }
});
let orbitBefore = null;
orbit.addEventListener('start', () => { orbitBefore = state.view === 'shot' ? { snap: snapshot(), pose: JSON.stringify(pack(shotCam)) } : null; });
orbit.addEventListener('end', () => {
  const was = orbitBefore; orbitBefore = null;
  if (state.view !== 'shot' || !was || gizmo.dragging || was.pose === JSON.stringify(pack(shotCam))) return; // a click: the camera did not move
  undoStack.push(was.snap); redoStack.length = 0; if (undoStack.length > 80) { undoStack.shift(); frameMark.at = Math.max(0, frameMark.at - 1); } updateUndoButtons();
  if (state.autoKey) saveKey(state.frame, ['camera']); else changed();
});

// ===========================================================================
// Path drawing
// ===========================================================================
let drawingPath = null; // object id while drawing
function startPathDrawing() {
  const o = selObj(); if (!o || multi.length) return;
  if (state.view !== 'free') setView('free');
  drawingPath = o.id; pushUndo();
  if (!o.data.path || o.data.path.length < 1) o.data.path = [o.root.position.toArray()];
  $('pathBar').hidden = false; gizmo.detach(); drawPath(); updateHint(); updatePip();
}
function stopPathDrawing() {
  drawingPath = null; $('pathBar').hidden = true; updatePip();
  if (selected) gizmo.attach(multi.length ? groupPivot : nodes.get(selected.nodeId));
  drawPath(); updateSelUI(); changed();
}
function addPathPoint() {
  const o = objectById(drawingPath); if (!o) return;
  const hit = raycaster.intersectObjects(snapOn ? surfaceMeshes(o) : [ground, ...objects.filter((b) => b.type === 'block' || b.type === 'build').flatMap((b) => b.root.children.filter((m) => m.isMesh))], false)[0];
  if (!hit) return;
  o.data.path.push([+hit.point.x.toFixed(3), +Math.max(0, hit.point.y).toFixed(3), +hit.point.z.toFixed(3)]);
  drawPath(); updatePathInfo();
}
function drawPath() {
  for (const c of [...pathGroup.children]) { pathGroup.remove(c); c.geometry && c.geometry.dispose(); }
  const o = drawingPath ? objectById(drawingPath) : selObj();
  if (!o || multi.length || !o.data.path || !o.data.path.length) return;
  const pts = o.data.path.map((p) => new THREE.Vector3(p[0], p[1] + 0.05, p[2]));
  if (pts.length >= 2) {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(makeCurve(o.data.path).getPoints(pts.length * 16).map((p) => p.setY(p.y + 0.05))),
      new THREE.LineDashedMaterial({ color: 0xffd23f, dashSize: 0.25, gapSize: 0.12 }));
    line.computeLineDistances(); pathGroup.add(line);
  }
  pts.forEach((p, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 16), new THREE.MeshBasicMaterial({ color: i === 0 ? 0x2a9d4b : i === pts.length - 1 ? 0xd64545 : 0xffd23f }));
    m.position.copy(p); pathGroup.add(m);
  });
}
function updatePathInfo() {
  const o = selObj(), n = o && o.data.path ? o.data.path.length : 0;
  $('pathInfo').textContent = n >= 2 ? `✅ Path with ${n} points (${makeCurve(o.data.path).getLength().toFixed(1)} blocks long). 🟢 start · 🔴 end` : 'No path yet.';
}

// ===========================================================================
// Views
// ===========================================================================
const freeTarget = orbit.target.clone();
function setView(v) {
  if (state.playing) stop();
  if (v !== 'free') setFly(false);
  state.view = v;
  $('viewFree').classList.toggle('on', v === 'free');
  $('viewShot').classList.toggle('on', v === 'shot');
  if (v === 'shot') {
    freeTarget.copy(orbit.target);
    orbit.object = shotCam; gizmo.camera = shotCam;
    const dir = shotCam.getWorldDirection(new THREE.Vector3());
    orbit.target.copy(shotCam.position).addScaledVector(dir, Math.max(2, shotCam.position.distanceTo(freeTarget)));
    if (selected && selected.nodeId === 'camera') gizmo.detach();
  } else {
    orbit.object = editCam; gizmo.camera = editCam;
    orbit.target.copy(freeTarget);
    if (selected && !drawingPath) gizmo.attach(multi.length ? groupPivot : nodes.get(selected.nodeId));
  }
  orbit.update(); updatePip(); updateHint();
}
function putCameraHere() {
  pushUndo();
  shotCam.position.copy(editCam.position); shotCam.quaternion.copy(editCam.quaternion);
  if (state.autoKey) saveKey(state.frame, ['camera']); else changed();
  toast('📍 Camera placed! The small window shows what it films.');
}
// ✂️ a camera cut: the video jumps to a new view on this frame (no gliding from the old view)
function cutCameraHere() {
  if (state.frame === 0) { toast('✂️ A cut needs a later frame: move the red line to where the new shot starts, then press Cut.'); return; }
  pushUndo(); if (tracksDirty) rebuildTracks();
  const f = state.frame, list = tracks.get('camera') || [];
  const before = list.filter((e) => e[0] < f);
  // the old shot must stay as it was up to the cut: keep a pose for it at the start if there is none
  // the cut is made where the red line is, with the camera where it is on that frame (not where you are looking from)
  if (f === 0) { toast('✂️ A cut needs a later frame: move the red line to where the new shot starts, then press Cut.'); return; }
  evaluate(f);
  if (!before.length) { const at0 = (evaluate(0), pack(shotCam)); putKey(0, 'camera', at0); evaluate(f); }
  const k = pack(shotCam); k[10] = 3; putKey(f, 'camera', k);
  tracksDirty = true; drawKeyDots(); changed(); evaluate(f);
  toast('✂️ Cut on frame ' + f + ' (at the red line). Now set the new shot: aim in 🎥 Camera view, or look around and press 📍 Put camera here. Only the shot after the cut changes.', 6500);
}
function updatePip() { $('pip').hidden = !($('pipToggle').checked && state.view === 'free' && !drawingPath); }
// posing one part of a character with its boxes showing: the move/turn/size arrows stay hidden (the boxes do the work)
function posingPart() {
  if (!selected || multi.length || drawingPath || !ctlGroup.visible) return false;
  const obj = selObj(); return !!(obj && obj.joints && ctl.byObj.has(obj.id) && selected.nodeId !== obj.joints.root);
}
function updateHint() {
  let t;
  if (drawingPath) t = 'Click on the ground (or on blocks) to add path points';
  else if (state.view === 'shot') t = '🎥 This is what the video shows. Drag to aim, scroll to zoom.';
  else if (multi.length) t = `👥 ${multi.length} things picked — drag to move them together (Shift+click to add/remove)`;
  else if (!selected) t = 'Click a body part to pick it · Shift+click to pick more';
  else {
    const obj = selObj();
    const name = selected.objId === 'camera' ? 'camera' : (obj && obj.parts.find((p) => p.nodeId === selected.nodeId) || {}).label || 'it';
    const how = gizmo.mode === 'rotate' ? 'drag the colored rings to turn' : gizmo.mode === 'scale' ? 'drag the middle box to resize (or a coloured box to stretch), or use ➖ ➕' : 'drag the arrows to move';
    if (pickedPart()) t = `Picked: ${name.replace('🦴 ', '')} — ` + (gizmo.mode === 'translate' ? 'drag the arrows to move it' : 'drag the rings to turn it') + ' · 🔄 Turn (R) · ✋ Move (G)';
    else if (currentPiece() && gizmo.mode === 'translate') t = `Picked: ${obj.name} · 🧩 ${currentPiece().name} lit up in yellow — ✂️ take it out of the group (right panel) to move it alone`;
    else t = `Picked: ${name.replace('🦴 ', '')} — ${how}`;
  }
  $('hint').textContent = t;
}

// ===========================================================================
// Drawing
// ===========================================================================
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const pr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) renderer.setSize(w, h, false);
  editCam.aspect = w / Math.max(1, h); editCam.updateProjectionMatrix();
}
let editorOn = true;
// things only for making the animation (bones, lights' bulbs, the camera…) are hidden in the video
function editorStuff(on) {
  editorOn = on; editorOnly.visible = on; camGizmo.visible = on; blockMark.visible = on; gizmoHelper.visible = on; for (const b of bulbs) b.visible = on;
  for (const o of objects) if (o.type === 'armature') o.root.visible = on;
  refreshBones();
}
function renderShot(x, y, w, h) {
  const H = canvas.clientHeight;
  renderer.setScissorTest(true);
  renderer.setViewport(x, H - y - h, w, h); renderer.setScissor(x, H - y - h, w, h);
  shotCam.aspect = VIDEO_ASPECT; shotCam.updateProjectionMatrix();
  renderer.render(scene, shotCam);
  renderer.setScissorTest(false);
}
const _look = new THREE.Vector3();
function draw() {
  resize(); glideZoom();
  updateControls();
  // shadows are worked out around what is being looked at
  if (state.view === 'shot') world.follow(_look.set(0, 0, -12).applyQuaternion(shotCam.quaternion).add(shotCam.position)); else world.follow(orbit.target);
  fitCamRange(editCam, editCam.position.distanceTo(state.view === 'shot' ? freeTarget : orbit.target)); checkLost();
  for (const b of selBoxes.children) b.update();
  if (rw.obj && !$('rigPanel').hidden) rwTag();
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (state.view === 'shot') {
    editorStuff(false); gizmoHelper.visible = !!gizmo.object;
    renderer.setViewport(0, 0, w, h); renderer.setClearColor(0x111111); renderer.clear();
    const v = viewRect(); renderShot(v.x, v.y, v.w, v.h);
  } else {
    editorStuff(true);
    { const pp = !!pickedPart(); if (!gizmo.object) gizmoHelper.visible = false; gizmo.enabled = !state.playing;
      const sz = pp ? 0.6 : 0.85; if (gizmo.size !== sz) gizmo.setSize(sz); } // smaller handles on a body part
    renderer.setViewport(0, 0, w, h);
    renderer.render(scene, editCam);
    if (!$('pip').hidden) {
      const pr = $('pip').getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      editorStuff(false);
      renderShot(pr.left - cr.left + 3, pr.top - cr.top + 3, pr.width - 6, pr.height - 6);
      editorStuff(true);
    }
  }
  if (abAnim) abAnim();
  drawOverlay(); drawAxisBall();
}
// ===========================================================================
// The X/Y/Z ball in the top-right corner (like Blender's navigation gizmo):
// click an axis to look straight along it, drag the ball to turn the view.
// ===========================================================================
const axisBall = $('axisBall'), abx = axisBall.getContext('2d');
const AXES = [['X', [1, 0, 0], '#ff3352'], ['Y', [0, 1, 0], '#8bdc00'], ['Z', [0, 0, 1], '#2890ff']];
let abSpots = [], abDrag = null, abAnim = null;
function drawAxisBall() {
  const hide = rendering;
  if (axisBall.hidden !== hide) axisBall.hidden = hide;
  if (hide) return;
  const pr = Math.min(window.devicePixelRatio || 1, 2), S = 100;
  if (axisBall.width !== S * pr) { axisBall.width = axisBall.height = S * pr; }
  abx.setTransform(pr, 0, 0, pr, 0, 0); abx.clearRect(0, 0, S, S);
  const inv = activeCam().quaternion.clone().invert(), c = S / 2, R = 34;
  const spots = [];
  for (const [name, v, col] of AXES) for (const sgn of [1, -1]) {
    const p = new THREE.Vector3(...v).multiplyScalar(sgn).applyQuaternion(inv);
    spots.push({ name, sgn, col, x: c + p.x * R, y: c - p.y * R, z: p.z, dir: new THREE.Vector3(...v).multiplyScalar(sgn) });
  }
  spots.sort((a, b) => a.z - b.z); // far ones first
  for (const s of spots) {
    if (s.sgn > 0) { abx.strokeStyle = s.col; abx.lineWidth = 2.5; abx.beginPath(); abx.moveTo(c, c); abx.lineTo(s.x, s.y); abx.stroke(); }
    abx.beginPath(); abx.arc(s.x, s.y, s.sgn > 0 ? 9 : 7, 0, Math.PI * 2);
    if (s.sgn > 0) { abx.fillStyle = s.col; abx.fill(); abx.fillStyle = '#111'; abx.font = 'bold 11px system-ui, sans-serif'; abx.textAlign = 'center'; abx.textBaseline = 'middle'; abx.fillText(s.name, s.x, s.y + 0.5); }
    else { abx.fillStyle = s.col + '55'; abx.fill(); abx.strokeStyle = s.col; abx.lineWidth = 1.2; abx.stroke(); }
  }
  abSpots = spots;
}
function abDone() { if (state.view === 'shot') { if (state.autoKey) saveKey(state.frame, ['camera']); else changed(); } }
function abLookAlong(dir) { // put the camera on that side of what it looks at, keeping the distance
  const cam = activeCam();
  if (fly.on) { // walking and flying: just look the other way along that line, from where you stand
    const to = cam.position.clone().sub(dir); if (Math.abs(dir.y) > 0.999) cam.up.set(0, 0, -Math.sign(dir.y)); cam.lookAt(to); cam.up.set(0, 1, 0); return;
  }
  const t = orbit.target.clone(), dist = cam.position.distanceTo(t);
  const to = dir.clone(); if (Math.abs(to.y) > 0.999) to.z += 0.0005; to.normalize();
  const from = cam.position.clone().sub(t).normalize(), t0 = performance.now();
  abAnim = () => {
    const k = Math.min(1, (performance.now() - t0) / 260), e = k * k * (3 - 2 * k);
    const q = new THREE.Quaternion().setFromUnitVectors(from, to), d = from.clone().applyQuaternion(new THREE.Quaternion().slerp(q, e));
    cam.position.copy(t).addScaledVector(d, dist); cam.lookAt(t); orbit.update();
    if (k >= 1) { abAnim = null; abDone(); }
  };
}
axisBall.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); abDrag = { x: e.clientX, y: e.clientY, moved: false }; axisBall.setPointerCapture(e.pointerId); });
axisBall.addEventListener('pointermove', (e) => {
  if (!abDrag) return;
  const dx = e.clientX - abDrag.x, dy = e.clientY - abDrag.y;
  if (!abDrag.moved && Math.hypot(dx, dy) < 3) return;
  if (!abDrag.moved && state.view === 'shot') pushUndo(); // turning the video camera can be undone on its own
  abDrag.moved = true; abDrag.x = e.clientX; abDrag.y = e.clientY; abAnim = null;
  const cam = activeCam();
  if (fly.on) { // walking and flying: turn the head
    const eu = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    eu.y -= dx * 0.012; eu.x = Math.max(-1.55, Math.min(1.55, eu.x - dy * 0.012)); cam.quaternion.setFromEuler(eu); return; // the ball follows the finger
  }
  // turn around what the view looks at: left/right around the up line, up/down over the top
  const t = orbit.target, off = cam.position.clone().sub(t);
  off.applyAxisAngle(new THREE.Vector3(0, 1, 0), -dx * 0.012);
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), off).normalize();
  const tilted = off.clone().applyAxisAngle(right, -dy * 0.012); // drag down = the ball turns down with the finger
  if (Math.abs(tilted.clone().normalize().y) < 0.998) off.copy(tilted);
  cam.position.copy(t).add(off); cam.lookAt(t); orbit.update();
});
axisBall.addEventListener('pointerup', (e) => {
  const d = abDrag; abDrag = null; if (!d) return; if (d.moved) { abDone(); return; }
  const r = axisBall.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let best = null, bd = 14;
  for (const s of abSpots) { const dd = Math.hypot(s.x - x, s.y - y); if (dd < bd || (best && dd <= bd + 0.01 && s.z > best.z)) { bd = dd; best = s; } }
  if (best) { if (state.view === 'shot') pushUndo(); abLookAlong(best.dir); }
});

// words on the video, shown over the camera view (or the small preview)
const overlay = $('overlay'), octx = overlay.getContext('2d');
function drawOverlay() {
  const w = canvas.clientWidth, h = canvas.clientHeight, pr = Math.min(window.devicePixelRatio || 1, 2);
  if (overlay.width !== Math.round(w * pr) || overlay.height !== Math.round(h * pr)) { overlay.width = Math.round(w * pr); overlay.height = Math.round(h * pr); }
  octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, overlay.width, overlay.height);
  octx.setTransform(pr, 0, 0, pr, 0, 0);
  const t = state.frame / state.fps;
  if (state.view === 'shot') {
    const v = viewRect();
    // dashed box: the part that a Shorts / TikTok video shows
    const sw = v.h * 9 / 16;
    octx.save(); octx.setLineDash([6, 6]); octx.strokeStyle = 'rgba(255,255,255,0.45)'; octx.lineWidth = 1.5;
    octx.strokeRect(v.x + (v.w - sw) / 2, v.y + 1, sw, v.h - 2);
    octx.fillStyle = 'rgba(255,255,255,0.6)'; octx.font = '11px sans-serif'; octx.fillText('📱 Shorts / TikTok area', v.x + (v.w - sw) / 2 + 5, v.y + v.h - 8);
    octx.restore();
    if (texts.length) drawTexts(octx, texts, t, v.x, v.y, v.w, v.h);
    return;
  }
  if (!texts.length) return;
  if (!$('pip').hidden) {
    const r = $('pip').getBoundingClientRect(), cr = canvas.getBoundingClientRect();
    octx.save(); octx.beginPath(); octx.rect(r.left - cr.left + 3, r.top - cr.top + 3, r.width - 6, r.height - 6); octx.clip();
    drawTexts(octx, texts, t, r.left - cr.left + 3, r.top - cr.top + 3, r.width - 6, r.height - 6); octx.restore();
  }
}

// Breathing: while playing and in videos, characters breathe softly (chest, shoulders, head),
// on top of their poses. It is never saved into poses. data.breathe = false turns it off for one character.
const _bq = new THREE.Quaternion(), _bv = new THREE.Vector3();
function addBreath(frame) {
  const undo = [];
  const turn = (id, axis, a) => { const n = id && nodes.get(id); if (!n || !a) return; undo.push([n, n.quaternion.clone(), n.position.clone()]); n.quaternion.multiply(_bq.setFromAxisAngle(_bv.set(...axis), a)); };
  for (const o of objects) {
    if (!isCharacter(o) || o.data.breathe === false || !o.joints) continue;
    let h = 0; for (const c of o.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const period = 3.2 + (h % 100) / 100, phase = (h % 997) / 997 * Math.PI * 2;  // everyone breathes at their own pace
    const b = Math.sin(frame / state.fps * Math.PI * 2 / period + phase), up = (b + 1) / 2;
    const J = o.joints;
    if (o.type === 'mob' || familyOf(o) !== 'humanoid') { turn(J.body, [1, 0, 0], 0.012 * b); turn(J.head, [1, 0, 0], -0.015 * b); continue; }
    turn(J.body, [1, 0, 0], -0.012 * b);     // the chest rises
    turn(J.head, [1, 0, 0], 0.014 * b);      // the head stays steady
    turn(J.armL, [0, 0, 1], 0.03 * up);      // shoulders lift a little
    turn(J.armR, [0, 0, 1], -0.03 * up);
  }
  return () => { for (const [n, q, p] of undo.reverse()) { n.quaternion.copy(q); n.position.copy(p); } };
}

// ===========================================================================
// Clipping checker: finds frames where a character's body goes into a solid block or into another character.
// blocky.checkClips(from, to, step) → [{ from, to, who, part, into }]
// Water, lava, plants, carpets and floors don't count. A hit must be deeper than a few centimetres.
// ===========================================================================
const _m4 = new THREE.Matrix4(), _p3 = new THREE.Vector3(), _bx = new THREE.Box3();
const solidCache = new Map();
function solidBoxes() {
  // every solid block as a box in the world, in a grid of 1-block cells so lookups are fast
  const grid = new Map(), add = (b, label) => {
    for (let x = Math.floor(b.min.x); x <= Math.floor(b.max.x); x++) for (let y = Math.floor(b.min.y); y <= Math.floor(b.max.y); y++) for (let z = Math.floor(b.min.z); z <= Math.floor(b.max.z); z++) {
      const k = x + ',' + y + ',' + z; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([b, label]);
    }
  };
  for (const o of objects) {
    if (o.type !== 'build' && o.type !== 'block') continue;
    o.root.updateMatrixWorld(true);
    const key = o.root.matrixWorld.elements.join(',');
    let list = solidCache.get(o.id);
    if (!list || list.key !== key) {
      list = []; list.key = key;
      for (const m of o.root.children) {
        if (!m.isMesh || m.userData.plant) continue;
        if (m.userData.liquid) continue;
        const count = m.isInstancedMesh ? m.count : 1;
        for (let i = 0; i < count; i++) {
          if (m.isInstancedMesh) { m.getMatrixAt(i, _m4); _m4.premultiply(m.matrixWorld); } else _m4.copy(m.matrixWorld);
          const b = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5)).applyMatrix4(_m4);
          if (b.max.y - b.min.y < 0.1 || b.max.y < 0.05) continue; // carpets, floors, paths
          list.push(b);
        }
      }
      solidCache.set(o.id, list);
    }
    for (const b of list) add(b, o.name);
  }
  return grid;
}
// sample points inside each body box (a little smaller than the box, so touching is fine)
function bodyPoints(o) {
  const out = [];
  for (const [jn, id] of Object.entries(o.joints || {})) {
    if (jn === 'root') continue;
    const joint = nodes.get(id); if (!joint) continue;
    for (const m of joint.children) {
      if (!m.isMesh || m === o.facePic || m === o.shirtPic || m === joint.userData.outer || m.geometry.type === 'PlaneGeometry') continue; // the thin outer skin layer doesn't count
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox; m.updateMatrixWorld(true);
      const pts = [];
      for (const fx of [-0.8, 0, 0.8]) for (const fy of [-0.85, 0, 0.85]) for (const fz of [-0.8, 0, 0.8]) {
        _p3.set((bb.min.x + bb.max.x) / 2 + fx * (bb.max.x - bb.min.x) / 2, (bb.min.y + bb.max.y) / 2 + fy * (bb.max.y - bb.min.y) / 2, (bb.min.z + bb.max.z) / 2 + fz * (bb.max.z - bb.min.z) / 2);
        pts.push(_p3.clone().applyMatrix4(m.matrixWorld));
      }
      out.push({ part: jn, mesh: m, pts, box: new THREE.Box3().setFromPoints(pts) });
    }
  }
  return out;
}
function insideMesh(p, m, shrink = 0.85) {
  const l = p.clone().applyMatrix4(_m4.copy(m.matrixWorld).invert()), bb = m.geometry.boundingBox;
  const c = bb.getCenter(new THREE.Vector3()), h = bb.getSize(new THREE.Vector3()).multiplyScalar(shrink / 2);
  return Math.abs(l.x - c.x) < h.x && Math.abs(l.y - c.y) < h.y && Math.abs(l.z - c.z) < h.z;
}
function checkClips(from = 0, to = totalFrames() - 1, step = 2) {
  const hits = [], saved = state.frame, chars = objects.filter((o) => isCharacter(o) && o.joints);
  for (let f = from; f <= to; f += step) {
    evaluate(f); scene.updateMatrixWorld(true);
    const grid = solidBoxes(), bodies = chars.map((o) => [o, bodyPoints(o)]);
    for (const [o, parts] of bodies) for (const pt of parts) {
      let into = null;
      for (const p of pt.pts) {
        const k = Math.floor(p.x) + ',' + Math.floor(p.y) + ',' + Math.floor(p.z);
        for (const [b, label] of grid.get(k) || []) if (Math.min(p.x - b.min.x, b.max.x - p.x, p.y - b.min.y, b.max.y - p.y, p.z - b.min.z, b.max.z - p.z) > 0.03) { into = label; break; }
        if (into) break;
      }
      if (!into) for (const [o2, parts2] of bodies) {
        if (o2 === o || into) continue;
        for (const q of parts2) if (q.box.intersectsBox(pt.box) && pt.pts.some((p) => insideMesh(p, q.mesh))) { into = o2.name + ' (' + q.part + ')'; break; }
      }
      if (into) hits.push({ frame: f, who: o.name, part: pt.part, into });
    }
  }
  evaluate(saved);
  // join hits on following frames into ranges
  const ranges = [];
  for (const h of hits) {
    const r = ranges.find((r) => r.who === h.who && r.part === h.part && r.into === h.into && h.frame - r.to <= step);
    if (r) r.to = h.frame; else ranges.push({ from: h.frame, to: h.frame, who: h.who, part: h.part, into: h.into });
  }
  return ranges;
}

let lastTime = performance.now(), playAcc = 0;
let worldBusy = false; // while a world is being built the screen is not redrawn (much faster)
function loop(now) {
  requestAnimationFrame(loop);
  const dt = (now - lastTime) / 1000; lastTime = now;
  if (state.playing && !rendering) {
    playAcc += dt; const step = 1 / state.fps;
    if (playAcc >= step) {
      const n = Math.floor(playAcc / step); playAcc -= n * step;
      let f = state.frame + n;
      if (f >= totalFrames()) { f = 0; sound.play(0); }
      setFrame(f);
    }
    // the screen shows the moment between two frames too, so playing looks smooth on any screen
    if (state.playing) evaluate(Math.min(totalFrames() - 1, state.frame + Math.min(0.999, playAcc * state.fps)));
  }
  flyStep(dt);
  if (document.body.classList.contains('sculpting')) return;
  if (!rendering && !worldBusy) { const undo = state.playing ? addBreath(state.frame) : null; draw(); if (undo) undo(); }
}

// ===========================================================================
// Timeline
// ===========================================================================
const pct = (f) => (totalFrames() <= 1 ? 0 : f / (totalFrames() - 1)) * 100;
function updateTimelineUI() {
  $('playhead').style.left = pct(state.frame) + '%';
  for (const h of document.querySelectorAll('.lanehead')) h.style.left = pct(state.frame) + '%';
  $('frameLabel').innerHTML = `<span class="lbl">Frame </span>${state.frame} · ${(state.frame / state.fps).toFixed(1)}s<span class="tot"> / ${state.seconds}s</span>`;
  if (state.playing) followPlayhead();
}
function drawTicks() {
  const el = $('ticks'); el.innerHTML = '';
  const total = Math.max(1, totalFrames() - 1), fps = state.fps;
  const width = Math.max(100, $('trackIn').getBoundingClientRect().width);
  const ppf = width / total; // pixels per frame
  // the smallest step (in frames) that leaves room for a label
  const steps = [1, 2, 5, 10, 15, fps, fps * 2, fps * 5, fps * 10, fps * 30, fps * 60, fps * 300, fps * 600];
  const step = steps.find((s) => s * ppf >= 56) || steps[steps.length - 1];
  const minor = [1, 2, 5, 10, 15, fps].find((s) => s * ppf >= 9 && step % s === 0 && s < step);
  const label = (f) => (f % fps === 0 ? (f / fps) + 's' : step < fps && ppf > 6 ? String(f) : (f / fps).toFixed(1) + 's');
  for (let f = 0; f <= total; f += step) {
    const t = document.createElement('div'); t.className = 'tick' + (f % fps ? ' frame' : '');
    t.style.left = pct(f) + '%'; t.textContent = label(f); el.appendChild(t);
  }
  if (minor) for (let f = 0; f <= total; f += minor) {
    if ((f % step) * ppf < 26) continue; // leave room for the label
    const t = document.createElement('div'); t.className = 'tick minor'; t.style.left = pct(f) + '%'; el.appendChild(t);
  }
  drawLanes();
}
function drawLanes() {
  const total = Math.max(1, totalFrames() - 1);
  const place = (el, startSec, secs) => {
    const a = startSec * state.fps, z = Math.min(total, (startSec + secs) * state.fps);
    el.style.left = (a / total * 100) + '%'; el.style.width = Math.max(0.6, (z - a) / total * 100) + '%';
  };
  // things that overlap go on separate rows
  const stack = (items, len, lane, rowH = 20) => {
    const ends = []; const rows = new Map();
    for (const it of [...items].sort((a, b) => a.start - b.start)) {
      let r = ends.findIndex((e) => e <= it.start + 0.001); if (r < 0) { r = ends.length; ends.push(0); }
      ends[r] = it.start + len(it); rows.set(it.id, r);
    }
    lane.style.height = (Math.max(1, ends.length) * rowH + 4) + 'px';
    return rows;
  };
  const crow = stack(sound.clips, clipLen, $('audioLane'), 28);
  const al = $('audioLaneIn'); al.innerHTML = '<div class="lanehead"></div>';
  for (const c of sound.clips) {
    const d = document.createElement('div');
    d.className = 'clip wave ' + c.kind + (c.id === selClip ? ' on' : '');
    // its sound wave, like in CapCut (taller = louder)
    const cv = document.createElement('canvas'); cv.width = 160; cv.height = 24; cv.className = 'clipwave';
    const g = cv.getContext('2d'), pk = c._peaks && c._peaksKey === (c.trim || 0) + ':' + clipLen(c) ? c._peaks : (c._peaks = peaks(c, 160)); c._peaksKey = (c.trim || 0) + ':' + clipLen(c);
    g.fillStyle = 'rgba(0,0,0,0.35)'; const v = Math.min(1.6, c.volume);
    for (let i = 0; i < 160; i++) { const h = Math.max(1, pk[i] * 22 * v); g.fillRect(i, 12 - h / 2, 1, h); }
    d.appendChild(cv);
    const lab = document.createElement('span'); lab.className = 'cliplab';
    lab.textContent = (c.kind === 'music' ? '🎵 ' : c.kind === 'voice' ? '🗣️ ' : '💥 ') + c.name + (Math.abs(c.volume - 1) > 0.01 ? ' · 🔊' + Math.round(c.volume * 100) + '%' : '');
    d.appendChild(lab);
    d.insertAdjacentHTML('beforeend', '<i class="trim l"></i><i class="trim r"></i>');
    d.title = c.name + ' — drag to move · drag the ends to make it shorter or longer · click to change the volume, fades, split…';
    d.dataset.clip = c.id; place(d, c.start, clipLen(c)); d.style.top = (2 + crow.get(c.id) * 28) + 'px'; al.appendChild(d);
  }
  $('audioEmpty').hidden = sound.clips.length > 0; $('timeline').classList.toggle('has-audio', sound.clips.length > 0);
  const trow = stack(texts, (t) => t.secs, $('textLane'));
  const tl = $('textLaneIn'); tl.innerHTML = '<div class="lanehead"></div>';
  for (const t of texts) {
    const d = document.createElement('div');
    d.className = 'clip text' + (t.id === selText ? ' on' : '');
    d.textContent = (TEXT_STYLES.find((x) => x.id === t.style) || {}).emoji + ' ' + (t.text || 'Subscribe');
    d.insertAdjacentHTML('beforeend', '<i class="trim l"></i><i class="trim r"></i>');
    d.title = 'Words: drag to move · drag the ends to show them shorter or longer · click to edit';
    d.dataset.text = t.id; place(d, t.start, t.secs); d.style.top = (2 + trow.get(t.id) * 20) + 'px'; tl.appendChild(d);
  }
  $('textEmpty').hidden = texts.length > 0; $('timeline').classList.toggle('has-text', texts.length > 0);
  // beat marks on the timeline
  const bm = $('beatMarks'); bm.innerHTML = '';
  const beats = sound.beats();
  $('beatSyncRow').hidden = !beats.length;
  if (beats.length && beats.length < 1500) beats.forEach((b, i) => {
    const f = b * state.fps; if (f > total) return;
    const d = document.createElement('div'); d.className = 'beat' + (i % 4 === 0 ? ' bar' : ''); d.style.left = (f / total * 100) + '%'; bm.appendChild(d);
  });
  updateTimelineUI();
}
function nearestBeatFrame(frame) {
  const beats = sound.beats(); if (!beats.length) return null;
  let best = null; for (const b of beats) { const f = Math.round(b * state.fps); if (best === null || Math.abs(f - frame) < Math.abs(best - frame)) best = f; }
  return best !== null && Math.abs(best - frame) <= state.fps ? Math.max(0, best) : frame;
}
function nextBeat() {
  const beats = sound.beats(); if (!beats.length) { toast('🥁 Add music first. Its beats show as blue marks.'); return; }
  const f = beats.map((b) => Math.round(b * state.fps)).find((b) => b > state.frame);
  if (f !== undefined && f < totalFrames()) { stop(); setFrame(f); }
}
const selKeys = new Set();   // picked keyframes (frame numbers)
let keyDrag = null;          // while dragging picked keyframes
// which saved poses a keyframe action changes: the picked things, or everything if nothing is picked
const keyIds = () => (selected || multi.length ? nodesOfSelection() : [...nodes.keys()]);
const keyObjs = () => (selected || multi.length ? selObjs() : objects).filter((o) => o.data.faceKeys);
// the things whose skin changes over time (🎨 skin keyframes), for what is picked (or everything)
const skinObjs = () => (selected || multi.length ? selObjs() : objects).filter((o) => o.data.skinKeys && o.data.skinKeys.length);
// camera cuts can always be picked, moved and deleted, whatever is picked in the 3D view
const isCut = (k) => k && k.camera && k.camera[10] === 3;
const idsAt = (k, ids) => Object.keys(k).filter((id) => ids.has(id) || (id === 'camera' && isCut(k)));
function keyFramesShown() {
  const fr = new Set(); const mine = new Set(keyIds());
  for (const [f, k] of keys) if (idsAt(k, mine).length) fr.add(f);
  for (const o of keyObjs()) for (const [f] of o.data.faceKeys) fr.add(f);
  for (const o of skinObjs()) for (const [f] of o.data.skinKeys) fr.add(f);
  return fr;
}
// after skin keyframes moved or were deleted: show the right skin again (none left = the skin from before)
function skinKeysChanged(o) {
  if (o.data.skinKeys && !o.data.skinKeys.length) { const d = { ...o.data }; const base = d.skinBase; delete d.skinKeys; delete d.skinBase; o.data = d; if (base) applySkinUrls(o, base, true); }
  o._skinIdx = undefined;
}
function drawKeyDots() {
  const el = $('keyDots'); el.innerHTML = '';
  const mine = new Set(selected || multi.length ? nodesOfSelection() : []);
  const shift = keyDrag ? keyDrag.delta : 0, moving = keyDrag ? new Set(keyDrag.frames.map((f) => f + shift)) : selKeys;
  for (const [f, k] of keys) {
    if (f >= totalFrames()) continue;
    if (Object.keys(k).every((id) => id === 'sky')) continue; // (shown as a ☀️/🌙 mark below)
    const d = document.createElement('div');
    const my = Object.keys(k).filter((id) => mine.has(id));
    if (mine.size && !my.length) continue; // something is picked: show only its keyframes (like Blender's "only selected")
    d.className = 'keydot' + (!my.length ? '' : my.every((id) => k[id][10] === 1) ? ' move' : ' mine') + (k.camera && k.camera[10] === 3 ? ' cut' : '') + (moving.has(f) ? ' sel' : '');
    d.style.left = pct(f) + '%'; d.title = 'Keyframe on frame ' + f + ' — click to pick, Shift+click to pick more, drag to move';
    el.appendChild(d);
  }
  for (const o of selObjs()) if (o.data.faceKeys) for (const [f] of o.data.faceKeys) {
    const d = document.createElement('div'); d.className = 'facedot' + (moving.has(f) ? ' sel' : ''); d.style.left = pct(f) + '%'; el.appendChild(d);
  }
  // ✂️ camera cuts and 🎨 skin changes: chips that can be picked, dragged and deleted on their own
  for (const m of allMarks()) {
    const d = document.createElement('div');
    const on = selMark && selMark.type === m.type && selMark.f === m.f && selMark.obj === m.obj;
    d.className = 'mark ' + m.type + (on ? ' on' : '');
    if (m.type === 'cut') d.textContent = '\u2702\uFE0E'; else if (m.type === 'sky') d.innerHTML = skyIcon(m.f) === '🌙' ? MOON_SVG : SUN_SVG;
    d.style.left = pct(m.f) + '%'; d.dataset.f = m.f; d.dataset.type = m.type; if (m.obj) d.dataset.obj = m.obj;
    d.title = (m.type === 'cut' ? 'Camera cut on frame ' + m.f : m.type === 'sky' ? skyIcon(m.f) + ' Sky: ' + world.label(keys.get(m.f).sky[0]) + ' on frame ' + m.f : '🎨 ' + (objectById(m.obj) || {}).name + "'s skin changes on frame " + m.f) + ' — drag to move it · click it, then Delete to remove it';
    el.appendChild(d);
  }
  const n = selKeys.size;
  $('keySelBar').hidden = !n && !selMark;
  if (selMark) $('keySelInfo').textContent = selMark.type === 'cut' ? `✂️ Cut on frame ${selMark.f}` : selMark.type === 'sky' ? `${skyIcon(selMark.f)} Sky on frame ${selMark.f}` : `🎨 Skin change on frame ${selMark.f}`;
  else if (n) $('keySelInfo').textContent = `🟡 ${n} keyframe${n > 1 ? 's' : ''} picked`;
  $('keySelCopy').hidden = !!selMark;
  updateTimelineUI();
}
// every camera cut and skin change on the timeline
const SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/></svg>';
const MOON_SVG = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z"/></svg>';
let selMark = null, markDrag = null;
function allMarks() {
  const out = [];
  for (const [f, k] of keys) if (isCut(k) && f < totalFrames()) out.push({ type: 'cut', f });
  for (const [f, k] of keys) if (k.sky && f < totalFrames()) out.push({ type: 'sky', f });
  for (const o of skinObjs()) for (const [f] of o.data.skinKeys || []) if (f < totalFrames()) out.push({ type: 'skin', f, obj: o.id });
  return out;
}
// move one cut or skin change from frame "from" to frame "to"
function moveMark(m, from, to) {
  if (from === to) return;
  if (m.type === 'cut' || m.type === 'sky') {
    const id = m.type === 'cut' ? 'camera' : 'sky';
    const k = keys.get(from); if (!k || !k[id]) return;
    const t = k[id]; delete k[id]; if (!Object.keys(k).length) keys.delete(from);
    putKey(to, id, t); tracksDirty = true;
  } else {
    const o = objectById(m.obj); if (!o || !o.data.skinKeys) return;
    const it = o.data.skinKeys.find(([f]) => f === from); if (!it) return;
    o.data = { ...o.data, skinKeys: o.data.skinKeys.filter(([f]) => f !== from && f !== to).concat([[to, it[1]]]).sort((a, b) => a[0] - b[0]) };
    o._skinIdx = undefined;
  }
}
function deleteMark() {
  const m = selMark; if (!m) return false;
  pushUndo();
  if (m.type === 'cut' || m.type === 'sky') { const id = m.type === 'cut' ? 'camera' : 'sky'; const k = keys.get(m.f); if (k) { delete k[id]; if (!Object.keys(k).length) keys.delete(m.f); } tracksDirty = true; if (m.type === 'sky') shownTime = null; }
  else { const o = objectById(m.obj); if (o && o.data.skinKeys) { o.data = { ...o.data, skinKeys: o.data.skinKeys.filter(([f]) => f !== m.f) }; skinKeysChanged(o); } }
  selMark = null; drawKeyDots(); evaluate(state.frame); changed();
  toast(m.type === 'cut' ? '🗑️ Camera cut removed' : m.type === 'sky' ? '🗑️ Sky mark removed' : '🗑️ Skin change removed');
  return true;
}
function trackFrame(e) {
  const r = $('trackIn').getBoundingClientRect();
  return Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (totalFrames() - 1));
}
// the keyframe under the mouse (within a few pixels), or null
function keyAt(e) {
  const r = $('trackIn').getBoundingClientRect(), total = Math.max(1, totalFrames() - 1);
  let best = null, bd = 8;
  for (const f of keyFramesShown()) { const x = r.left + f / total * r.width, d = Math.abs(e.clientX - x); if (d < bd) { bd = d; best = f; } }
  return best;
}
// move the picked keyframes by delta frames, starting from a saved copy (base)
function shiftKeys(base, frames, delta) {
  keys.clear(); for (const [f, k] of JSON.parse(base.keys)) keys.set(f, k);
  const ids = new Set(keyIds()), set = new Set(frames), moved = [];
  for (const f of frames) { const k = keys.get(f); if (!k) continue; for (const id of idsAt(k, ids)) { moved.push([f + delta, id, k[id]]); delete k[id]; } if (!Object.keys(k).length) keys.delete(f); }
  for (const [f, id, t] of moved) putKey(f, id, t);
  // 🎨 skin changes move too (from the copy saved when the drag started)
  const skinMine = new Set(skinObjs().map((o) => o.id));
  for (const so of base.objs || []) {
    const o = objectById(so.id); if (!o || !so.data.skinKeys) continue;
    const list = so.data.skinKeys;
    if (!skinMine.has(o.id)) { o.data.skinKeys = list; continue; }
    const go = list.filter(([f]) => set.has(f)).map(([f, u]) => [f + delta, u]), goF = new Set(go.map(([f]) => f));
    o.data.skinKeys = list.filter(([f]) => !set.has(f) && !goF.has(f)).concat(go).sort((a, b) => a[0] - b[0]);
    o._skinIdx = undefined;
  }
  for (const [id, fk] of base.faces) {
    const o = objectById(id); if (!o) continue;
    const list = JSON.parse(fk);
    if (!keyObjs().includes(o)) { o.data.faceKeys = list; continue; }
    const stay = list.filter(([f]) => !set.has(f)), go = list.filter(([f]) => set.has(f)).map(([f, fc]) => [f + delta, fc]);
    const goF = new Set(go.map(([f]) => f));
    o.data.faceKeys = stay.filter(([f]) => !goF.has(f)).concat(go).sort((a, b) => a[0] - b[0]);
  }
  tracksDirty = true;
}
function deletePickedKeys() {
  if (selMark) return deleteMark();
  if (!selKeys.size) return false;
  pushUndo();
  const ids = new Set(keyIds());
  for (const f of selKeys) { const k = keys.get(f); if (!k) continue; for (const id of idsAt(k, ids)) delete k[id]; if (!Object.keys(k).length) keys.delete(f); }
  for (const o of keyObjs()) o.data.faceKeys = o.data.faceKeys.filter(([f]) => !selKeys.has(f));
  for (const o of skinObjs()) { o.data = { ...o.data, skinKeys: o.data.skinKeys.filter(([f]) => !selKeys.has(f)) }; skinKeysChanged(o); }
  const n = selKeys.size; selKeys.clear();
  tracksDirty = true; drawKeyDots(); evaluate(state.frame); updateFaceUI(); changed();
  toast(`🗑️ ${n} keyframe${n > 1 ? 's' : ''} deleted`);
  return true;
}
let keyClip = null, lastCopied = null, picked = null, soundCopied = null, wordsCopied = null;
// Ctrl+C / Ctrl+V on a sound or on words (like CapCut): copy it with its cuts, volume and fades, paste it at the red line
function copyPicked() {
  const c = picked === 'clip' && sound.byId(selClip), t = picked === 'text' && texts.find((x) => x.id === selText);
  if (c) { soundCopied = { ...c }; lastCopied = 'clip'; toast('📋 Sound copied. Move the red line and press Ctrl+V to paste it.'); return true; }
  if (t) { wordsCopied = { ...t }; lastCopied = 'text'; toast('📋 Words copied. Move the red line and press Ctrl+V to paste them.'); return true; }
  return false;
}
function pastePicked() {
  const at = +(state.frame / state.fps).toFixed(3);
  if (lastCopied === 'clip' && soundCopied) {
    pushUndo(); const n = sound.copy(soundCopied); n.start = at; selClip = n.id; selText = null; picked = 'clip';
    ensureLength(Math.ceil((n.start + clipLen(n)) * state.fps)); updateSoundUI(); updateTextUI(); changed(); toast('📥 Sound pasted at the red line'); return true;
  }
  if (lastCopied === 'text' && wordsCopied) {
    pushUndo(); const n = { ...wordsCopied, id: 't' + Date.now().toString(36) + Math.floor(Math.random() * 1000), start: at };
    texts.push(n); ensureLength(Math.ceil((n.start + n.secs) * state.fps)); selectText(n.id); picked = 'text'; changed(); toast('📥 Words pasted at the red line'); return true;
  }
  return false;
}
function copyPickedKeys() {
  if (!selKeys.size) return false;
  const ids = new Set(keyIds()), first = Math.min(...selKeys);
  keyClip = { poses: [], faces: [] };
  for (const f of selKeys) { const k = keys.get(f); if (k) for (const id of Object.keys(k)) if (ids.has(id)) keyClip.poses.push([f - first, id, k[id]]); }
  for (const o of keyObjs()) for (const [f, fc] of o.data.faceKeys) if (selKeys.has(f)) keyClip.faces.push([f - first, o.id, fc]);
  lastCopied = 'keys';
  toast(`📋 ${selKeys.size} keyframe${selKeys.size > 1 ? 's' : ''} copied. Move the red line and press Ctrl+V to paste.`);
  return true;
}
function pasteKeys() {
  if (!keyClip) return false;
  pushUndo();
  const at = state.frame; let last = at;
  selKeys.clear();
  for (const [d, id, t] of keyClip.poses) if (nodes.has(id)) { putKey(at + d, id, t); selKeys.add(at + d); last = Math.max(last, at + d); }
  for (const [d, oid, fc] of keyClip.faces) { const o = objectById(oid); if (o) { putFace(o, at + d, fc); selKeys.add(at + d); last = Math.max(last, at + d); } }
  ensureLength(last); tracksDirty = true; drawKeyDots(); evaluate(state.frame); changed();
  toast('📥 Keyframes pasted at frame ' + at);
  return true;
}
function unpickKeys() { if (selKeys.size || selMark) { selKeys.clear(); selMark = null; drawKeyDots(); } }

// ---- the timeline: ruler on top (move the red line), keyframes below (pick, box-pick, drag) ----
let scrubbing = false, boxPick = null, lastArea = 'scene';
const RULER_H = 18;
$('track').addEventListener('pointerdown', (e) => {
  stop(); lastArea = 'timeline'; $('track').setPointerCapture(e.pointerId);
  const inRuler = e.clientY - $('track').getBoundingClientRect().top < RULER_H;
  const chip = e.target.closest && e.target.closest('.mark');
  if (chip) { // a ✂️ cut or 🎨 skin change: pick it, drag to move just it
    const m = { type: chip.dataset.type, f: +chip.dataset.f, obj: chip.dataset.obj ? +chip.dataset.obj || chip.dataset.obj : undefined };
    selKeys.clear(); selMark = m; picked = 'keys';
    markDrag = { x: e.clientX, f: m.f, at: m.f, base: snapshot() };
    setFrame(m.f); drawKeyDots(); return;
  }
  selMark = null;
  const f = inRuler ? null : keyAt(e);
  if (f !== null) {
    // a keyframe: pick it (Shift = pick more / unpick), then drag to move
    const wasPicked = selKeys.has(f);
    if (e.shiftKey) { if (wasPicked) selKeys.delete(f); else selKeys.add(f); }
    else if (!wasPicked) { selKeys.clear(); selKeys.add(f); }
    picked = 'keys';
    if (selKeys.has(f)) keyDrag = { x: e.clientX, base: snapshot(), frames: [...selKeys], delta: 0, f, shift: e.shiftKey, wasPicked };
    setFrame(f); drawKeyDots(); updateFaceUI();
    return;
  }
  if (inRuler) { scrubbing = true; setFrame(trackFrame(e)); updateFaceUI(); return; }
  // empty key area: a click moves the red line, a drag draws a box that picks keyframes
  boxPick = { x: e.clientX, y: e.clientY, shift: e.shiftKey, before: new Set(selKeys), moved: false };
});
$('track').addEventListener('pointermove', (e) => {
  if (markDrag) {
    const r = $('trackIn').getBoundingClientRect();
    const to = Math.max(0, Math.min(totalFrames() - 1, markDrag.f + Math.round((e.clientX - markDrag.x) / r.width * (totalFrames() - 1))));
    if (to !== markDrag.at) {
      keys.clear(); for (const [f, k] of JSON.parse(markDrag.base.keys)) keys.set(f, k);
      for (const so of markDrag.base.objs || []) { const o = objectById(so.id); if (o && so.data.skinKeys) { o.data = { ...o.data, skinKeys: so.data.skinKeys }; o._skinIdx = undefined; } }
      tracksDirty = true;
      moveMark(selMark, markDrag.f, to); markDrag.at = to; selMark.f = to; setFrame(to); drawKeyDots();
    }
    return;
  }
  if (keyDrag) {
    const r = $('trackIn').getBoundingClientRect();
    let delta = Math.round((e.clientX - keyDrag.x) / r.width * (totalFrames() - 1));
    delta = Math.max(delta, -Math.min(...keyDrag.frames));               // not before frame 0
    delta = Math.min(delta, totalFrames() - 1 - Math.max(...keyDrag.frames)); // not past the end
    if (delta !== keyDrag.delta) {
      keyDrag.delta = delta; shiftKeys(keyDrag.base, keyDrag.frames, delta);
      setFrame(keyDrag.f + delta); drawKeyDots();
    }
    return;
  }
  if (boxPick) {
    if (!boxPick.moved && Math.abs(e.clientX - boxPick.x) < 5) return;
    boxPick.moved = true;
    const tr = $('track').getBoundingClientRect(), ir = $('trackIn').getBoundingClientRect();
    const x1 = Math.min(e.clientX, boxPick.x), x2 = Math.max(e.clientX, boxPick.x);
    const b = $('boxSel'); b.hidden = false; b.style.left = (x1 - tr.left) + 'px'; b.style.width = (x2 - x1) + 'px';
    // every keyframe whose dot is inside the box
    const total = Math.max(1, totalFrames() - 1);
    selKeys.clear(); if (boxPick.shift) for (const f of boxPick.before) selKeys.add(f);
    for (const f of keyFramesShown()) { const x = ir.left + f / total * ir.width; if (x >= x1 - 4 && x <= x2 + 4) selKeys.add(f); }
    drawKeyDots();
    return;
  }
  if (scrubbing) setFrame(trackFrame(e));
});
$('track').addEventListener('pointerup', (e) => {
  if (markDrag) {
    if (markDrag.at !== markDrag.f) {
      undoStack.push(markDrag.base); redoStack.length = 0; updateUndoButtons(); changed();
      toast((selMark.type === 'cut' ? '✂️ Cut' : selMark.type === 'sky' ? skyIcon(markDrag.at) + ' Sky mark' : '🎨 Skin change') + ' moved to frame ' + markDrag.at);
    }
    markDrag = null; evaluate(state.frame); drawKeyDots(); return;
  }
  if (keyDrag) {
    if (keyDrag.delta) {
      undoStack.push(keyDrag.base); redoStack.length = 0; updateUndoButtons();
      const d = keyDrag.delta; selKeys.clear(); for (const f of keyDrag.frames) selKeys.add(f + d);
      toast(`↔️ Moved ${keyDrag.frames.length} keyframe${keyDrag.frames.length > 1 ? 's' : ''} by ${d > 0 ? '+' : ''}${d} frames`); changed();
    } else if (!keyDrag.shift && keyDrag.wasPicked && selKeys.size > 1) { selKeys.clear(); selKeys.add(keyDrag.f); } // plain click inside a group of picks = just this one
    keyDrag = null; drawKeyDots(); evaluate(state.frame); updateFaceUI();
  }
  if (boxPick) {
    $('boxSel').hidden = true;
    if (!boxPick.moved) { if (!boxPick.shift) unpickKeys(); setFrame(trackFrame(e)); }
    else if (selKeys.size) toast(`🟡 ${selKeys.size} keyframe${selKeys.size > 1 ? 's' : ''} picked — drag one to move them all, Delete to remove`);
    boxPick = null; updateFaceUI();
  }
  scrubbing = false;
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#timeline')) lastArea = 'scene';
  // what was clicked last decides what Ctrl+C copies: a sound, words, keyframes or a character/thing in the 3D view
  if (e.target.closest('#audioLane .clip')) picked = 'clip';
  else if (e.target.closest('#textLane .clip')) picked = 'text';
  else if (e.target.closest('#viewport')) picked = 'obj';
}, true);
function pickAllKeys() { selKeys.clear(); for (const f of keyFramesShown()) selKeys.add(f); drawKeyDots(); toast(`🟡 All ${selKeys.size} keyframes picked`); }

// ---- timeline zoom ----
let tlZoom = 1;
function setZoom(z, anchorX = null) {
  const sc = $('tlScroll'), inner = $('tlInner'), ir = $('trackIn').getBoundingClientRect(), sr = sc.getBoundingClientRect();
  if (anchorX === null) { // keep the red line in view
    const px = ir.left + state.frame / Math.max(1, totalFrames() - 1) * ir.width;
    anchorX = px >= sr.left && px <= sr.right ? px : sr.left + sr.width / 2;
  }
  const frac = (anchorX - ir.left) / Math.max(1, ir.width); // where the anchor sits on the timeline (0..1)
  tlZoom = Math.max(1, Math.min(60, z));
  inner.style.width = (tlZoom * 100) + '%';
  const ir2 = $('trackIn').getBoundingClientRect();
  sc.scrollLeft += (ir2.left + frac * ir2.width) - anchorX;
  $('zoomLabel').textContent = (tlZoom < 10 ? tlZoom.toFixed(tlZoom % 1 ? 1 : 0) : Math.round(tlZoom)) + '×';
  drawTicks();
}
$('zoomIn').onclick = () => setZoom(tlZoom * 1.6);
$('zoomOut').onclick = () => setZoom(tlZoom / 1.6);
$('zoomFit').onclick = () => setZoom(1);
$('tlScroll').addEventListener('wheel', (e) => {
  // mouse wheel = slide left and right along the timeline; Ctrl + wheel = zoom in and out
  if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(tlZoom * Math.exp(Math.max(-0.5, Math.min(0.5, -e.deltaY * 0.003))), e.clientX); }
  else if (tlZoom > 1 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); $('tlScroll').scrollLeft += e.deltaY; }
}, { passive: false });
window.addEventListener('resize', () => drawTicks());
// while playing zoomed in, keep the red line on screen
function followPlayhead() {
  if (tlZoom <= 1) return;
  const sc = $('tlScroll'), sr = sc.getBoundingClientRect(), ir = $('trackIn').getBoundingClientRect();
  const px = ir.left + state.frame / Math.max(1, totalFrames() - 1) * ir.width;
  if (px < sr.left + 20 || px > sr.right - 20) sc.scrollLeft += px - (sr.left + sr.width * 0.3);
}
$('keySelDelete').onclick = deletePickedKeys;
$('keySelCopy').onclick = copyPickedKeys;
$('keySelNone').onclick = unpickKeys;

function play() {
  if (state.frame >= totalFrames() - 1) setFrame(0);
  state.playing = true; playAcc = 0; gizmo.enabled = false; $('tPlay').textContent = '⏸️ Stop';
  sound.play(state.frame / state.fps);
}
function stop() { if (!state.playing) return; state.playing = false; evaluate(state.frame); gizmo.enabled = true; $('tPlay').textContent = '▶️ Play'; sound.stop(); updateFaceUI(); }
$('tPlay').onclick = () => (state.playing ? stop() : play());
$('tFirst').onclick = () => { stop(); setFrame(0); };
$('tLast').onclick = () => { stop(); setFrame(totalFrames() - 1); };
$('tPrev').onclick = () => { stop(); setFrame(state.frame - 1); };
$('tNext').onclick = () => { stop(); setFrame(state.frame + 1); };
$('keySave').onclick = () => { pushUndo(); saveKey(); toast('📸 Pose saved on frame ' + state.frame); };
$('keyDelete').onclick = () => {
  if (deletePickedKeys()) return;
  if (!keys.get(state.frame)) { toast('No saved pose on this frame'); return; }
  const redoWas = [...redoStack]; pushUndo();
  if (deleteKey(state.frame, selected || multi.length ? nodesOfSelection() : null)) toast('❌ Pose removed'); else { undoStack.pop(); redoStack.push(...redoWas); updateUndoButtons(); toast('No saved pose on this frame'); }
};
$('autoKey').onchange = (e) => { state.autoKey = e.target.checked; changed(); };
$('ease').onchange = (e) => { state.ease = e.target.value; evaluate(state.frame); changed(); };
$('fps').onchange = (e) => {
  const old = state.fps, nu = +e.target.value; pushUndo();
  const moved = [...keys].map(([f, k]) => [Math.round(f * nu / old), k]);
  keys.clear(); for (const [f, k] of moved) keys.set(f, { ...(keys.get(f) || {}), ...k });
  for (const o of objects) if (o.data.faceKeys) o.data.faceKeys = o.data.faceKeys.map(([f, fc]) => [Math.round(f * nu / old), fc]);
  for (const o of objects) {
    if (o.data.skinKeys) { o.data = { ...o.data, skinKeys: o.data.skinKeys.map(([f, u]) => [Math.round(f * nu / old), u]) }; o._skinIdx = undefined; }
    if (o.data.holdKeys) o.data.holdKeys = o.data.holdKeys.map((e) => [Math.round(e[0] * nu / old), ...e.slice(1)]);
  }
  selKeys.clear(); state.fps = nu; tracksDirty = true;
  drawTicks(); drawKeyDots(); setFrame(Math.round(state.frame * nu / old)); changed();
};
// how long the animation is: in ⚙️ and right on the timeline (up to one hour)
const MAX_SECONDS = 3600;
function syncLen() { $('seconds').value = state.seconds; $('tlLen').value = state.seconds; }
function setLength(sec) {
  const keysEnd = Math.max(0, ...keys.keys());
  const want = Math.max(1, Math.min(MAX_SECONDS, Math.round(+sec || 5)));
  if (want * state.fps < keysEnd) toast('⚠️ Poses after ' + want + 's are kept, but hidden until you make it longer again');
  state.seconds = want; syncLen();
  drawTicks(); drawKeyDots(); setFrame(state.frame); changed();
}
$('seconds').onchange = (e) => setLength(e.target.value);
$('tlLen').onchange = (e) => setLength(e.target.value);
$('tlMore').onclick = () => { pushUndo(); setLength(state.seconds + 10); toast('⏱ The animation is now ' + state.seconds + ' seconds long'); };
$('btnSettings').onclick = () => { $('settingsPop').hidden = !$('settingsPop').hidden; };
// ---- layout helpers: Big view, phone tabs, closing the settings box ----
function showTab(which) {
  document.body.classList.toggle('tab-edit', which === 'edit'); document.body.classList.remove('panel-closed');
  $('tabAdd').classList.toggle('on', which !== 'edit'); $('tabEdit').classList.toggle('on', which === 'edit');
}
// tapping the tab that is already open folds the panel away (more room for the 3D view)
const tabClick = (which) => () => {
  const open = !document.body.classList.contains('panel-closed') && document.body.classList.contains('tab-edit') === (which === 'edit');
  document.body.classList.toggle('panel-closed', open); if (!open) showTab(which);
};
$('tabAdd').onclick = tabClick('add');
$('tabEdit').onclick = tabClick('edit');
function toggleBig() {
  const on = document.body.classList.toggle('big'); $('btnBig').classList.toggle('on', on);
  $('btnBig').title = on ? 'Show the side panels again (Tab)' : 'Big view: hide the side panels to make the 3D view bigger (Tab)';
  requestAnimationFrame(() => drawTicks());
}
$('btnBig').onclick = toggleBig;
document.addEventListener('pointerdown', (e) => {
  if (!$('settingsPop').hidden && !e.target.closest('#settingsPop, #btnSettings')) $('settingsPop').hidden = true;
});
// ---- timeline size: big (keyframes + sound + words), small (keyframes only) or hidden ----
// Drag the grip on top of the timeline, or click ▾, so the 3D view gets more room.
const TL_SIZES = ['closed', 'nolanes', 'full'];
function setTimelineSize(size) {
  const tl = $('timeline'); tl.classList.toggle('closed', size === 'closed'); tl.classList.toggle('nolanes', size === 'nolanes');
  $('tlToggle').title = size === 'closed' ? 'Show the timeline' : 'Hide the timeline to see the 3D view bigger';
  try { localStorage.setItem('blocky-animator-timeline', size); } catch (e) { /* private mode */ }
  if (size !== 'closed') requestAnimationFrame(() => drawTicks());
}
const timelineSize = () => ($('timeline').classList.contains('closed') ? 'closed' : $('timeline').classList.contains('nolanes') ? 'nolanes' : 'full');
$('tlToggle').onclick = () => setTimelineSize(timelineSize() === 'closed' ? 'full' : 'closed');
$('tlGrip').ondblclick = () => $('tlToggle').click();
$('tlGrip').addEventListener('pointerdown', (e) => {
  e.preventDefault(); const grip = $('tlGrip'); grip.setPointerCapture(e.pointerId); grip.classList.add('on');
  const y0 = e.clientY, start = TL_SIZES.indexOf(timelineSize());
  const move = (ev) => { const step = Math.round((y0 - ev.clientY) / 45); setTimelineSize(TL_SIZES[Math.max(0, Math.min(2, start + step))]); };
  const up = () => { grip.classList.remove('on'); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); };
  grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
});
try { const s = localStorage.getItem('blocky-animator-timeline'); if (TL_SIZES.includes(s)) setTimelineSize(s); } catch (e) { /* private mode */ }

let keyHint = false;
function firstKeyHint() { if (!keyHint) { keyHint = true; toast('🟡 Pose saved! Now click further along the timeline and pose again.'); } }

// ===========================================================================
// Right panel
// ===========================================================================
function updateSelUI() {
  const any = !!selected || multi.length > 0;
  if (!any) refreshBones();
  $('selNone').hidden = any; $('selBox').hidden = !any;
  updateHint();
  if (!any) return;
  const many = multi.length > 1;
  const list = selObjs();
  const cam = !many && selected.objId === 'camera';
  const obj = many ? null : selObj();
  const chars = list.filter(isCharacter);
  const gid = many && list[0].data.group;
  const oneGroup = gid && list.every((o) => o.data.group === gid) && objects.filter((o) => o.data.group === gid).length === list.length;
  const withBones = many && list.some((o) => o.type === 'armature');
  $('btnGroup').hidden = !many || oneGroup || withBones;
  $('btnBind').hidden = !withBones;
  $('armBox').hidden = !(obj && obj.type === 'armature');
  refreshBones();
  $('btnUngroup').hidden = !list.some((o) => o.data.group);
  if (oneGroup) {
    $('selName').textContent = `🔗 ${groupName(gid)} (${list.length} things)`;
    $('selKind').textContent = list.map((o) => o.name).join(', ') + ' — click one again to pick just it';
  } else if (many) {
    $('selName').textContent = `👥 ${list.length} things picked`;
    $('selKind').textContent = list.map((o) => o.name).join(', ');
  } else {
    $('selName').textContent = cam ? '🎥 Video camera' : obj.name;
    $('selKind').textContent = cam ? 'Move it, or use a camera move below' : (obj.scanLabel || { pixel: '🟩 Minecraft-style character', blocky: '🟨 Roblox-style character', block: '🧱 Block', mob: '🐾 ' + (MOBS[obj.data.mob]?.label || 'Animal'), light: obj.data.kind === 'spot' ? '🔦 Spotlight (invisible in the video)' : '💡 Lamp light (invisible in the video)', build: '🏠 Build (many blocks that move together)' }[obj.type] || '');
  }
  const oneChar = !many && isCharacter(obj);
  const human = oneChar && familyOf(obj) === 'humanoid';
  $('bodyMap').hidden = !human;
  $('jointChips').hidden = !oneChar || human;
  if (oneChar && !human) drawJointChips(obj);
  refreshPresetGrid(chars);
  $('poseTools').hidden = !(oneChar || (many && chars.length));
  if (human) for (const b of document.querySelectorAll('#bodyMap [data-j]')) {
    const [j, label] = mapButton(obj, b.dataset.j);
    if (!b.dataset.label) b.dataset.label = b.textContent;
    b.textContent = label || b.dataset.label;
    b.classList.toggle('missing', !obj.joints[j]);
    b.classList.toggle('on', obj.joints[j] === selected.nodeId);
  }
  $('copyPose').hidden = many;
  const extra = obj && obj.parts.filter((p) => p.label.startsWith('🦴'));
  $('boneSelect').hidden = !(extra && extra.length);
  if (extra && extra.length) {
    const sel = $('boneSelect'); sel.innerHTML = '';
    const head = document.createElement('option'); head.value = ''; head.textContent = '🦴 More bones (' + extra.length + ')…'; sel.appendChild(head);
    for (const p of extra) { const o = document.createElement('option'); o.value = p.nodeId; o.textContent = p.label; sel.appendChild(o); }
    sel.value = extra.some((p) => p.nodeId === selected.nodeId) ? selected.nodeId : '';
  }
  $('secMoves').hidden = !chars.length;
  $('secPath').hidden = many || cam;
  if (!many && !cam) { updatePathInfo(); $('pathMove').querySelectorAll('option').forEach((o) => { o.hidden = !isCharacter(obj) && o.value !== 'glide'; }); if (!isCharacter(obj)) $('pathMove').value = 'glide'; }
  $('secFace').hidden = !list.some(hasFace);
  $('secCamera').hidden = !cam;
  $('secLook').hidden = cam || many || (obj && ['light', 'block', 'build'].includes(obj.type));
  const lightOnly = !many && obj && obj.type === 'light';
  $('secLight').hidden = !lightOnly; if (lightOnly) updateLightUI();
  const oneBuild = !many && !cam && obj && obj.type === 'build';
  $('secBlocks').hidden = !oneBuild; if (oneBuild) updateBlockUI(obj); else clearBlockPick();
  $('secTex').hidden = cam || !texTargets().length || list.some((o) => o.type !== 'block' && o.type !== 'model' && o.type !== 'shape');
  if (!$('secTex').hidden) updateTexUI();
  $('secGlow').hidden = cam || !list.some((o) => o.type !== 'light');
  if (!$('secGlow').hidden) updateGlowUI();
  $('lookPixel').hidden = !(obj && obj.type === 'pixel');
  $('lookBlocky').hidden = !(obj && obj.type === 'blocky');
  $('lookOther').hidden = !obj || hasFace(obj);
  updatePiecesUI();
  $('btnSculptQuick').hidden = !(obj && !many && !cam && obj.type === 'model');
  $('btnSkinEditM').hidden = !(obj && !many && (obj.type === 'model' || obj.type === 'mob'));
  $('btnSkinQuick').hidden = !(obj && !many && !cam && ['pixel', 'blocky', 'model', 'mob'].includes(obj.type));
  $('lookWear').hidden = !(obj && hasFace(obj) && !many);
  $('lookHold').hidden = !(obj && isCharacter(obj) && !many);
  if (!$('lookHold').hidden) {
    const mouth = mouthOnly(obj);
    $('holdL').parentElement.hidden = mouth;
    $('holdR').previousSibling.textContent = mouth ? '🦴 Mouth holds (from this frame on) ' : '✋ Right hand holds (from this frame on) ';
    const now = (h) => { const k = obj.data.holdKeys ? heldAt(obj, h, state.frame) : null; return k ? k[2] : ''; };
    $('holdR').value = now(mouth ? 'mouth' : 'R'); $('holdL').value = now('L');
  }
  if (!$('lookWear').hidden) for (const b of $('wearButtons').children) b.classList.toggle('on', (obj.data.wear || []).includes(b.dataset.wear));
  if (obj && obj.type === 'blocky') $('partColor').value = obj.data.colors[colorKey(partName() === 'root' ? 'body' : partName())] || '#ffffff';
  $('btnDelete').hidden = cam; $('btnDuplicate').hidden = cam; $('btnResetPart').hidden = many;
  updateFaceUI();
  updateJointTool();
}
function partName() { const obj = selObj(); if (!obj) return null; return Object.keys(obj.joints).find((k) => obj.joints[k] === selected.nodeId) || null; }
function updateFaceUI() {
  const obj = selObjs().find(hasFace); if (!obj) return;
  const f = faceAt(obj, state.frame);
  const ex = matchExpression(f);
  for (const b of document.querySelectorAll('#exprGrid button')) b.classList.toggle('on', b.dataset.expr === ex);
  for (const [seg, key] of [['eyesSeg', 'eyes'], ['browsSeg', 'brows'], ['mouthSeg', 'mouth']]) for (const b of $(seg).querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === f[key]);
  $('fxBlush').classList.toggle('on', !!f.blush); $('fxTears').classList.toggle('on', !!f.tears); $('fxSweat').classList.toggle('on', !!f.sweat);
  for (const b of document.querySelectorAll('#lookPad button')) b.classList.toggle('on', b.dataset.look === (f.look || 'c'));
  if (f.eye) $('eyeColor').value = f.eye;
}

// animals use the same body map: a dog's arm buttons pick its front legs, the elbow button its tail…
const MOB_BUTTONS = {
  villager: { armR: ['arms', 'Arms'] },
};
function mapButton(o, j) {
  if (o.type !== 'mob') return [j];
  const m = MOB_BUTTONS[o.data.mob] || {};
  return m[j] || [j];
}
for (const b of document.querySelectorAll('#bodyMap [data-j]')) b.onclick = () => { const o = selObj(); const j = o && mapButton(o, b.dataset.j)[0]; if (o && o.joints[j]) selectNode(o.joints[j]); };
$('boneSelect').onchange = (e) => { if (e.target.value) selectNode(e.target.value); };
$('modeMove').onclick = () => setMode('translate');
$('modeTurn').onclick = () => setMode('rotate');
$('modeSize').onclick = () => setMode('scale');
$('pieceList').onchange = (e) => { const o = selObj(); pickedPiece = e.target.value && o ? { objId: o.id, path: e.target.value } : null; updatePiecesUI(); updateSelBoxes(); };
$('pieceOut').onclick = () => { const pc = currentPiece(); if (pc) takePieceOut(selObj(), pc.path); };
$('pieceBack').onclick = () => putPieceBack(selObj());
$('sizeDown').onclick = () => resizeBy(1 / 1.1);
$('sizeUp').onclick = () => resizeBy(1.1);
$('sizeReset').onclick = () => resizeBy(1, true);

// animals (and anything that is not a person): a list of all its parts, by name
function drawJointChips(obj) {
  const box = $('jointChips'); box.innerHTML = '';
  const head = document.createElement('div'); head.className = 'tip'; head.textContent = (FAMILY_LABEL[familyOf(obj)] || '') + ' · pick a part:'; box.appendChild(head);
  for (const p of obj.parts) {
    if (p.label.startsWith('🦴')) continue;
    const b = document.createElement('button');
    const name = Object.keys(obj.joints).find((k) => obj.joints[k] === p.nodeId);
    b.textContent = name === 'root' ? '🐾 Whole body' : p.label; b.dataset.node = p.nodeId;
    if (name === 'root') b.className = 'jc-whole';
    b.classList.toggle('on', p.nodeId === selected.nodeId);
    b.onclick = () => selectNode(p.nodeId);
    box.appendChild(b);
  }
}
// ===========================================================================
// The joint tool (uploaded models): fix what the scanner found, or add joints by hand.
// Everything is kept in obj.data.rig and used again each time the model is opened.
// ===========================================================================
const jt = { sel: null, mode: null }; // mode: 'pivot' (click where it bends) or 'pieces' (click the pieces that go with it)
const jtMarkers = new THREE.Group(); editorOnly.add(jtMarkers);
const jtDot = new THREE.SphereGeometry(1, 12, 8);
const jtMat = new THREE.MeshBasicMaterial({ color: 0xffcc33, depthTest: false, transparent: true, opacity: 0.9 });
const jtMatOn = new THREE.MeshBasicMaterial({ color: 0xff3355, depthTest: false, transparent: true, opacity: 0.95 });
const angleOf = (q) => 2 * Math.atan2(q.y, q.w);
const jtObj = () => { const o = selObj(); return o && o.type === 'model' && !multi.length ? o : null; };
const nameOfNode = (obj, nodeObj) => Object.keys(obj.joints).find((k) => k !== 'root' && nodes.get(obj.joints[k]) === nodeObj);

// read the joints the model has now, as a rig the tool can change
function rigFromObject(obj) {
  const model = obj._model, rig = { family: familyOf(obj), face: angleOf(obj.F), joints: {} };
  if (!model) return rig;
  model.updateWorldMatrix(true, true);
  const byNode = new Map();
  for (const [n, id] of Object.entries(obj.joints)) if (n !== 'root') byNode.set(nodes.get(id), n);
  const ownerOf = (o) => { for (let p = o; p && p !== model; p = p.parent) if (byNode.has(p)) return byNode.get(p); return null; };
  for (const [node, n] of byNode) {
    if (node.isBone) { rig.joints[n] = { bone: node.userData.rawBone }; continue; }
    const par = node.parent ? ownerOf(node.parent) : null;
    rig.joints[n] = { at: model.worldToLocal(node.getWorldPosition(new THREE.Vector3())).toArray().map((v) => +v.toFixed(5)), parent: par, pieces: [] };
  }
  let sliced = false;
  model.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh) return;
    const n = ownerOf(m); if (!n || !rig.joints[n] || rig.joints[n].bone !== undefined) return;
    let keys;
    if (m.userData.srcTri) { if (m.userData.srcTri.some((k) => !k)) { sliced = true; return; } keys = [...new Set(m.userData.srcTri)]; }
    else { const l = islandsOf(m); keys = l ? l.map((is) => is.key) : []; }
    rig.joints[n].pieces.push(...keys);
  });
  if (sliced) rig.sliced = true;
  return rig;
}
async function rebuildModelObj(obj, pick = true) {
  const pose = pack(obj.root), rootRest = restPose.get(obj.joints.root);
  const oldNames = Object.keys(obj.joints);
  selectNode(null); // let go of the move arrows before the old parts go away
  scene.remove(obj.root);
  for (const p of obj.parts) { nodes.delete(p.nodeId); restPose.delete(p.nodeId); }
  if (obj.type === 'armature') buildArmatureObj(obj); else { await buildModel(obj); applyModelPaint(obj); }
  unpack(obj.root, pose); if (rootRest) restPose.set(obj.joints.root, rootRest);
  if (obj.data.faces || obj.data.glow) applyLook(obj);
  scene.add(obj.root);
  // keys of joints that are gone are dropped
  // (not while the bones are being edited: they come back when that is done, with their keyframes)
  if (!(obj.data.armature && obj.data.armature.editing)) for (const n of oldNames) if (!obj.joints[n]) for (const [f, k] of [...keys]) { delete k[obj.id + '/' + n]; if (!Object.keys(k).length) keys.delete(f); }
  tracksDirty = true; evaluate(state.frame);
  if (pick) { selectNode(obj.joints.root); changed(); }
}
async function setRig(obj, rig, msg) {
  pushUndo();
  obj.data.rig = rig;
  await rebuildModelObj(obj);
  if (msg) toast(msg);
}
function jtRoles(fam) { return FAMILY_ROLES[fam] || FAMILY_ROLES.quad; }
// ===========================================================================
// Rigging step by step (armatures, js/armature.js): put a skeleton inside a model,
// move each point to the right place, then the model is tied to the bones.
// ===========================================================================
const rw = { obj: null };                 // the rig steps that are open now (rw.obj = the model being rigged)
const rwGroup = new THREE.Group(); editorOnly.add(rwGroup);
const rwBall = new THREE.SphereGeometry(1, 16, 12);
const rwMats = {
  todo: new THREE.MeshBasicMaterial({ color: 0xf0b429, depthTest: false, transparent: true, opacity: 0.95 }),
  done: new THREE.MeshBasicMaterial({ color: 0x3ecf8e, depthTest: false, transparent: true, opacity: 0.95 }),
  now: new THREE.MeshBasicMaterial({ color: 0xff3b5c, depthTest: false, transparent: true, opacity: 1 }),
  twin: new THREE.MeshBasicMaterial({ color: 0x9aa4b8, depthTest: false, transparent: true, opacity: 0.8 }),
};
const rwLineMat = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.85 });
const xray = new THREE.MeshStandardMaterial({ color: 0x8fa3c0, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, roughness: 0.8 });
const rigHolder = (obj) => (obj.type === 'armature' ? obj.root : obj._model.parent);

// the steps: "which way is front", then each point (left side only while Mirror is on)
function rwSteps() {
  const ids = Object.keys(RIG_TYPES[rw.type].points);
  const out = [];
  for (const id of ids) { out.push(id); if (!rw.mirror && isLeft(id)) out.push(twin(id)); }
  return out;
}
const rwPoint = (id) => allPoints(rw.type).find((p) => p.id === id);

// all the model's points in holder space (a sample of them for very big models)
function modelVerts(obj) {
  const holder = rigHolder(obj); holder.updateMatrixWorld(true);
  const inv = holder.matrixWorld.clone().invert(), out = [], v = new THREE.Vector3();
  let total = 0; obj._model.traverse((m) => { if (m.isMesh) total += m.geometry.attributes.position.count; });
  const step = Math.max(1, Math.floor(total / 60000));
  obj._model.traverse((m) => {
    if (!m.isMesh) return;
    const P = m.geometry.attributes.position, M = inv.clone().multiply(m.matrixWorld);
    for (let i = 0; i < P.count; i += step) { v.fromBufferAttribute(P, i); if (m.isSkinnedMesh) m.applyBoneTransform(i, v); v.applyMatrix4(M); out.push(v.x, v.y, v.z); }
  });
  const r = new Float32Array(out); r.tris = meshTris(obj._model, inv); return r;
}
// every triangle of the skin (as it looks now), for the voxel fit: 9 numbers per triangle
function meshTris(root, inv) {
  let total = 0; root.traverse((m) => { if (m.isMesh && !m.userData.boneShape) { const g = m.geometry; total += g.index ? g.index.count / 3 : g.attributes.position.count / 3; } });
  const every = Math.max(1, Math.ceil(total / 250000)), out = [], v = new THREE.Vector3();
  root.traverse((m) => {
    if (!m.isMesh || m.userData.boneShape) return;
    const g = m.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, M = inv.clone().multiply(m.matrixWorld);
    const vt = new Map(); const get = (i) => { let r = vt.get(i); if (!r) { v.fromBufferAttribute(P, i); if (m.isSkinnedMesh) m.applyBoneTransform(i, v); v.applyMatrix4(M); r = [v.x, v.y, v.z]; vt.set(i, r); } return r; };
    for (let t = 0; t + 2 < n; t += 3 * every) for (let k = 0; k < 3; k++) out.push(...get(I ? I.getX(t + k) : t + k));
  });
  return new Float32Array(out);
}

// one click rigging for people (like Rigify's "Generate rig" after the metarig fits by itself):
// the bones are put in by reading the body's shape, then the skin is tied to them with automatic weights.
// Returns false when the shape does not look like a person (then nothing is changed).
async function autoRigHuman(obj, type = 'humanoid') {
  const keep = obj.data;
  for (const face of [0, Math.PI]) {
    obj.data = { ...keep, armature: { type, face, points: null, editing: true } }; delete obj.data.asObject;
    await rebuildModelObj(obj, false);
    const holder = rigHolder(obj); holder.updateMatrixWorld(true);
    const verts = modelVerts(obj), box = new THREE.Box3();
    for (let i = 0; i < verts.length; i += 3) box.expandByPoint(new THREE.Vector3(verts[i], verts[i + 1], verts[i + 2]));
    const fit = autoFit(type, verts, box);
    if (!lastFit.voxel || lastFit.hands < 1) break;
    if (lastFit.back && face === 0) continue; // the toes point away: it faces the other way, turn it and read it again
    const points = {};
    for (const [id, v] of Object.entries(fit)) points[id] = obj._model.worldToLocal(holder.localToWorld(v.clone())).toArray().map((x) => +x.toFixed(5));
    obj.data = { ...keep, armature: { type, face, points, mirror: true } };
    delete obj.data.asObject; delete obj.data.rig;
    await rebuildModelObj(obj, true);
    return true;
  }
  obj.data = keep; await rebuildModelObj(obj, true);
  return false;
}
async function startRig(obj, type, { fresh = false } = {}) {
  if (rw.obj) return;
  if (!RIG_TYPES[type]) type = 'humanoid';
  stop(); setView('free'); jtSetMode(null);
  pushUndo();
  const old = obj.data.armature && obj.data.armature.points && obj.data.armature.type === type ? obj.data.armature : null;
  const prevData = obj.data; // everything as it was, so Cancel puts it back exactly
  obj.data = { ...obj.data, armature: { type, face: (obj.data.armature && obj.data.armature.face) || 0, points: old ? old.points : null, editing: true } };
  delete obj.data.asObject;
  await rebuildModelObj(obj, false);
  selectNode(null); gizmo.detach(); gizmoHelper.visible = false;
  Object.assign(rw, { obj, isArm: false, autoTurned: false, xrayed: [], type, fresh, mirror: !old || old.mirror !== false, step: 0, pts: new Map(), skipped: new Set(), prevArm: fresh ? null : prevData.armature || null, prevData: fresh ? null : prevData, hidden: [],
    cam: { p: editCam.position.clone(), t: orbit.target.clone() } });
  for (const o of objects) if (o !== obj && o.root.visible) { o.root.visible = false; rw.hidden.push(o); }
  rwPrepare(old);
  $('rigPanel').hidden = false; document.body.classList.add('rigging');
  rw.step = 0;
  rwShow();
  toast('🦴 Drag the dots to put each joint in the right place inside the body, then press ✔ Done.');
}
// after the model is (re)built: see-through look, points placed, camera in front
function rwPrepare(old) {
  const obj = rw.obj;
  obj._model.traverse((m) => { if (m.isMesh) { m.userData.realMat = m.material; m.material = xray; } });
  const holder = rigHolder(obj); holder.updateMatrixWorld(true);
  const verts = modelVerts(obj);
  const box = new THREE.Box3(); for (let i = 0; i < verts.length; i += 3) box.expandByPoint(new THREE.Vector3(verts[i], verts[i + 1], verts[i + 2]));
  rw.box = box; rw.H = box.getSize(new THREE.Vector3()).y * holder.getWorldScale(new THREE.Vector3()).y;
  rw.pts.clear(); rw.skipped.clear();
  if (old) {
    for (const [id, v] of Object.entries(old.points)) { if (v) rw.pts.set(id, obj._model.localToWorld(new THREE.Vector3().fromArray(v))); else rw.skipped.add(id); }
    rwFillMissing();
  } else {
    const fit = autoFit(rw.type, verts, box);
    // the toes point away from us: the model faces the other way, so turn it round once and fit again
    if (lastFit.voxel && lastFit.back && !rw.autoTurned) { rw.autoTurned = true; setTimeout(() => rwTurn(Math.PI), 0); }
    for (const [id, v] of Object.entries(fit)) rw.pts.set(id, holder.localToWorld(v.clone()));
  }
  rwView();
  rwDraw();
}
// points that are new in this kind of rig (fingers, chest…): worked out from the others
function rwFillMissing() {
  const holder = rigHolder(rw.obj); holder.updateMatrixWorld(true);
  const pts = {}; for (const [id, v] of rw.pts) pts[id] = holder.worldToLocal(v.clone());
  const before = new Set(Object.keys(pts));
  derivePoints(rw.type, pts, rw.box ? rw.box.getSize(new THREE.Vector3()).y || 1 : 1.8);
  for (const [id, v] of Object.entries(pts)) if (!before.has(id) && !rw.skipped.has(id)) rw.pts.set(id, holder.localToWorld(v));
}
// Tab, or the ✏️ button: move the bones of a rig (Blender's Edit Mode)
function editBonesOf(o) {
  if (!o || rw.obj) return;
  if (o.type === 'armature') startBoneEdit(o);
  else if (o.type === 'model' && o.data.armature && o.data.armature.points) startRig(o, o.data.armature.type);
}
function rwView() {
  const holder = rigHolder(rw.obj), q = holder.getWorldQuaternion(new THREE.Quaternion());
  const c = holder.localToWorld(rw.box.getCenter(new THREE.Vector3())), size = rw.box.getSize(new THREE.Vector3()).multiply(holder.getWorldScale(new THREE.Vector3()));
  const view = RIG_TYPES[rw.type].view, big = Math.max(size.x, size.y, size.z);
  const dir = view === 'side' ? new THREE.Vector3(1, 0.08, 0.15) : view === 'top' ? new THREE.Vector3(0.15, 1.2, 0.6) : new THREE.Vector3(0, 0.05, 1);
  orbit.target.copy(c); editCam.position.copy(c).add(dir.normalize().applyQuaternion(q).multiplyScalar(big * 1.9 + 0.5)); orbit.update();
}
// mirror a point from one side to the other (the model's middle is x = 0 in holder space)
function rwMirrorOf(v) {
  const holder = rigHolder(rw.obj), l = holder.worldToLocal(v.clone()); l.x = -l.x; return holder.localToWorld(l);
}
function rwSet(id, v, carry = true) {
  const was = rw.pts.get(id);
  if (carry && was) {
    // the hand takes its fingers along, the ankle its toes; moving the fingertips spreads the fingers again
    const d = v.clone().sub(was);
    for (const c of carriedPoints(rw.type, id)) if (rw.pts.has(c)) rw.pts.get(c).add(d);
    const m = id.match(/^handEnd(L|R)$/);
    if (m && rw.pts.has('hand' + m[1])) { const hp = handPoints(rw.type, m[1], rw.pts.get('hand' + m[1]), v); for (const [k, p] of Object.entries(hp)) if (!rw.skipped.has(k)) rw.pts.set(k, p); }
  }
  rw.pts.set(id, v.clone()); rw.skipped.delete(id);
  const t = isLeft(id) ? twin(id) : /R$/.test(id) && rwPoint(id.replace(/R$/, 'L')) ? id.replace(/R$/, 'L') : null;
  if (rw.mirror && t && rwPoint(t)) {
    rw.pts.set(t, rwMirrorOf(v)); rw.skipped.delete(t);
    if (carry) for (const pt of allPoints(rw.type)) { // the other side's fingers and toes follow too
      const side = id.slice(-1), other = t.slice(-1);
      if (pt.id.endsWith(side) && pt.id !== id && rw.pts.has(pt.id) && (carriedPoints(rw.type, 'hand' + side).includes(pt.id) || pt.id === 'toe' + side)) {
        const tw = pt.id.slice(0, -1) + other; if (rwPoint(tw)) rw.pts.set(tw, rwMirrorOf(rw.pts.get(pt.id)));
      }
    }
  }
  rwDraw();
}
function rwDraw() {
  rwGroup.clear();
  const steps = rwSteps(), cur = steps[rw.step], idx = (id) => steps.indexOf(id);
  const r = Math.max(0.012, rw.H * 0.018);
  for (const pt of allPoints(rw.type)) {
    if (rw.skipped.has(pt.id) || !rw.pts.has(pt.id)) continue;
    const isTwin = rw.mirror && pt.mirrorOf;
    const mat = pt.id === cur ? rwMats.now : isTwin ? rwMats.twin : rwMats.todo;
    const small = /^(handEnd|toe|thumb|index|middle|ring|pinky|fingers)/.test(pt.id) ? 0.45 : 1;
    const m = new THREE.Mesh(rwBall, mat); m.position.copy(rw.pts.get(pt.id)); m.scale.setScalar((pt.id === cur ? r * 1.5 : r) * small);
    m.renderOrder = 20; m.userData.rigPoint = pt.id; rwGroup.add(m);
  }
  const seg = [];
  for (const [, h, tips] of allBones(rw.type)) {
    if (!rw.pts.has(h) || rw.skipped.has(h)) continue;
    const t = tips.find((x) => rw.pts.has(x) && !rw.skipped.has(x)); if (!t) continue;
    seg.push(rw.pts.get(h), rw.pts.get(t));
  }
  if (seg.length) { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), rwLineMat); l.renderOrder = 19; rwGroup.add(l); }
}
function rwShow() {
  const T = RIG_TYPES[rw.type], steps = rwSteps(), cur = steps[rw.step];
  const pt = rwPoint(cur);
  $('rpTitle').textContent = '✏️ Edit bones · ' + T.icon + ' ' + T.label;
  $('rpStep').textContent = '';
  $('rpLabel').textContent = pt ? '🔴 ' + pt.label : 'Pick a dot';
  $('rpHint').textContent = 'Drag the dots onto the joints of the model, then press ✔ Done. The app does the rest.'
    + (rw.mirror ? ' The other side follows like a mirror.' : '');
  $('rpFaceBox').hidden = rw.isArm;
  $('rpSkip').hidden = !pt || !pt.optional;
  $('rpSkip').textContent = pt && rw.skipped.has(cur) ? '➕ Put it back' : '➖ It has none';
  $('rpMirror').checked = rw.mirror;
  const list = $('rpList'); list.innerHTML = '';
  steps.forEach((id, i) => {
    const b = document.createElement('button');
    b.textContent = rwPoint(id).label;
    b.className = (i === rw.step ? 'on ' : '') + (rw.skipped.has(id) ? 'skip' : '');
    b.onclick = () => { rw.step = i; rwShow(); };
    list.appendChild(b);
  });
  rwDraw();
}
function rwGo(d) {
  const steps = rwSteps();
  rw.step = Math.max(0, Math.min(steps.length - 1, rw.step + d)); rwShow();
}
async function rwTurn(angle) {
  const obj = rw.obj, a = obj.data.armature;
  obj.data = { ...obj.data, armature: { ...a, face: ((a.face || 0) + angle) % (Math.PI * 2), points: null } };
  await rebuildModelObj(obj, false); selectNode(null);
  rwPrepare(null); rwShow();
}
function rwTag() {
  const cur = rwSteps()[rw.step], tag = $('rpTag');
  if (!rw.pts.has(cur) || rw.skipped.has(cur)) { tag.hidden = true; return; }
  const s = blocky.toScreen(rw.pts.get(cur).toArray()), r = $('viewport').getBoundingClientRect();
  tag.hidden = false; tag.textContent = rwPoint(cur).label; tag.style.left = (s.x - r.left) + 'px'; tag.style.top = (s.y - r.top) + 'px';
}
async function finishRig() {
  const obj = rw.obj; if (!obj) return;
  if (rw.isArm) { await finishBoneEdit(); return; }
  const pts = {};
  for (const pt of allPoints(rw.type)) {
    const v = rw.pts.get(pt.id);
    pts[pt.id] = !v || rw.skipped.has(pt.id) ? null : obj._model.worldToLocal(v.clone()).toArray().map((x) => +x.toFixed(5));
  }
  if (!pts.body) { tell('The middle of the body is needed. Please place it.'); return; }
  const face = obj.data.armature.face || 0;
  endRig();
  obj.data = { ...obj.data, armature: { type: rw.type, face, points: pts, mirror: rw.mirror } };
  delete obj.data.rig; delete obj.data.asObject;
  await rebuildModelObj(obj, true);
  toast('✅ Rigged! Pick a ready-made move (walk, run…) or click any part of the body to pose it.');
  if ($('secMoves')) $('secMoves').open = true;
  rw.obj = null;
}
function endRig() {
  const obj = rw.obj;
  for (const o of rw.hidden) o.root.visible = true;
  if (obj && obj._model) obj._model.traverse((m) => { if (m.isMesh && m.userData.realMat) { m.material = m.userData.realMat; delete m.userData.realMat; } });
  for (const m of rw.xrayed || []) if (m.userData.realMat) { m.material = m.userData.realMat; delete m.userData.realMat; }
  rw.xrayed = [];
  if (obj && obj.type === 'armature') { obj.root.traverse((m) => { if (m.name === 'bone-shape') m.visible = true; }); tracksDirty = true; evaluate(state.frame); }
  rwGroup.clear(); $('rigPanel').hidden = true; $('rpTag').hidden = true; document.body.classList.remove('rigging');
  editCam.position.copy(rw.cam.p); orbit.target.copy(rw.cam.t); orbit.update();
}
async function cancelRig() {
  const obj = rw.obj; if (!obj) return;
  if (rw.isArm) { endRig(); rw.obj = null; rw.isArm = false; selectNode(obj.joints.root); toast('Bones left as they were'); return; }
  endRig(); rw.obj = null;
  const had = rw.prevData;
  if (had) obj.data = had; // exactly as it was before the rig steps (its rig, or how the app had found its joints)
  else { obj.data = { ...obj.data, asObject: true }; delete obj.data.armature; }
  rw.prevData = null;
  await rebuildModelObj(obj, true);
  toast(had ? 'Rig left as it was' : '📦 Kept as an object. You can rig it later in 🦴 Rig.');
}
function rigKey(e) {
  if (e.key === 'Escape') cancelRig();
  else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); finishRig(); }
}
// clicks and drags on the 3D view while rigging: drag a dot, or click on the model to put the current point inside it there
let rwDrag = null, rwDown = null, rwTagOf = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!rw.obj || e.button !== 0) return;
  rayFrom(e);
  const h = raycaster.intersectObjects(rwGroup.children.filter((m) => m.isMesh), false)[0];
  if (h) {
    e.stopImmediatePropagation(); orbit.enabled = false; canvas.setPointerCapture(e.pointerId);
    const id = h.object.userData.rigPoint, steps = rwSteps();
    const si = steps.indexOf(id) >= 0 ? steps.indexOf(id) : steps.indexOf(id.replace(/R$/, 'L'));
    if (si >= 0 && si !== rw.step) { rw.step = si; rwShow(); }
    rwTagOf = id;
    rwDrag = { id, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(editCam.getWorldDirection(new THREE.Vector3()).negate(), rw.pts.get(id)) };
    return;
  }
  rwDown = { x: e.clientX, y: e.clientY };
}, { capture: true });
canvas.addEventListener('pointermove', (e) => {
  if (!rwDrag) return;
  rayFrom(e); const v = raycaster.ray.intersectPlane(rwDrag.plane, new THREE.Vector3());
  if (v) rwSet(rwDrag.id, v);
});
canvas.addEventListener('pointerup', () => {
  if (rwDrag) { rwDrag = null; orbit.enabled = true; }
  rwDown = null;
});
$('rpNext').onclick = () => rwGo(1);
$('rpBack').onclick = () => rwGo(-1);
$('rpSkip').onclick = () => {
  const cur = rwSteps()[rw.step], t = isLeft(cur) ? twin(cur) : null;
  if (rw.skipped.has(cur)) { rw.skipped.delete(cur); if (t) rw.skipped.delete(t); rwShow(); return; }
  rw.skipped.add(cur); if (t && rw.mirror) rw.skipped.add(t);
  // a missing start means the parts after it are missing too (no tail start = no tail)
  const chains = { tail: ['tail2', 'tailEnd'], tail2: [], finL: ['finTipL'], wingL: ['wingTipL'] };
  for (const x of chains[cur] || []) { rw.skipped.add(x); if (isLeft(x) && rw.mirror) rw.skipped.add(twin(x)); }
  rwShow();
};
$('rpMirror').onchange = (e) => {
  const cur = rwSteps()[rw.step];
  rw.mirror = e.target.checked;
  if (rw.mirror) for (const pt of allPoints(rw.type)) if (pt.mirrorOf && rw.pts.has(pt.mirrorOf)) rw.pts.set(pt.id, rwMirrorOf(rw.pts.get(pt.mirrorOf)));
  const steps = rwSteps(); rw.step = Math.max(0, steps.indexOf(cur) >= 0 ? steps.indexOf(cur) : steps.indexOf(cur.replace(/R$/, 'L'))); rwShow();
};
$('rpAuto').onclick = () => {
  if (rw.isArm) { boneAuto(); return; }
  rwPrepare(null); rwShow(); toast('Bones fitted to the model again by the app');
};
$('rpTurnL').onclick = () => rwTurn(Math.PI / 2);
$('rpTurnR').onclick = () => rwTurn(-Math.PI / 2);
$('rpTurn180').onclick = () => rwTurn(Math.PI);
$('rpCancel').onclick = cancelRig;
$('rpDone').onclick = finishRig;
$('rpView').onclick = rwView;

// ===========================================================================
// Armatures as things of their own (like Blender): add bones, see them, move them,
// then join them to things: click the bones, Shift+click the things, Ctrl+G
// ===========================================================================
function buildArmatureObj(obj) {
  const type = RIG_TYPES[obj.data.rigType] ? obj.data.rigType : 'humanoid';
  if (obj.data.rigType !== type || !obj.data.points) obj.data = { ...obj.data, rigType: type, points: obj.data.points || defaultPoints(type) };
  const pts = {}; for (const [id, v] of Object.entries(obj.data.points)) if (v) pts[id] = new THREE.Vector3().fromArray(v);
  const { base, bones, segs } = boneChain(type, pts);
  obj.root = new THREE.Group(); obj.root.add(base);
  addBoneShapes(bones, segs, true);
  obj.kind = 'armature'; obj.family = rigFamily(type); obj.quad = baseRig(type) === 'quad'; obj.F = new THREE.Quaternion(); obj.armature = true;
  obj.k = pts.body && (baseRig(type) === 'quad' || baseRig(type) === 'bird') ? Math.max(0.6, Math.min(2.2, pts.body.y / 0.9)) : 1;
  obj.scanLabel = '🦴 ' + RIG_TYPES[type].label + ' bones · ' + Object.keys(bones).length + ' bones (not seen in the video)';
  setupJoints(obj, { root: obj.root, ...bones });
  obj.root.traverse((m) => { m.castShadow = false; m.receiveShadow = false; });
  obj.root.visible = editorOn;
}
// the bones inside a rigged model: each bone shape picks its own bone
function markBoneShapes(obj, joints) {
  for (const [name, b] of Object.entries(joints)) for (const c of b.children) if (c.name === 'bone-shape') {
    markPick(c, obj.id, obj.joints[name]); c.traverse((m) => { m.castShadow = false; m.receiveShadow = false; });
  }
}
// bones inside models show for the picked model, or for all of them with the 🦴 Bones switch
const boneView = { all: false };
function refreshBones() {
  const ids = new Set(multi.length ? multi : selected ? [selected.objId] : []);
  for (const o of objects) if (o.type === 'model' && o.armature) {
    const show = editorOn && !rw.obj && boneView.all; // only with 🦴 Armature ticked, like Blender's bone overlay
    o.root.traverse((m) => { if (m.name === 'bone-shape') m.visible = show; });
  }
}
// a thing's points (sampled), in the space of a matrix (inv: world → that space)
function objVerts(o, inv) {
  const out = [], v = new THREE.Vector3(); let total = 0;
  o.root.updateMatrixWorld(true);
  o.root.traverse((m) => { if (m.isMesh && !m.userData.boneShape) total += m.geometry.attributes.position.count; });
  const step = Math.max(1, Math.floor(total / 60000));
  o.root.traverse((m) => {
    if (!m.isMesh || m.userData.boneShape) return;
    const P = m.geometry.attributes.position;
    for (let i = 0; i < P.count; i += step) { v.fromBufferAttribute(P, i); if (m.isSkinnedMesh) m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); out.push(v.x, v.y, v.z); }
  });
  const r = new Float32Array(out); r.tris = meshTris(o.root, inv); return r;
}
const canHoldBones = (o) => o && ['model', 'shape', 'block'].includes(o.type);
// bone points that fit a thing. frame: where the bones are (world matrix); without it, the bones stand on the thing's floor, in its middle
function fitPointsTo(target, type, frame = null) {
  if (!frame) {
    const box = new THREE.Box3().setFromObject(target.root), c = box.getCenter(new THREE.Vector3());
    frame = new THREE.Matrix4().compose(new THREE.Vector3(c.x, box.min.y, c.z), target.root.getWorldQuaternion(new THREE.Quaternion()), new THREE.Vector3(1, 1, 1));
  }
  const verts = objVerts(target, frame.clone().invert());
  const box = new THREE.Box3(); for (let i = 0; i < verts.length; i += 3) box.expandByPoint(new THREE.Vector3(verts[i], verts[i + 1], verts[i + 2]));
  const fit = autoFit(type, verts, box);
  return { points: Object.fromEntries(Object.entries(fit).map(([k, v]) => [k, v.toArray().map((n) => +n.toFixed(4))])), frame };
}
async function addArmature(type) {
  const picked = selObjs(), target = picked.length === 1 && canHoldBones(picked[0]) ? picked[0] : null;
  pushUndo();
  const data = { rigType: type, mirror: true };
  let frame = null;
  if (target) { const f = fitPointsTo(target, type); data.points = f.points; frame = f.frame; data.name = RIG_TYPES[type].label + ' bones (' + target.name + ')'; }
  const obj = await addObject('armature', data, null, false);
  if (frame) frame.decompose(obj.root.position, obj.root.quaternion, obj.root.scale); else obj.root.position.copy(spawnSpot());
  for (const p of obj.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  tracksDirty = true; changed();
  startBoneEdit(obj, true);
  toast(target ? '🦴 Bones put inside ' + target.name + '. Fix any point, press Done, then join them (Ctrl+G).' : '🦴 Bones added. Move them into your object, fix the points, press Done.');
  return obj;
}
// moving the bone points: the same steps as rigging a model, but the other things stay in view (see-through)
function startBoneEdit(obj, fresh = false) {
  if (rw.obj) return;
  stop(); setView('free'); jtSetMode(null);
  if (!fresh) pushUndo();
  selectNode(null); gizmo.detach(); gizmoHelper.visible = false;
  // the bones as they stand (not posed)
  for (const p of obj.parts) { const r = restPose.get(p.nodeId); if (r && p.nodeId !== obj.joints.root) unpack(nodes.get(p.nodeId), r); }
  obj.root.updateMatrixWorld(true);
  Object.assign(rw, { obj, isArm: true, xrayed: [], type: obj.data.rigType, fresh, mirror: obj.data.mirror !== false, step: 0, pts: new Map(), skipped: new Set(), prevArm: null, hidden: [],
    cam: { p: editCam.position.clone(), t: orbit.target.clone() } });
  for (const o of objects) {
    if (o === obj || o.type === 'light' || o.type === 'armature') continue;
    o.root.traverse((m) => { if (m.isMesh && !m.userData.boneShape && !m.userData.realMat) { m.userData.realMat = m.material; m.material = xray; rw.xrayed.push(m); } });
  }
  obj.root.traverse((m) => { if (m.name === 'bone-shape') m.visible = false; });
  refreshBones();
  for (const pt of allPoints(rw.type)) {
    const v = obj.data.points[pt.id];
    if (v) rw.pts.set(pt.id, obj.root.localToWorld(new THREE.Vector3().fromArray(v))); else if (v === null) rw.skipped.add(pt.id);
  }
  const box = new THREE.Box3(); for (const v of rw.pts.values()) box.expandByPoint(obj.root.worldToLocal(v.clone()));
  rw.box = box; const sz = box.getSize(new THREE.Vector3()).multiply(obj.root.getWorldScale(new THREE.Vector3()));
  rw.H = Math.max(sz.x, sz.y, sz.z, 0.3);
  rwFillMissing();
  rwView();
  $('rigPanel').hidden = false; document.body.classList.add('rigging');
  rwShow();
}
// "Place again": fit the bones to the thing they are in
function boneAuto() {
  const obj = rw.obj, body = rw.pts.get('body') || obj.root.getWorldPosition(new THREE.Vector3());
  let best = null, bestD = Infinity;
  for (const o of objects) {
    if (!canHoldBones(o)) continue;
    const b = new THREE.Box3(); o.root.traverse((m) => { if (m.isMesh && !m.userData.boneShape) b.expandByObject(m); });
    if (b.isEmpty()) continue;
    const d = b.distanceToPoint(body); if (d < bestD) { bestD = d; best = o; }
  }
  let pts;
  if (best && bestD < rw.H) pts = fitPointsTo(best, rw.type, obj.root.matrixWorld.clone()).points;
  else pts = defaultPoints(rw.type);
  rw.pts.clear(); rw.skipped.clear();
  for (const [id, v] of Object.entries(pts)) if (v) rw.pts.set(id, obj.root.localToWorld(new THREE.Vector3().fromArray(v)));
  rwShow();
  toast(best && bestD < rw.H ? '📐 Bones fitted to ' + best.name : 'Bones put back to their usual places (move them into an object to fit them to it)');
}
async function finishBoneEdit() {
  const obj = rw.obj, pts = {};
  for (const pt of allPoints(rw.type)) {
    const v = rw.pts.get(pt.id);
    pts[pt.id] = !v || rw.skipped.has(pt.id) ? null : obj.root.worldToLocal(v.clone()).toArray().map((x) => +x.toFixed(5));
  }
  if (!pts.body) { tell('The middle of the body is needed. Please place it.'); return; }
  const fresh = rw.fresh;
  endRig(); rw.obj = null; rw.isArm = false;
  obj.data = { ...obj.data, points: pts, mirror: rw.mirror };
  await rebuildModelObj(obj, true);
  // keyframes made before held the old bone places: move them to the new places (turns are kept)
  for (const p of obj.parts) {
    if (p.nodeId === obj.joints.root) continue; const r = restPose.get(p.nodeId); if (!r) continue;
    for (const k of keys.values()) if (k[p.nodeId]) k[p.nodeId].splice(0, 3, r[0], r[1], r[2]);
  }
  tracksDirty = true; evaluate(state.frame);
  toast(fresh ? '✅ Bones ready. To join them to an object: click the bones, Shift+click the object, press Ctrl+G (or 🦴 Bind to bones).' : '✅ Bones moved');
}
// join bones and things: one model, tied to the bones with automatic weights
async function bindToBones() {
  const list = selObjs(), arm = list.find((o) => o.type === 'armature'), others = list.filter((o) => o !== arm && o.type !== 'armature');
  if (!arm || !others.length) { toast('🦴 Click the bones, Shift+click the thing(s) to join, then press Ctrl+G'); return; }
  const bad = others.filter((o) => !canHoldBones(o));
  if (bad.length) { tell('These cannot be joined to bones: ' + bad.map((o) => o.name).join(', ') + '.\nCharacters and animals already have their own bones. Bones can be joined to uploaded models, sculpts, people, shapes and blocks.'); return; }
  toast('🦴 Joining… working out which part follows which bone'); await new Promise((r) => setTimeout(r, 40));
  // the bones standing normally (not posed), so their points are where they were placed
  for (const p of arm.parts) { const r = restPose.get(p.nodeId); if (r && p.nodeId !== arm.joints.root) unpack(nodes.get(p.nodeId), r); }
  arm.root.updateMatrixWorld(true);
  const Wa = arm.root.matrixWorld.clone(), inv = Wa.clone().invert(), parts = [];
  for (const o of others) {
    o.root.updateMatrixWorld(true);
    if (o.type === 'model') {
      const holder = o.root.children[0]; holder.updateMatrixWorld(true); o._model.updateMatrix();
      const d = { ...o.data }; for (const k of ['armature', 'rig', 'asObject', 'name', 'group', 'groupName', 'path', 'faceKeys', 'faces', 'glow']) delete d[k];
      parts.push({ type: 'model', data: d, m: inv.clone().multiply(holder.matrixWorld).multiply(o._model.matrix).toArray() });
    } else {
      const mesh = o.root.children[0];
      parts.push({ type: o.type, data: o.type === 'shape' ? { shape: o.data.shape, color: o.data.color } : { blockType: o.data.blockType }, m: inv.clone().multiply(mesh.matrixWorld).toArray() });
    }
  }
  pushUndo();
  const name = others.length === 1 ? others[0].name : 'Joined model';
  const obj = await addObject('model', { builtin: 'combo', parts, name, armature: { type: arm.data.rigType, face: 0, points: arm.data.points, mirror: arm.data.mirror !== false } }, null, false);
  // put it exactly where the pieces were
  const holder = obj.root.children[0], k = holder.scale.x, mp = obj._model.position;
  Wa.clone().multiply(new THREE.Matrix4().makeTranslation(-mp.x, -mp.y, -mp.z)).multiply(new THREE.Matrix4().makeScale(1 / k, 1 / k, 1 / k)).decompose(obj.root.position, obj.root.quaternion, obj.root.scale);
  for (const p of obj.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  for (const o of [arm, ...others]) removeObject(o);
  selectNode(obj.joints.root);
  if ($('secMoves')) $('secMoves').open = true;
  toast('✅ Joined! ' + name + ' now bends with its bones (automatic weights). Pick a move, or click a part to pose it.');
  return obj;
}
// a rigged model's bones as a thing of their own again (to move them freely, or use them for something else)
function bonesOut(o) {
  const arm = o.data.armature; if (!arm || !arm.points) return;
  const holder = o.root.children[0]; holder.updateMatrixWorld(true); o._model.updateMatrix();
  const W = holder.matrixWorld.clone().multiply(o._model.matrix);
  const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); W.decompose(pos, q, sc);
  const k = sc.x;
  pushUndo();
  const pts = Object.fromEntries(Object.entries(arm.points).map(([id, v]) => [id, v ? v.map((n) => +(n * k).toFixed(5)) : null]));
  return addObject('armature', { rigType: arm.type, points: pts, mirror: arm.mirror !== false, name: RIG_TYPES[arm.type].label + ' bones (copy)' }, null, true).then((a) => {
    a.root.position.copy(pos).add(new THREE.Vector3(1.2, 0, 0)); a.root.quaternion.copy(q);
    for (const p of a.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
    changed(); toast('🦴 A copy of the bones was put next to ' + o.name);
  });
}

// ===========================================================================
// Rig controls, like Blender's Rigify: shapes around the body that are easy to grab.
//   🟥 boxes at the hands and feet: drag one and the arm or leg bends to reach it (IK)
//   🟧 boxes at the elbows and knees: drag one to choose which way it points
//   🟡 boxes at the shoulders, hips, chest, head, hands and fingers: drag one to turn that part
//   The whole character is moved, turned and sized with the usual arrows (pick "Whole body").
// The hard part (working out the elbow and knee) is done by the app. Shown with 🎯 Controls.
// ===========================================================================
const CTL_COLORS = { face: 0xff7ad9, pole: 0xff8a3d, poleR: 0x46c7ff, ik: 0xff4d4d, ikR: 0x4d9bff, fk: 0xffc93c, torso: 0x47e0c8, root: 0xc38bff, finger: 0x8be37a };
const ctlMat = {}; const ctlPickMat = new THREE.MeshBasicMaterial({ visible: false });
function ctlMaterial(kind) {
  if (!ctlMat[kind]) ctlMat[kind] = new THREE.MeshBasicMaterial({ color: CTL_COLORS[kind], depthTest: false, depthWrite: false, transparent: true, opacity: 0.9 });
  return ctlMat[kind];
}
const UNIT_RING = new THREE.TorusGeometry(1, 0.045, 6, 40), PICK_RING = new THREE.TorusGeometry(1, 0.22, 4, 20);
const UNIT_BOX = (() => { const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)); return g; })();
const PICK_BOX = new THREE.BoxGeometry(1.3, 1.3, 1.3);
function ctlShape(kind, shape) {
  const g = new THREE.Group();
  if (shape === 'pole') {
    // a small diamond in front of the knee (behind the elbow), with a dashed line to it, like Rigify's pole targets
    const d = new THREE.Group(); d.add(new THREE.LineSegments(UNIT_BOX, new THREE.LineBasicMaterial({ color: CTL_COLORS[kind], depthTest: false, transparent: true, opacity: 0.55 })), new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: CTL_COLORS[kind], depthTest: false, depthWrite: false, transparent: true, opacity: 0.04 })));
    const pick = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), ctlPickMat); pick.userData.ctlPick = true;
    const lg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
    const line = new THREE.Line(lg, new THREE.LineDashedMaterial({ color: CTL_COLORS[kind], dashSize: 0.25, gapSize: 0.18, depthTest: false, transparent: true }));
    line.name = 'pole-line'; g.add(d, pick, line);
  } else if (shape === 'box' || shape === 'jbox') {
    const l = new THREE.LineSegments(UNIT_BOX, new THREE.LineBasicMaterial({ color: CTL_COLORS[kind], depthTest: false, transparent: true, opacity: 0.55 }));
    const fill = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: CTL_COLORS[kind], depthTest: false, depthWrite: false, transparent: true, opacity: 0.04 }));
    const pick = new THREE.Mesh(PICK_BOX, ctlPickMat); g.add(l, fill, pick); pick.userData.ctlPick = true;
  } else {
    const ring = new THREE.Mesh(UNIT_RING, ctlMaterial(kind)); ring.rotation.x = Math.PI / 2;
    const pick = new THREE.Mesh(PICK_RING, ctlPickMat); pick.rotation.x = Math.PI / 2; pick.userData.ctlPick = true;
    g.add(ring, pick);
    if (shape === 'arrows') for (let i = 0; i < 4; i++) {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 4), ctlMaterial(kind));
      const ang = i * Math.PI / 2; a.position.set(Math.cos(ang) * 1.2, 0, Math.sin(ang) * 1.2); a.rotation.set(0, -ang, -Math.PI / 2); g.add(a);
    }
  }
  g.traverse((m) => { m.renderOrder = 40; m.castShadow = false; m.receiveShadow = false; });
  return g;
}
// where a joint's bone ends, in the joint's own space (stays the same however it is posed)
function jointTip(o, name) {
  const node = nodes.get(o.joints[name]); if (!node) return new THREE.Vector3(0, -0.2, 0);
  if (node.userData.tip) return node.userData.tip.clone();
  const kids = Object.values(o.joints).map((id) => nodes.get(id)).filter((c) => c && c !== node && c.parent === node);
  if (kids.length) { const v = new THREE.Vector3(); for (const c of kids) v.add(c.position); return v.divideScalar(kids.length); }
  // no joint after it: the far end of its own pieces
  const box = new THREE.Box3(), inv = new THREE.Matrix4(); node.updateWorldMatrix(true, true); inv.copy(node.matrixWorld).invert();
  const own = (m) => { for (let p = m.parent; p; p = p.parent) { if (p === node) return true; if (Object.values(o.joints).some((id) => nodes.get(id) === p)) return false; } return false; };
  node.traverse((m) => { if (m.isMesh && !m.userData.boneShape && own(m)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld))); } });
  if (box.isEmpty()) return new THREE.Vector3(0, -0.2, 0);
  const c = box.getCenter(new THREE.Vector3()); return c.lengthSq() > 1e-8 ? c.multiplyScalar(2) : new THREE.Vector3(0, -box.getSize(new THREE.Vector3()).y, 0);
}
// the controls a character gets, from the names of its joints
function controlSpecs(o) {
  const J = o.joints, fam = familyOf(o), out = [];
  const has = (n) => !!J[n];
  const ikPairs = fam === 'humanoid' ? [['armL', 'forearmL'], ['armR', 'forearmR'], ['legL', 'shinL'], ['legR', 'shinR']]
    : [['legFL', 'shinFL'], ['legFR', 'shinFR'], ['legBL', 'shinBL'], ['legBR', 'shinBR'], ['legL', 'shinL'], ['legR', 'shinR'],
      ...[1, 2, 3, 4].flatMap((i) => [['leg' + i + 'L', 'knee' + i + 'L'], ['leg' + i + 'R', 'knee' + i + 'R']])];
  const inIK = new Set();
  for (const [a, b] of ikPairs) if (has(a) && has(b)) {
    out.push({ kind: /R$/.test(b) ? 'ikR' : 'ik', shape: 'box', chain: [a, b], joint: b });
    out.push({ kind: /R$/.test(b) ? 'poleR' : 'pole', shape: 'pole', chain: [a, b], joint: b });
    // a small box at the shoulder or hip too, to turn the whole arm or leg by hand
    out.push({ kind: 'fk', shape: 'jbox', joint: a, thin: true });
    inIK.add(a); inIK.add(b);
  }
  for (const name of Object.keys(J)) {
    if (name === 'root' || inIK.has(name)) continue;
    const finger = /^(thumb|index|middle|ring|pinky|fingers)/.test(name), face = /^(jaw|brow|lid|mouth)/.test(name);
    out.push({ kind: name === 'body' || name === 'chest' ? 'torso' : finger ? 'finger' : face ? 'face' : 'fk', shape: 'jbox', joint: name, finger, face });
  }
  return out;
}
function buildControls(o) {
  const box = new THREE.Box3(); o.root.traverse((m) => { if (m.isMesh && !m.userData.boneShape) box.expandByObject(m); });
  const H = box.isEmpty() ? 1.8 : Math.max(0.2, box.getSize(new THREE.Vector3()).y);
  const list = [];
  for (const sp of controlSpecs(o)) {
    const tip = sp.chain ? jointTip(o, sp.chain[1]) : sp.joint === 'root' ? null : jointTip(o, sp.joint);
    const len = tip ? tip.length() : 0;
    let size;
    if (sp.shape === 'arrows') size = Math.max(0.25, Math.min(1.2, Math.max(box.getSize(new THREE.Vector3()).x, box.getSize(new THREE.Vector3()).z, H * 0.3) * 0.6));
    else if (sp.shape === 'box') size = Math.max(0.04, H * 0.07);
    else if (sp.shape === 'pole') size = Math.max(0.03, H * 0.05);
    else if (sp.thin) size = Math.max(0.03, Math.min(H * 0.06, len * 0.3));
    else if (sp.kind === 'torso') size = H * 0.09;
    else if (sp.finger) size = Math.max(0.006, Math.min(len * 0.5, H * 0.02));
    else if (sp.face) size = Math.max(0.005, H * 0.012);
    else if (sp.joint === 'head') size = o.joints.jaw ? H * 0.05 : H * 0.08;
    else size = Math.max(0.025, Math.min(H * 0.06, len * 0.4));
    const g = ctlShape(sp.kind, sp.shape); g.userData.ctl = { o, ...sp, tip, size };
    g.traverse((m) => { if (m.userData.ctlPick) m.userData.ctlOf = g; });
    ctlGroup.add(g); list.push(g);
  }
  return list;
}
const _cv = new THREE.Vector3(), _cq = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
function updateControls(also = null) {
  const on = ctl.show && editorOn && !rw.obj && !rendering;
  ctlGroup.visible = on; if (!on && !also) return;
  const live = new Set(), picked = new Set(selObjs().map((o) => o.id)); if (also) picked.add(also.id);
  // like Blender: only the character (or armature) you have clicked shows its controls
  for (const o of objects) {
    const ok = picked.has(o.id) && o.joints && isCharacter(o) && o.kind !== 'object' && isShown(o.root) && Object.keys(o.joints).length > 1;
    if (!ok) continue;
    live.add(o.id);
    const sig = Object.keys(o.joints).join(',') + '|' + o.root.uuid;
    let rec = ctl.byObj.get(o.id);
    if (!rec || rec.sig !== sig) { if (rec) for (const g of rec.list) ctlGroup.remove(g); rec = { sig, list: buildControls(o) }; ctl.byObj.set(o.id, rec); }
    for (const g of rec.list) placeControl(g);
  }
  for (const [id, rec] of ctl.byObj) if (!live.has(id)) { for (const g of rec.list) ctlGroup.remove(g); ctl.byObj.delete(id); }
}
function placeControl(g) {
  const c = g.userData.ctl, o = c.o;
  if (c.joint === 'root') {
    o.root.getWorldPosition(g.position); g.position.y += 0.01;
    g.quaternion.setFromEuler(new THREE.Euler(0, new THREE.Euler().setFromQuaternion(o.root.getWorldQuaternion(_cq), 'YXZ').y, 0, 'YXZ'));
    g.scale.setScalar(c.size); return;
  }
  const node = nodes.get(o.joints[c.joint]); if (!node) return;
  node.updateWorldMatrix(true, false);
  if (c.shape === 'pole') {
    const pole = poleOf(c);
    // the box sits on the elbow or knee; while it is dragged a dashed line shows where the joint points
    if (!(ctlDrag && ctlDrag.c === c)) g.position.copy(pole.joint);
    g.quaternion.copy(node.getWorldQuaternion(_cq)); g.scale.setScalar(c.size);
    const line = g.getObjectByName('pole-line'), P = line.geometry.attributes.position;
    const to = pole.joint.clone().sub(g.position).applyQuaternion(_cq.clone().invert()).divideScalar(c.size);
    P.setXYZ(1, to.x, to.y, to.z); P.needsUpdate = true; line.computeLineDistances(); line.geometry.computeBoundingSphere();
    return;
  }
  if (c.shape === 'box') { // at the end of the chain: the wrist or the ankle
    g.position.copy(c.tip).applyMatrix4(node.matrixWorld);
    if (!(ctl.ik && ctl.ik === c && gizmo.dragging)) g.quaternion.copy(node.getWorldQuaternion(_cq));
    g.scale.setScalar(c.size); return;
  }
  // a see-through box on the part, turned with it
  const a = node.getWorldPosition(new THREE.Vector3()), b = c.tip.clone().applyMatrix4(node.matrixWorld);
  const t = c.joint === 'head' ? (o.joints.jaw ? 0.95 : 0.45) : c.kind === 'torso' ? 0.3 : c.thin ? 0.12 : 0.5;
  g.position.copy(a).lerp(b, t);
  g.quaternion.copy(node.getWorldQuaternion(_cq));
  g.scale.setScalar(c.size);
}
// a click on a control: rings pick their part (turn it), boxes pick the hand or foot to drag (IK), the floor circle picks the whole character
function ctlClick(e) {
  if (!ctlGroup.visible) return false;
  const picks = []; ctlGroup.traverse((m) => { if (m.userData.ctlPick) picks.push(m); });
  ctlGroup.updateMatrixWorld(true);
  const h = raycaster.intersectObjects(picks, false)[0]; if (!h) return false;
  const c = h.object.userData.ctlOf.userData.ctl, o = c.o;
  if (e.shiftKey) return false; // Shift+click is for picking several things
  if (c.joint === 'root') { selectNode(o.joints.root); return true; }
  if (c.shape === 'pole') { selectNode(o.joints[c.chain[1]]); $('hint').textContent = '🎯 Drag the box: the ' + (c.chain[0].startsWith('arm') ? 'elbow' : 'knee') + ' points that way'; return true; }
  if (c.shape === 'box') {
    selectNode(o.joints[c.joint]);
    ctl.ik = c; ikProxy.position.copy(c.tip).applyMatrix4(nodes.get(o.joints[c.joint]).matrixWorld); ikProxy.quaternion.identity(); ikProxy.updateMatrixWorld(true);
    $('hint').textContent = '🎯 Drag the box: the ' + (c.chain[0].startsWith('arm') ? 'hand' : 'foot') + ' goes there and the ' + (c.chain[0].startsWith('arm') ? 'elbow' : 'knee') + ' bends by itself';
    return true;
  }
  selectNode(o.joints[c.joint]); return true;
}
// where the pole diamond goes: out from the elbow or knee, the way it bends now
function poleOf(c) {
  const o = c.o, U = nodes.get(o.joints[c.chain[0]]), L = nodes.get(o.joints[c.chain[1]]);
  U.updateWorldMatrix(true, true);
  const A = U.getWorldPosition(new THREE.Vector3()), B = L.getWorldPosition(new THREE.Vector3()), C = c.tip.clone().applyMatrix4(L.matrixWorld);
  const ac = C.clone().sub(A).normalize(); let bend = B.clone().sub(A); bend.addScaledVector(ac, -bend.dot(ac));
  if (bend.length() < A.distanceTo(B) * 0.05) {
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(o.root.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(o.F || new THREE.Quaternion());
    bend = c.chain[0].startsWith('arm') ? fwd.negate() : fwd;
  }
  return { at: B.clone().addScaledVector(bend.normalize(), Math.max(0.05, A.distanceTo(B) * 0.9)), joint: B };
}
// two-bone IK: turn the upper and lower bone so the end reaches the target, keeping the elbow or knee bending the same way
function solveIK(c, target, pole = null) {
  const o = c.o, U = nodes.get(o.joints[c.chain[0]]), L = nodes.get(o.joints[c.chain[1]]);
  U.updateWorldMatrix(true, true);
  const A = U.getWorldPosition(new THREE.Vector3()), B = L.getWorldPosition(new THREE.Vector3()), C = c.tip.clone().applyMatrix4(L.matrixWorld);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C); if (l1 < 1e-6 || l2 < 1e-6) return;
  const toT = target.clone().sub(A); let d = toT.length();
  d = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min(l1 + l2 - 1e-4, d));
  const dir = toT.lengthSq() > 1e-10 ? toT.normalize() : C.clone().sub(A).normalize();
  // which way the elbow/knee points now; if the limb is straight, knees go forward and elbows back
  const acDir = C.clone().sub(A).normalize();
  let bend = pole ? pole.clone().sub(A) : B.clone().sub(A); bend.addScaledVector(acDir, -bend.dot(acDir));
  if (bend.length() < l1 * 0.05) {
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(o.root.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(o.F || new THREE.Quaternion());
    bend = c.chain[0].startsWith('arm') ? fwd.negate() : fwd;
  }
  bend.addScaledVector(dir, -bend.dot(dir)); if (bend.lengthSq() < 1e-10) bend.set(0, 0, 1).addScaledVector(dir, -dir.z);
  bend.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const B2 = A.clone().addScaledVector(dir, a).addScaledVector(bend, h), T2 = A.clone().addScaledVector(dir, d);
  const turnTo = (node, from, to) => { // turn a joint in the world so `from` points along `to`
    const q = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
    const wq = node.getWorldQuaternion(new THREE.Quaternion()), pq = node.parent.getWorldQuaternion(new THREE.Quaternion());
    node.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
    node.updateWorldMatrix(false, true);
  };
  turnTo(U, B.clone().sub(A), B2.clone().sub(A));
  const Bn = L.getWorldPosition(new THREE.Vector3()), Cn = c.tip.clone().applyMatrix4(L.matrixWorld);
  turnTo(L, Cn.sub(Bn), T2.clone().sub(Bn));
}
// ---- grab a control and drag it straight away (like pressing G or R in Blender on a Rigify control) ----
//   the box at a hand or foot: the hand or foot follows the mouse and the elbow or knee bends by itself (IK)
//   any other box: drag around it to turn that part
let ctlDrag = null;
function ctlHit(e) {
  if (!ctlGroup.visible || rw.obj || e.button !== 0 || e.shiftKey || fly.on) return null;
  rayFrom(e);
  const picks = []; ctlGroup.traverse((m) => { if (m.userData.ctlPick) picks.push(m); });
  ctlGroup.updateMatrixWorld(true);
  const hits = raycaster.intersectObjects(picks, false);
  // a box at a hand or foot, or a knee/elbow diamond, wins over a ring that passes in front of it
  const rank = (h) => { const c = h.object.userData.ctlOf.userData.ctl; return c.shape === 'box' ? 0 : c.shape === 'pole' ? 1 : c.finger || c.face ? 2 : 3; };
  let best = null; for (const h of hits) if (!best || rank(h) < rank(best)) best = h;
  return best ? best.object.userData.ctlOf : null;
}
function screenOf(v) { const r = canvas.getBoundingClientRect(), p = v.clone().project(activeCam()); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; }
canvas.addEventListener('pointerdown', (e) => {
  if (gizmo.axis && gizmo.mode !== 'rotate') return; // the gizmo's own arrows come first (its turning circles do not: the rig's rings win)
  const g = ctlHit(e); if (!g) return;
  if (gizmo.axis) { gizmo.axis = null; gizmo.dragging = false; }
  e.stopImmediatePropagation(); e.preventDefault();
  const c = g.userData.ctl, o = c.o, cam = activeCam();
  ctlClick(e); // picks the part, like a click
  const n = cam.getWorldDirection(new THREE.Vector3());
  if (c.shape === 'pole') {
    const L = nodes.get(o.joints[c.chain[1]]); L.updateWorldMatrix(true, false);
    ctlDrag = { c, kind: 'pole', end: c.tip.clone().applyMatrix4(L.matrixWorld), g, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().negate(), g.position.clone()), off: null };
  } else if (c.shape === 'box') {
    ikProxy.updateMatrixWorld(true);
    ctlDrag = { c, kind: 'ik', plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().negate(), ikProxy.position), off: null };
  } else if (c.joint === 'root') {
    const node = nodes.get(o.joints.root), at = node.getWorldPosition(new THREE.Vector3());
    ctlDrag = { c, kind: 'move', node, plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -at.y), start: null, startPos: node.position.clone() };
  } else if (c.joint === 'body' && !e.altKey) {
    // the hips (like Rigify's torso): drag to move the body; the feet stay where they are and the knees bend
    // (the legs hang from the root in these rigs, so the root moves and the legs bend back to the feet)
    const node = nodes.get(o.joints.root); node.updateWorldMatrix(true, false);
    ctlDrag = { c, kind: 'hips', node, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().negate(), node.getWorldPosition(new THREE.Vector3())), start: null, startPos: node.position.clone(), pins: footPins(o) };
  } else {
    const node = nodes.get(o.joints[c.joint]); node.updateWorldMatrix(true, false);
    const pivot = node.getWorldPosition(new THREE.Vector3());
    ctlDrag = { c, kind: 'turn', node, pivot, axis: n.clone(), sp: screenOf(pivot), a0: null, q0: node.getWorldQuaternion(new THREE.Quaternion()), pins: c.joint === 'body' ? footPins(o) : null };
  }
  ctlDrag.x = e.clientX; ctlDrag.y = e.clientY; ctlDrag.moved = false;
  orbit.enabled = false; canvas.setPointerCapture(e.pointerId); downAt = null;
}, { capture: true });
canvas.addEventListener('pointermove', (e) => {
  if (!ctlDrag) {
    // show which control is under the mouse
    if (e.buttons === 0 && ctlGroup.visible && !rw.obj) canvas.style.cursor = ctlHit(e) ? 'grab' : '';
    return;
  }
  const d = ctlDrag;
  if (!d.moved) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return; d.moved = true; pushUndo(); canvas.style.cursor = 'grabbing'; }
  rayFrom(e);
  if (d.kind === 'pole') {
    const p = raycaster.ray.intersectPlane(d.plane, new THREE.Vector3()); if (!p) return;
    if (!d.off) d.off = d.g.position.clone().sub(p);
    d.g.position.copy(p).add(d.off);
    solveIK(d.c, d.end, d.g.position);
  } else if (d.kind === 'ik') {
    const p = raycaster.ray.intersectPlane(d.plane, new THREE.Vector3()); if (!p) return;
    if (!d.off) d.off = ikProxy.position.clone().sub(p);
    ikProxy.position.copy(p).add(d.off); ikProxy.updateMatrixWorld(true);
    solveIK(d.c, ikProxy.position);
  } else if (d.kind === 'move' || d.kind === 'hips') {
    const p = raycaster.ray.intersectPlane(d.plane, new THREE.Vector3()); if (!p) return;
    if (!d.start) d.start = p.clone();
    const delta = p.clone().sub(d.start);
    // the move is in the world; the root may sit in a turned or scaled parent
    const par = d.node.parent; par.updateWorldMatrix(true, false);
    const local = par.worldToLocal(par.getWorldPosition(new THREE.Vector3()).add(delta)).sub(par.worldToLocal(par.getWorldPosition(new THREE.Vector3())));
    d.node.position.copy(d.startPos).add(local);
  } else {
    const ang = Math.atan2(e.clientY - d.sp.y, e.clientX - d.sp.x);
    if (d.a0 === null) d.a0 = Math.atan2(d.y - d.sp.y, d.x - d.sp.x);
    // the part turns the same way the mouse goes round it (the view looks along d.axis, into the screen)
    const q = new THREE.Quaternion().setFromAxisAngle(d.axis, ang - d.a0);
    const pq = d.node.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    d.node.quaternion.copy(pq.multiply(q.multiply(d.q0.clone())));
  }
  d.node && d.node.updateWorldMatrix(false, true);
  if (d.pins) keepFeet(d.pins);
});
// the feet stay planted while the body above them moves or turns (the legs bend to reach them, like IK feet in Blender)
function footPins(o) {
  const pins = [];
  for (const c of limbChains(o)) {
    if (!/^leg/.test(c.chain[0])) continue;
    const L = nodes.get(o.joints[c.chain[1]]); if (!L) continue; L.updateWorldMatrix(true, false);
    const foot = nodes.get(o.joints['foot' + c.chain[0].slice(3)]);
    pins.push({ c, target: c.tip.clone().applyMatrix4(L.matrixWorld), pole: poleOf(c).at, foot, fq: foot ? foot.getWorldQuaternion(new THREE.Quaternion()) : null });
  }
  return pins.length ? pins : null;
}
function keepFeet(pins) {
  for (const pin of pins) {
    solveIK(pin.c, pin.target, pin.pole);
    if (pin.foot) {
      const pq = pin.foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      pin.foot.quaternion.copy(pq.multiply(pin.fq.clone())); pin.foot.updateWorldMatrix(false, true);
    }
  }
}
window.addEventListener('pointerup', () => {
  if (!ctlDrag) return;
  const d = ctlDrag; ctlDrag = null; orbit.enabled = true; canvas.style.cursor = '';
  if (!d.moved) return;
  const o = d.c.o, ids = d.kind === 'ik' || d.kind === 'pole' ? d.c.chain.map((n) => o.joints[n]) : d.kind === 'move' || d.kind === 'hips' ? [o.joints.root] : [o.joints[d.c.joint]];
  if (d.pins) for (const pin of d.pins) { for (const n of pin.c.chain) ids.push(o.joints[n]); if (pin.foot) ids.push(o.joints['foot' + pin.c.chain[0].slice(3)]); }
  if (state.autoKey) { saveKey(state.frame, ids); firstKeyHint(); } else changed();
});
// the 👁️ Show menu opens just under its button (the bar itself may scroll sideways)
$('showMenu').addEventListener('toggle', () => { const m = $('showMenu'); if (!m.open) return; const r = m.querySelector('summary').getBoundingClientRect(), list = m.querySelector('.show-list'); list.style.top = (r.bottom + 4) + 'px'; list.style.left = Math.min(r.left, window.innerWidth - 220) + 'px'; });
document.addEventListener('pointerdown', (e) => { const m = $('showMenu'); if (m.open && !m.contains(e.target)) m.open = false; });
$('btnBind').onclick = () => bindToBones();
$('armEdit').onclick = () => { const o = selObj(); if (o && o.type === 'armature') startBoneEdit(o); };
$('btnBonesEdit') && ($('btnBonesEdit').onclick = () => editBonesOf(selObj()));
$('armFit').onclick = () => { const o = selObj(); if (o && o.type === 'armature') { startBoneEdit(o); boneAuto(); } };
$('bonesToggle').onchange = (e) => { boneView.all = e.target.checked; refreshBones(); };
$('addBones').onclick = () => {
  const box = $('armChoices'); box.innerHTML = '';
  for (const [group, types] of RIG_GROUPS) {
    const h = document.createElement('div'); h.className = 'rig-group'; h.textContent = group; box.appendChild(h);
    for (const t of types) {
      const b = document.createElement('button'); b.className = 'start-item';
      b.innerHTML = `<span class="ico">${RIG_TYPES[t].icon}</span><span><b>${RIG_TYPES[t].label}</b><small>${RIG_TYPES[t].long}</small></span>`;
      b.onclick = () => { $('armModal').hidden = true; addArmature(t); };
      box.appendChild(b);
    }
  }
  const o = selObjs().length === 1 ? selObjs()[0] : null;
  $('armFor').textContent = canHoldBones(o) ? 'The bones will be put inside "' + o.name + '" and fitted to it.' : 'Tip: pick an object first and the bones are put inside it, fitted to its shape.';
  $('armModal').hidden = false;
};
$('armCancel').onclick = () => { $('armModal').hidden = true; };

// ---- the 🦴 Rig box in the right panel ----
// the rig menu, in groups (Human: no fingers, 2, 5, 5 + face; each animal: plain or with a face)
function rigOptions() {
  return RIG_GROUPS.map(([g, ts]) => `<optgroup label="${g}">` + ts.map((t) => `<option value="${t}">${RIG_TYPES[t].icon} ${RIG_TYPES[t].long}</option>`).join('') + '</optgroup>').join('');
}
$('rigType').innerHTML = rigOptions();
function updateRigBox(obj) {
  const arm = obj.data.armature, rigged = !!(arm && arm.points);
  $('rigStartRow').hidden = rigged; $('rigEditRow').hidden = !rigged;
  $('jtOld').hidden = rigged;
  if (rigged) $('rigInfo').textContent = 'Rigged with the ' + RIG_TYPES[arm.type].label.toLowerCase() + ' rig (' + Object.keys(obj.joints).length + ' bones). Its ready-made moves are in 🏃 Moves. Click any part of the body to pose it.';
  else {
    $('rigInfo').textContent = obj.kind === 'object' ? 'This is an object. To make it move like a body, give it a rig: pick a type, then place the bones step by step.' : 'The app found these joints by itself (' + obj.scanLabel + '). For better bending, give it a rig and place the bones yourself.';
    $('rigType').value = obj.kind !== 'object' && RIG_TYPES[familyOf(obj)] ? familyOf(obj) : $('rigType').value;
  }
}
$('rigSculpt').onclick = () => { const o = jtObj(); if (o) sculptModel(o); };
$('btnSculptQuick').onclick = async () => { const o = selObj(); if (!o || o.type !== 'model') return; await sculptModel(o); $('wsSculpt').classList.add('on'); $('wsAnimate').classList.remove('on'); };
$('rigStart').onclick = () => { const o = jtObj(); if (o) startRig(o, $('rigType').value, { fresh: !(o.data.armature && o.data.armature.points) }); };
$('rigEdit').onclick = () => { const o = jtObj(); if (o && o.data.armature) startRig(o, o.data.armature.type); };
$('rigBonesOut').onclick = () => { const o = jtObj(); if (o && o.data.armature && o.data.armature.points) bonesOut(o); };
$('rigRemove').onclick = async () => {
  const o = jtObj(); if (!o) return;
  if (!await ask('Take the rig out? The model becomes an object again, and its moves are removed.', { yes: 'Remove rig', danger: true })) return;
  pushUndo(); o.data = { ...o.data, asObject: true }; delete o.data.armature; await rebuildModelObj(o); toast('Rig removed');
};

function updateJointTool() {
  const obj = jtObj(), sec = $('secJoints');
  sec.hidden = !obj;
  if (!obj) { jtSetMode(null); jtMarkers.clear(); return; }
  updateRigBox(obj);
  if (obj.armature) { jtSetMode(null); jtMarkers.clear(); return; }
  const fam = familyOf(obj), rig = rigFromObject(obj);
  $('jtFamily').value = fam;
  const names = Object.keys(rig.joints);
  if (jt.sel && !names.includes(jt.sel)) jt.sel = null;
  $('jtInfo').textContent = obj.kind === 'object' && !names.length
    ? 'No joints were found. Pick a body type, then add joints: ➕ Add joint, click where it bends, then click the pieces that move with it.'
    : (obj.data.rig && obj.data.rig.joints ? 'Joints set by hand. ' : 'The app found these joints by itself. ') + 'Click one to change it, or add more.';
  const list = $('jtList'); list.innerHTML = '';
  for (const n of names) {
    const b = document.createElement('button'); b.textContent = jointLabel(n) + (rig.joints[n].bone !== undefined ? ' 🦴' : '');
    b.classList.toggle('on', n === jt.sel); b.title = 'Change the ' + jointLabel(n).toLowerCase();
    b.onclick = () => { jt.sel = n === jt.sel ? null : n; jtSetMode(null); if (jt.sel) selectNode(obj.joints[n]); updateJointTool(); };
    list.appendChild(b);
  }
  if (!names.length) list.innerHTML = '<div class="tip">No joints yet.</div>';
  $('jtEdit').hidden = !jt.sel;
  if (jt.sel) {
    const roles = [...new Set([jt.sel, ...jtRoles(fam).filter((r) => !rig.joints[r])])];
    $('jtRole').innerHTML = roles.map((r) => `<option value="${r}">${jointLabel(r)}</option>`).join('') + '<option value="@other">Something else…</option>';
    $('jtRole').value = jt.sel;
    const isUnder = (a, b) => { for (let p = a, i = 0; p && i < 50; p = rig.joints[p] && rig.joints[p].parent, i++) if (p === b) return true; return false; };
    $('jtParent').innerHTML = '<option value="">— the whole thing —</option>' + names.filter((n) => n !== jt.sel && !isUnder(n, jt.sel)).map((n) => `<option value="${n}">${jointLabel(n)}</option>`).join('');
    $('jtParent').value = rig.joints[jt.sel].parent || '';
    const bone = rig.joints[jt.sel].bone !== undefined;
    $('jtParent').disabled = bone; $('jtPieces').hidden = bone || rig.sliced;
    $('jtPivot').textContent = bone ? '🦴 Pick another bone' : '📍 Move bending point';
  }
  const free = jtRoles(fam).filter((r) => !rig.joints[r]);
  $('jtNewRole').innerHTML = free.map((r) => `<option value="${r}">${jointLabel(r)}</option>`).join('') + '<option value="@other">Something else…</option>';
  $('jtAdd').disabled = !!rig.sliced;
  drawJtMarkers();
}
function drawJtMarkers() {
  jtMarkers.clear();
  const obj = jtObj(); if (!obj || $('secJoints').hidden || !$('secJoints').open) return;
  const box = new THREE.Box3().setFromObject(obj.root), r = Math.max(0.015, box.getSize(new THREE.Vector3()).length() * 0.012);
  for (const [n, id] of Object.entries(obj.joints)) {
    if (n === 'root') continue;
    const m = new THREE.Mesh(jtDot, n === jt.sel ? jtMatOn : jtMat); m.renderOrder = 999;
    m.scale.setScalar(n === jt.sel ? r * 1.6 : r); nodes.get(id).getWorldPosition(m.position);
    jtMarkers.add(m);
  }
}
function jtSetMode(mode) {
  jt.mode = mode;
  $('jtDone').hidden = !mode;
  $('jtPivot').classList.toggle('on', mode === 'pivot'); $('jtPieces').classList.toggle('on', mode === 'pieces');
  if (mode === 'pivot') toast('📍 Click on the model where the ' + jointLabel(jt.sel).toLowerCase() + ' bends');
  if (mode === 'pieces') toast('🧩 Click the pieces that move with the ' + jointLabel(jt.sel).toLowerCase() + '. Click one again to give it back to the body. ✅ Done when finished.');
}
// a click on the model while the tool waits for one
async function jointToolClick(hit) {
  const obj = jtObj(); if (!obj || !jt.sel) return;
  const rig = rigFromObject(obj), j = rig.joints[jt.sel]; if (!j) return;
  const model = obj._model;
  if (jt.mode === 'pivot') {
    if (j.bone !== undefined) {
      // the bone nearest to the click
      let best = null, bd = Infinity; model.traverse((b) => { if (b.isBone) { const d = b.getWorldPosition(new THREE.Vector3()).distanceTo(hit.point); if (d < bd) { bd = d; best = b; } } });
      if (best) j.bone = best.userData.rawBone;
    } else j.at = model.worldToLocal(hit.point.clone()).toArray().map((v) => +v.toFixed(5));
    rig.joints[jt.sel] = j;
    await setRig(obj, rig, '📍 Moved. Try a ready-made move to see it bend.');
    if (j.bone === undefined) { jtSetMode('pieces'); }
    updateJointTool(); return;
  }
  if (jt.mode === 'pieces') {
    // which piece was clicked
    let key = null;
    const m = hit.object, tri = hit.faceIndex;
    if (m.userData.srcTri) key = m.userData.srcTri[tri];
    else if (m.userData.rawIndex !== undefined) { const l = islandsOf(m); const is = l && l.find((x) => x.tris.includes(tri)); key = is && is.key; }
    if (!key) { toast('That part cannot be picked on its own (it is one solid piece with the rest)'); return; }
    const had = j.pieces.includes(key);
    for (const n of Object.keys(rig.joints)) if (rig.joints[n].pieces) rig.joints[n].pieces = rig.joints[n].pieces.filter((k) => k !== key);
    if (!had) j.pieces.push(key);
    else if (rig.joints.body && jt.sel !== 'body') rig.joints.body.pieces.push(key);
    await setRig(obj, rig, had ? 'Piece given back' : '🧩 Piece added to the ' + jointLabel(jt.sel).toLowerCase());
    updateJointTool();
  }
}
$('secJoints').addEventListener('toggle', () => { if (!$('secJoints').open) jtSetMode(null); drawJtMarkers(); });
$('jtFamily').onchange = async (e) => {
  const obj = jtObj(); if (!obj) return;
  const rig = obj.data.rig && obj.data.rig.joints ? rigFromObject(obj) : { family: familyOf(obj), face: angleOf(obj.F) };
  rig.family = e.target.value;
  await setRig(obj, rig, '✅ Body type: ' + e.target.selectedOptions[0].text + '. Its ready-made moves changed.');
  updateJointTool();
};
const turnFront = async (a) => {
  const obj = jtObj(); if (!obj) return;
  const rig = obj.data.rig && obj.data.rig.joints ? rigFromObject(obj) : { family: familyOf(obj), face: angleOf(obj.F) };
  rig.face = (rig.face || 0) + a;
  await setRig(obj, rig, a === Math.PI ? '↔️ Front and back swapped' : '↪️ Front turned a quarter');
  updateJointTool();
};
$('jtTurn').onclick = () => turnFront(Math.PI / 2);
$('jtFlip').onclick = () => turnFront(Math.PI);
$('jtPivot').onclick = () => jtSetMode(jt.mode === 'pivot' ? null : 'pivot');
$('jtPieces').onclick = () => jtSetMode(jt.mode === 'pieces' ? null : 'pieces');
$('jtDone').onclick = () => { jtSetMode(null); toast('✅ Done'); };
const askName = async () => {
  const n = prompt('Name of the joint (for example: ear, jaw, trunk):', ''); if (!n) return null;
  return n.trim().replace(/[^\w]+/g, '_').slice(0, 24) || null;
};
$('jtRole').onchange = async (e) => {
  const obj = jtObj(); if (!obj || !jt.sel) return;
  let to = e.target.value; if (to === '@other') to = await askName();
  if (!to || to === jt.sel) { updateJointTool(); return; }
  const rig = rigFromObject(obj);
  if (rig.joints[to]) { toast('There is already a ' + jointLabel(to).toLowerCase()); updateJointTool(); return; }
  rig.joints[to] = rig.joints[jt.sel]; delete rig.joints[jt.sel];
  for (const j of Object.values(rig.joints)) if (j.parent === jt.sel) j.parent = to;
  const was = jt.sel; jt.sel = to;
  pushUndo();
  // its keyframes go with it, like Blender renames a bone's animation along with the bone
  for (const k of keys.values()) { const a = obj.id + '/' + was, b = obj.id + '/' + to; if (k[a]) { k[b] = k[a]; delete k[a]; } }
  obj.data.rig = rig; await rebuildModelObj(obj); toast('✏️ ' + jointLabel(was) + ' is now the ' + jointLabel(to).toLowerCase());
  updateJointTool();
};
$('jtParent').onchange = async (e) => {
  const obj = jtObj(); if (!obj || !jt.sel) return;
  const rig = rigFromObject(obj); rig.joints[jt.sel].parent = e.target.value || null;
  await setRig(obj, rig, '🔗 Changed'); updateJointTool();
};
$('jtDelete').onclick = async () => {
  const obj = jtObj(); if (!obj || !jt.sel) return;
  const rig = rigFromObject(obj), gone = rig.joints[jt.sel];
  delete rig.joints[jt.sel];
  for (const j of Object.values(rig.joints)) if (j.parent === jt.sel) j.parent = gone.parent || null;
  if (gone.pieces && rig.joints.body) rig.joints.body.pieces.push(...gone.pieces);
  const was = jt.sel; jt.sel = null; jtSetMode(null);
  await setRig(obj, rig, '🗑️ ' + jointLabel(was) + ' removed'); updateJointTool();
};
$('jtAdd').onclick = async () => {
  const obj = jtObj(); if (!obj) return;
  let name = $('jtNewRole').value; if (name === '@other') name = await askName(); if (!name) return;
  const rig = rigFromObject(obj);
  if (!obj._model) return;
  if (rig.joints[name]) { toast('It already has that joint'); return; }
  const c = obj._model.worldToLocal(new THREE.Box3().setFromObject(obj._model).getCenter(new THREE.Vector3()));
  // a model with a skeleton: the new joint is a bone (the nearest one to where you click)
  const skinned = Object.values(rig.joints).some((j) => j.bone !== undefined) || (() => { let s = false; obj._model.traverse((m) => { if (m.isSkinnedMesh) s = true; }); return s; })();
  if (skinned) { let b0 = null; obj._model.traverse((b) => { if (b.isBone && !b0) b0 = b; }); if (!b0) return; rig.joints[name] = { bone: b0.userData.rawBone }; }
  else rig.joints[name] = { at: c.toArray(), parent: defaultParent(name, rig.family, rig.joints), pieces: [] };
  jt.sel = name;
  await setRig(obj, rig, '➕ Added');
  updateJointTool(); jtSetMode('pivot');
};
$('jtAuto').onclick = async () => {
  const obj = jtObj(); if (!obj) return;
  if (!obj.data.rig) { toast('These joints are already the ones the app found'); return; }
  if (!(await ask('Forget the joints you set and let the app find them again?', { yes: 'Find again' }))) return;
  pushUndo(); delete obj.data.rig; jt.sel = null; jtSetMode(null);
  await rebuildModelObj(obj); toast('🔄 ' + obj.scanLabel); updateJointTool();
};

// ready-made moves: the list changes with the body type of what is picked
let presetKey = null;
function refreshPresetGrid(chars = []) {
  const fams = [...new Set(chars.map(familyOf))];
  const fam = fams.length === 1 ? fams[0] : 'humanoid';
  const key = fams.length > 1 ? 'mixed' : fam;
  if (key === presetKey) return; presetKey = key;
  const grid = $('presetGrid'); grid.innerHTML = '';
  // with different body types picked together, show the moves they all share
  const list = key === 'mixed' ? presetsFor('humanoid').filter((P) => fams.every((f) => presetsFor(f).some((q) => q.id === P.id))) : presetsFor(fam);
  for (const P of list) {
    const b = document.createElement('button'); b.innerHTML = `<b>${P.emoji}</b>${P.label}`; b.title = P.label + (P.loop ? ' (repeats)' : '');
    b.onclick = () => presetOnSelection(P);
    grid.appendChild(b);
  }
}
refreshPresetGrid();
for (const b of document.querySelectorAll('#repeatSeg button')) b.onclick = () => {
  state.repeat = +b.dataset.n; for (const x of document.querySelectorAll('#repeatSeg button')) x.classList.toggle('on', x === b);
};

// copy / paste / mirror pose
let poseClip = null;
const MIRROR = { armL: 'armR', armR: 'armL', forearmL: 'forearmR', forearmR: 'forearmL', legL: 'legR', legR: 'legL', shinL: 'shinR', shinR: 'shinL' };
// left ↔ right for any joint name: armL ↔ armR, legFL ↔ legFR, leg2L ↔ leg2R, wingL ↔ wingR
function mirrorName(name, have) {
  if (MIRROR[name]) return MIRROR[name];
  const m = name.replace(/L(\d*)$/, 'R$1') !== name ? name.replace(/L(\d*)$/, 'R$1') : name.replace(/R(\d*)$/, 'L$1');
  return have && !have[m] ? name : m;
}
function copyPose() {
  const o = selObj(); if (!isCharacter(o) || multi.length) return;
  poseClip = {}; for (const name of Object.keys(o.joints)) if (name !== 'root') poseClip[name] = charQ(o, name).toArray();
  lastCopied = 'pose';
  toast('📋 Pose copied');
}
function pastePose(mirror = false) {
  if (!poseClip) { toast('Copy a pose first (📋)'); return; }
  const list = selObjs().filter(isCharacter); if (!list.length) return;
  pushUndo();
  for (const o of list) {
    for (const name of Object.keys(o.joints)) {
      if (name === 'root') continue;
      const src = mirror ? mirrorName(name, poseClip) : name;
      if (!poseClip[src]) continue;
      const q = new THREE.Quaternion().fromArray(poseClip[src]);
      if (mirror) { q.y = -q.y; q.z = -q.z; }
      nodes.get(o.joints[name]).quaternion.copy(localFromQ(o, name, q));
    }
    if (state.autoKey) saveKey(state.frame, o.parts.map((p) => p.nodeId));
  }
  changed(); toast(mirror ? '🪞 Flipped pose pasted' : '📥 Pose pasted');
}
$('copyPose').onclick = copyPose;
$('pastePose').onclick = () => pastePose(false);
$('pasteMirror').onclick = () => pastePose(true);

// path
$('pathDraw').onclick = () => (drawingPath ? stopPathDrawing() : startPathDrawing());
$('pathDone').onclick = stopPathDrawing;
const pathUndo = () => { const o = objectById(drawingPath) || selObj(); if (o && o.data.path && o.data.path.length) { o.data.path.pop(); drawPath(); updatePathInfo(); } };
$('pathUndo2').onclick = pathUndo;
$('pathClear').onclick = () => { const o = selObj(); if (!o) return; pushUndo(); delete o.data.path; if (drawingPath) stopPathDrawing(); drawPath(); updatePathInfo(); changed(); };
$('pathGo').onclick = () => {
  const o = selObj(); if (!o) return;
  if (drawingPath) stopPathDrawing();
  try {
    pushUndo();
    const [a, b] = followPath(o, $('pathMove').value, $('pathSpeed').value);
    drawKeyDots(); changed(); toast(`🛤️ Following the path: frames ${a} → ${b}`); setFrame(a); play();
  } catch (err) { undoStack.pop(); updateUndoButtons(); toast('🛤️ ' + err.message); }
};

// faces
for (const E of EXPRESSIONS) {
  const b = document.createElement('button'); b.dataset.expr = E.id; b.innerHTML = `<b>${E.emoji}</b>${E.label}`; b.title = E.label + ' face from this moment';
  b.onclick = () => setFace({ ...expressionFace(E.id), look: 'c' }, true);
  $('exprGrid').appendChild(b);
}
for (const [seg, key, list] of [['eyesSeg', 'eyes', EYES], ['browsSeg', 'brows', BROWS], ['mouthSeg', 'mouth', MOUTHS]]) {
  for (const [v, emoji, label] of list) {
    const b = document.createElement('button'); b.dataset.v = v; b.textContent = emoji + ' ' + label; b.title = label;
    b.onclick = () => setFace({ [key]: v });
    $(seg).appendChild(b);
  }
}
for (const [id, key] of [['fxBlush', 'blush'], ['fxTears', 'tears'], ['fxSweat', 'sweat']]) $(id).onclick = () => {
  const o = selObjs().find(hasFace); if (!o) return; setFace({ [key]: !faceAt(o, state.frame)[key] });
};
for (const b of document.querySelectorAll('#lookPad button')) b.onclick = () => setFace({ look: b.dataset.look });
$('eyeColor').onchange = (e) => setFace({ eye: e.target.value });
$('eyeColorOff').onclick = () => setFace({ eye: null });
$('faceNormal').onclick = () => { setFace({ ...DEFAULT_FACE }, true); toast('↩️ Normal face from frame ' + state.frame); };
$('autoTalk').onclick = () => {
  const list = selObjs().filter(hasFace); if (!list.length) return;
  pushUndo(); autoTalk(list, state.frame, +$('talkSecs').value || 2);
  evaluate(state.frame); drawKeyDots(); changed();
  toast(sound.loaded ? '🗣️ Talking, following your sound' : '🗣️ Talking added');
};
$('autoBlink').onclick = () => {
  const list = selObjs().filter(hasFace); if (!list.length) return;
  pushUndo(); autoBlink(list); evaluate(state.frame); drawKeyDots(); changed(); toast('😌 Blinks added over the whole animation');
};
$('faceClear').onclick = () => {
  const list = selObjs().filter(hasFace); if (!list.length) return;
  pushUndo(); for (const o of list) o.data.faceKeys = []; evaluate(state.frame); drawKeyDots(); updateFaceUI(); changed(); toast('🗑️ Face changes removed');
};
let picFor = 'face';
$('facePicBtn').onclick = () => { picFor = 'face'; $('filePic').click(); };
$('shirtPicBtn').onclick = () => { picFor = 'shirt'; $('filePic').click(); };
$('shirtPicOff').onclick = () => { const o = selObj(); if (o) { setShirtPicture(o, null); changed(); } };
$('filePic').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const url = await shrinkPicture(f, 512);
  if (picFor === 'face') { setFace({ pic: url }); toast('🖼️ Picture on face from frame ' + state.frame + '. "Normal face" takes it off.'); }
  else if (picFor === 'shirt') { const o = selObj(); if (o) { setShirtPicture(o, url); changed(); } }
};
// Roblox-style clothes: a Shirt picture and a Pants picture made on the 585×559 clothing template
async function setClothes(o, shirt, pants) {
  if (!o || o.type !== 'blocky') { toast('Pick a Roblox-style guy first.'); return; }
  pushUndo(); o.data = { ...o.data, shirt, pants };
  await applyClothes(o); changed();
}
for (const which of ['shirt', 'pants']) {
  $('rbx_' + which).onclick = () => { const o = selObj(); if (!o || o.type !== 'blocky') { toast('Pick a Roblox-style guy first.'); return; } $('fileClothes').dataset.which = which; $('fileClothes').click(); };
}
$('fileClothes').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const o = selObj(); if (!o) return;
  const url = await fileToDataURL(f), which = $('fileClothes').dataset.which;
  await setClothes(o, which === 'shirt' ? url : o.data.shirt || null, which === 'pants' ? url : o.data.pants || null);
  toast(which === 'shirt' ? '👕 Shirt on! It covers the body and arms.' : '👖 Pants on! They cover the legs and the bottom of the body.');
};
$('rbx_off').onclick = () => setClothes(selObj(), null, null);
$('rbx_template').onclick = () => { const a = document.createElement('a'); a.href = blankTemplate(); a.download = 'clothing-template.png'; a.click(); toast('📄 Blank template saved. Paint on it, then load it with "Shirt" or "Pants".'); };
$('rbx_outfit').innerHTML = '<option value="">👔 Ready-made outfit…</option>' + Object.entries(OUTFITS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
$('rbx_outfit').onchange = async (e) => {
  const id = e.target.value; e.target.value = ''; if (!id) return;
  const pic = outfitPictures(id); await setClothes(selObj(), pic.shirt, pic.pants);
};
$('hairColor').oninput = (e) => {
  const o = selObj(); if (!o || !hasFace(o)) return;
  o.data = { ...o.data, hairColor: e.target.value }; dressUp(o); repick(o); changed();
};
$('hairSwatches').innerHTML = HAIR_COLORS.map((c) => `<button class="swatch" data-c="${c}" style="background:${c}" title="Hair colour"></button>`).join('');
$('hairSwatches').onclick = (e) => { const c = e.target.dataset && e.target.dataset.c; if (!c) return; $('hairColor').value = c; $('hairColor').oninput({ target: { value: c } }); };

// camera moves
for (const M of CAM_MOVES) {
  const b = document.createElement('button'); b.innerHTML = `<b>${M.emoji}</b>${M.label}`; b.title = M.label;
  b.onclick = () => {
    try {
      pushUndo();
      const follow = objectById($('camFollow').value);
      const [a, z] = cameraMove(M.id, +$('camSecs').value, state.frame, follow);
      drawKeyDots(); changed(); toast(`${M.emoji} ${M.label}: frames ${a} → ${z}`); setView('shot'); setFrame(a); play();
    } catch (err) { undoStack.pop(); updateUndoButtons(); toast(err.message); }
  };
  $('camGrid').appendChild(b);
}
function refreshFollowList() {
  const sel = $('camFollow'), v = sel.value; sel.innerHTML = '';
  for (const o of objects.filter((x) => x.type !== 'block')) { const op = document.createElement('option'); op.value = o.id; op.textContent = o.name; sel.appendChild(op); }
  if ([...sel.options].some((o) => o.value === v)) sel.value = v;
}
$('pickCamera').onclick = () => { selectNode('camera'); const d = $('secCamera'); d.open = true; };

// look & skin
$('partColor').oninput = (e) => {
  const o = selObj(); if (!o || o.type !== 'blocky') return;
  const p = partName(); setBlockyColor(o, colorKey(p === 'root' ? 'body' : p), e.target.value);
  if (o.clothes) applyClothes(o); // the clothes sit over the colours, so draw them again
  changed();
};
// ---- 🎨 skin keyframes: the skin can change at a frame and stays that way until the next skin keyframe ----
// o.data.skinBase = the skin before the first skin keyframe; o.data.skinKeys = [[frame, {picture name: picture}]]
const skinImgs = new Map();
function skinImg(url) {
  let e = skinImgs.get(url);
  if (!e) { const img = new Image(); e = { img, ok: false }; img.onload = () => { e.ok = true; }; img.src = url; skinImgs.set(url, e); }
  return e;
}
// the pictures that make up its skin now, as data URLs
function skinUrls(o) {
  if (o.type === 'pixel') return { skin: o.skinCanvas.toDataURL() };
  if (o.type === 'blocky') { if (!o.data.skinFace) drawBlockyFace(o); return { skinFace: o.data.skinFace || o.faceCanvas.toDataURL(), shirt: o.data.shirt || '', pants: o.data.pants || '' }; }
  ownTexturesOnce(o);
  return Object.fromEntries(modelTextures(o).slice(0, 6).map((e, i) => [('t' + i), toCanvasTex(e.tex).toDataURL()]));
}
function ownTexturesOnce(o) { if (!modelTextures(o).every((e) => e.tex.userData.owner === o.id)) ownTextures(o); }
function toCanvasTex(t) {
  if (!(t.image instanceof HTMLCanvasElement)) { const img = t.image; t.image = sheetCanvas(img.width, img.height, img); t.needsUpdate = true; }
  return t.image;
}
// show these pictures on it (true once every picture was ready)
function applySkinUrls(o, urls, force = false) {
  const list = Object.values(urls).filter(Boolean).map(skinImg);
  if (!force && list.some((e) => !e.ok)) return false;
  if (o.type === 'pixel') {
    const e = skinImg(urls.skin); if (!e.ok) return false;
    const N = Math.max(64, e.img.width); o.skinCanvas.width = o.skinCanvas.height = N; // keeps HD skins sharp (setting the size clears it)
    o.skinCanvas.getContext('2d').drawImage(e.img, 0, 0, N, N); composeSkin(o);
  } else if (o.type === 'blocky') {
    o.data = { ...o.data, skinFace: urls.skinFace || undefined, shirt: urls.shirt || null, pants: urls.pants || null };
    drawBlockyFace(o); applyClothes(o);
  } else {
    ownTexturesOnce(o);
    modelTextures(o).slice(0, 6).forEach((e, i) => {
      const u = urls['t' + i]; if (!u) return; const pic = skinImg(u); if (!pic.ok) return;
      const c = toCanvasTex(e.tex); fitTex(e.tex, pic.img.width, pic.img.height); const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(pic.img, 0, 0, c.width, c.height); e.tex.needsUpdate = true;
    });
  }
  return true;
}
function skinIndexAt(o, frame) { let i = -1; (o.data.skinKeys || []).forEach(([f], k) => { if (f <= frame) i = k; }); return i; }
function showSkinAt(o, frame) {
  const i = skinIndexAt(o, frame), sig = i + ':' + (i >= 0 ? o.data.skinKeys[i][0] : 'base') + ':' + o.data.skinKeys.length;
  if (o._skinIdx === sig) return;
  const urls = i >= 0 ? o.data.skinKeys[i][1] : o.data.skinBase;
  if (urls && applySkinUrls(o, urls)) o._skinIdx = sig;
}
// after the skin editor: 'key' = from this frame on, 'all' = the whole video
function finishSkinEdit(o, how, before) {
  if (how === 'key') {
    pushUndo();
    const now = skinUrls(o), f = state.frame;
    const keysList = o.data.skinKeys || [];
    const base = o.data.skinBase || before;
    o.data = { ...o.data, skinBase: base, skinKeys: keysList.filter(([k]) => k !== f).concat([[f, now]]).sort((a, b) => a[0] - b[0]) };
    for (const u of [base, ...o.data.skinKeys.map((k) => k[1])]) for (const v of Object.values(u)) if (v) skinImg(v);
    o._skinIdx = undefined; changed(); drawKeyDots();
    toast(`🎬 Skin keyframe on frame ${f}: it looks like this from here until the next skin keyframe.`, 5000);
  } else if (how === 'all' && o.data.skinKeys) {
    pushUndo();
    const d = { ...o.data }; delete d.skinKeys; delete d.skinBase; o.data = d; o._skinIdx = undefined; changed(); drawKeyDots();
    toast('🎨 This skin is now used for the whole video (the skin keyframes were taken away).', 5000);
  }
}
$('btnSkinEdit').onclick = () => {
  const o = selObj(); if (!o || o.type !== 'pixel') return;
  const before = skinUrls(o);
  openSkinEditor(o, (final, key, how) => { composeSkin(o); if (final) { if (how !== 'key' || !o.data.skinKeys) o.data.skin = o.skinCanvas.toDataURL(); changed(); finishSkinEdit(o, how, before); } }, styleOf(o));
};
// 🎨 Roblox guy: the face, the shirt and the pants, section by section
const loadPic = (url) => new Promise((res) => { if (!url) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
const sheetCanvas = (w, h, img) => { const c = document.createElement('canvas'); c.width = w; c.height = h; if (img) c.getContext('2d').drawImage(img, 0, 0, w, h); return c; };
const SIDE6 = (part, names) => names.map((n) => part + ' – ' + n);
function clothesSections(which) {
  const sec = (rects, names) => rects.map((r, i) => [names[i], ...r, true]);
  const torso = sec(TORSO, SIDE6(which === 'shirt' ? 'Body' : 'Hips', ['left side', 'right side', 'top', 'bottom', 'front', 'back']));
  const limb = which === 'shirt' ? 'arm' : 'leg';
  return [...torso, ...sec(RBX_RIGHT, SIDE6('Right ' + limb, ['inside', 'outside', 'top', 'bottom', 'front', 'back'])), ...sec(RBX_LEFT, SIDE6('Left ' + limb, ['outside', 'inside', 'top', 'bottom', 'front', 'back']))];
}
$('btnSkinEditR').onclick = async () => {
  const o = selObj(); if (!o || o.type !== 'blocky') return;
  const before = skinUrls(o);
  const [faceImg, shirtImg, pantsImg] = await Promise.all([loadPic(o.data.skinFace), loadPic(o.data.shirt), loadPic(o.data.pants)]);
  // the face as it is now (its first look is kept, so it can always be brought back)
  if (!o.data.skinFaceOriginal) { drawBlockyFace(o); o.data.skinFaceOriginal = o.faceCanvas.toDataURL(); }
  const fs = Math.max(128, (faceImg || o.faceCanvas).width); const face = sheetCanvas(fs, fs, faceImg || o.faceCanvas);
  const blank = sheetCanvas(585, 559).toDataURL();
  const shirt = sheetCanvas(585, 559, shirtImg), pants = sheetCanvas(585, 559, pantsImg);
  if (o.data.shirtOriginal === undefined) o.data.shirtOriginal = o.data.shirt || null;
  if (o.data.pantsOriginal === undefined) o.data.pantsOriginal = o.data.pants || null;
  let wait = null;
  const live = (key) => {
    // show the change on the guy (clothes a little later, they are big pictures)
    if (key === 'face') { o.data.skinFace = face.toDataURL(); drawBlockyFace(o); return; }
    clearTimeout(wait); wait = setTimeout(() => { o.data = { ...o.data, [key]: (key === 'shirt' ? shirt : pants).toDataURL() }; applyClothes(o); }, 150);
  };
  openSkinEditor({
    name: o.name,
    sheets: [
      { key: 'face', label: '🙂 Face', canvas: face, baseW: 128, original: o.data.skinFaceOriginal, clearTo: o.data.colors.head,
        sections: [['Whole face', 0, 0, 128, 128], ['Eyes', 14, 28, 100, 44], ['Right eye', 14, 28, 50, 44], ['Left eye', 64, 28, 50, 44], ['Mouth', 22, 72, 84, 40]],
        quick: { '🙂 Whole face': 'Whole face', '👀 Eyes': 'Eyes', '👄 Mouth': 'Mouth' } },
      { key: 'shirt', label: '👕 Shirt', canvas: shirt, original: o.data.shirtOriginal || blank, clearTo: 'clear', sections: clothesSections('shirt'),
        quick: { '👕 Front': 'Body – front', '🔙 Back': 'Body – back', '💪 Right arm': 'Right arm – front', '💪 Left arm': 'Left arm – front' } },
      { key: 'pants', label: '👖 Pants', canvas: pants, original: o.data.pantsOriginal || blank, clearTo: 'clear', sections: clothesSections('pants'),
        quick: { '🦵 Right leg': 'Right leg – front', '🦵 Left leg': 'Left leg – front' } },
    ],
  }, (final, key, how) => {
    if (key) live(key);
    if (final) { clearTimeout(wait); o.data = { ...o.data, skinFace: face.toDataURL(), shirt: shirt.toDataURL(), pants: pants.toDataURL() }; drawBlockyFace(o); applyClothes(o); changed(); if (how === 'all' || !how) toast('🎨 Skin saved'); finishSkinEdit(o, how, before); }
  });
};
// 🎨 a model (General mode): the pictures its materials are painted with, split into the parts that use them
function modelTextures(o) {
  const list = [], seen = new Map();
  o.root.traverse((m) => {
    if (!m.isMesh) return;
    for (const mat of [].concat(m.userData.realMat || m.material)) { // (while the rig is shown see-through, the real look is kept aside)
      const t = mat && mat.map, im = t && t.image; if (!im || !im.width || !(im instanceof HTMLImageElement || im instanceof HTMLCanvasElement || (self.ImageBitmap && im instanceof ImageBitmap) || (self.OffscreenCanvas && im instanceof OffscreenCanvas))) continue;
      if (!seen.has(t)) { seen.set(t, { tex: t, meshes: [] }); list.push(seen.get(t)); }
      seen.get(t).meshes.push(m);
    }
  });
  return list;
}
// the parts of a picture: each piece of the model that uses it, found from its UV map (like Blender's UV islands)
// boxes made from Minecraft model files know which part of the picture each of their 6 sides uses
function boxSides(entry, w, h) {
  const out = [], seen = new Set();
  const nice = (n) => n.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  for (const m of entry.meshes) for (const [side, x, y, sw, sh] of m.userData.skinSides || []) {
    const r = [Math.round(x * w), Math.round(y * h), Math.max(1, Math.round(sw * w)), Math.max(1, Math.round(sh * h))], k = r.join();
    if (seen.has(k)) continue; seen.add(k);
    out.push([nice(m.userData.skinPart || 'Part') + ' – ' + side, ...r]);
  }
  return out;
}
function uvSections(entry, w, h) {
  const out = [];
  for (const m of entry.meshes) {
    const g = m.geometry, uv = g.attributes.uv; if (!uv) continue;
    const idx = g.index ? g.index.array : [...Array(uv.count).keys()];
    const parent = new Int32Array(uv.count).map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const join = (x, y) => { x = find(x); y = find(y); if (x !== y) parent[y] = x; };
    for (let i = 0; i < idx.length; i += 3) { join(idx[i], idx[i + 1]); join(idx[i], idx[i + 2]); }
    // corners split at a seam but on the same spot of the picture belong to the same island
    const spot = new Map();
    for (let i = 0; i < uv.count; i++) { const k = Math.round(uv.getX(i) * 2048) + ',' + Math.round(uv.getY(i) * 2048); if (spot.has(k)) join(spot.get(k), i); else spot.set(k, i); }
    const boxes = new Map();
    for (let i = 0; i < uv.count; i++) {
      const r = find(i), u = uv.getX(i) - Math.floor(uv.getX(i)), v = uv.getY(i) - Math.floor(uv.getY(i));
      const x = u * w, y = (entry.tex.flipY ? 1 - v : v) * h;
      const b = boxes.get(r) || [x, y, x, y, 0]; boxes.set(r, [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y), b[4] + 1]);
    }
    for (const b of boxes.values()) if ((b[2] - b[0]) * (b[3] - b[1]) > w * h * 0.002) out.push(b);
  }
  out.sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
  return out.slice(0, 40).map((b, i) => ['Part ' + (i + 1), Math.floor(b[0]), Math.floor(b[1]), Math.max(1, Math.ceil(b[2] - b[0])), Math.max(1, Math.ceil(b[3] - b[1]))]);
}
// edits are kept in the project and put back on the model each time it is loaded
// each thing gets its own copy of its skin pictures (two villagers share one picture until one of them is painted)
function ownTextures(o) {
  const copies = new Map();
  o.root.traverse((m) => {
    if (!m.isMesh) return;
    const own = (mat) => {
      if (!mat || !mat.map || !mat.map.image || !mat.map.image.width) return mat;
      let t = copies.get(mat.map);
      if (!t) {
        const img = mat.map.image, c = sheetCanvas(img.width, img.height, img);
        t = mat.map.clone(); t.source = new THREE.Source(c); t.userData = { owner: o.id }; t.needsUpdate = true; copies.set(mat.map, t);
      }
      const nm = mat.clone(); nm.map = t; return nm;
    };
    const fix = (v) => (Array.isArray(v) ? v.map(own) : own(v));
    if (m.userData.realMat) m.userData.realMat = fix(m.userData.realMat); else m.material = fix(m.material);
  });
}
// a skin picture that was made more detailed (HD): give it the new size on the GPU (it stays sharp, not blurred)
function fitTex(tex, w, h, was) {
  const c = tex.image; if (!c) return;
  if (c instanceof HTMLCanvasElement && (c.width !== w || c.height !== h)) { was = c.width; c.width = w; c.height = h; tex.dispose(); }
}
// 🟩 pixel art or ✏️ hand-drawn look for a skin (Minecraft guys, mobs and models with skin pictures)
function applySkinStyle(o) {
  if (o.type === 'pixel') { composeSkin(o); return; }
  if (!o.data.skinStyle) return; // never chosen: it keeps the look it came with
  for (const e of modelTextures(o)) if (e.tex.image && e.tex.image.width) skinLook(e.tex, o.data.skinStyle);
}
const styleOf = (o) => ({ get: () => o.data.skinStyle || (o.type === 'pixel' || o.type === 'mob' ? 'pixel' : 'drawn'), set: (v) => { o.data = { ...o.data, skinStyle: v }; applySkinStyle(o); changed(); } });
// a skin picture made big and smooth (✏️ hand-drawn skins), as a data URL
function smoothSkinURL(url, size = 1024) {
  return loadPic(url).then((img) => {
    if (!img || img.width >= size) return url;
    // smooth only the first ×2 (soft edges), then sharp: clear "smooth pixels", not blur
    const k1 = Math.min(2, size / img.width), a = document.createElement('canvas'); a.width = Math.round(img.width * k1); a.height = Math.round(img.height * k1);
    const ga = a.getContext('2d'); ga.imageSmoothingQuality = 'high'; ga.drawImage(img, 0, 0, a.width, a.height);
    const c = document.createElement('canvas'); c.width = size; c.height = Math.round(img.height * size / img.width);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(a, 0, 0, c.width, c.height); return c.toDataURL();
  });
}
function applyModelPaint(o) {
  if (!o.data.paint) return;
  ownTextures(o);
  modelTextures(o).forEach((e, i) => {
    const url = o.data.paint['t' + i]; if (!url) return;
    loadPic(url).then((img) => { if (!img) return; const c = sheetCanvas(img.width, img.height, img); const old = e.tex.image; if (o.data.skinStyle) skinLook(e.tex, o.data.skinStyle); e.tex.image = c; if (old && old.width !== c.width) { e.tex.dispose(); fitTex(e.tex, c.width, c.height, old.width); } e.tex.needsUpdate = true; });
  });
}
$('btnSkinEditM').onclick = () => {
  const o = selObj(); if (!o) return;
  const list = modelTextures(o);
  if (!list.length) { toast(o.type === 'mob' ? 'This one has plain colours, no skin picture (the real Minecraft skin needs internet). Turn on real textures, add it again, then edit its skin.' : 'This model has no skin pictures: it is painted with plain colours. Use 🖼️ Texture to change them.', 6000); return; }
  const before = skinUrls(o);
  const own = modelTextures(o);
  o.data.paintOriginal = o.data.paintOriginal || {};
  const sheets = own.slice(0, 6).map((e, i) => {
    const img = e.tex.image, c = sheetCanvas(img.width, img.height, img);
    if (!o.data.paintOriginal['t' + i]) o.data.paintOriginal['t' + i] = c.toDataURL();
    e.tex.image = c; e.tex.needsUpdate = true; // the model shows the edits straight away
    const sides = boxSides(e, c.width, c.height);
    const secs = [['Whole picture', 0, 0, c.width, c.height], ...(sides.length ? sides : uvSections(e, c.width, c.height))];
    const quick = { '🖼️ Whole skin': 'Whole picture' };
    const face = secs.find((x) => /^head( 1)? – front$/i.test(x[0]));
    if (face) { face[0] = 'Face (' + face[0] + ')'; quick['🙂 Face'] = face[0]; }
    for (const [lab, re] of [['👕 Body front', /^body( 1)? – front$/i], ['🔙 Body back', /^body( 1)? – back$/i]]) { const f = secs.find((x) => re.test(x[0])); if (f) quick[lab] = f[0]; }
    return { key: 't' + i, label: own.length > 1 ? '🖼️ Picture ' + (i + 1) : '🧍 Skin', canvas: c, original: o.data.paintOriginal['t' + i], sections: secs, tex: e.tex, quick };
  });
  openSkinEditor({ name: o.name, sheets }, (final, key, how) => {
    if (key) { const sh = sheets.find((x) => x.key === key); sh.tex.needsUpdate = true; }
    if (final) { if (how !== 'key' || !o.data.skinKeys) o.data = { ...o.data, paint: Object.fromEntries(sheets.map((sh) => [sh.key, sh.canvas.toDataURL()])) }; changed(); if (how !== 'key') toast('🎨 Skin pictures saved'); finishSkinEdit(o, how, before); }
  }, styleOf(o));
};
// the 🎨 Skin button under the name: opens the right skin editor for what is picked
$('btnSkinQuick').onclick = () => {
  const o = selObj(); if (!o) return;
  $('secLook').open = true;
  ({ pixel: $('btnSkinEdit'), blocky: $('btnSkinEditR') }[o.type] || $('btnSkinEditM')).click();
};
$('btnSkinUpload').onclick = () => $('fileSkin').click();
$('fileSkin').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const o = selObj(); if (!o || o.type !== 'pixel') return;
  let url = await fileToDataURL(f);
  const drawn = !(await ask('What kind of skin is this?\n\n🟩 Pixel art: made of little squares, like Minecraft.\n✏️ Hand-drawn: drawn smoothly by hand.', { yes: '🟩 Pixel art', no: '✏️ Hand-drawn', title: 'Pixel art or hand-drawn?' }));
  if (drawn) url = await smoothSkinURL(url);
  o.data = { ...o.data, skinStyle: drawn ? 'drawn' : 'pixel' };
  o.data.skin = url; o.data.skinOriginal = url;
  await setPixelSkin(o, url); repick(o); changed(); toast('🎨 New skin on!' + (o.slim ? ' (slim arms)' : ''));
};
$('btnResetPart').onclick = () => {
  if (!selected) return;
  const o = nodes.get(selected.nodeId), rest = restPose.get(selected.nodeId); if (!o) return;
  pushUndo();
  if (selected.nodeId === 'camera' || selected.nodeId.endsWith('/root')) { o.quaternion.identity(); o.scale.set(1, 1, 1); }
  else if (rest) unpack(o, rest);
  if (state.autoKey) saveKey(); else changed();
};
$('btnDelete').onclick = async () => {
  const list = selObjs(); if (!list.length) return;
  const what = list.length > 1 ? list.length + ' things' : list[0].name;
  pushUndo();
  for (const o of list) removeObject(o);
  selectNode(null);
  toast('🗑️ Deleted ' + what + ' — press Ctrl+Z (↩️ Undo) to bring it back');
};
// ---- groups (Ctrl+G): things that are picked and moved together ----
function groupMembers(o) { return o && o.data.group ? objects.filter((x) => x.data.group === o.data.group) : (o ? [o] : []); }
function groupName(gid) { const o = objects.find((x) => x.data.group === gid); return (o && o.data.groupName) || 'Group'; }
function groupPicked() {
  const list = selObjs();
  if (list.length > 1 && list.some((o) => o.type === 'armature')) { bindToBones(); return; } // bones + things: join them
  if (list.length < 2) { toast('🔗 Pick 2 or more things first (Shift+click them), then press Ctrl+G'); return; }
  pushUndo();
  const used = new Set(objects.map((o) => o.data.groupName).filter(Boolean));
  let n = 1; while (used.has('Group ' + n)) n++;
  const gid = 'g' + Date.now().toString(36);
  for (const o of list) { o.data.group = gid; o.data.groupName = 'Group ' + n; }
  selectMany(list.map((o) => o.id)); changed();
  toast(`🔗 Grouped ${list.length} things as "Group ${n}". Click one to pick the group, click again to pick just that one.`);
}
function ungroupPicked() {
  const list = selObjs().filter((o) => o.data.group);
  if (!list.length) { toast('Nothing picked is in a group'); return; }
  pushUndo();
  const gids = new Set(list.map((o) => o.data.group));
  for (const o of objects) if (gids.has(o.data.group)) { delete o.data.group; delete o.data.groupName; }
  updateSelUI(); changed(); toast('✂️ Ungrouped');
}
$('btnGroup').onclick = groupPicked;
$('btnUngroup').onclick = ungroupPicked;

// ---- F: look at the picked thing ----
function focusPicked() {
  const list = selObjs(); if (!list.length) { toast('Pick something first, then press F'); return; }
  if (state.view !== 'free') setView('free');
  const box = new THREE.Box3(); for (const o of list) box.expandByObject(o.root);
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const dir = editCam.position.clone().sub(orbit.target).normalize();
  orbit.target.copy(c); editCam.position.copy(c).addScaledVector(dir, Math.max(3, size * 1.6)); orbit.update();
}
// jump to the keyframe before / after the red line
function jumpKey(dir) {
  const fr = [...keyFramesShown()].sort((a, b) => a - b);
  const f = dir > 0 ? fr.find((x) => x > state.frame) : fr.reverse().find((x) => x < state.frame);
  if (f === undefined) { toast(dir > 0 ? 'No keyframe after this one' : 'No keyframe before this one'); return; }
  stop(); setFrame(f); updateFaceUI();
}

async function duplicate() {
  const list = selObjs(); if (!list.length) return;
  pushUndo();
  const made = [], newGroup = {};
  for (const o of list) {
    const data = JSON.parse(JSON.stringify(o.data)); data.name = o.name + ' copy'; delete data.path;
    if (data.group) { newGroup[data.group] = newGroup[data.group] || ('g' + Date.now().toString(36) + made.length); data.group = newGroup[data.group]; data.groupName = (data.groupName || 'Group') + ' copy'; }
    const c = await addObject(o.type, data, null, false);
    o.parts.forEach((p, i) => { const src = nodes.get(p.nodeId), dst = c.parts[i] && nodes.get(c.parts[i].nodeId); if (dst) unpack(dst, pack(src)); });
    c.root.position.x += 1.2;
    for (const p of c.parts) restPose.set(p.nodeId, restPose.get(o.parts.find((q) => q.label === p.label)?.nodeId) || pack(nodes.get(p.nodeId)));
    made.push(c.id);
  }
  tracksDirty = true; selectMany(made); changed(); toast('➕ Copied');
}
$('btnDuplicate').onclick = duplicate;

// ===========================================================================
// Adding things / uploads / sound
// ===========================================================================
let addAppear = null; // (the AI says when a new thing appears; people use the red line)
async function addAndPlace(type, data, pos = null) {
  const spot = pos || spawnSpot();
  pushUndo();
  const obj = await addObject(type, data);
  obj.root.position.copy(spot);
  for (const p of obj.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  // brought in partway through the video: its first keyframe is here, and it only appears from this moment
  const at = addAppear ?? state.frame;
  if (at > 0 && type !== 'armature') { obj.data.enters = true; putKey(at, obj.joints.root, pack(obj.root)); }
  tracksDirty = true; changed();
  return obj;
}
// wearable things: one button each
function setWear(o, list) {
  o.data.wear = [...new Set(list)].filter((n) => ACCESSORIES[n]);
  dressUp(o); repick(o); changed();
}
for (const [name, a] of Object.entries(ACCESSORIES)) {
  const b = document.createElement('button'); b.textContent = a.label; b.dataset.wear = name; b.title = 'Put on or take off: ' + a.label.slice(3);
  b.onclick = () => {
    const o = selObj(); if (!o || !hasFace(o)) return;
    pushUndo(); const w = o.data.wear || [];
    setWear(o, w.includes(name) ? w.filter((n) => n !== name) : [...w, name]);
    b.classList.toggle('on', o.data.wear.includes(name));
  };
  $('wearButtons').appendChild(b);
}
for (const [id, hand] of [['holdR', 'R'], ['holdL', 'L']]) {
  const sel = $(id); sel.innerHTML = '<option value="">— nothing —</option>' + ALL_ITEMS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  sel.onchange = () => {
    const o = selObj(); if (!o || !isCharacter(o)) return;
    pushUndo(); setHold(o, state.frame, hand === 'R' && mouthOnly(o) ? 'mouth' : hand, sel.value || null);
    toast(sel.value ? 'Holding it from frame ' + state.frame + ' on. Pick "nothing" on a later frame to put it away.' : 'Empty hand from frame ' + state.frame + '.');
  };
}
$('btnClips').onclick = async () => {
  toast('🔍 Checking every frame…'); await new Promise((r) => setTimeout(r, 50));
  const list = checkClips(0, totalFrames() - 1, 2);
  if (!list.length) { tell('✅ No clipping found. Nothing goes into a wall or into someone else.'); return; }
  const lines = list.slice(0, 12).map((r) => `• Frames ${r.from}–${r.to}: ${r.who}'s ${JOINT_LABEL[r.part] || r.part} goes into ${r.into}`);
  tell('⚠️ Found ' + list.length + ' place(s) where things pass through each other:\n' + lines.join('\n') + (list.length > 12 ? '\n…and more.' : '') + '\nMove the red line to those frames to fix them.');
};
$('addPixel').onclick = () => addAndPlace('pixel', {});
const PERSON_COLORS = [['#d9b48f', '#3d4250'], ['#8fa8c8', '#2c3340'], ['#c98f7a', '#40362c'], ['#a3c48f', '#33402c'], ['#c8b4e0', '#3a3348']];
// a real low-poly person (with hair and clothes); the plain smooth mannequin if the file cannot be loaded
async function addPerson(pos = null, name = null) {
  try { const o = await addRealPerson(null, pos, name); toast('🧍 ' + o.name + ' added with a full bone rig. Pick a move, or click a body part to pose it.'); return o; }
  catch (e) { console.warn('person could not be loaded, using the mannequin', e); return addMannequin(pos, name); }
}
function addMannequin(pos = null, name = null) {
  const n = objects.filter((o) => o.data.builtin === 'mannequin').length, [color, accent] = PERSON_COLORS[n % PERSON_COLORS.length];
  return addAndPlace('model', { builtin: 'mannequin', color, accent, name: name || 'Person ' + (n + 1), armature: { type: 'humanoid', face: 0, points: MANNEQUIN_POINTS, mirror: true } }, pos);
}
$('addPerson').onclick = () => addPerson();
$('addShape').onclick = () => addAndPlace('shape', { shape: $('shapeType').value, color: $('shapeColor').value });
$('addSculpt').onclick = () => openSculpt();
$('addBlocky').onclick = () => addAndPlace('blocky', {});
const REAL_SKIN = { dog: 'Wolf', golem: 'Iron golem', villager: 'Villager', cat: 'Tabby cat', chicken: 'Chicken', spider: 'Spider' };
for (const m of ['dog', 'golem', 'villager', 'cat', 'horse', 'bird', 'chicken', 'fish', 'snake', 'spider', 'bee']) $('add' + m[0].toUpperCase() + m.slice(1)).onclick = async () => {
  if (state.mode === 'general' && ANIMALS[m]) return addRealAnimal(m);
  // in Minecraft mode the game's own mob is used (its real model and skin), as long as there is internet
  const real = (realTexOn || state.mode === 'minecraft') && REAL_SKIN[m] && MOB_SKINS.find((x) => x.label === REAL_SKIN[m]);
  if (real) return addMobSkin(real);
  return addAndPlace('mob', { mob: m });
};

// a real animal, with its bones placed and tied to it by the app (like Blender's metarig + automatic weights)
const animalPoints = new Map();
async function addRealAnimal(m, pos = null) {
  const A = ANIMALS[m];
  toast('🐾 Getting the ' + A.name.toLowerCase() + ' ready…');
  const armature = { type: A.type, face: A.face || 0, mirror: true, points: animalPoints.get(m) };
  let obj;
  try { obj = await addAndPlace('model', { builtin: 'animal', animal: m, name: A.name, armature }, pos); }
  catch (e) { console.error(e); tell('Sorry, the ' + A.name.toLowerCase() + ' could not be loaded.'); return null; }
  if (!armature.points) {
    // first time: read the animal's shape and put the bones where they belong
    const holder = rigHolder(obj); holder.updateMatrixWorld(true);
    const verts = modelVerts(obj), box = new THREE.Box3();
    for (let i = 0; i < verts.length; i += 3) box.expandByPoint(new THREE.Vector3(verts[i], verts[i + 1], verts[i + 2]));
    const fit = autoFit(A.type, verts, box), points = {};
    for (const [id, v] of Object.entries(fit)) points[id] = obj._model.worldToLocal(holder.localToWorld(v.clone())).toArray().map((x) => +x.toFixed(5));
    animalPoints.set(m, points);
    obj.data = { ...obj.data, armature: { ...armature, points } };
    await rebuildModelObj(obj);
    for (const p of obj.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
    tracksDirty = true;
  }
  toast('🐾 ' + A.name + ' added with real bones. Use the moves on the right, or the 🎯 controls.');
  return obj;
}

// ---- 🐾 All mobs: every mob with its real skin (fetched from the official sample pack) ----
async function addMobSkin(entry) {
  let skin = null;
  try { skin = (await officialSkin(entry)).url; } catch (e) { toast('🌐 No internet: ' + entry.label + ' gets plain colours. You can still animate it.'); }
  return addAndPlace('mob', { mob: entry.mob, geo: entry.geo, name: entry.label, skin: skin || undefined });
}
// the Minecraft guy's official skins (Steve, Alex, Zombie…): on the picked guy, or a new one
async function usePlayerSkin(entry, onto) {
  let url;
  try { url = await playerSkin(entry); } catch (e) { toast('🌐 Could not fetch the skin (no internet?)'); return; }
  const o = onto || await addAndPlace('pixel', { name: entry.label });
  o.data.skin = url; o.data.skinOriginal = url; o.name = onto ? o.name : entry.label;
  await setPixelSkin(o, url); repick(o); changed(); toast('🎨 ' + entry.label + ' skin on!');
}
function openMobs(forGuy = null) {
  const box = $('mobChoices'); box.innerHTML = '';
  const section = (title, items, act) => {
    const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
    const grid = document.createElement('div'); grid.className = 'grid'; box.appendChild(grid);
    for (const it of items) {
      const b = document.createElement('button'); b.textContent = it.label;
      b.onclick = async () => { $('mobState').textContent = '⏳ Getting the ' + it.label + ' skin…'; await act(it); $('mobState').textContent = '✅ Added ' + it.label + '. Pick another, or Close.'; };
      grid.appendChild(b);
    }
  };
  const guy = forGuy && forGuy.type === 'pixel' ? forGuy : null;
  section(guy ? 'Skins for ' + guy.name : '🧑 Minecraft guy skins', PLAYER_SKINS, (e) => usePlayerSkin(e, guy));
  if (!guy) for (const g of ['Animals', 'Monsters', 'Village']) section({ Animals: '🐄 Animals', Monsters: '🧟 Monsters', Village: '🏘️ Village' }[g], MOB_SKINS.filter((m) => m.group === g), addMobSkin);
  document.querySelector('.mob-villager').hidden = !!guy;
  $('mobTitle').textContent = guy ? '⛏️ Official skins' : '🐾 All mobs';
  $('mobState').textContent = '';
  $('mobModal').hidden = false;
}
{
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  for (const j of PROFESSIONS) $('mobJob').appendChild(new Option(cap(j), j));
  for (const b of BIOMES) $('mobBiome').appendChild(new Option(cap(b), b));
}
$('mobVillagerGo').onclick = async () => {
  const e = villagerSkin($('mobJob').value, $('mobBiome').value, $('mobZombie').checked);
  $('mobState').textContent = '⏳ Getting the skin…'; await addMobSkin(e); $('mobState').textContent = '✅ Added ' + e.label + '.';
};
$('addMobs').onclick = () => openMobs();
$('btnSkinOfficial').onclick = () => openMobs(selObj());
$('mobCancel').onclick = () => { $('mobModal').hidden = true; };
{
  // every Minecraft block in the Block type list, in groups (face-only pictures like "grass side" are left out)
  const sel = $('blockType'), have = new Set([...sel.options].map((o) => o.value));
  const AS_BLOCK = { hay: 'hayBale', craftingSide: 'craftingTable', furnaceFront: 'furnace', barrel: 'barrelBlock', tntSide: 'tnt', logSide: 'log', grassTop: 'grass' };
  const SKIP = new Set(['grassSide', 'logTop', 'hayTop', 'craftingTop', 'furnaceSide', 'barrelTop', 'doorTop', 'tntTop', 'stoneSlabSide']);
  const groups = {};
  for (const b of MC_BLOCKS) {
    const v = AS_BLOCK[b.id] || b.id;
    if (SKIP.has(b.id) || have.has(v)) continue;
    have.add(v);
    (groups[b.group] = groups[b.group] || []).push(new Option(b.label, v));
  }
  for (const [g, opts] of Object.entries(groups)) { const og = document.createElement('optgroup'); og.label = g; og.dataset.for = 'minecraft'; opts.forEach((o) => og.appendChild(o)); sel.appendChild(og); }
}
$('addBlock').onclick = () => addAndPlace('block', { blockType: $('blockType').value, name: $('blockType').selectedOptions[0].text + ' block' });
$('addUpload').onclick = () => $('fileUpload').click();
$('fileUpload').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) handleFiles(fs); };

// the question after picking a 3D file: an object, or something to rig (and which skeleton)?
$('upRigType').innerHTML = rigOptions();
function askUploadKind(name) {
  return new Promise((res) => {
    $('upFile').textContent = name; $('uploadModal').hidden = false;
    const auto = document.querySelector('input[name=upKind][value=auto]'); if (auto) auto.checked = true;
    const done = (v) => { $('uploadModal').hidden = true; $('upGo').onclick = $('upCancel').onclick = null; res(v); };
    $('upGo').onclick = () => { const k = document.querySelector('input[name=upKind]:checked').value; done({ kind: k, type: $('upRigType').value }); };
    $('upCancel').onclick = () => done(null);
  });
}
$('upRigType').onfocus = $('upRigType').onchange = () => { document.querySelector('input[name=upKind][value=rig]').checked = true; };
const MODEL_EXTS = ['glb', 'gltf', 'vrm', 'fbx', 'obj', 'dae', 'stl', 'ply', '3mf', '3ds'];
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', tga: 'image/x-tga', ktx2: 'image/ktx2', bin: 'application/octet-stream', mtl: 'text/plain' };
const extOf = (n) => n.split('.').pop().toLowerCase();
function bytesToDataURL(bytes, name) {
  let bin = ''; const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  return 'data:' + (MIME[extOf(name)] || 'application/octet-stream') + ';base64,' + btoa(bin);
}
// one or more files picked (or dropped) together: a model with its pictures, a .zip, a skin, sounds
async function handleFiles(list, preset = null) {
  const parts = []; // {name, bytes} or {file}
  for (const f of list) {
    if (extOf(f.name) === 'zip') {
      try {
        const { unzipSync } = await import('../lib/addons/libs/fflate.module.js');
        const all = unzipSync(new Uint8Array(await f.arrayBuffer()));
        for (const [path, bytes] of Object.entries(all)) {
          const name = path.split('/').pop();
          if (!name || path.startsWith('__MACOSX') || name.startsWith('.') || !bytes.length) continue;
          parts.push({ name, bytes });
        }
      } catch (err) { console.error(err); tell('Sorry, this .zip could not be opened.'); return; }
    } else parts.push({ name: f.name, file: f });
  }
  const models = parts.filter((p) => MODEL_EXTS.includes(extOf(p.name)));
  if (!models.length) { for (const p of parts) if (p.file) await handleFile(p.file, preset); else if (!/\.(mtl|bin|jpe?g|png|tga|webp|bmp|ktx2|txt|md)$/i.test(p.name) || extOf(p.name) === 'png' && parts.length === 1) await handleFile(new File([p.bytes], p.name), preset); return; }
  // several different models picked at once (not out of one .zip): bring in each one, one after another
  const base = (n) => n.replace(/\.[^.]+$/, '').toLowerCase();
  const own = models.filter((p) => p.file && extOf(p.name) !== 'bin');
  if (own.length > 1 && own.length === models.filter((p) => extOf(p.name) !== 'bin').length && new Set(own.map((p) => base(p.name))).size === own.length) {
    const extra = parts.filter((p) => p.file && !own.includes(p)).map((p) => p.file);
    for (const m of own) await handleFiles([m.file, ...extra], preset);
    return;
  }
  // the main model: the most useful kind if there are a few (a .glb over a .fbx over an .obj …)
  models.sort((x, y) => MODEL_EXTS.indexOf(extOf(x.name)) - MODEL_EXTS.indexOf(extOf(y.name)));
  const main = models[0];
  const files = {};
  for (const p of parts) {
    if (p === main) continue;
    if (MODEL_EXTS.includes(extOf(p.name)) && extOf(p.name) !== 'bin') continue;
    const bytes = p.bytes || new Uint8Array(await p.file.arrayBuffer());
    files[p.name] = bytesToDataURL(bytes, p.name);
  }
  const mainFile = main.file || new File([main.bytes], main.name);
  for (const p of parts) if (p.file && !MODEL_EXTS.includes(extOf(p.name)) && /^(mp3|wav|ogg|m4a|aac)$/.test(extOf(p.name))) await handleFile(p.file);
  await handleFile(mainFile, preset, Object.keys(files).length ? files : null);
}
async function handleFile(f, preset = null, extra = null) {
  const ext = extOf(f.name);
  const base = f.name.replace(/\.[^.]+$/, '');
  try {
    if (ext === 'png') {
      const url = await fileToDataURL(f);
      const obj = await addAndPlace('pixel', { skin: url, skinOriginal: url, name: base });
      toast('🟩 Skin found! Made a Minecraft guy' + (obj.slim ? ' (slim arms)' : '') + ' with it.');
    } else if (MODEL_EXTS.includes(ext)) {
      if (ext === 'fbx') {
        const head = new Uint8Array(await f.slice(0, 27).arrayBuffer());
        const txt = new TextDecoder().decode(head);
        if (txt.startsWith('Kaydara FBX Binary')) {
          const ver = new DataView(head.buffer).getUint32(23, true);
          if (ver < 7000) { tell(`This FBX file is an old kind (version ${ver}). Please open it in Blender and export it again as FBX (7.4 binary) or, best of all, as .glb.`); return; }
        }
      }
      toast('🔍 Opening ' + f.name + '…');
      const url = await fileToDataURL(f);
      const data = { model: url, format: ['gltf', 'vrm'].includes(ext) ? 'glb' : ext, name: base };
      if (extra) data.files = extra;
      if (ext === 'gltf' && !extra && /"uri"\s*:\s*"(?!data:)/.test(await f.text())) toast('⚠️ This .gltf needs other files (like a .bin or pictures). Pick them all together, or put them in a .zip.', 6000);
      let choice = preset, obj = null;
      if (!choice) {
        // look at it first: a character the app knows (Minecraft or Roblox boxes, or a model with its own skeleton) needs no question
        obj = await addAndPlace('model', { ...data });
        if (obj.kind !== 'object') { selectNode(obj.joints.root); toast('✅ Found: ' + obj.scanLabel + '. It is rigged by itself, so ready-made moves work on it!', 5000); return; }
        choice = await askUploadKind(f.name);
        if (!choice) { removeObject(obj); return; }
        if (choice.kind === 'object') { selectNode(obj.joints.root); obj.data.asObject = true; changed(); toast(obj._pieces && obj._pieces.length ? `📦 Added as an object made of ${obj._pieces.length} pieces. Click a piece to take it out on its own in 🧩 Pieces.` : '📦 Added as an object. You can move, turn and resize it.'); return; }
      } else {
        if (choice.kind === 'object') data.asObject = true;
        obj = await addAndPlace('model', data);
      }
      if (choice.kind === 'rig') { await startRig(obj, choice.type, { fresh: true }); return; }
      // "let the app find the joints" and no skeleton was found: if it is shaped like a person, rig it in one go
      let bones = false, verts = 0; obj._model && obj._model.traverse((m) => { if (m.isBone || m.isSkinnedMesh) bones = true; if (m.isMesh) verts += m.geometry.attributes.position.count; });
      const smooth = !bones && verts > 3000; // a detailed body with no skeleton of its own: skin it (not stiff blocky parts)
      if (choice.kind !== 'object' && (obj.kind === 'object' || (smooth && obj.kind !== 'character')) && await autoRigHuman(obj)) {
        selectNode(obj.joints.root);
        toast('✅ Rigged by itself: bones placed, automatic weights done. Drag the boxes at the hands and feet to pose it. (To move a bone: 🦴 Edit bones.)', 6000);
        return;
      }
      if (choice.kind === 'auto' && obj.kind === 'object' && smooth) {
        // asked to rig it, but the joints were not clear: show the bones where the app thinks they go, so only a check is needed
        const sz = new THREE.Box3().setFromObject(obj.root).getSize(new THREE.Vector3());
        const type = sz.y >= Math.max(sz.x, sz.z) * 0.8 ? 'humanoid' : 'quad';
        await startRig(obj, type, { fresh: true });
        toast('🦴 The app placed the bones as well as it could. Check the dots (move any that are off), then press ✔ Done.', 7000);
        return;
      }
      if (choice.kind === 'object') toast('📦 Added as an object. You can move, turn and resize it.');
      else toast(obj.kind === 'object' ? (obj._pieces && obj._pieces.length ? `📦 It came in as one object made of ${obj._pieces.length} pieces. Click a piece (a door, a window…) to take it out on its own in 🧩 Pieces.` : '📦 No body parts found, so it is an object. To animate it, use 🦴 Rig it step by step on the right.') : '✅ Found: ' + obj.scanLabel + '. Ready-made moves work on it!');
    } else if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'webm'].includes(ext) || f.type.startsWith('audio')) {
      await addSound(f);
    } else if (ext === 'blend') {
      tell('Blender (.blend) files cannot be opened in a web page. In Blender, choose File → Export → glTF 2.0 (.glb), then upload that .glb file here.');
    } else if (['max', 'ma', 'mb', 'c4d', 'skp', 'usdz', 'usd', 'usda', 'usdc', 'abc'].includes(ext)) {
      tell('This kind of file (.' + ext + ') cannot be opened here. Export it from your 3D program as .glb (best) or .fbx, then upload that.');
    } else tell('Please use a 3D model (.glb, .gltf, .fbx, .obj, .dae, .stl, .ply, .3mf, .3ds, .vrm or a .zip with the model and its pictures), a .png skin, or a sound file.');
  } catch (err) {
    console.error(err);
    tell('Sorry, this file could not be opened. Tips: .glb works best. If the model has its own picture files, pick them all together or put them in a .zip. From Blender, use File → Export → glTF 2.0 (.glb).');
  }
}
// ---- sounds under the timeline ----
let selClip = null, selText = null;
async function addSoundURL(url, name, kind = null, start = state.frame / state.fps) {
  const c = await sound.add(url, { name, start, kind });
  ensureLength(Math.ceil((c.start + clipLen(c)) * state.fps));
  selClip = c.id; selText = null; drawLanes(); updateClipUI(); changed();
  return c;
}
async function addSound(f) {
  const url = await fileToDataURL(f);
  const c = await addSoundURL(url, f.name.replace(/\.[^.]+$/, ''));
  toast(c.kind === 'music' && c.bpm ? `🎵 Music added! About ${c.bpm} beats per minute — blue marks on the timeline show the beats.` : '🎵 Sound added at ' + c.start.toFixed(1) + 's');
}
function updateClipUI() {
  const c = sound.byId(selClip);
  $('clipBox').hidden = !c; if (!c) return;
  $('clipName').textContent = `${c.name} · starts ${c.start.toFixed(1)}s · ${clipLen(c).toFixed(1)}s long` + (c.trim || c.len != null ? ` (cut from ${c.buffer.duration.toFixed(1)}s)` : '');
  $('clipKind').value = c.kind; $('clipVol').value = c.volume; $('clipVolNum').textContent = Math.round(c.volume * 100) + '%';
  $('clipFadeIn').value = c.fadeIn || 0; $('clipFadeOut').value = c.fadeOut || 0;
  const colors = { music: '#48c774', voice: '#5fb3ff', sfx: '#ffa94d' }; $('clipBox').style.borderColor = colors[c.kind];
  $('beatInfo').hidden = !(c.kind === 'music' && c.bpm);
  if (c.bpm) $('beatInfo').textContent = `🥁 About ${c.bpm} beats per minute. Press B to jump to the next beat. Moves follow the beat.`;
}
function updateSoundUI() { drawLanes(); updateClipUI(); }
$('soundAdd').onclick = () => $('fileSound').click();
$('fileSound').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { try { await addSound(f); } catch (err) { console.error(err); tell('Sorry, this sound could not be opened. Try an .mp3 or .wav file.'); } } };
$('clipKind').onchange = (e) => { const c = sound.byId(selClip); if (!c) return; sound.setKind(c, e.target.value); updateSoundUI(); changed(); };
let clipEditUndo = null; // one undo step for one slider drag
const clipSlider = (id, set) => {
  $(id).onpointerdown = () => { clipEditUndo = null; };
  $(id).oninput = (e) => { const c = sound.byId(selClip); if (!c) return; if (!clipEditUndo) { pushUndo(); clipEditUndo = true; } set(c, +e.target.value); updateClipUI(); drawLanes(); changed(); };
  $(id).onchange = () => { clipEditUndo = null; };
};
clipSlider('clipVol', (c, v) => { c.volume = v; });
clipSlider('clipFadeIn', (c, v) => { c.fadeIn = v; });
clipSlider('clipFadeOut', (c, v) => { c.fadeOut = v; });
// ✂️ split at the red line, 📄 copy (put right after it)
function splitClip() {
  const c = sound.byId(selClip); if (!c) return;
  const t = state.frame / state.fps;
  if (t <= c.start + 0.05 || t >= c.start + clipLen(c) - 0.05) { toast('✂️ Put the red line on the sound first, then split'); return; }
  pushUndo(); const r = sound.split(c, t); selClip = r.id; updateSoundUI(); changed(); toast('✂️ Cut in two at the red line');
}
function copyClip() {
  const c = sound.byId(selClip); if (!c) return;
  pushUndo(); const n = sound.copy(c); selClip = n.id; ensureLength(Math.ceil((n.start + clipLen(n)) * state.fps)); updateSoundUI(); changed(); toast('📄 Copy put right after it');
}
function splitText() {
  const t = texts.find((x) => x.id === selText); if (!t) return;
  const at = state.frame / state.fps;
  if (at <= t.start + 0.1 || at >= t.start + t.secs - 0.1) { toast('✂️ Put the red line on the words first, then split'); return; }
  pushUndo();
  const right = { ...t, id: 't' + Date.now().toString(36) + Math.floor(Math.random() * 1000), start: +at.toFixed(3), secs: +(t.start + t.secs - at).toFixed(3) };
  t.secs = +(at - t.start).toFixed(3); texts.splice(texts.indexOf(t) + 1, 0, right); selectText(right.id); changed(); toast('✂️ Words cut in two at the red line');
}
function copyText() {
  const t = texts.find((x) => x.id === selText); if (!t) return;
  pushUndo(); const n = { ...t, id: 't' + Date.now().toString(36) + Math.floor(Math.random() * 1000), start: +(t.start + t.secs).toFixed(3) };
  texts.push(n); ensureLength(Math.ceil((n.start + n.secs) * state.fps)); selectText(n.id); changed(); toast('📄 Copy put right after it');
}
$('clipSplit').onclick = splitClip; $('clipCopy').onclick = copyClip;
$('textSplit').onclick = splitText; $('textCopy').onclick = copyText;
$('clipPlay').onclick = () => { const c = sound.byId(selClip); if (c) sound.preview(c); };
$('clipHere').onclick = () => { const c = sound.byId(selClip); if (!c) return; c.start = state.frame / state.fps; ensureLength(Math.ceil((c.start + clipLen(c)) * state.fps)); updateSoundUI(); changed(); };
$('clipRemove').onclick = () => { if (!selClip) return; pushUndo(); sound.remove(selClip); selClip = null; updateSoundUI(); changed(); toast('🗑️ Sound removed'); };
for (const S of SFX) {
  const b = document.createElement('button'); b.textContent = S.emoji + ' ' + S.label; b.title = 'Add the ' + S.label + ' sound at the red line';
  b.onclick = async () => { const c = await addSoundURL(sfxDataURL(S.id), S.label, 'sfx'); sound.preview(c); toast(S.emoji + ' ' + S.label + ' added at ' + c.start.toFixed(1) + 's'); };
  $('sfxGrid').appendChild(b);
}

// record a voice with the microphone, while the animation plays
let recorder = null;
$('recordVoice').onclick = async () => {
  if (recorder) { recorder.stop(); return; }
  let mic;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { tell('The microphone could not be opened. Allow the microphone for this page in your browser and try again.'); return; }
  const startSec = state.frame / state.fps;
  const chunks = []; recorder = new MediaRecorder(mic);
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = async () => {
    mic.getTracks().forEach((t) => t.stop()); recorder = null; stop();
    $('recordVoice').classList.remove('rec'); $('recordVoice').textContent = '🎙️ Record voice';
    try {
      const url = await blobToDataURL(new Blob(chunks, { type: chunks[0] ? chunks[0].type : 'audio/webm' }));
      const n = sound.clips.filter((c) => c.kind === 'voice').length + 1;
      await addSoundURL(url, 'My voice ' + n, 'voice', startSec);
      toast('🎙️ Voice added! Tip: pick a character and press 🗣️ Talk to move its mouth with your voice.');
    } catch (e) { console.error(e); tell('Sorry, the recording could not be used.'); }
  };
  recorder.start();
  $('recordVoice').classList.add('rec'); $('recordVoice').textContent = '⏹️ Stop recording';
  toast('🔴 Recording! Talk now. Press ⏹️ to stop.');
  play();
};

// words on the video
let textStyle = 'title';
for (const S of TEXT_STYLES) {
  const b = document.createElement('button'); b.dataset.style = S.id; b.textContent = S.emoji + ' ' + S.label; b.title = S.label;
  b.onclick = () => { textStyle = S.id; updateTextUI(); const t = texts.find((x) => x.id === selText); if (t) { pushUndo(); t.style = S.id; drawLanes(); changed(); } };
  $('textStyles').appendChild(b);
}
function updateTextUI() {
  for (const b of $('textStyles').querySelectorAll('button')) b.classList.toggle('on', b.dataset.style === textStyle);
  const t = texts.find((x) => x.id === selText);
  $('textAdd').textContent = t ? '✅ Update words' : '➕ Add words';
  $('textRemove').hidden = !t; $('textNew').hidden = !t; $('textSplit').hidden = !t; $('textCopy').hidden = !t;
}
function selectText(id) {
  selText = id; selClip = null;
  const t = texts.find((x) => x.id === id);
  if (t) { $('textInput').value = t.text; $('textSecs').value = t.secs; textStyle = t.style; showTextSize(t.size || 1); }
  updateTextUI(); updateClipUI(); drawLanes();
}
function addText(text, style = 'title', start = state.frame / state.fps, secs = 2, size = 1) {
  const t = { id: 't' + Date.now().toString(36) + Math.floor(Math.random() * 1000), text, style, start, secs, size };
  texts.push(t); ensureLength(Math.ceil((start + secs) * state.fps)); return t;
}
$('textAdd').onclick = () => {
  const text = $('textInput').value.trim(), secs = Math.max(0.5, +$('textSecs').value || 2);
  if (!text && textStyle !== 'subscribe') { toast('📝 Type some words first'); $('textInput').focus(); return; }
  pushUndo();
  const t = texts.find((x) => x.id === selText);
  if (t) { t.text = text; t.secs = secs; t.style = textStyle; t.size = +$('textSize').value || 1; ensureLength(Math.ceil((t.start + secs) * state.fps)); toast('✅ Words updated'); }
  else { const n = addText(text, textStyle, state.frame / state.fps, secs, +$('textSize').value || 1); selText = n.id; toast('📝 Words added. Look in 🎥 Camera view to see them.'); }
  updateTextUI(); drawLanes(); changed();
};
$('textRemove').onclick = () => { const i = texts.findIndex((x) => x.id === selText); if (i >= 0) { pushUndo(); texts.splice(i, 1); } selectText(null); $('textInput').value = ''; changed(); };
$('textNew').onclick = () => { selectText(null); $('textInput').value = ''; $('textInput').focus(); };
// Size slider: makes the words bigger or smaller (live on the picked words, one undo step per drag)
function showTextSize(v) { $('textSize').value = v; $('textSizeNum').textContent = Math.round(v * 100) + '%'; }
let textSizeUndo = null;
$('textSize').onpointerdown = () => { textSizeUndo = null; };
$('textSize').oninput = (e) => {
  const v = +e.target.value; showTextSize(v);
  const t = texts.find((x) => x.id === selText); if (!t) return;
  if (!textSizeUndo) { pushUndo(); textSizeUndo = true; }
  t.size = v; setFrame(state.frame); changed();
};
$('textSize').onchange = () => { textSizeUndo = null; };
updateTextUI();

// drag sounds and words along the timeline
function laneDrag(lane, attr, getItem) {
  let drag = null;
  lane.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.clip'); if (!el) return;
    const item = getItem(el.dataset[attr]); if (!item) return;
    e.preventDefault(); stop();
    if (attr === 'clip') { selClip = item.id; selText = null; updateClipUI(); updateTextUI(); } else selectText(item.id);
    // grab an end to make it shorter or longer (like CapCut), or the middle to move it
    const r = el.getBoundingClientRect(), edge = Math.min(10, r.width / 4);
    const mode = e.clientX - r.left < edge ? 'left' : r.right - e.clientX < edge ? 'right' : 'move';
    drag = { item, x: e.clientX, start: item.start, mode, moved: false, trim: item.trim || 0, len: attr === 'clip' ? clipLen(item) : item.secs };
    lane.setPointerCapture(e.pointerId); drawLanes();
  });
  lane.addEventListener('pointermove', (e) => {
    if (!drag) {
      const el = e.target.closest && e.target.closest('.clip');
      if (el) { const r = el.getBoundingClientRect(), edge = Math.min(10, r.width / 4); lane.style.cursor = e.clientX - r.left < edge || r.right - e.clientX < edge ? 'ew-resize' : ''; } else lane.style.cursor = '';
      return;
    }
    const r = lane.querySelector('.laneIn').getBoundingClientRect();
    const dx = (e.clientX - drag.x) / r.width * ((totalFrames() - 1) / state.fps);
    if (!drag.moved) { if (Math.abs(e.clientX - drag.x) <= 3) return; drag.moved = true; pushUndo(); }
    const snap = (t) => { for (const sn of [state.frame / state.fps, ...sound.beats()]) if (Math.abs(sn - t) < 0.08) return sn; return t; };
    const it = drag.item, isClip = attr === 'clip', MIN = 0.1;
    if (drag.mode === 'move') it.start = +Math.max(0, snap(drag.start + dx)).toFixed(3);
    else if (drag.mode === 'left') {
      // the start moves, the end stays (a sound cannot start before its own beginning)
      let ns = snap(drag.start + dx), d = ns - drag.start;
      d = Math.min(d, drag.len - MIN); d = Math.max(d, -drag.start); if (isClip) d = Math.max(d, -drag.trim);
      it.start = +(drag.start + d).toFixed(3);
      if (isClip) { it.trim = +(drag.trim + d).toFixed(3); it.len = +(drag.len - d).toFixed(3); } else it.secs = +(drag.len - d).toFixed(3);
    } else {
      let ne = snap(drag.start + drag.len + dx), L = ne - drag.start;
      L = Math.max(MIN, L); if (isClip) L = Math.min(L, it.buffer.duration - drag.trim);
      if (isClip) it.len = +L.toFixed(3); else it.secs = +L.toFixed(3);
    }
    drawLanes(); if (isClip) updateClipUI(); else if (it.id === selText) $('textSecs').value = it.secs;
  });
  lane.addEventListener('pointerup', () => {
    if (drag && drag.moved) { const it = drag.item; ensureLength(Math.ceil((it.start + (attr === 'clip' ? clipLen(it) : it.secs)) * state.fps)); changed(); }
    else if (drag) showEditBox(attr === 'clip' ? 'clipBox' : 'textSize'); // a plain click: bring its Volume / Size controls into view
    drag = null;
  });
}
// scroll the left panel to a sound's (or words') controls and make them blink, so they are easy to find
function showEditBox(id) {
  const el = $(id).closest('.clip-box') || $(id).closest('label'); if (!el) return;
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  el.classList.remove('blink'); void el.offsetWidth; el.classList.add('blink');
}
laneDrag($('audioLane'), 'clip', (id) => sound.byId(id));
laneDrag($('textLane'), 'text', (id) => texts.find((x) => x.id === id));

const vp = $('viewport');
vp.addEventListener('dragover', (e) => { e.preventDefault(); $('dropHint').hidden = false; });
vp.addEventListener('dragleave', () => { $('dropHint').hidden = true; });
vp.addEventListener('drop', (e) => { e.preventDefault(); $('dropHint').hidden = true; handleFiles([...e.dataTransfer.files]); });

function fileToDataURL(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
}
function shrinkPicture(file, max) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src); res(c.toDataURL('image/png'));
    };
    img.onerror = rej; img.src = URL.createObjectURL(file);
  });
}

$('showGround').onchange = (e) => { ground.visible = e.target.checked; changed(); };
$('showClouds').onchange = (e) => { world.clouds.visible = e.target.checked; changed(); };
$('showShadows').onchange = (e) => { renderer.shadowMap.enabled = e.target.checked; sun.castShadow = e.target.checked; scene.traverse((m) => { if (m.material) [].concat(m.material).forEach((x) => { x.needsUpdate = true; }); }); changed(); };
$('fogAmt').oninput = (e) => { world.setFog(+e.target.value); };
$('fogAmt').onchange = () => changed();

// ---- day and night dial: drag the sun around the circle ----
function updateDial() {
  const h = skyNode.position.x, a = (h - 12) / 24 * Math.PI * 2; // midday at the top, midnight at the bottom
  const r = 57, k = $('dayKnob');
  k.style.left = (75 + Math.sin(a) * r) + 'px'; k.style.top = (75 - Math.cos(a) * r) + 'px';
  k.textContent = world.isNight(h) ? '🌙' : '☀️';
  $('dayLabel').textContent = world.label(h);
  $('dayDial').setAttribute('aria-valuetext', world.label(h));
}
const skyKeyed = () => [...keys.values()].some((k) => k.sky);
// the picture of a sky mark: ☀️ day, 🌅 sunrise / sunset, 🌙 night
function skyIcon(f) { const k = keys.get(f); const h = k && k.sky ? ((k.sky[0] % 24) + 24) % 24 : 12; return world.isNight(h) ? '🌙' : (h < 8 || h > 16.5) ? '🌅' : '☀️'; }
function setSkyTime(h, { save = false } = {}) {
  skyNode.position.x = h; shownTime = null; updateWorld(state.frame);
  if (!save) return;
  // the dial always marks the timeline at the red line (☀️ or 🌙): drag the mark to change when, or delete it
  $('dayAnim').checked = true;
  const first = !skyKeyed();
  saveKey(state.frame, ['sky']);
  toast(first ? `${skyIcon(state.frame)} ${world.label(h)} is marked on the timeline at the red line. Move the red line and turn the dial again to change the sky during the video. Drag a mark to move it, or click it and press Delete.` : `${skyIcon(state.frame)} ${world.label(h)} marked on the timeline at frame ${state.frame}`, first ? 7000 : 2500);
}
{
  const dial = $('dayDial'); let dragging = false;
  const timeAt = (e) => {
    const r = dial.getBoundingClientRect();
    const a = Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2)));
    let h = 12 + a / (Math.PI * 2) * 24;
    const cur = skyNode.position.x; h += 24 * Math.round((cur - h) / 24); // keep turning the same way past midnight
    return h;
  };
  dial.addEventListener('pointerdown', (e) => { e.preventDefault(); dial.setPointerCapture(e.pointerId); dragging = true; pushUndo(); setSkyTime(timeAt(e)); });
  dial.addEventListener('pointermove', (e) => { if (dragging) setSkyTime(timeAt(e)); });
  const end = (e) => { if (!dragging) return; dragging = false; setSkyTime(timeAt(e), { save: true }); };
  dial.addEventListener('pointerup', end); dial.addEventListener('pointercancel', () => { dragging = false; });
  dial.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 0.5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -0.5 : 0;
    if (!step) return; e.preventDefault(); e.stopPropagation(); pushUndo(); setSkyTime(skyNode.position.x + step, { save: true });
  });
  for (const b of document.querySelectorAll('.day-quick button')) b.onclick = () => {
    pushUndo(); const want = +b.dataset.time, cur = skyNode.position.x;
    setSkyTime(want + 24 * Math.round((cur - want) / 24), { save: true });
  };
  $('dayAnim').onchange = async (e) => {
    if (!e.target.checked && skyKeyed()) {
      if (!await ask('Use the same sky for the whole video? The sky changes you saved on the timeline will be removed.', { yes: 'Yes, same sky' })) { e.target.checked = true; return; }
      pushUndo();
      for (const [f, k] of [...keys]) if (k.sky) { delete k.sky; if (!Object.keys(k).length) keys.delete(f); }
      if (selMark && selMark.type === 'sky') selMark = null;
      tracksDirty = true; shownTime = null; drawKeyDots(); evaluate(state.frame); changed();
      toast('One sky for the whole video: the ☀️/🌙 marks were removed'); return;
    }
    if (e.target.checked) { pushUndo(); saveKey(state.frame, ['sky']); toast('🎞️ Now move the red line, turn the dial, and the sky will change between those moments'); }
  };
}

// ---- textures on the faces of blocks (and on uploaded models) ----
const texFaces = new Set([0, 1, 2, 3, 4, 5]);
const texTargets = () => selObjs().filter((o) => o.type === 'block' || o.type === 'model' || o.type === 'shape');
function defaultFaceTex(o, i) {
  const t = o.data.blockType;
  if (t === 'grass') return [ 'grassSide', 'grassSide', 'grassTop', 'dirt', 'grassSide', 'grassSide' ][i];
  if (t === 'log') return i === 2 || i === 3 ? 'logTop' : 'logSide';
  return t;
}
function updateTexUI() {
  const list = texTargets(); const o = list[0]; if (!o) return;
  const block = o.type === 'block';
  $('faceCross').hidden = !block; $('faceAll').hidden = !block;
  $('texTip').innerHTML = block ? '1. Pick a face (or <b>All faces</b>). You can also click a face of the block in the 3D view. 2. Click a texture.' : 'Click a texture to cover the whole model with it. 🔁 Normal puts its own colors back.';
  for (const b of $('faceCross').querySelectorAll('button')) {
    const i = +b.dataset.face; b.classList.toggle('on', texFaces.has(i) && texFaces.size < 6);
    const spec = o.data.faces && o.data.faces[i];
    b.style.backgroundImage = block ? `url(${faceThumb(spec, defaultFaceTex(o, i))})` : '';
  }
  $('faceAll').classList.toggle('on', texFaces.size === 6);
}
function pickFace(i, add) {
  if (add) { if (texFaces.size === 6) texFaces.clear(); texFaces.has(i) ? texFaces.delete(i) : texFaces.add(i); if (!texFaces.size) texFaces.add(i); }
  else { texFaces.clear(); texFaces.add(i); }
  updateTexUI();
}
for (const b of document.querySelectorAll('#faceCross button')) b.onclick = (e) => pickFace(+b.dataset.face, e.shiftKey);
$('faceAll').onclick = () => { for (let i = 0; i < 6; i++) texFaces.add(i); updateTexUI(); };
function setTexture(spec) {
  const list = texTargets(); if (!list.length) return;
  pushUndo();
  for (const o of list) {
    const faces = (o.data.faces || [null, null, null, null, null, null]).slice(); // a new list, so Undo keeps the old one
    if (o.type === 'block') { for (const i of texFaces) faces[i] = spec; } else faces.fill(spec);
    o.data.faces = faces.some(Boolean) ? faces : undefined;
    applyLook(o);
  }
  updateTexUI(); changed();
}
{
  const grid = $('texGrid');
  for (const t of TEXTURES) {
    const b = document.createElement('button'); b.title = t.label; b.setAttribute('aria-label', t.label);
    b.dataset.tex = t.id; b.dataset.for = textureMode(t.id); // each mode shows its own textures
    b.style.backgroundImage = `url(${textureThumb(t.id)})`; b.onclick = () => setTexture({ t: t.id });
    grid.appendChild(b);
  }
}
function refreshTexThumbs() {
  for (const b of $('texGrid').querySelectorAll('button[data-tex]')) b.style.backgroundImage = `url(${textureThumb(b.dataset.tex)})`;
  updateTexUI();
}
$('texColor').onchange = (e) => setTexture({ c: e.target.value });
$('texReset').onclick = () => setTexture(null);
$('texUpload').onclick = () => $('fileTex').click();
$('fileTex').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  setTexture({ img: await shrinkTexPicture(await fileToDataURL(f)) }); toast('🖼️ Your picture is on!');
};

// ---- glow ----
function updateGlowUI() {
  const o = selObjs().find((x) => x.type !== 'light'); if (!o) return;
  const g = o.data.glow || {};
  $('glowOn').checked = !!g.on; $('glowMore').hidden = !g.on;
  $('glowColor').value = g.color || '#ffd27a'; $('glowPower').value = g.power ?? 1.5; $('glowLight').checked = g.light !== false;
}
function setGlow(change, undo = true) {
  const list = selObjs().filter((x) => x.type !== 'light'); if (!list.length) return;
  if (undo) pushUndo();
  for (const o of list) { o.data.glow = { on: false, color: '#ffd27a', power: 1.5, light: true, ...o.data.glow, ...change }; applyGlow(o); }
  updateGlowUI(); changed();
}
$('glowOn').onchange = (e) => { setGlow({ on: e.target.checked }); if (e.target.checked) toast('✨ It glows! Turn the sky to night (🌄 World) to see it shine.'); };
$('glowColor').onchange = (e) => setGlow({ color: e.target.value });
$('glowPower').onpointerdown = () => pushUndo();
$('glowPower').oninput = (e) => setGlow({ power: +e.target.value }, false);
$('glowLight').onchange = (e) => setGlow({ light: e.target.checked });

// ---- lights ----
function updateLightUI() {
  const o = selObj(); if (!o || o.type !== 'light') return;
  $('lightPower').value = lightBrightness(o).toFixed(1); $('lightColor').value = o.data.color; $('lightRange').value = o.data.range;
}
$('lightPower').onpointerdown = () => pushUndo();
$('lightPower').oninput = (e) => {
  const o = selObj(); if (!o || o.type !== 'light') return;
  o.root.scale.setScalar(Math.max(0.005, +e.target.value / 3)); o.light.intensity = lightIntensity(o);
};
$('lightPower').onchange = () => { const o = selObj(); if (!o || o.type !== 'light') return; if (state.autoKey) saveKey(); else changed(); };
$('lightColor').onchange = (e) => { const o = selObj(); if (!o || o.type !== 'light') return; pushUndo(); o.data.color = e.target.value; updateLightLook(o); changed(); };
$('lightRange').onpointerdown = () => pushUndo();
$('lightRange').oninput = (e) => { const o = selObj(); if (!o || o.type !== 'light') return; o.data.range = +e.target.value; updateLightLook(o); };
$('lightRange').onchange = () => changed();
async function addLight(kind) {
  const spot = spawnSpot(); spot.y = kind === 'spot' ? 4 : 2.5;
  const o = await addAndPlace('light', { kind, name: kind === 'spot' ? 'Spotlight' : 'Lamp light' }, spot);
  if (world.isNight(skyNode.position.x)) toast(kind === 'spot' ? '🔦 Spotlight added. Aim it with 🔄 Turn.' : '💡 Lamp light added. Move it with the arrows.');
  else toast((kind === 'spot' ? '🔦 Spotlight' : '💡 Lamp') + ' added. Tip: lights look best at sunset or night — drag the sun in 🌄 World.');
  return o;
}
async function buildWorld(make, label, noQuestion = false) {
  if (!noQuestion && !await ask(`Build the ${label}? Your characters stay. The blocks you placed are swapped for the world. (Ctrl+Z puts everything back.)`, { yes: '🏗️ Build it', title: label })) return;
  const w = make();
  stop(); pushUndo(); selectNode(null);
  for (const o of [...objects]) if (o.type === 'block' || o.type === 'build' || o.data.builtin === 'city' || o.data.builtin === 'house' || o.data.world) removeObject(o);
  toast('🏗️ Building…');
  worldBusy = true;
  try { await fillWorld(w); } finally { worldBusy = false; }
  showPlaces(w.places);
  if ($('dayAnim').checked) setSkyTime(w.time, { save: true }); else setSkyTime(w.time);
  editCam.position.fromArray(w.camera.edit); orbit.target.fromArray(w.camera.target); orbit.update();
  shotCam.position.fromArray(w.camera.shot); shotCam.lookAt(new THREE.Vector3(...w.camera.look));
  // a camera that is already animated keeps its moves and cuts; one with a single keyframe goes to the world's view
  const camKeys = [...keys.values()].filter((k) => k.camera);
  if (camKeys.length <= 1) for (const k of camKeys) { const fl = k.camera[10]; k.camera = pack(shotCam); if (fl) k.camera[10] = fl; }
  tracksDirty = true; evaluate(state.frame); drawKeyDots(); refreshFollowList(); changed();
  toast(`🏗️ ${label} built! Click any house, tree or lamp to move it. Ctrl+Z takes it away.`);
}
async function fillWorld(w) {
  // fetch every model the world uses at the same time (not one after another)
  const items = new Set();
  for (const t of w.things) if (t.data) { if (t.data.builtin === 'city') items.add(t.data.item); for (const p of t.data.parts || []) if (p.data.builtin === 'city') items.add(p.data.item); }
  await Promise.all([...[...items].map((i) => loadCityPiece(i).catch(() => null)), ...(w.realPeople || []).map(([id]) => loadPerson(id).catch(() => null))]);
  for (const t of w.things) {
    const o = await addObject(t.type, t.data ? { name: t.name, ...t.data } : { name: t.name, blocks: t.blocks, lights: t.lights }, null, false);
    o.root.position.fromArray(t.at); if (t.rot) o.root.rotation.y = t.rot;
    for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  }
  // move the characters onto the middle of the world, side by side
  objects.filter(isCharacter).forEach((o, i, all) => {
    const was = o.root.position.clone();
    o.root.position.set((i - (all.length - 1) / 2) * 1.6, 0, 0);
    // their keyframes move along by the same step, so walks and turns they already have keep playing
    const dx = o.root.position.x - was.x, dy = o.root.position.y - was.y, dz = o.root.position.z - was.z;
    for (const k of keys.values()) { const t = k[o.joints.root]; if (t) { t[0] += dx; t[1] += dy; t[2] += dz; } }
  });
  // the village people and animals that come with the world (real skins when the internet allows)
  if (w.mobs && w.mobs.length) {
    toast('🏗️ Adding the villagers and animals…');
    const skins = await Promise.all(w.mobs.map(async ([who]) => {
      const e = who.startsWith('job:') ? villagerSkin(who.slice(4), 'plains') : MOB_SKINS.find((m) => m.label === who);
      if (!e) return { mob: who, name: MOBS[who] ? MOBS[who].label : who };
      const skin = await Promise.race([officialSkin(e).then((s) => s.url), new Promise((res) => setTimeout(() => res(null), 12000))]).catch(() => null);
      return { mob: e.mob, geo: skin ? e.geo : undefined, name: e.label, skin: skin || undefined };
    }));
    for (let i = 0; i < w.mobs.length; i++) {
      const [, at, turn] = w.mobs[i], d = skins[i];
      if (!MOBS[d.mob]) continue;
      const o = await addObject('mob', d, null, false);
      o.root.position.fromArray(at); o.root.rotation.y = ((turn || 0) * Math.PI) / 180;
      for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
    }
  }
  // the people that come with the world (Roblox guys in their outfits)
  if (w.people && w.people.length) {
    toast('🏗️ Adding the people…');
    for (const [name, at, turn, outfit] of w.people) {
      const o = await addObject('blocky', { name, ...(outfitPictures(outfit) || {}) }, null, false);
      o.root.position.fromArray(at); o.root.rotation.y = turn || 0;
      for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
    }
  }
  // real low-poly people (rigged, with hair and clothes)
  if (w.realPeople && w.realPeople.length) {
    toast('🏗️ Adding the people…');
    for (const [id, at, turn] of w.realPeople) {
      const o = await addRealPerson(id, null, null, false).catch(() => null); if (!o) continue;
      o.root.position.fromArray(at); o.root.rotation.y = turn || 0;
      for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
    }
  }
}
$('worldVillage').onclick = () => buildWorld(village, 'Block village');
$('worldTown').onclick = () => buildWorld(town, 'Obby town');
$('worldBig').onclick = () => buildWorld(bigVillage, 'Big village');
$('worldHuge').onclick = () => buildWorld(hugeVillage, 'Huge village');
$('worldCity').onclick = () => buildWorld(robloxCity, 'Brick City');
$('worldLow').onclick = () => buildWorld(lowCity, 'Sunny City');
// 🚗 a real-looking low-poly car (a different one each time)
let carNext = 0;
$('addCar').onclick = () => { const item = CARS[carNext++ % CARS.length]; return addAndPlace('model', { builtin: 'city', item, name: CITY[item].name }); };
// 📍 Go to: jump the working view to a place of the world (inside a building…)
let worldPlaces = [];
function showPlaces(list) {
  worldPlaces = list || [];
  const sel = $('placeGo'); sel.innerHTML = '<option value="">📍 Go to…</option>' + worldPlaces.map((p, i) => `<option value="${i}">${p.name}</option>`).join('');
  sel.hidden = !worldPlaces.length;
}
$('placeGo').onchange = (e) => {
  const p = worldPlaces[+e.target.value]; e.target.value = ''; if (!p) return;
  if (state.view !== 'free') setView('free');
  editCam.position.fromArray(p.cam); orbit.target.fromArray(p.look); orbit.update();
  toast('📍 ' + p.name);
};
$('addLamp').onclick = () => addLight('lamp');
$('addSpot').onclick = () => addLight('spot');
$('viewFree').onclick = () => setView('free');
$('viewShot').onclick = () => setView('shot');
$('viewFly').onclick = () => setFly(!fly.on);
$('camHere').onclick = putCameraHere;
if ($('camCut')) $('camCut').onclick = cutCameraHere;
$('pipToggle').onchange = updatePip;
$('pip').onclick = () => setView('shot');

// ===========================================================================
// Modes: General (any style), Minecraft, Roblox. The mode changes what the Add panel shows and the floor.
// ===========================================================================
const floorGrey = new THREE.MeshStandardMaterial({ color: 0x6f737c, roughness: 0.95 }), floorGrass = ground.material;
function setAppMode(m) {
  if (!['general', 'minecraft', 'roblox'].includes(m)) m = 'general';
  state.mode = m; document.body.dataset.mode = m; $('modeSel').value = m;
  ground.material = m === 'general' ? floorGrey : floorGrass;
  grid.material.opacity = m === 'general' ? 0.22 : 0.12;
  if (world.real !== (m !== 'minecraft')) world.setRealistic(m !== 'minecraft'); // a real-looking sky, except in Minecraft
  // the block list only offers this mode's blocks
  const bt = $('blockType'), fits = (o) => { const f = (o.dataset.for || (o.parentElement && o.parentElement.dataset.for) || '').split(' '); return !f[0] || f.includes(m); };
  if (bt.selectedOptions[0] && !fits(bt.selectedOptions[0])) { const first = [...bt.options].find(fits); if (first) bt.value = first.value; }
}
// projects saved before there were modes: guess from what is in them
const guessMode = (p) => { const t = (p.objects || []).map((o) => o.type); return t.includes('pixel') || t.includes('block') || t.includes('build') ? 'minecraft' : t.includes('blocky') ? 'roblox' : 'general'; };
$('modeSel').onchange = (e) => { setAppMode(e.target.value); changed(); toast({ general: 'General mode: any style of animation', minecraft: 'Minecraft mode: blocky characters, mobs, blocks and villages', roblox: 'Roblox mode: Roblox characters, plastic parts and the obby town' }[state.mode]); };

// ===========================================================================
// Save / open
// ===========================================================================
// pieces taken out of a model (and copies) use the same file: save it once
function shareModels(list) {
  const seen = new Map();
  return list.map((r) => {
    const m = r.data && r.data.model; if (typeof m !== 'string' || m.length < 4000) return r;
    const first = seen.get(m); if (!first) { seen.set(m, r); return r; }
    const d = { ...r.data, modelSame: first.id }; delete d.model;
    if (d.files && d.files === first.data.files) { delete d.files; d.filesSame = first.id; }
    return { ...r, data: d };
  });
}
function unshareModels(list) {
  const byId = new Map(list.map((o) => [o.id, o]));
  for (const o of list) {
    const d = o.data || {}; if (!d.modelSame) continue;
    const src = byId.get(d.modelSame); if (!src || !src.data) continue;
    o.data = { ...d, model: src.data.model }; if (d.filesSame) o.data.files = src.data.files;
    delete o.data.modelSame; delete o.data.filesSame;
  }
  return list;
}
function serialize() {
  return {
    app: 'blocky-animator', version: 4, mode: state.mode,
    fps: state.fps, seconds: state.seconds, ease: state.ease, autoKey: state.autoKey, frame: state.frame,
    ground: ground.visible, nextId,
    world: { fog: world.fog, clouds: world.clouds.visible, shadows: sun.castShadow, skyChanges: $('dayAnim').checked },
    objects: shareModels(objects.map((o) => ({ id: o.id, type: o.type, data: o.data }))),
    pose: Object.fromEntries([...nodes].map(([id, o]) => [id, pack(o)])),
    keys: [...keys],
    sounds: sound.toJSON(), texts,
    texturePack: Object.keys(texturePack).length ? texturePack : undefined,
    places: worldPlaces.length ? worldPlaces : undefined,
    realTextures: realTexOn || undefined,
    editCam: { p: editCam.position.toArray(), t: (orbit.object === editCam ? orbit.target : freeTarget).toArray() },
  };
}
// while a project is being put in (models load for a few seconds), nothing may be saved: it is only half there
let loadingProject = 0;
async function load(p) {
  clearTimeout(saveTimer); clearTimeout(cloudTimer); loadingProject++;
  try { return await loadNow(p); } finally { loadingProject--; }
}
async function loadNow(p) {
  stop(); setView('free'); selectNode(null); selMark = null;
  for (const o of [...objects]) { scene.remove(o.root); for (const part of o.parts) { nodes.delete(part.nodeId); restPose.delete(part.nodeId); } }
  objects.length = 0; keys.clear(); forgetHistory(); selKeys.clear(); sound.clear(); texts.length = 0; selClip = null; selText = null;
  setAppMode(p.mode || guessMode(p));
  Object.assign(state, { fps: p.fps || 30, seconds: p.seconds || 5, ease: p.ease || 'smooth', autoKey: p.autoKey !== false });
  nextId = p.nextId || 1;
  plantMats.clear();
  showPlaces(p.places);
  if (!!p.realTextures !== realTexOn) { realTexOn = !!p.realTextures; $('realTex').checked = realTexOn; officialPack = null; if (realTexOn) { try { officialPack = await loadOfficialBlocks(); $('realTexState').textContent = '(on)'; } catch (e) { $('realTexState').textContent = '(no internet)'; } } else $('realTexState').textContent = ''; }
  await useTexturePack(p.texturePack);
  // fetch the city's and the people's models all at once, then build everything without redrawing the screen in between
  worldBusy = true;
  try {
    unshareModels(p.objects || []);
    const items = new Set(), folk = new Set();
    for (const o of p.objects || []) { const d = o.data || {}; if (d.builtin === 'city') items.add(d.item); if (d.builtin === 'person') folk.add(d.person); for (const q of d.parts || []) if (q.data && q.data.builtin === 'city') items.add(q.data.item); }
    await Promise.all([...[...items].map((i) => loadCityPiece(i).catch(() => null)), ...[...folk].map((i) => loadPerson(i).catch(() => null))]);
    for (const o of p.objects || []) { try { await addObject(o.type, o.data, o.id, false); } catch (e) { console.error('Could not load', o.type, e); } }
  } finally { worldBusy = false; }
  for (const [id, t] of Object.entries(p.pose || {})) { const n = nodes.get(id); if (n) unpack(n, t); }
  for (const [f, k] of p.keys || []) keys.set(f, k);
  dropStillKeys();
  if (p.sound) p.sounds = [{ data: p.sound.data, name: p.sound.name, start: p.sound.start }]; // version 2 projects
  for (const c of p.sounds || []) { try { await sound.add(c.data, c); } catch (e) { console.error('Could not load sound', e); } }
  for (const t of p.texts || []) texts.push({ ...t });
  const w = p.world || {};
  world.setFog(w.fog || 0); $('fogAmt').value = w.fog || 0;
  world.clouds.visible = w.clouds !== false; $('showClouds').checked = world.clouds.visible;
  if ($('showShadows').checked !== (w.shadows !== false)) { $('showShadows').checked = w.shadows !== false; $('showShadows').onchange({ target: $('showShadows') }); }
  $('dayAnim').checked = !!w.skyChanges;
  if (!(p.pose && p.pose.sky)) skyNode.position.x = 12; shownTime = null;
  ground.visible = p.ground !== false; $('showGround').checked = ground.visible;
  if (p.editCam) { editCam.position.fromArray(p.editCam.p); orbit.target.fromArray(p.editCam.t); orbit.update(); }
  $('fps').value = state.fps; syncLen(); $('ease').value = state.ease; $('autoKey').checked = state.autoKey;
  tracksDirty = true; drawTicks(); drawKeyDots(); updateSoundUI(); refreshFollowList(); setFrame(p.frame || 0);
}
// Older versions copied every new thing into all the keyframes already there, so a model added later had
// dozens of keyframes that never change. A part whose keyframes are all the same pose (3 or more) is still:
// those keyframes are taken away and the part stays where it is. The animation looks exactly the same.
function dropStillKeys() {
  const byId = new Map();
  for (const k of keys.values()) for (const [id, t] of Object.entries(k)) { if (id === 'camera' || id === 'sky' || !nodes.has(id)) continue; if (!byId.has(id)) byId.set(id, []); byId.get(id).push(t); }
  let gone = 0;
  for (const [id, list] of byId) {
    if (list.length < 3) continue;
    const s0 = JSON.stringify(list[0]); if (!list.every((t) => JSON.stringify(t) === s0)) continue;
    unpack(nodes.get(id), list[0]);
    const enters = objects.some((o) => o.data.enters && o.joints.root === id); // (its first keyframe is when it appears: that one stays)
    let first = true;
    for (const f of [...keys.keys()].sort((a, b) => a - b)) { const k = keys.get(f); if (!k[id]) continue; if (enters && first) { first = false; continue; } delete k[id]; gone++; if (!Object.keys(k).length) keys.delete(f); }
  }
  if (gone) tracksDirty = true;
  return gone;
}
// The automatic save lives in IndexedDB (room for hundreds of MB); the old
// 5 MB localStorage spot is only a fallback, so big models survive a refresh.
const PKEY = 'blocky-animator-project';
let idbP = null;
function idb() {
  if (!idbP) idbP = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('blocky', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  });
  return idbP;
}
async function idbDo(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => { const t = db.transaction('kv', mode); const q = fn(t.objectStore('kv')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); });
}
async function saveProject() {
  if (loadingProject) return;
  const text = JSON.stringify(serialize());
  try { await idbDo('readwrite', (st) => st.put(text, PKEY)); try { localStorage.removeItem(PKEY); } catch (e) { /* ignore */ } return; } catch (e) { /* no IndexedDB: try the small box */ }
  try { localStorage.setItem(PKEY, text); } catch (e) { /* too big: use 💾 Save */ }
}
async function readSaved() {
  try { const v = await idbDo('readonly', (st) => st.get(PKEY)); if (v) return v; } catch (e) { /* ignore */ }
  try { return localStorage.getItem(PKEY); } catch (e) { return null; }
}
let saveTimer = null, cloudTimer = null, lastLocalChange = 0, ignoreChangesUntil = 0;
function changed() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveProject, 700);
  if (Date.now() < ignoreChangesUntil) return; // (a newer version from online is being put in)
  lastLocalChange = Date.now();
  // an online project saves itself a few seconds after each change
  if (cloudId && cloud.user()) { clearTimeout(cloudTimer); cloudTimer = setTimeout(() => saveOnline(false), 3000); }
}
async function saveToFile() {
  const ok = await saveFile('my-animation.blocky.json', new Blob([JSON.stringify(serialize())], { type: 'application/json' }));
  if (ok) toast('💾 Saved to your downloads');
}
// 💾 Save: signed in → online (it shows on the Start screen and on any computer); not signed in → sign in first, or a file
// 💾 Save: a small window with two choices, online or on this computer
$('btnSave').onclick = () => {
  const u = cloud.cloudReady() && cloud.user();
  $('saveOnlineLabel').textContent = u ? 'Save online' : 'Save online: sign in first';
  $('saveOnlineIco').textContent = u ? '☁️' : '🔒';
  $('saveOnlineInfo').textContent = !cloud.cloudReady() ? 'Online saving is not switched on for this site.'
    : !u ? 'Sign in first to save online. Click here to sign in (Google or email), and your project is saved online right after.'
    : cloudId ? `Saves "${$('cloudName').value || 'My animation'}" online now. It also saves by itself after each change.`
    : 'On your Start screen and on any computer. After this it saves by itself.';
  $('saveOnlineBtn').disabled = !cloud.cloudReady();
  $('saveModal').hidden = false; setTimeout(() => $('saveOnlineBtn').focus(), 0);
};
const closeSave = () => { $('saveModal').hidden = true; };
$('saveCancel').onclick = closeSave;
$('saveModal').addEventListener('click', (e) => { if (e.target === $('saveModal')) closeSave(); });
$('saveModal').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSave(); });
$('saveLocalBtn').onclick = () => { closeSave(); saveToFile(); };
$('saveOnlineBtn').onclick = async () => {
  closeSave();
  if (cloud.user()) { await saveOnline(true); return; }
  wantOnlineSave = true; openCloud();
  cloudMsg('🔒 Sign in first to save online. Continue with Google is the quickest. Your project is saved online as soon as you are in.');
};
let wantOnlineSave = false;
$('cloudFile').onclick = () => { $('cloudModal').hidden = true; saveToFile(); };
$('btnOpen').onclick = () => $('fileProject').click();
$('fileProject').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const data = JSON.parse(await f.text()); if (!data || !Array.isArray(data.objects)) { tell('That file is not a 3D Animator project, so nothing was changed.'); return; } unlinkOnline(); await load(data); changed(); toast('📂 Project opened'); } catch (err) { console.error(err); tell('Sorry, that file could not be opened.'); }
};
$('btnNew').onclick = () => openStart();
$('keyDiscard').onclick = discardHere;
$('btnUndo').onclick = undo;
$('btnRedo').onclick = redo;

// ===========================================================================
// Make the video
// ===========================================================================
let rendering = false, cancelRender = false, exportShape = 'wide', lastVideo = null;
$('renderLink').onclick = async (e) => { e.preventDefault(); if (lastVideo && await saveFile($('renderLink').download, lastVideo)) toast('⬇️ Video saved to your downloads'); };
for (const S of SHAPES) {
  const b = document.createElement('button'); b.dataset.shape = S.id; b.innerHTML = `<b>${S.emoji}</b>${S.label}`;
  b.title = S.label + (S.id === 'wide' ? ' (wide 16:9)' : S.id === 'tall' ? ' (tall 9:16)' : ' (1:1)');
  b.onclick = () => { exportShape = S.id; updateExportInfo(); };
  $('shapeSeg').appendChild(b);
}
for (const Q of QUALITIES) { const o = document.createElement('option'); o.value = Q.p; o.textContent = Q.label; $('renderQuality').appendChild(o); }
$('renderQuality').value = '1080';
$('renderQuality').onchange = updateExportInfo;
function updateExportInfo() {
  for (const b of $('shapeSeg').querySelectorAll('button')) b.classList.toggle('on', b.dataset.shape === exportShape);
  const [W, H] = videoSize(exportShape, +$('renderQuality').value);
  const secs = totalFrames() / state.fps;
  const mb = W * H * state.fps * 0.12 * secs / 8 / 1e6;
  $('renderInfo').innerHTML = `📐 <b>${W} × ${H}</b> pixels · ${state.fps} frames per second<br>⏱️ ${secs.toFixed(1)} seconds · ${sound.loaded ? '🔊 with sound' : '🔇 no sound'}${texts.length ? ' · 📝 with words' : ''}<br>💾 About ${mb < 1 ? '<1' : Math.round(mb)} MB`;
  $('fadeRow').hidden = !sound.loaded;
}
$('btnRender').onclick = () => {
  stop(); updateExportInfo();
  $('renderSetup').hidden = false; $('renderProgress').hidden = true; $('renderDone').hidden = true; $('renderModal').hidden = false;
};
$('renderClose').onclick = () => { cancelRender = true; $('renderModal').hidden = true; };
$('renderGo').onclick = async () => {
  const [W, H] = videoSize(exportShape, +$('renderQuality').value);
  $('renderSetup').hidden = true; $('renderProgress').hidden = false; $('renderBar').style.width = '0%';
  try { await exportVideo(W, H, { fadeOut: $('fadeOut').checked ? 1.5 : 0 }); }
  catch (err) {
    console.error(err); rendering = false; setFrame(state.frame);
    tell('Sorry, the video could not be made: ' + (err.message || err) + '\nTry a smaller quality, or Chrome / Edge.');
    $('renderSetup').hidden = false; $('renderProgress').hidden = true;
  }
};

// draws one frame of the video (3D picture + words) into a canvas
function makeFrameDrawer(W, H) {
  const glc = document.createElement('canvas'); glc.width = W; glc.height = H;
  const r2 = new THREE.WebGLRenderer({ canvas: glc, antialias: true, preserveDrawingBuffer: true });
  r2.shadowMap.enabled = true; r2.shadowMap.type = THREE.PCFSoftShadowMap; r2.outputColorSpace = THREE.SRGBColorSpace;
  r2.toneMapping = renderer.toneMapping; r2.toneMappingExposure = renderer.toneMappingExposure;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const cam = shotCam.clone(false);
  return {
    draw(f) {
      evaluate(f);
      cam.position.copy(shotCam.position); cam.quaternion.copy(shotCam.quaternion);
      cam.aspect = W / H; cam.updateProjectionMatrix(); // tall/square videos show the middle of the camera view
      const undo = addBreath(f);
      // never show editor helpers (move arrows, bulbs, selection boxes) in a video frame
      const shown = [editorOnly, camGizmo, gizmoHelper, selBoxes, ...bulbs].map((x) => [x, x.visible]);
      editorStuff(false); selBoxes.visible = false;
      r2.render(scene, cam);
      for (const [x, v] of shown) x.visible = v;
      undo();
      ctx.drawImage(glc, 0, 0);
      if (texts.length) drawTexts(ctx, texts, f / state.fps, 0, 0, W, H);
      return out;
    },
    dispose() { r2.dispose(); r2.forceContextLoss(); }, // (a browser only allows a few 3D drawing areas at once)
  };
}
async function exportVideo(W, H, { fadeOut = 0 } = {}) {
  rendering = true; cancelRender = false;
  const saved = state.frame, frames = totalFrames();
  editorStuff(false);
  $('renderText').textContent = sound.loaded ? '🎵 Mixing the sound…' : 'Getting ready…';
  let audio = null, drawer = null;
  try { audio = sound.loaded ? await sound.mix(frames / state.fps, { fadeOut }) : null; drawer = makeFrameDrawer(W, H); }
  catch (e) { if (drawer) drawer.dispose(); rendering = false; editorStuff(true); setFrame(saved); if (cloudAgain) { cloudAgain = false; saveOnline(false); } throw e; }
  const t0 = performance.now();
  const job = {
    W, H, fps: state.fps, frames, audio, pause: breathe,
    drawFrame: (f) => drawer.draw(f),
    isCancelled: () => cancelRender,
    onProgress: (done, total) => {
      $('renderBar').style.width = (done / total * 100) + '%';
      const left = (performance.now() - t0) / done * (total - done) / 1000;
      $('renderText').textContent = `Making frame ${done} of ${total}…` + (done > 10 ? ` about ${left < 60 ? Math.ceil(left) + ' sec' : Math.ceil(left / 60) + ' min'} left` : '');
    },
  };
  let result;
  try {
    if (canWebCodecs()) {
      try { result = await exportMP4(job); }
      catch (e) { console.warn('Fast export failed, using the slower way', e); if (!cancelRender) result = await exportRecorder(job); }
    } else result = await exportRecorder(job);
  } finally { drawer.dispose(); rendering = false; editorStuff(true); setFrame(saved); if (cloudAgain) { cloudAgain = false; saveOnline(false); } }
  if (!result) return;
  const url = URL.createObjectURL(result.blob);
  $('renderVideo').src = url; $('renderLink').href = url; lastVideo = result.blob;
  $('renderLink').download = `my-animation-${W}x${H}.${result.ext}`;
  $('renderDoneText').textContent = `✅ ${W} × ${H} ${result.ext.toUpperCase()}, ${(result.blob.size / 1e6).toFixed(1)} MB${result.withSound ? ', with sound' : ''}. Ready to upload!`;
  $('renderProgress').hidden = true; $('renderDone').hidden = false;
  return { ...result, W, H };
}
// a short pause that lets the page breathe; in a hidden tab, timers are slowed down a lot, so use a message instead
function breathe(ms = 0) {
  if (!document.hidden) return new Promise((r) => setTimeout(r, ms));
  return new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
}

// ===========================================================================
// AI helper: commands any AI can write (see js/ai.js and AI_GUIDE.md)
// ===========================================================================
function findObj(name) {
  const n = String(name).toLowerCase();
  return objects.find((o) => o.id === name || o.name.toLowerCase() === n) || objects.find((o) => o.name.toLowerCase().includes(n));
}
function describeScene() {
  return {
    fps: state.fps, seconds: state.seconds, currentFrame: state.frame, timeOfDay: world.label(skyNode.position.x),
    camera: { at: shotCam.position.toArray().map((v) => +v.toFixed(2)), lookingToward: new THREE.Vector3(0, 0, -1).applyQuaternion(shotCam.quaternion).toArray().map((v) => +v.toFixed(2)) },
    things: objects.map((o) => ({
      name: o.name, kind: o.type === 'pixel' ? 'minecraft character' : o.type === 'blocky' ? 'roblox character' : o.type === 'block' ? o.data.blockType + ' block' : o.type === 'light' ? o.data.kind + ' light' : o.type === 'build' ? 'scenery (many blocks)' : o.kind === 'object' ? 'object' : (o.kind + ' character'),
      at: [+o.root.position.x.toFixed(2), +o.root.position.z.toFixed(2)], height: +o.root.position.y.toFixed(2),
      turn: Math.round(THREE.MathUtils.radToDeg(new THREE.Euler().setFromQuaternion(o.root.quaternion, 'YXZ').y)),
      joints: isCharacter(o) ? Object.keys(o.joints).filter((j) => j !== 'root') : undefined,
      hasFace: hasFace(o) || undefined,
    })),
    sounds: sound.clips.map((c) => ({ name: c.name, type: c.kind, startsAt: +c.start.toFixed(2), seconds: +clipLen(c).toFixed(2), beatsPerMinute: c.bpm || undefined })),
    beats: sound.beats().length ? sound.beats().slice(0, 64).map((b) => Math.round(b * state.fps)) : undefined,
    words: texts.map((t) => ({ text: t.text, style: t.style, startsAt: t.start, seconds: t.secs })),
  };
}
const aiApi = {
  find: findObj,
  async add(a) {
    // "appear": the frame it comes into the video (hidden before, like a model brought in halfway); 0 = there from the start
    const appear = Math.max(0, Math.round(+a.appear || 0)); addAppear = appear;
    try { await aiApi.addNow(a, appear); } finally { addAppear = null; }
  },
  async addNow(a, appear) {
    if (appear) ensureLength(appear + 1);
    const saveKey = (f, ids) => { if (!appear) saveKeyNow(f, ids); else { for (const id of ids) { const n = nodes.get(id); if (n) putKey(appear, id, pack(n)); } tracksDirty = true; drawKeyDots(); changed(); } };
    if (a.what === 'person') { const at = a.at || [0, 0]; const o = await addPerson(new THREE.Vector3(at[0], a.y || 0, at[1]), a.name); o.root.rotation.y = deg(a.turn || 0); saveKey(0, [o.joints.root]); return; }
    // a real animal (cat, horse, bird, chicken, fish, snake, spider, bee): in General mode, or with real: true
    if (ANIMALS[a.what] && (a.real || (state.mode === 'general' && a.real !== false))) {
      const at = a.at || [0, 0]; const o = await addRealAnimal(a.what, new THREE.Vector3(at[0], a.y || 0, at[1]));
      if (!o) throw new Error('Could not load the ' + a.what);
      if (a.name) o.name = o.data.name = a.name; o.root.rotation.y = deg(a.turn || 0); saveKey(0, [o.joints.root]); return;
    }
    const type = { minecraft: 'pixel', roblox: 'blocky', block: 'block', build: 'build' }[a.what] || (MOBS[a.what] ? 'mob' : null);
    if (!type) throw new Error('"what" must be minecraft, roblox, block, build or a mob: ' + Object.keys(MOBS).join(' '));
    if (type === 'build') { // many blocks as one thing: "blocks" like the ready-made worlds use
      const at = a.at || [0, 0], o = await addAndPlace('build', { name: a.name || 'Build', blocks: a.blocks || [], lights: a.lights }, new THREE.Vector3(at[0], a.y || 0, at[1]));
      o.root.rotation.y = deg(a.turn || 0); saveKey(0, [o.joints.root]); return;
    }
    const at = a.at || [0, 0];
    const data = type === 'block' ? { blockType: a.block || 'stone', name: a.name || (a.block || 'stone') + ' block' } : type === 'mob' ? { mob: a.what, name: a.name, skin: a.skin } : { name: a.name, skin: a.skin, colors: a.colors, wear: a.wear, hairColor: a.hairColor };
    if (type === 'blocky' && a.outfit) { const pic = outfitPictures(a.outfit); if (!pic) throw new Error('outfit must be one of: ' + Object.keys(OUTFITS).join(' ')); Object.assign(data, pic); }
    const o = await addAndPlace(type, data, new THREE.Vector3(at[0], a.y || 0, at[1]));
    o.root.rotation.y = deg(a.turn || 0);
    saveKey(0, [o.joints.root]);
  },
  surfaces(on) { setSnap(!!on); },
  hold(o, frame, hand, item, grip) { if (!isCharacter(o)) throw new Error(o.name + ' has no hands'); ensureLength(frame); setHold(o, frame, hand || 'R', item === 'none' ? null : item, grip); },
  wear(o, items) { if (!hasFace(o)) throw new Error(o.name + ' cannot wear things'); setWear(o, items || []); },
  remove(o) { removeObject(o); },
  async clear() { const u = undoStack.slice(); await load({ objects: [], texturePack, mode: state.mode, realTextures: realTexOn || undefined }); undoStack.push(...u); updateUndoButtons(); }, // (Ctrl+Z still brings it back) // the project's texture pack stays
  place(o, frame, at, turn, size) {
    evaluate(frame);
    if (size != null && o.type !== 'light' && +size > 0) o.root.scale.setScalar(Math.max(0.01, Math.min(100, +size)));
    if (at) o.root.position.set(at[0], at.length > 2 ? at[1] : (o.type === 'light' || !snapOn ? o.root.position.y : surfaceAt(at[0], at[1], 1000, o)), at.length > 2 ? at[2] : at[1]);
    if (turn !== undefined) o.root.quaternion.setFromAxisAngle(UP, deg(turn)).multiply(o.F.clone().invert());
    ensureLength(frame); saveKey(frame, [o.joints.root]);
  },
  pose(o, frame, joints) {
    if (!isCharacter(o)) throw new Error(o.name + ' has no joints');
    ensureLength(frame);
    for (const [name, e] of Object.entries(joints)) { if (!o.joints[name]) continue; putKey(frame, o.joints[name], jointKey(o, name, qFromDeg(e)).slice(0, 10)); }
    tracksDirty = true;
  },
  move(o, id, frame, times, forward) {
    if (!isCharacter(o)) throw new Error(o.name + ' is not a character');
    const P = findPreset(familyOf(o), id); if (!P) throw new Error('unknown move ' + id + ' for a ' + familyOf(o) + ' (it can do: ' + presetsFor(familyOf(o)).map((p) => p.id).join(' ') + ')');
    applyPreset(o, P, { start: frame, times, forward });
  },
  path(o, frame, points, move, speed) {
    o.data.path = points.map((p) => (p.length > 2 ? p : [p[0], 0, p[1]]));
    followPath(o, move, speed, frame);
  },
  face(o, frame, a) {
    if (!hasFace(o)) throw new Error(o.name + ' has no face to change');
    ensureLength(frame);
    const parts = {}; for (const k of ['eyes', 'brows', 'mouth', 'look', 'eye', 'blush', 'tears', 'sweat']) if (a[k] !== undefined) parts[k] = a[k];
    if (a.expression) putFace(o, frame, { ...expressionFace(a.expression), ...parts });
    else putFace(o, frame, { ...faceAt(o, frame), ...parts });
  },
  talk(o, frame, secs) { autoTalk([o], frame, secs); },
  blink(o) { autoBlink(o ? [o] : objects); },
  camera(a) {
    const frame = a.frame ?? 0;
    if (a.move) { if (tracksDirty) rebuildTracks(); evaluate(frame); cameraMove(a.move, a.seconds ?? 2, frame, a.who ? findObj(a.who) : null); return; } // (starts from where the camera is on that frame)
    evaluate(frame);
    if (a.at) shotCam.position.fromArray(a.at);
    if (a.lookAt) shotCam.quaternion.copy(lookQuat(shotCam.position, new THREE.Vector3(...a.lookAt)));
    ensureLength(frame); saveKey(frame, ['camera']);
    if (a.cut && frame > 0) { keys.get(frame).camera[10] = 3; tracksDirty = true; drawKeyDots(); evaluate(state.frame); }
  },
  length(s) { const n = Math.round(+s); if (!Number.isFinite(n)) throw new Error('"seconds" must be a number, like {"do":"length","seconds":10}'); state.seconds = Math.max(1, Math.min(MAX_SECONDS, n)); syncLen(); drawTicks(); },
  // the time of day: a number of hours (12 = midday, 0 = midnight) or 'sunrise' | 'day' | 'sunset' | 'night'
  sky(t, frame) {
    const want = typeof t === 'number' ? t : { sunrise: 6.4, morning: 9, day: 12, midday: 12, afternoon: 15.5, sunset: 17.6, evening: 19, night: 0, midnight: 0 }[String(t).toLowerCase()] ?? 12;
    if (frame !== undefined) { if (tracksDirty) rebuildTracks(); evaluate(frame); } // the sky just before that frame: time runs forward from it
    const ref = skyNode.position.x;
    const h = frame !== undefined && [...keys].some(([f, k]) => k.sky && f < frame) ? want + 24 * Math.ceil((ref - want - 1e-6) / 24) : want + 24 * Math.round((ref - want) / 24);
    if (frame === undefined) { evaluate(state.frame); setSkyTime(h, { save: true }); return; }
    $('dayAnim').checked = true; skyNode.position.x = h; ensureLength(frame); saveKey(frame, ['sky']); shownTime = null; evaluate(state.frame);
  },
  world(name) {
    const n = String(name).toLowerCase();
    const [make, label] = n.startsWith('s') ? [lowCity, 'Sunny City'] : n.startsWith('c') || n.startsWith('br') ? [robloxCity, 'Brick City'] : n.startsWith('t') ? [town, 'Obby town'] : n.startsWith('h') ? [hugeVillage, 'Huge village'] : n.startsWith('b') ? [bigVillage, 'Big village'] : [village, 'Block village'];
    return buildWorld(make, label, true);
  },
  light(kind, at, brightness, color) { addAppear = 0; const p = addLight(kind === 'spot' ? 'spot' : 'lamp'); p.finally(() => { addAppear = null; }).catch(() => {}); return p.then((o) => { if (at) o.root.position.set(at[0], at[1] ?? 2.5, at[2] ?? 0); if (brightness != null) o.root.scale.setScalar(Math.max(0.005, brightness / 3)); if (color) { o.data.color = color; updateLightLook(o); } for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId))); tracksDirty = true; return o; }); },
  glow(o, on = true, color, power) { o.data.glow = { on, color: color || '#ffd27a', power: power ?? 1.5, light: true }; applyGlow(o); changed(); },
  texture(o, t, faces) { const f = (o.data.faces || [null, null, null, null, null, null]).slice(); for (const i of faces || [0, 1, 2, 3, 4, 5]) f[i] = t ? { t } : null; o.data.faces = f; applyLook(o); changed(); },
  async sfx(id, frame, volume) {
    const url = sfxDataURL(id); if (!url) throw new Error('unknown sound effect ' + id + '. Use: ' + SFX.map((x) => x.id).join(' '));
    const c = await sound.add(url, { name: SFX.find((x) => x.id === id).label, start: frame / state.fps, kind: 'sfx', volume: volume ?? 1 });
    ensureLength(Math.ceil((c.start + clipLen(c)) * state.fps));
  },
  text(words, frame, secs, style, size) {
    if (!TEXT_STYLES.some((x) => x.id === style)) style = 'title';
    addText(String(words || ''), style, frame / state.fps, secs, size || 1);
  },
  nearestBeat(frame) { return nearestBeatFrame(frame) ?? frame; },
};
async function runCommands(list) {
  pushUndo();
  const log = await runActions(list, aiApi);
  tracksDirty = true; drawTicks(); drawKeyDots(); refreshFollowList(); setFrame(state.frame); updateSelUI(); changed();
  return log;
}
$('btnAI').onclick = () => { $('aiModal').hidden = false; $('aiLog').hidden = true; };
$('aiClose').onclick = () => { $('aiModal').hidden = true; };
$('aiCopy').onclick = async () => {
  const text = buildPrompt($('aiAsk').value.trim(), describeScene());
  try { await navigator.clipboard.writeText(text); toast('📋 Copied! Paste it into Claude or ChatGPT.'); }
  catch (e) { $('aiReply').value = text; $('aiReply').select(); toast('Copy this text from the box on the right'); }
};
$('aiRun').onclick = async () => {
  const log = $('aiLog'); log.hidden = false;
  try {
    const lines = await runCommands(parseReply($('aiReply').value));
    log.textContent = lines.join('\n') + '\n\n🎉 Done! Press ▶️ Play to watch.';
  } catch (e) { log.textContent = '⚠️ ' + e.message; }
};

// ===========================================================================
// Keys, help, start
// ===========================================================================
window.addEventListener('keydown', (e) => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (rw.obj) { rigKey(e); return; }
  if (e.key === 'Escape' && !dialogOpen()) { // Esc closes the window that is open
    if (!$('startModal').hidden) { closeStart(); return; }
    for (const id of ['helpModal', 'cloudModal']) if (!$(id).hidden) { $(id).hidden = true; return; }
  }
  if (dialogOpen() || ['skinModal', 'renderModal', 'aiModal', 'saveModal', 'startModal', 'helpModal', 'cloudModal', 'uploadModal'].some((id) => document.getElementById(id) && !document.getElementById(id).hidden)) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
  if (ctrl && k === 'z') { e.preventDefault(); undo(); return; }
  if (ctrl && k === 'c' && copyPicked()) { e.preventDefault(); return; }
  if (ctrl && k === 'c' && selKeys.size && picked !== 'obj') { e.preventDefault(); copyPickedKeys(); return; }
  if (ctrl && k === 'v' && !e.shiftKey && pastePicked()) { e.preventDefault(); return; }
  if (ctrl && k === 'v' && !e.shiftKey && lastCopied === 'keys') { e.preventDefault(); pasteKeys(); return; }
  if (ctrl && k === 'c') { e.preventDefault(); copyPose(); return; }
  if (ctrl && k === 'v') { e.preventDefault(); pastePose(e.shiftKey); return; }
  if (ctrl && k === 'd') { e.preventDefault(); duplicate(); return; }
  if (ctrl && k === 'a') { e.preventDefault(); if (lastArea === 'timeline') pickAllKeys(); else selectMany(objects.map((o) => o.id)); return; }
  if (ctrl && k === 'g') { e.preventDefault(); if (e.shiftKey) ungroupPicked(); else groupPicked(); return; }
  if (ctrl && k === 'p' && selObjs().some((o) => o.type === 'armature')) { e.preventDefault(); bindToBones(); return; } // Blender's Ctrl+P
  if (e.key === 'Tab' && e.shiftKey && !ctrl) { e.preventDefault(); $('snapBtn').click(); return; }
  if (e.key === 'Tab' && !ctrl) { const o = selObj(); if (o && (o.type === 'armature' || (o.type === 'model' && o.armature))) { e.preventDefault(); editBonesOf(o); return; } }
  if (ctrl && k === 's') { e.preventDefault(); $('btnSave').click(); return; }
  if (ctrl && k === 'o') { e.preventDefault(); $('btnOpen').click(); return; }
  if (ctrl) return; // leave other Ctrl shortcuts to the browser
  if (e.shiftKey && e.key === 'ArrowRight') { e.preventDefault(); jumpKey(1); return; }
  if (e.shiftKey && e.key === 'ArrowLeft') { e.preventDefault(); jumpKey(-1); return; }
  if (e.key === 'Tab' && [document.body, canvas].includes(document.activeElement)) { e.preventDefault(); toggleBig(); return; }
  if (e.key === 'Home') { stop(); setFrame(0); return; }
  if (e.key === 'End') { stop(); setFrame(totalFrames() - 1); return; }
  if (k === 'f') { focusPicked(); return; }
  if (k === 'h') { homeView(); return; }
  if (e.key === '+' || e.key === '=') { setZoom(tlZoom * 1.6); return; }
  if (e.key === '-' || e.key === '_') { setZoom(tlZoom / 1.6); return; }
  if (e.key === ' ') { e.preventDefault(); state.playing ? stop() : play(); }
  else if (e.key === 'ArrowRight') { stop(); setFrame(state.frame + 1); updateFaceUI(); }
  else if (e.key === 'ArrowLeft') { stop(); setFrame(state.frame - 1); updateFaceUI(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (picked === 'clip' && selClip && sound.byId(selClip)) $('clipRemove').click();
    else if (picked === 'text' && selText && texts.some((x) => x.id === selText)) $('textRemove').click();
    else if (picked === 'obj' && selObjs().length) $('btnDelete').click();
    else if (!deletePickedKeys() && selObjs().length) $('btnDelete').click();
  }
  else if (k === 'b') nextBeat();
  else if (k === 'w' || k === 'g') setMode('translate'); // G = grab, like Blender
  else if (k === 'e' || k === 'r') setMode('rotate'); // R = rotate, like Blender
  else if (k === 's' && !e.altKey && !e.shiftKey) setMode('scale'); // S = size, like Blender
  else if (e.key === 'Enter' && drawingPath) stopPathDrawing();
  else if (e.key === 'Escape') { if (drawingPath) stopPathDrawing(); else if (selKeys.size) unpickKeys(); else selectNode(null); }
});
let toastTimer = null;
function toast(msg, ms = 2800) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms); }
$('viewHome').onclick = homeView;
$('lostPill').onclick = homeView;
$('btnHelp').onclick = () => { $('helpModal').hidden = false; };
$('helpClose').onclick = () => { $('helpModal').hidden = true; try { localStorage.setItem('blocky-animator-helped', '1'); } catch (e) { /* ignore */ } };

// ===========================================================================
// Start screen (like the box other 3D apps show when they open)
// ===========================================================================
let hadSaved = false;
const closeStart = () => { $('startModal').hidden = true; };
function openStart() {
  $('startModal').hidden = false;
  try { $('stShow').checked = localStorage.getItem('blocky-start-hide') !== '1'; } catch (e) { /* ignore */ }
  const n = objects.filter((o) => o.type !== 'light').length;
  $('stContinue').disabled = !n;
  $('stContinueInfo').textContent = n ? (hadSaved ? 'Kept in this browser · ' : 'Open now · ') + n + (n === 1 ? ' thing' : ' things') + ' in the scene' : 'Nothing saved yet';
  drawStartCloud();
}
async function drawStartCloud() {
  const box = $('stCloud'); box.innerHTML = '';
  if (!cloud.cloudReady()) { box.innerHTML = '<p class="soft">Online saving is not switched on for this site yet.</p>'; return; }
  if (!cloud.user()) {
    const b = document.createElement('button'); b.className = 'start-item'; b.innerHTML = '<span class="ico">☁️</span><span><b>Sign in</b><small>See your online projects</small></span>';
    b.onclick = () => { closeStart(); openCloud(); }; box.appendChild(b); return;
  }
  box.innerHTML = '<p class="soft">Loading…</p>';
  try {
    const list = await cloud.listProjects(); box.innerHTML = '';
    if (!list.length) box.innerHTML = '<p class="soft">No online projects yet. Press 💾 Save while signed in.</p>';
    for (const p of list.slice(0, 6)) {
      const b = document.createElement('button'); b.className = 'start-item recent';
      const fresh = Date.now() - new Date(p.updated_at).getTime() < 90000;
      b.innerHTML = `<span class="thumb">${p.thumb ? `<img alt="" src="${p.thumb}">` : ''}</span><span><b></b><small>${fresh ? '🔴 being worked on right now · open it to watch live' : new Date(p.updated_at).toLocaleString()}</small></span>`;
      b.querySelector('b').textContent = p.name; b.title = 'Open ' + p.name;
      b.onclick = async () => { closeStart(); await openCloudProject(p); };
      box.appendChild(b);
    }
  } catch (e) { box.innerHTML = ''; const m = document.createElement('p'); m.className = 'soft'; m.textContent = 'Could not load: ' + e.message; box.appendChild(m); }
}
async function freshProject(make, mode = 'general', quiet = false) {
  if (!quiet && objects.some((o) => o.type !== 'light') && !await ask('Start a new animation? What is open now will be replaced. (Press 💾 Save or ☁️ Save online first to keep it.)', { yes: 'Start new', danger: true, title: 'New animation' })) throw new Error('cancelled');
  closeStart(); stop(); unlinkOnline(); await load({ objects: [], mode });
  if (make) await make();
  else { editCam.position.set(5, 4, 7); orbit.target.set(0, 1, 0); orbit.update(); shotCam.position.set(0, 1.4, 5.5); shotCam.lookAt(0, 1, 0); }
  forgetHistory(); updateUndoButtons(); changed();
}
$('btnStart').onclick = openStart;
$('stClose').onclick = closeStart;
$('stHelp').onclick = () => { closeStart(); $('helpModal').hidden = false; };
$('stShow').onchange = (e) => { try { localStorage.setItem('blocky-start-hide', e.target.checked ? '0' : '1'); } catch (er) { /* ignore */ } };
$('stContinue').onclick = () => { closeStart(); toast('↻ Your last work is open'); };
$('stNewEmpty').onclick = () => freshProject(null).catch(() => null).then((r) => r !== null && toast('New empty animation. Use ➕ Add on the left.'));
$('stNewStarter').onclick = () => freshProject(generalStarter).catch(() => null).then((r) => r !== null && toast('Two people with full bone rigs. Click one, then pick a move or click a body part to pose it.'));
async function generalStarter() {
  const man = (i) => addObject('model', { builtin: 'mannequin', color: PERSON_COLORS[i][0], accent: PERSON_COLORS[i][1], name: 'Person ' + (i + 1), armature: { type: 'humanoid', face: 0, points: MANNEQUIN_POINTS, mirror: true } }, null, false);
  // two real low-poly people (free CC0 models); the plain mannequins only if they cannot be loaded
  const a = await addRealPerson(PEOPLE_IDS[0], null, null, false).catch(() => man(0));
  const b = await addRealPerson(PEOPLE_IDS[1], null, null, false).catch(() => man(1));
  personNext = 2;
  a.root.position.set(-0.9, 0, 0); b.root.position.set(0.9, 0, 0);
  for (const o of objects) for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  frameTwo();
}
// the video camera and the working view, looking at two characters standing in the middle
function frameTwo() {
  shotCam.position.set(0, 1.4, 5.5); shotCam.lookAt(0, 1, 0);
  editCam.position.set(4, 3, 6); orbit.target.set(0, 1, 0); freeTarget.set(0, 1, 0); orbit.update();
}
async function minecraftStarter() {
  await setRealTextures(true, true); // the game's own block pictures (falls back to the app's own when offline)
  const a = await addObject('pixel', { name: 'Steve' }, null, false); a.root.position.set(-0.8, 0, 0);
  // the game's own villager (real model and skin) when there is internet; the app's copy otherwise
  const ve = villagerSkin('farmer', 'plains');
  const vskin = await Promise.race([officialSkin(ve).then((s) => s.url), new Promise((res) => setTimeout(() => res(null), 12000))]).catch(() => null);
  const b = await addObject('mob', { mob: 'villager', name: 'Villager', geo: vskin ? 'villager' : undefined, skin: vskin || undefined }, null, false); b.root.position.set(0.8, 0, 0);
  for (const o of objects) for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  frameTwo(); // just the two of them in an empty world: villages are in ➕ Add → Worlds
}
$('stNewMinecraft').onclick = () => freshProject(minecraftStarter, 'minecraft').catch(() => null).then((r) => r !== null && toast('▦ Minecraft animation: Steve and a villager. Villages, blocks and mobs are in ➕ Add on the left'));
async function robloxStarter() {
  // low-poly people with hair and clothes in a low-poly town (the blocky guys are still in ➕ Add)
  const a = await addRealPerson(PEOPLE_IDS[2], null, null, false).catch(() => addObject('blocky', { name: 'Noob' }, null, false));
  const b = await addRealPerson(PEOPLE_IDS[3], null, null, false).catch(() => addObject('blocky', { name: 'Guest' }, null, false));
  a.root.position.set(-0.8, 0, 0); b.root.position.set(0.8, 0, 0);
  for (const o of objects) for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  frameTwo(); // just the two of them in an empty world: towns and cities are in ➕ Add → Worlds
}
$('stNewRoblox').onclick = () => freshProject(robloxStarter, 'roblox').catch(() => null).then((r) => r !== null && toast('◧ Roblox animation: two Roblox people. Towns, cities and parts are in ➕ Add on the left'));
$('stSculpt').onclick = () => { closeStart(); openSculpt(); };
$('stOpenFile').onclick = () => { closeStart(); $('fileProject').click(); };
$('stImport').onclick = () => { closeStart(); $('fileUpload').click(); };
$('startModal').addEventListener('click', (e) => { if (e.target === $('startModal')) closeStart(); });

// ===========================================================================
// Sculpt workspace (js/sculpt.js)
// ===========================================================================
let sculpt = null;
function getSculpt() { if (!sculpt) openSculpt(true); return sculpt; }
// sculpt a model that is in the scene (an upload, a person…): its colours, textures and rig stay
async function sculptModel(obj) {
  if (!obj || obj.type !== 'model') return;
  stop(); selectNode(null);
  toast('✋ Opening the model for sculpting…');
  const model = await loadModelFile(obj.data);
  trimPieces(model, obj.data); // a piece on its own: only that piece; a model with pieces taken out: without them
  const list = modelPieces(model);
  // make it a handy size: about 2 tall, standing in the middle (and turned back on the way out)
  const box = new THREE.Box3(); for (const x of list) { x.geo.computeBoundingBox(); box.union(x.geo.boundingBox); }
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = 2.2 / Math.max(size.x, size.y, size.z, 1e-6);
  const T = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)), Tinv = T.clone().invert();
  for (const x of list) x.geo.applyMatrix4(T);
  const hadBones = !obj.armature && obj.kind !== 'object' && list.length && model.getObjectByProperty('isSkinnedMesh', true);
  await getSculpt().openEdit({
    pieces: list, title: 'Sculpt: ' + obj.name,
    onDone: async ({ edited, added, removed }) => {
      const meshes = { ...((obj.data.sculpted && obj.data.sculpted.meshes) || {}) };
      for (const e of edited) { e.geo.applyMatrix4(Tinv); const was = meshes[e.key]; meshes[e.key] = { ...geoToJSON(e.geo), painted: e.painted || !!(was && was.painted) }; }
      for (const k2 of removed) meshes[k2] = { removed: true };
      let n = Object.keys(meshes).filter((x) => x.startsWith('add')).length;
      for (const a of added) { a.geo.applyMatrix4(Tinv); meshes['add' + n++] = { ...geoToJSON(a.geo), color: a.color, name: a.name, painted: true }; }
      pushUndo();
      obj.data = { ...obj.data, sculpted: { meshes } };
      delete obj.data.rig;
      toast('✋ Putting the sculpted model back…');
      await rebuildModelObj(obj, true);
      toast(obj.armature ? '✋ Sculpt saved. The rig follows the new shape.' : hadBones ? '✋ Sculpt saved. Its bones from the file were replaced: use 🦴 Rig it step by step to animate it.' : '✋ Sculpt saved.');
    },
  });
}
function openSculpt(onlyMake = false) {
  if (!sculpt) {
    sculpt = createSculpt({
      toast, ask,
      onUse: async (objText, name) => {
        const url = 'data:text/plain;base64,' + btoa(unescape(encodeURIComponent(objText)));
        sculpt.close();
        pushUndo();
        const o = await addAndPlace('model', { model: url, format: 'obj', name });
        if (o) toast('✋ Your sculpt is in the scene. Separate pieces can become joints (🦴 Joint tool).');
      },
      onClose: () => { $('wsSculpt').classList.remove('on'); $('wsAnimate').classList.add('on'); },
    });
  }
  if (onlyMake) return;
  stop(); sculpt.open();
  $('wsSculpt').classList.add('on'); $('wsAnimate').classList.remove('on');
}
$('wsSculpt').onclick = () => openSculpt();
$('wsAnimate').onclick = () => { if (sculpt && sculpt.isOpen()) sculpt.close(); };

// ===========================================================================
// Guided tour (js/tour.js): shows by itself on the first visit; also in ❓ Help, ⚙️ and the start screen
// ===========================================================================
function tourSteps() {
  const firstBody = () => objects.find((o) => o.parts.length > 1 && o.joints && o.joints.root);
  return [
    { at: null, title: '👋 Welcome to 3▶ Animator', text: 'This short tour shows you the main parts of the app, one at a time. It takes about a minute.<br><br>Press <b>Next</b> (or the → key). You can close it any time with <b>Skip tour</b>, and see it again from ❓ Help or ⚙️.' },
    { at: '#btnStart', title: 'Start here', text: 'The start screen. Begin a <b>new animation</b>: empty, with characters, Minecraft style or Roblox style. You can also <b>sculpt</b> a model or <b>open</b> your saved work.' },
    { at: '#modeSel', title: 'Pick a style', text: '<b>General</b> is for any kind of animation. <b>Minecraft</b> and <b>Roblox</b> give you their characters, blocks and worlds. The Add panel changes with it.' },
    { at: '#left', title: '➕ Add things', text: 'Click a tile and it appears in your scene: people, shapes, animals, lights and more.' },
    { at: '#addUpload', title: '📦 Upload your own model', text: 'Bring in a 3D model (.glb, .fbx, .obj). Minecraft and Roblox characters and models with their own skeleton are rigged by themselves. For anything else the app asks: is it an <b>object</b> (a chair, a car) or something to <b>rig</b> (a person, a bird, a snake…)?<br><br>To rig it, you place each bone point on the model, step by step, then press <b>Done</b>. After that it can walk, run and use all the ready-made moves.' },
    { at: '#addSculpt', title: '✋ Sculpt', text: 'Make your own model from soft clay with brushes, then bring it into the scene. You can also sculpt any model that is already in your scene.' },
    { at: '#viewport', title: 'The 3D view', text: '<b>Click</b> a character to pick it. <b>Drag</b> on empty space to look around, <b>right-drag</b> to slide, use the <b>mouse wheel</b> to zoom. On a phone: one finger turns, two fingers zoom.' },
    { at: '#viewHome', title: '⌂ Home view', text: 'Lost? This brings everything back into sight (or press H).' },
    { at: '#right', title: 'The picked thing', before: () => { const o = firstBody(); if (o) selectNode(o.joints.root); }, text: 'When you pick a character, its body parts show here. Click a part (arm, knee, head…), choose <b>Move</b> or <b>Turn</b>, then drag the coloured arrows or rings that appear on that joint.' },
    { at: '#secMoves', title: '🏃 Ready-made moves', before: () => { $('secMoves').open = true; }, text: 'Walk, run, jump, wave, dance… One click puts the whole move on the timeline. Every rig type has its own moves (birds fly, snakes slither, fish swim).' },
    { at: '#secJoints', title: '🦴 Rig & joints', before: () => { const s = $('secJoints'); if (!s.hidden) s.open = true; }, text: 'Here you can rig a model, move its bones again, or press <b>✋ Sculpt this model</b> to change its shape. It keeps its colours, textures and rig.' },
    { at: '#keySave', title: '📸 Save pose', before: () => { $('secJoints').open = false; }, text: 'Make your own moves: pose the character, press <b>Save pose</b>. Move the red line on the timeline to a later time, change the pose, and press Save pose again. The app fills in the movement between.' },
    { at: '#tPlay', title: '▶️ Play', text: 'Watch your animation (or press Space).' },
    { at: '#btnSettings', title: '⚙️ Settings', text: 'How long the animation is and how smooth it plays. This tour is in here too, under <b>How to use the app</b>.' },
    { at: '#btnSave', title: '💾 Save your work', text: 'Your work is kept in this browser by itself. <b>Save</b> downloads it as a file. <b>☁️ Sign in</b> (top right) saves it online so you can open it on any computer.' },
    { at: '#btnRender', title: '🎬 Export video', text: 'When you are happy, turn your animation into an mp4 video for YouTube, Shorts or TikTok.' },
    { at: '#btnHelp', title: 'You are ready! 🎉', text: '❓ <b>Help</b> has every shortcut and this tour. A good first try: pick a person, click <b>Walk</b>, then press <b>Play</b>. Have fun animating!' },
  ];
}
function runTour(then) {
  if (tourIsOpen()) return;
  closeStart(); $('helpModal').hidden = true; $('settingsPop').hidden = true;
  if (sculpt && sculpt.isOpen()) sculpt.close();
  startTour(tourSteps(), { onEnd: () => { try { localStorage.setItem('blocky-tour-done', '1'); } catch (e) { /* ignore */ } if (then) then(); } });
}
$('helpTour').onclick = () => runTour();
$('setTour').onclick = () => runTour();
$('stTour').onclick = () => runTour();

// ===========================================================================
// Online projects (Supabase, js/cloud.js)
// ===========================================================================
let cloudId = null, cloudStamp = 0, cloudKey = '', cloudBusy = null, cloudAgain = false;
// the project without the view and the frame, to see if anything really changed
const projectKey = (p) => JSON.stringify({ ...p, editCam: null, frame: 0 });
// the project open now is not the online one any more (a file was opened, a new one started)
function unlinkOnline() { clearTimeout(cloudTimer); cloudId = null; cloudKey = ''; cloudStamp = 0; setCloudState('', ''); aiBackup = null; const b = document.getElementById('aiUndoAll'); if (b) b.hidden = true; }
function setCloudState(t, title) { $('cloudState').textContent = t; $('cloudState').title = title || ''; }
async function saveOnline(loud) {
  if (!cloud.cloudReady() || !cloud.user() || loadingProject) return null;
  if (rendering && !loud) { cloudAgain = true; return null; }
  if (cloudBusy) { cloudAgain = true; return cloudBusy; }
  const run = (async () => {
    const data = serialize(), key = projectKey(data);
    if (!loud && cloudId && key === cloudKey) return cloudId; // nothing new
    const name = $('cloudName').value.trim() || 'My animation ' + new Date().toLocaleDateString(); $('cloudName').value = name;
    setCloudState('⏳', 'Saving online…');
    try {
      const forId = cloudId;
      const r = await cloud.saveProject({ id: cloudId, name, data, thumb: thumbnail() });
      if (cloudId !== forId) return null; // another project was opened meanwhile: this one is not linked to it
      cloudId = r.id; cloudStamp = r.stamp; cloudKey = key;
      setCloudState('✓', 'Saved online as "' + name + '" — it saves by itself after each change');
      if (loud) toast(`☁️ Saved online as "${name}". It is on your Start screen, and from now on it saves by itself.`, 4200);
      if (!$('cloudModal').hidden) drawCloud();
      return cloudId;
    } catch (e) {
      setCloudState('⚠️', 'Not saved online: ' + e.message);
      if (loud) tell('Could not save online: ' + e.message); else toast('⚠️ Could not save online: ' + e.message, 4000);
      return null;
    }
  })();
  cloudBusy = run;
  try { return await run; } finally { cloudBusy = null; if (cloudAgain) { cloudAgain = false; clearTimeout(cloudTimer); cloudTimer = setTimeout(() => saveOnline(false), 1500); } }
}
// 🔴 Live: an online project open here follows the changes saved somewhere else (the AI working in another tab, another computer)
let livePulling = false;
async function followLive() {
  if (!cloudId || !cloud.user() || document.hidden || rendering || livePulling || cloudBusy) return;
  if (Date.now() - lastLocalChange < 2000 || (sculpt && sculpt.isOpen()) || rw.obj || dialogOpen()) return; // in the middle of something here
  livePulling = true;
  try {
    const info = await cloud.projectInfo(cloudId); if (!info) return;
    const stamp = new Date(info.updated_at).getTime();
    if (!stamp || stamp <= cloudStamp) return;
    if (projectKey(serialize()) !== cloudKey) return; // you changed something here that is not online yet: yours goes first
    const data = await cloud.openProject(cloudId);
    if (projectKey(serialize()) !== cloudKey) return;
    // put it in, but keep your view, the frame you are on and the playing
    const view = { p: editCam.position.toArray(), t: orbit.target.toArray() }, frame = state.frame, wasPlaying = state.playing, look = state.view;
    ignoreChangesUntil = Date.now() + 2500;
    await load({ ...data, editCam: view, frame: Math.min(frame, Math.round((data.seconds || state.seconds) * (data.fps || 30))) });
    if (look !== 'free') setView(look);
    if (wasPlaying) play();
    $('cloudName').value = info.name || $('cloudName').value;
    cloudStamp = stamp; cloudKey = projectKey(serialize());
    setCloudState('🔴', 'Live: this project changed somewhere else and was updated here ' + new Date().toLocaleTimeString());
    toast('🔴 Live: updated with the newest changes', 1800);
  } catch (e) { /* offline for a moment: try again next time */ } finally { livePulling = false; }
}
setInterval(followLive, 4000);
function updateCloudButton() {
  const u = cloud.user();
  $('cloudLabel').textContent = u ? u.email.split('@')[0] : 'Sign in';
  $('btnCloud').classList.toggle('on', !!u); if (typeof fitTopbar === 'function') fitTopbar();
}
cloud.onAuthChange(() => { updateCloudButton(); if (!$('cloudModal').hidden) drawCloud(); if (wantOnlineSave && cloud.user()) { wantOnlineSave = false; saveOnline(true); } });
function cloudMsg(t, id = 'cloudMsg') { $(id).textContent = t; }
function openCloud() {
  $('cloudModal').hidden = false; drawCloud();
  // only show Apple when it is switched on in Supabase (Google always shows, and explains itself if it is off)
  if (cloud.cloudReady()) cloud.providers().then((on) => { $('cloudApple').hidden = !on.apple; }).catch(() => {});
}
async function drawCloud() {
  const ready = cloud.cloudReady(), u = cloud.user();
  $('cloudOff').hidden = ready; $('cloudSignIn').hidden = !ready || !!u; $('cloudIn').hidden = !ready || !u;
  if (!ready || !u) return;
  $('cloudWho').textContent = u.email;
  const list = $('cloudList'); list.innerHTML = '<p class="soft">Loading your projects…</p>';
  try {
    const items = await cloud.listProjects(); list.innerHTML = '';
    if (!items.length) list.innerHTML = '<p class="soft">No online projects yet.</p>';
    for (const p of items) {
      const row = document.createElement('div'); row.className = 'cloud-row' + (p.id === cloudId ? ' on' : '');
      row.innerHTML = `<span class="thumb">${p.thumb ? `<img alt="" src="${p.thumb}">` : ''}</span><span class="name"><b></b><small>${new Date(p.updated_at).toLocaleString()} · ${Math.max(1, Math.round((p.size || 0) / 1024))} KB</small></span><button class="open">Open</button><button class="del" title="Delete this online project">Delete</button>`;
      row.querySelector('b').textContent = p.name;
      row.querySelector('.open').onclick = () => openCloudProject(p);
      row.querySelector('.del').onclick = async () => {
        if (!await ask(`Delete "${p.name}" from your online projects? This cannot be undone.`, { yes: 'Delete', danger: true })) return;
        try { await cloud.deleteProject(p.id); if (cloudId === p.id) cloudId = null; drawCloud(); } catch (e) { cloudMsg(e.message, 'cloudMsg2'); }
      };
      list.appendChild(row);
    }
  } catch (e) { list.innerHTML = ''; cloudMsg('Could not load your projects: ' + e.message, 'cloudMsg2'); }
}
async function openCloudProject(p) {
  try {
    toast('☁️ Opening ' + p.name + '…');
    const data = await cloud.openProject(p.id);
    ignoreChangesUntil = Date.now() + 2500;
    unlinkOnline(); await load(data); cloudId = p.id; $('cloudName').value = p.name; $('cloudModal').hidden = true;
    cloudStamp = new Date(p.updated_at).getTime() || 0; cloudKey = projectKey(serialize());
    setCloudState('✓', 'Online project "' + p.name + '": it saves by itself, and shows changes made somewhere else (like the AI) live');
    changed();
    toast('☁️ ' + p.name + ' is open. Changes save by themselves, and you see the AI\'s changes live.', 3500);
  } catch (e) { tell('Sorry, that project could not be opened: ' + e.message); }
}
function thumbnail() {
  try {
    draw();
    const c = document.createElement('canvas'); c.width = 240; c.height = 135;
    const g = c.getContext('2d'), w = canvas.width, h = canvas.height, r = Math.max(240 / w, 135 / h);
    g.drawImage(canvas, (240 - w * r) / 2, (135 - h * r) / 2, w * r, h * r);
    return c.toDataURL('image/jpeg', 0.7);
  } catch (e) { return null; }
}
$('btnCloud').onclick = openCloud;
$('cloudClose').onclick = () => { $('cloudModal').hidden = true; };
$('cloudSignIn').onsubmit = async (e) => {
  e.preventDefault(); cloudMsg('Signing in…');
  try { await cloud.signIn($('cloudEmail').value.trim(), $('cloudPass').value); cloudMsg(''); $('cloudResend').hidden = true; toast('☁️ Signed in'); $('cloudPass').value = ''; }
  catch (er) { cloudMsg(er.message); $('cloudResend').hidden = !/not confirmed/.test(er.message); }
};
// Continue with Google / Apple (they only work once switched on in the Supabase project)
for (const [id, prov, name] of [['cloudGoogle', 'google', 'Google'], ['cloudApple', 'apple', 'Apple']]) {
  $(id).onclick = async () => {
    cloudMsg('Opening ' + name + '…');
    try {
      const on = await cloud.providers();
      if (!on[prov]) { cloudMsg(`Sign-in with ${name} is not switched on for this website yet. The site owner turns it on in Supabase (Authentication → Sign In / Providers → ${name}). Until then, use your email below.`); return; }
      await saveProject(); // your work is kept while you visit the sign-in page
      try { if (wantOnlineSave) sessionStorage.setItem('save-online-after-sign-in', '1'); } catch (e) { /* ignore */ }
      cloud.signInWith(prov);
    } catch (er) { cloudMsg(er.message); }
  };
}
$('cloudDoSignUp').onclick = async () => {
  const em = $('cloudEmail').value.trim(), pw = $('cloudPass').value;
  if (!em || pw.length < 6) return cloudMsg('Type your email and a password of at least 6 letters, then press Create account.');
  cloudMsg('Making your account…');
  try {
    const r = await cloud.signUp(em, pw);
    cloudMsg(r.confirm ? 'Almost done: we sent a link to ' + em + '. Open that email (look in Spam or Promotions too) and click the link. It can take a few minutes.' : '');
    $('cloudResend').hidden = !r.confirm;
    if (!r.confirm) toast('☁️ Account made. You are signed in.');
  } catch (er) { cloudMsg(er.message); $('cloudResend').hidden = true; }
};
$('cloudResend').onclick = async () => {
  const em = $('cloudEmail').value.trim(); if (!em) return cloudMsg('Type your email first.');
  cloudMsg('Sending…');
  try { await cloud.resendConfirm(em); cloudMsg('A new link is on its way to ' + em + '. Look in Spam too. Use the newest email only.'); } catch (er) { cloudMsg(er.message); }
};
$('cloudForgot').onclick = async () => {
  const em = $('cloudEmail').value.trim(); if (!em) return cloudMsg('Type your email first.');
  try { await cloud.resetPassword(em); cloudMsg('If that email has an account, a link to set a new password is on its way.'); } catch (er) { cloudMsg(er.message); }
};
$('cloudNewPw').onsubmit = async (e) => {
  e.preventDefault(); const pw = $('cloudNewPass').value;
  if (pw.length < 6) return cloudMsg('Use at least 6 letters or numbers.', 'cloudMsg3');
  cloudMsg('Saving…', 'cloudMsg3');
  try { await cloud.setPassword(pw); $('cloudNewPass').value = ''; $('cloudNewPw').hidden = true; cloudMsg('', 'cloudMsg3'); toast('🔑 New password saved'); }
  catch (er) { cloudMsg(er.message, 'cloudMsg3'); }
};
$('cloudSignOut').onclick = async () => { await cloud.signOut().catch(() => {}); cloudId = null; setCloudState('', ''); toast('Signed out'); };
$('cloudSave').onclick = async () => {
  const name = $('cloudName').value.trim() || 'My animation'; $('cloudName').value = name;
  cloudMsg('Saving…', 'cloudMsg2'); $('cloudSave').disabled = true;
  try { const ok = await saveOnline(true); if (!ok) throw new Error('see the message'); cloudMsg('Saved ✓ — from now on it saves by itself', 'cloudMsg2'); } catch (e) { cloudMsg('Could not save: ' + e.message, 'cloudMsg2'); }
  $('cloudSave').disabled = false;
};

async function starterScene() {
  const a = await addObject('pixel', { name: 'Steve' }, null, false); a.root.position.set(-0.8, 0, 0);
  const b = await addObject('blocky', { name: 'Noob' }, null, false); b.root.position.set(0.8, 0, 0);
  for (const [x, z, t] of [[-3, -2, 'log'], [-3, -3, 'log'], [3, -3, 'stone'], [2, -3, 'stone']]) {
    const blk = await addObject('block', { blockType: t, name: t + ' block' }, null, false); blk.root.position.set(x, 0, z);
  }
  for (const o of objects) for (const p of o.parts) restPose.set(p.nodeId, pack(nodes.get(p.nodeId)));
  shotCam.position.set(0, 1.4, 5.5); shotCam.lookAt(0, 1, 0);
  editCam.position.set(5, 4, 7); orbit.target.set(0, 1, 0); orbit.update();
  changed();
}

async function start() {
  initSkinEditor(); initDialog(saveFile);
  window.addEventListener('resize', resize);
  drawTicks();
  let loaded = false;
  try {
    const saved = await readSaved(); hadSaved = !!saved;
    if (saved) { await load(JSON.parse(saved)); loaded = objects.length > 0; if (loaded) toast('👋 Welcome back! Your last animation is open.'); }
  } catch (e) { console.error(e); }
  if (!loaded) { setAppMode('general'); await generalStarter(); changed(); }
  drawKeyDots(); setFrame(state.frame); updatePip(); updateUndoButtons(); updateSoundUI(); refreshFollowList();
  let showStart = true; try { showStart = localStorage.getItem('blocky-start-hide') !== '1'; } catch (e) { /* ignore */ }
  { const bad = cloud.readAuthError(); if (bad) tell('Sign-in did not work: ' + bad); }
  cloud.readSessionFromURL()?.then?.((u) => {
    if (!u) return;
    if (u.via === 'recovery') { closeStart(); openCloud(); $('cloudNewPw').hidden = false; $('cloudNewPass').focus(); return; }
    toast('☁️ Signed in as ' + u.email);
    let again = false; try { again = sessionStorage.getItem('save-online-after-sign-in') === '1'; sessionStorage.removeItem('save-online-after-sign-in'); } catch (e) { /* ignore */ }
    if (again) { closeStart(); saveOnline(true); } // you pressed Save online before signing in
  }).catch((er) => tell('Sign-in did not work: ' + er.message));
  updateCloudButton();
  let toured = true; try { toured = localStorage.getItem('blocky-tour-done') === '1'; } catch (e) { /* ignore */ }
  if (!toured) setTimeout(() => runTour(() => { if (showStart) openStart(); }), 600); // first visit: the tour, then the start screen
  else if (showStart) openStart();
  requestAnimationFrame(loop);
}
start();

// For AI tools and the browser console. Try: blocky.help()
window.blocky = {
  // where a point of the world is on the screen (page pixels), for tests and scripts
  toScreen: (xyz) => screenOf(new THREE.Vector3(...xyz)),
  // which rig control is under a point of the page: blocky.ctlAt(x, y) → {joint, kind} or null
  ctlAt: (x, y) => { const g = ctlHit({ clientX: x, clientY: y, button: 0, shiftKey: false }); return g ? { joint: g.userData.ctl.joint, kind: g.userData.ctl.kind } : null; },
  help: () => COMMANDS, run: runCommands, axisSpots: () => { drawAxisBall(); return abSpots.map(({ name, sgn, x, y, z }) => ({ name, sgn, x, y, z })); }, describe: describeScene,
  state, keys, objects, nodes, setFrame, saveKey, selectNode, selectMany, setView, serialize, load, gizmo, surfaceAt: (x, z, fromY) => surfaceAt(x, z, fromY),
  applyPreset, PRESETS, tour: () => runTour(), handleFile: (f, how = { kind: 'auto' }) => handleFile(f, how), handleFiles: (fs, how = { kind: 'auto' }) => handleFiles(fs, how), startRig, rig: rw, setFace, followPath, cameraMove, autoTalk, autoBlink, play, stop,
  sound, texts, addText, exportVideo, nextBeat, SFX,
  // for long videos made in pieces: draws any frame at any size (see AI_GUIDE.md)
  frameDrawer: makeFrameDrawer, editorStuff, checkClips,
  // the working view (not the video camera): where you look from and at
  lookFrom: (at, look) => { setView('free'); editCam.position.fromArray(at); orbit.target.fromArray(look); freeTarget.fromArray(look); orbit.update(); },
  // a texture pack: { textureName: 'data:image/png;…' } (also 'name.top' / 'name.side' / 'name.front' / 'name.bottom')
  setTexturePack: (p) => { plantMats.clear(); return applyTexturePack(p); }, getTexturePack: () => texturePack,
  // real Minecraft textures and skins, fetched from Mojang's official sample pack (true when it worked)
  useRealTextures: (on = true) => setRealTextures(on, true),
  mobSkins: () => MOB_SKINS.map((m) => m.label), addMobWithSkin: (label) => { const e = MOB_SKINS.find((m) => m.label.toLowerCase() === String(label).toLowerCase()); if (!e) throw new Error('unknown mob skin ' + label); return addMobSkin(e); },
  // Roblox-style clothes: blocky.outfits() → names; blocky.putOutfit('hoodie', guy); blocky.clothes(guy, shirtUrl, pantsUrl); blocky.hairColor(guy, '#e8c66a')
  // rig controls (IK): blocky.reach(guy, 'handL' | 'handR' | 'footL' | 'footR' | 'footFL'…, [x, y, z]) moves a hand or foot there and bends the limb
  reach: (o, limb, at) => {
    updateControls(o); const rec = ctl.byObj.get(o.id); if (!rec) throw new Error(o.name + ' has no controls');
    const side = limb.replace(/^(hand|foot|paw)/, ''), arm = /^hand/.test(limb);
    const c = rec.list.map((g) => g.userData.ctl).find((x) => x.chain && (arm ? x.chain[0] === 'arm' + side : x.chain[0] === 'leg' + side));
    if (!c) throw new Error('no ' + limb + ' control on ' + o.name);
    solveIK(c, new THREE.Vector3(...at)); saveKey(state.frame, c.chain.map((n) => o.joints[n])); return true;
  },
  controls: (o) => { updateControls(o); const r = ctl.byObj.get(o.id); return r ? r.list.map((g) => ({ joint: g.userData.ctl.joint, kind: g.userData.ctl.kind, at: g.position.toArray().map((n) => +n.toFixed(3)) })) : []; },
  outfits: () => Object.keys(OUTFITS),
  putOutfit: (id, o) => { const pic = outfitPictures(id); if (!pic) throw new Error('unknown outfit ' + id); return setClothes(o, pic.shirt, pic.pants); },
  clothes: (o, shirt = null, pants = null) => setClothes(o, shirt, pants),
  hairColor: (o, c) => { o.data = { ...o.data, hairColor: c }; dressUp(o); repick(o); changed(); },
  playerSkin: (label, o) => usePlayerSkin(PLAYER_SKINS.find((m) => m.label.toLowerCase() === String(label).toLowerCase()), o),
  // where a thing is on the screen (for tools that click the page): blocky.where('Steve') → {x, y}
  // where a point in the 3D world is on the screen: blocky.toScreen([x, y, z]) → {x, y}
  toScreen(pt) {
    const v = new THREE.Vector3(...pt).project(activeCam()); const r = canvas.getBoundingClientRect(), vr = viewRect();
    return { x: Math.round(r.left + vr.x + (v.x + 1) / 2 * vr.w), y: Math.round(r.top + vr.y + (1 - v.y) / 2 * vr.h) };
  },
  where(name) {
    const o = findObj(name); if (!o) return null;
    const v = new THREE.Box3().setFromObject(o.root).getCenter(new THREE.Vector3()); v.project(activeCam());
    const r = canvas.getBoundingClientRect(), vr = viewRect();
    return { x: Math.round(r.left + vr.x + (v.x + 1) / 2 * vr.w), y: Math.round(r.top + vr.y + (1 - v.y) / 2 * vr.h) };
  },
};
window.animator = window.blocky; // the same scripting object, under the app's new name

// ===========================================================================
// Link to an AI on this computer (Claude Code, Codex…): see js/ailink.js and connect.md
// ===========================================================================
let aiBackup = null; // the scene as it was before the AI changed it (for "Undo AI changes")
function aiBefore() { if (!aiBackup) { aiBackup = JSON.stringify({ scene: serialize(), cloudId, name: $('cloudName').value }); $('aiUndoAll').hidden = false; } }
function aiSay(who, what) { toast(`🤖 ${who}: ${what}`); }
function needSignIn() { if (!cloud.cloudReady()) throw new Error('Online saving is not set up on this website.'); if (!cloud.user()) throw new Error('Nobody is signed in to 3D Animator in the browser. Ask the person to press ☁️ Sign in at the top of the app, then try again.'); }
function shrinkShot(src, w) {
  const h = Math.round(src.height * w / src.width), c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(src, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.85);
}
let aiVideo = null; const AI_PART = 4 * 1024 * 1024; // a finished video is sent to the connector in pieces
const aiOps = {
  status: () => ({
    app: '3D Animator', website: location.origin + location.pathname, signedIn: (cloud.user() || {}).email || null,
    onlineProject: cloudId ? { id: cloudId, name: $('cloudName').value || null, savesByItself: !!cloud.user(), lastState: $('cloudState').title || null } : null, style: state.mode,
    things: objects.map((o) => o.name), frame: state.frame, seconds: state.seconds, fps: state.fps, playing: !!state.playing,
  }),
  help: () => COMMANDS + `
MORE
- To change things the commands can't, use animator_js with the "blocky" scripting object.
- Frames are counted from 0. The video length is set with {"do":"length","seconds":N}.
- After building, look at animator_screenshot (camera view) at a few frames to check the result.`,
  describe: () => describeScene(),
  run: async ({ commands }, who) => {
    if (!Array.isArray(commands)) throw new Error('commands must be a list');
    aiBefore(); aiSay(who, `doing ${commands.length} step${commands.length === 1 ? '' : 's'}…`);
    const lines = await runCommands(commands);
    return { result: lines, things: objects.map((o) => o.name), seconds: state.seconds };
  },
  screenshot: async ({ view = 'camera', frame, width = 960 }) => {
    width = Math.max(160, Math.min(1920, width | 0 || 960));
    const at = frame == null ? state.frame : Math.max(0, frame | 0);
    if (view === 'editor') {
      if (at !== state.frame) setFrame(at);
      draw(); return { image: shrinkShot(canvas, Math.min(width, canvas.width)), note: `Editor view at frame ${at}.` };
    }
    const fd = makeFrameDrawer(width, Math.round(width / VIDEO_ASPECT));
    try { const pic = fd.draw(at); return { image: pic.toDataURL('image/jpeg', 0.85), note: `Camera view at frame ${at} of ${Math.round(state.seconds * state.fps)}.` }; }
    finally { fd.dispose(); setFrame(state.frame); }
  },
  timeline: ({ frame, play: p, stop: s }) => {
    if (s) stop(); if (frame != null) setFrame(Math.max(0, frame | 0)); if (p) play();
    return { frame: state.frame, playing: !!state.playing };
  },
  projects: async () => { needSignIn(); return (await cloud.listProjects()).map((p) => ({ id: p.id, name: p.name, saved: p.updated_at })); },
  open: async ({ id, name }, who) => {
    needSignIn();
    const all = await cloud.listProjects();
    const p = all.find((x) => x.id === id) || (name && all.find((x) => x.name.toLowerCase() === String(name).toLowerCase())) || (name && all.find((x) => x.name.toLowerCase().includes(String(name).toLowerCase())));
    if (!p) throw new Error('No online project called ' + (id || name) + '. Use animator_projects to see them.');
    aiBefore(); aiSay(who, 'opening "' + p.name + '"');
    const data = await cloud.openProject(p.id);
    ignoreChangesUntil = Date.now() + 2500;
    await load(data); cloudId = p.id; $('cloudName').value = p.name; cloudStamp = new Date(p.updated_at).getTime() || 0; cloudKey = projectKey(serialize()); changed();
    return { opened: p.name, id: p.id, things: objects.map((o) => o.name), seconds: state.seconds };
  },
  save: async ({ name, as_new }, who) => {
    if (cloud.cloudReady() && !cloud.user()) { // open the sign-in window for the person; it saves by itself once they are in
      if (name) $('cloudName').value = name; if (as_new) cloudId = null;
      wantOnlineSave = true; openCloud(); cloudMsg('🔒 Sign in first to save online. ' + (who || 'The AI') + ' wants to save this project online, so you can watch it from your Start screen.');
      throw new Error('Sign in first to save online. Nobody is signed in to 3D Animator in the browser, so the sign-in window is now open for the person. Ask them to sign in (Continue with Google is quickest); the project then saves online by itself, and every change after that too.');
    }
    needSignIn();
    const nm = name || $('cloudName').value || 'My animation';
    aiSay(who, 'saving "' + nm + '" online');
    if (as_new) cloudId = null;
    $('cloudName').value = nm;
    const id = await saveOnline(true);
    if (!id) throw new Error('Could not save online: ' + $('cloudState').title);
    return { saved: nm, id, note: 'From now on every change saves online by itself within a few seconds, so the person can open this project from their Start screen (on any computer) and watch it change live.' };
  },
  import: async ({ name, data, kind = 'auto', appear = 0 }, who) => {
    const bin = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    aiBefore(); aiSay(who, 'bringing in ' + name);
    const before = new Set(objects.map((o) => o.id));
    addAppear = Math.max(0, Math.round(+appear || 0)); if (addAppear) ensureLength(addAppear + 1);
    try { await handleFiles([new File([bin], name)], { kind: ['auto', 'object', 'rig'].includes(kind) ? kind : 'auto' }); } finally { addAppear = null; }
    const added = objects.filter((o) => !before.has(o.id)).map((o) => ({ name: o.name, joints: isCharacter(o) ? Object.keys(o.joints).filter((j) => j !== 'root') : undefined }));
    return { added, note: kind === 'rig' ? 'The person can now check the bones and press Done.' : undefined };
  },
  newProject: async ({ style = 'general', starter = true, name }, who) => {
    const mode = ['general', 'minecraft', 'roblox'].includes(style) ? style : 'general';
    aiBefore(); aiSay(who, 'starting a new ' + mode + ' animation');
    const make = !starter ? null : mode === 'minecraft' ? minecraftStarter : mode === 'roblox' ? robloxStarter : generalStarter;
    const bk = aiBackup; await freshProject(make, mode, true); aiBackup = bk; $('aiUndoAll').hidden = !bk; // "Undo AI changes" still brings the old scene back
    $('cloudName').value = name || '';
    return { style: mode, things: objects.map((o) => o.name), seconds: state.seconds, note: 'New project, not saved online yet (use animator_save_project).' };
  },
  exportVideo: async ({ shape = 'wide', quality = 720 }, who) => {
    if (rendering) throw new Error('A video is already being made. Wait for it to finish.');
    const sh = ['wide', 'tall', 'square'].includes(shape) ? shape : 'wide';
    const q = [180, 360, 480, 720, 1080, 1440, 2160].includes(+quality) ? +quality : 720;
    const [W, H] = videoSize(sh, q);
    stop(); aiSay(who, `making the video (${W}×${H})`);
    $('renderSetup').hidden = true; $('renderDone').hidden = true; $('renderProgress').hidden = false; $('renderBar').style.width = '0%'; $('renderModal').hidden = false;
    const r = await exportVideo(W, H, { fadeOut: sound.loaded ? 1.5 : 0 });
    if (!r) throw new Error('The video was stopped before it was finished.');
    aiVideo = r.blob;
    return { size: r.blob.size, ext: r.ext, width: W, height: H, seconds: +(totalFrames() / state.fps).toFixed(2), withSound: r.withSound, parts: Math.ceil(r.blob.size / AI_PART) };
  },
  videoPart: async ({ i }) => {
    if (!aiVideo) throw new Error('No video has been made yet.');
    const b = new Uint8Array(await aiVideo.slice(i * AI_PART, (i + 1) * AI_PART).arrayBuffer());
    let bin = ''; for (let k = 0; k < b.length; k += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(k, k + 0x8000));
    return { data: btoa(bin) };
  },
  undoAi: async (a, who) => {
    if (!aiBackup) return 'Nothing to undo: the AI has not changed this scene yet.';
    const b = JSON.parse(aiBackup); aiBackup = null; $('aiUndoAll').hidden = true;
    clearTimeout(cloudTimer); cloudId = b.cloudId || null; $('cloudName').value = b.name || ''; // (back to the project it was, online too)
    await load(b.scene || b); cloudKey = ''; changed(); aiSay(who, 'put the scene back');
    return 'The scene is back to how it was before the AI started.';
  },
  // 🧩 the pieces inside an imported model (door, windows, roof…)
  pieces: async ({ thing, take_out, put_back }, who) => {
    const o = findObj(thing || ''); if (!o) throw new Error('No thing called ' + thing + '. Things: ' + objects.map((x) => x.name).join(', '));
    if (put_back) {
      if (o.data.piece == null) throw new Error(o.name + ' is not a piece taken out of a model');
      aiBefore(); aiSay(who, 'putting ' + o.name + ' back in its model'); await putPieceBack(o);
      return { things: objects.map((x) => x.name) };
    }
    const list = o._pieces || [];
    if (take_out) {
      const want = (Array.isArray(take_out) ? take_out : [take_out]).map((x) => String(x).toLowerCase());
      aiBefore(); const made = [];
      for (const w of want) {
        const pc = (o._pieces || []).find((p) => p.name.toLowerCase() === w) || (o._pieces || []).find((p) => p.name.toLowerCase().includes(w));
        if (!pc) throw new Error('No piece called ' + w + ' in ' + o.name + '. Pieces: ' + (o._pieces || []).map((p) => p.name).join(', '));
        aiSay(who, 'taking ' + pc.name + ' out of ' + o.name);
        const n = await takePieceOut(o, pc.path); if (n) made.push(n.name);
      }
      return { tookOut: made, note: 'Each one is now a thing of its own: use its name with place/pose/path like any other thing.', things: objects.map((x) => x.name) };
    }
    return { thing: o.name, pieces: list.map((p) => p.name), pieceOf: o.data.piece != null ? (objectById(o.data.pieceOf) || {}).name || null : undefined,
      note: list.length ? 'Use take_out with piece names to make them things of their own.' : o.data.piece != null ? 'This is a piece on its own; put_back puts it back in its model.' : 'This model is one single piece: it cannot be taken apart.' };
  },
  // ✋ sculpt and paint: a new sculpt, or a model from the scene
  sculpt: async (a, who) => {
    const act = String(a.action || 'describe').replace(/_(\w)/g, (m, c) => c.toUpperCase());
    if (act === 'edit') {
      const o = findObj(a.model || a.thing || ''); if (!o || o.type !== 'model') throw new Error('No model called ' + (a.model || a.thing) + '. Models: ' + objects.filter((x) => x.type === 'model').map((x) => x.name).join(', '));
      if (sculpt && sculpt.isEditing()) throw new Error('A model is already open in sculpt: use done or cancel first');
      aiBefore(); aiSay(who, 'opening ' + o.name + ' in sculpt');
      await sculptModel(o); $('wsSculpt').classList.add('on'); $('wsAnimate').classList.remove('on');
      return getSculpt().api.describe();
    }
    if (act === 'open') { aiSay(who, 'opening sculpt'); openSculpt(); return getSculpt().api.open(); }
    const api = getSculpt().api;
    if (act === 'done' || act === 'finish') { aiSay(who, 'putting the sculpt back'); const before = new Set(objects.map((x) => x.id)); await api.finish(); return { done: true, added: objects.filter((x) => !before.has(x.id)).map((x) => x.name), things: objects.map((x) => x.name) }; }
    if (!api[act]) throw new Error('action must be one of: describe open edit pick add_shape stroke fill transform copy remove more_detail smooth_all undo start_over screenshot done cancel close');
    if (act === 'screenshot') return { image: api.screenshot(a), note: 'The sculpt seen from the front' + (a.turn ? `, turned ${a.turn}°` : '') + '.' };
    if (act !== 'describe') aiSay(who, 'sculpting: ' + act);
    return await api[act](a);
  },
  js: async ({ code }) => {
    aiBefore();
    const AsyncFn = Object.getPrototypeOf(async function () {}).constructor;
    const r = await new AsyncFn('blocky', 'THREE', code)(window.blocky, THREE);
    tracksDirty = true; // keyframes the script added or changed play from now on
    drawKeyDots(); updateSelUI(); changed();
    try { return JSON.parse(JSON.stringify(r === undefined ? null : r)); } catch (e) { return String(r); }
  },
};
window.blocky.ops = aiOps; // the same actions the AI connector uses (for scripts and tests)
const aiLink = startAiLink({
  ops: aiOps,
  notify: (t) => toast(t),
  onStatus: ({ on, linked, who, replaced }) => {
    const b = $('aiLinkBadge');
    b.hidden = !on; b.classList.toggle('live', linked);
    b.textContent = linked ? '🤖 ' + who.join(' + ') + ' linked' : replaced ? '🤖 Linked in another tab' : '🤖 Waiting for AI…';
    b.title = linked ? 'An AI on this computer is working in this tab. Click to unlink.' : 'Looking for Claude Code or Codex on this computer. Click to stop.';
    $('aiLinkBtn').textContent = on ? '⛔ Unlink' : '🔗 Link Claude Code / Codex';
    $('aiLinkState').textContent = linked ? `Linked to ${who.join(' and ')}. Ask it in your terminal to make or change an animation.` : on ? 'Waiting… start Claude Code (or Codex) with the 3D Animator connector installed.' : '';
  },
});
// the top bar stays one row: hide words, step by step, while it does not fit
function fitTopbar() {
  const bar = $('topbar'); if (!bar) return;
  for (let i = 1; i <= 4; i++) bar.classList.remove('fit' + i);
  if (innerWidth <= 860) return;
  for (let i = 1; i <= 4 && bar.scrollWidth > bar.clientWidth + 1; i++) bar.classList.add('fit' + i);
}
// the bar over the 3D view too: words go (icons stay) while its buttons do not all fit
function fitViewbar() {
  const bar = $('viewBar'); if (!bar) return;
  bar.classList.remove('fit1', 'fit2');
  for (let i = 1; i <= 2 && bar.scrollWidth > bar.clientWidth + 1; i++) bar.classList.add('fit' + i);
}
addEventListener('resize', () => { fitTopbar(); fitViewbar(); }); fitTopbar(); fitViewbar(); setTimeout(() => { fitTopbar(); fitViewbar(); }, 600); // (again once the fonts are in)
if (window.ResizeObserver) new ResizeObserver(() => fitViewbar()).observe($('center'));
$('snapBtn').onclick = () => { setSnap(!snapOn); toast(snapOn ? '🧲 Surfaces on: things stand on floors, tables, hills and imported models when you drag them, add them or walk them' : '🧲 Surfaces off: things move freely (they can float or sink)'); };
setSnap(snapOn);
$('aiSetupLine').textContent = 'Set up the 3D Animator connector for me by following ' + (/^https?:$/.test(location.protocol) && !/claude|anthropic|usercontent/.test(location.hostname) ? location.origin + location.pathname.replace(/[^/]*$/, '') : 'https://3d-animator.iwehafrancx.workers.dev/') + 'connect.md';
$('aiSetupCopy').onclick = async () => { const t = $('aiSetupLine').textContent; try { await navigator.clipboard.writeText(t); } catch (e) { const r = document.createRange(); r.selectNodeContents($('aiSetupLine')); getSelection().removeAllRanges(); getSelection().addRange(r); document.execCommand('copy'); } toast('📋 Copied. Paste it into Claude Code (or Codex).'); };
$('aiLinkBtn').onclick = () => { if (aiLink.isOn()) aiLink.off(); else aiLink.start(); };
$('aiLinkBadge').onclick = () => { if (aiLink.linked() ? confirm('Unlink the AI from this tab?') : true) aiLink.off(); };
$('aiUndoAll').onclick = async () => { await aiOps.undoAi({}, 'You'); };
