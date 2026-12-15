// "Real Minecraft textures": block pictures and mob skins fetched, in the viewer's own browser, from
// Mojang's official public sample pack on GitHub (github.com/Mojang/bedrock-samples).
// Nothing from that pack is stored in this app: it is downloaded when someone turns it on, and the app
// keeps working with its own drawn look-alikes when it can't be reached (offline, blocked network…).
import { MC_BLOCKS } from './mcblocks.js';

export const OFFICIAL_BASE = 'https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack/textures/';

// ---- reading pictures: .png with the browser, .tga with the small reader below ----
function readTGA(buf) {
  const d = new Uint8Array(buf);
  const idLen = d[0], cmap = d[1], type = d[2], w = d[12] | (d[13] << 8), h = d[14] | (d[15] << 8), bpp = d[16], desc = d[17];
  if (cmap || (type !== 2 && type !== 10 && type !== 3 && type !== 11)) throw new Error('unsupported TGA');
  const grey = type === 3 || type === 11, bytes = bpp / 8, n = w * h;
  const px = new Uint8ClampedArray(n * 4);
  let p = 18 + idLen + (d[5] | (d[6] << 8)) * (d[7] >> 3), i = 0;
  const put = (o) => {
    if (grey) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = d[o]; px[i * 4 + 3] = bytes === 2 ? d[o + 1] : 255; }
    else { px[i * 4] = d[o + 2]; px[i * 4 + 1] = d[o + 1]; px[i * 4 + 2] = d[o]; px[i * 4 + 3] = bytes === 4 ? d[o + 3] : 255; }
    i++;
  };
  if (type === 2 || type === 3) { while (i < n) { put(p); p += bytes; } }
  else while (i < n) { // run-length packed
    const c = d[p++], count = (c & 127) + 1;
    if (c & 128) { for (let k = 0; k < count && i < n; k++) put(p); p += bytes; }
    else for (let k = 0; k < count && i < n; k++) { put(p); p += bytes; }
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const img = new ImageData(px, w, h);
  if (desc & 32) c.getContext('2d').putImageData(img, 0, 0); // rows stored top first
  else { // rows stored bottom first: flip
    const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(img, 0, 0);
    const g = c.getContext('2d'); g.translate(0, h); g.scale(1, -1); g.drawImage(t, 0, 0);
  }
  return c;
}

const picCache = new Map();
// one picture from the official pack, as a canvas (cached; fails if offline)
export function officialPicture(path) {
  if (!picCache.has(path)) {
    picCache.set(path, (async () => {
      const r = await fetch(OFFICIAL_BASE + path);
      if (!r.ok) throw new Error('could not fetch ' + path);
      if (path.endsWith('.tga')) return readTGA(await r.arrayBuffer());
      const bmp = await createImageBitmap(await r.blob());
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
      return c;
    })());
    picCache.get(path).catch(() => picCache.delete(path)); // try again next time
  }
  return picCache.get(path);
}

// a block picture: first square of a tall strip (animated water, lava…), grey pictures coloured in
function blockSquare(src, tint) {
  const s = src.width, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0, s, s, 0, 0, s, s);
  if (tint) { // multiply by the colour, keep the see-through parts
    g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0, s, s, 0, 0, s, s);
  }
  return c;
}

// every block picture: { name: canvas, 'name.top': canvas, … } — ready for setTexturePack
let blocksPromise = null;
export function loadOfficialBlocks(onProgress) {
  if (blocksPromise) return blocksPromise;
  blocksPromise = (async () => {
    const jobs = [];
    for (const b of MC_BLOCKS) {
      jobs.push([b.id, b.src, b.tint]);
      for (const f of ['top', 'bottom', 'front', 'side']) if (b[f]) jobs.push([b.id + '.' + f, b[f], b.tint]);
    }
    const out = {}; let done = 0, ok = 0, next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const [name, path, tint] = jobs[next++];
        try { out[name] = blockSquare(await officialPicture(path), tint); ok++; } catch (e) { /* keep the look-alike */ }
        done++; if (onProgress) onProgress(done, jobs.length);
      }
    };
    await Promise.all(Array.from({ length: 12 }, worker));
    if (!ok) throw new Error('offline');
    // the app's own multi-sided blocks use these names
    if (out.craftingTop) out.craftingSide = out.craftingSide || out.craftingTop;
    return out;
  })();
  blocksPromise.catch(() => { blocksPromise = null; });
  return blocksPromise;
}

// ---- skins ----
// professions and places a villager can come from (each is a layer drawn over the plain villager)
export const PROFESSIONS = ['farmer', 'librarian', 'armorer', 'butcher', 'cartographer', 'cleric', 'fisherman', 'fletcher', 'leatherworker', 'shepherd', 'stonemason', 'toolsmith', 'weaponsmith', 'nitwit', 'unskilled'];
export const BIOMES = ['plains', 'desert', 'jungle', 'savanna', 'snow', 'swamp', 'taiga'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const E = 'entity/';

// every mob skin the picker shows: [group, label, mob model, official model, layers…] (layers are drawn on top of each other).
// The texture names are the ones the game uses today (pig_v3, cow_v2…), and the official model gives the exact shape.
export const MOB_SKINS = [
  ['Animals', 'Pig', 'pig', 'pig', 'pig/pig_v3.png'], ['Animals', 'Warm pig', 'pig', 'pig', 'pig/pig_warm.png'], ['Animals', 'Cold pig', 'pig', 'pig', 'pig/pig_cold.png'],
  ['Animals', 'Cow', 'cow', 'cow', 'cow/cow_v2.png'],
  ['Animals', 'Mooshroom', 'cow', 'mooshroom', 'cow/mooshroom_v2.png'], ['Animals', 'Brown mooshroom', 'cow', 'mooshroom', 'cow/brown_mooshroom_v2.png'],
  ['Animals', 'Sheep', 'sheep', 'sheep', 'sheep/sheep.tga'],
  ['Animals', 'Chicken', 'mcChicken', 'chicken', 'chicken/chicken.png'], ['Animals', 'Warm chicken', 'mcChicken', 'chicken', 'chicken/chicken_warm.png'], ['Animals', 'Cold chicken', 'mcChicken', 'chicken', 'chicken/chicken_cold.png'],
  ['Animals', 'Wolf', 'dog', 'wolf', 'wolf/wolf.png'], ['Animals', 'Tame wolf', 'dog', 'wolf', 'wolf/wolf_tame.tga'], ['Animals', 'Angry wolf', 'dog', 'wolf', 'wolf/wolf_angry.png'],
  ...['ashen', 'black', 'chestnut', 'rusty', 'snowy', 'spotted', 'striped', 'woods'].map((v) => ['Animals', cap(v) + ' wolf', 'dog', 'wolf', 'wolf/wolf_' + v + '.png']),
  ...[['tabby', 'Tabby cat'], ['tuxedo', 'Tuxedo cat'], ['redtabby', 'Ginger cat'], ['siamesecat', 'Siamese cat'], ['britishshorthair', 'British shorthair'], ['calico', 'Calico cat'],
    ['persian', 'Persian cat'], ['ragdoll', 'Ragdoll cat'], ['white', 'White cat'], ['jellie', 'Jellie cat'], ['allblackcat', 'All-black cat']]
    .map(([f, l]) => ['Animals', l, 'mcCat', 'cat', 'cat/' + f + '.png']),
  ['Animals', 'Ocelot', 'mcCat', 'ocelot', 'cat/ocelot.png'],
  ['Monsters', 'Zombie', 'zombie', 'zombie', 'zombie/zombie.png'], ['Monsters', 'Husk', 'zombie', 'husk', 'zombie/husk.png'], ['Monsters', 'Drowned', 'zombie', 'drowned', 'zombie/drowned.tga'],
  ['Monsters', 'Zombified piglin', 'zombie', 'zombiePiglin', 'piglin/zombie_piglin.png'],
  ['Monsters', 'Skeleton', 'skeleton', 'skeleton', 'skeleton/skeleton.png'], ['Monsters', 'Stray', 'skeleton', 'stray', 'skeleton/stray.png'],
  ['Monsters', 'Wither skeleton', 'skeleton', 'witherSkeleton', 'skeleton/wither_skeleton.png'], ['Monsters', 'Bogged', 'skeleton', 'bogged', 'skeleton/bogged.png'],
  ['Monsters', 'Creeper', 'creeper', 'creeper', 'creeper/creeper.png'], ['Monsters', 'Spider', 'mcSpider', 'spider', 'spider/spider.tga'],
  ['Monsters', 'Cave spider', 'mcSpider', 'spider', 'spider/cave_spider.tga'], ['Monsters', 'Enderman', 'enderman', 'enderman', 'enderman/enderman.tga'],
  ['Monsters', 'Witch', 'witch', 'witch', 'witch.png'],
  ['Monsters', 'Pillager', 'zombie', 'pillager', 'pillager.png'], ['Monsters', 'Vindicator', 'villager', 'vindicator', 'vindicator.png'], ['Monsters', 'Evoker', 'villager', 'evoker', 'illager/evoker.png'],
  ['Village', 'Villager', 'villager', 'villager', 'villager2/villager.png', 'villager2/biomes/biome_plains.png'],
  ['Village', 'Wandering trader', 'villager', 'villager', 'wandering_trader.png'], ['Village', 'Iron golem', 'golem', 'ironGolem', 'iron_golem.png'], ['Village', 'Snow golem', 'snowGolem', 'snowGolem', 'snow_golem.png'],
  ['Village', 'Zombie villager', 'zombie', 'zombieVillager', 'zombie_villager2/zombie-villager.png', 'zombie_villager2/biomes/biome-plains-zombie.png'],
].map(([group, label, mob, geo, ...layers]) => ({ group, label, mob, geo, layers: layers.map((l) => E + l), opaque: mob === 'sheep' }));
// (the sheep picture uses its see-through channel as a colour mask for the wool, not for holes, so it is drawn fully solid)

// a villager (or zombie villager) of a place and a job
export function villagerSkin(job, biome = 'plains', zombie = false) {
  const layers = zombie
    ? [E + 'zombie_villager2/zombie-villager.png', E + 'zombie_villager2/biomes/biome-' + biome + '-zombie.png']
    : [E + 'villager2/villager.png', E + 'villager2/biomes/biome_' + biome + '.png'];
  if (job && job !== 'unskilled') layers.push(E + (zombie ? 'zombie_villager2' : 'villager2') + '/professions/' + (job === 'mason' ? 'stonemason' : job) + '.tga');
  return { label: (zombie ? 'Zombie ' : '') + cap(job || 'villager') + (zombie ? '' : ' villager'), mob: zombie ? 'zombie' : 'villager', geo: zombie ? 'zombieVillager' : 'villager', layers };
}

// skins for the Minecraft guy (the 64×64 player layout; old 64×32 ones are widened)
export const PLAYER_SKINS = [['Steve', 'steve.png'], ['Alex', 'alex.png', true], ['Zombie', 'zombie/zombie.png'], ['Husk', 'zombie/husk.png'], ['Drowned', 'zombie/drowned.tga']]
  .map(([label, f, slim]) => ({ label, layers: [E + f], slim: !!slim }));

// draw the layers into one picture; returns { url, w, h }
export async function officialSkin(entry) {
  const pics = await Promise.all(entry.layers.map((l, i) => officialPicture(l).catch((e) => { if (i === 0) throw e; return null; })));
  const base = pics[0], c = document.createElement('canvas'); c.width = base.width; c.height = base.height;
  const g = c.getContext('2d');
  for (const p of pics) if (p) g.drawImage(p, 0, 0, c.width, c.height);
  if (entry.opaque) { const d = g.getImageData(0, 0, c.width, c.height); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; g.putImageData(d, 0, 0); }
  return { url: c.toDataURL(), w: c.width, h: c.height };
}

// an old 64×32 player skin → the 64×64 layout (the left arm and leg copy the right ones, mirrored)
export async function playerSkin(entry) {
  const s = await officialSkin(entry);
  if (s.h === 64) return s.url;
  const img = await createImageBitmap(await (await fetch(s.url)).blob());
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  // copy one limb (u, v) to (U, V) with each side mirrored, the way the game does it
  const limb = (u, v, U, V) => {
    const part = (sx, sy, w, h, dx, dy) => { g.save(); g.translate(dx + w, dy); g.scale(-1, 1); g.drawImage(img, sx, sy, w, h, 0, 0, w, h); g.restore(); };
    part(u + 4, v, 4, 4, U + 4, V); part(u + 8, v, 4, 4, U + 8, V); // top, bottom
    part(u + 8, v + 4, 4, 12, U, V + 4); part(u + 4, v + 4, 4, 12, U + 4, V + 4); // sides swap places
    part(u, v + 4, 4, 12, U + 8, V + 4); part(u + 12, v + 4, 4, 12, U + 12, V + 4);
  };
  limb(0, 16, 16, 48); limb(40, 16, 32, 48);
  return c.toDataURL();
}
