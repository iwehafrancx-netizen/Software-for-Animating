// AI helper: a simple list of commands (JSON) that any AI (Claude, ChatGPT…) can write
// to build and animate a scene. The app runs them one by one.
// The same commands can be run from the browser console: blocky.run([...])

export const COMMANDS = `
Each command is an object with "do". Frames: the animation runs at FPS frames per second (frame 0 = start).
Distances are in blocks (1 block = 1 unit). The ground is at height 0. A character is about 2 blocks tall.
"at" on the ground is [x, z]. +x is to the right of the default view, +z is toward the default camera.
"turn" is in degrees around the up axis: 0 = facing +z (toward the default camera), 90 = facing +x, 180 = facing away.

ADD THINGS
{"do":"add","what":"minecraft","name":"Steve","at":[0,0],"turn":0}
{"do":"add","what":"roblox","name":"Noob","at":[2,0]}
{"do":"add","what":"roblox","name":"Sam","at":[4,0],"outfit":"hoodie","wear":["spiky"],"hairColor":"#e8c66a"}   outfit: hoodie suit sport builder police ninja princess astronaut
{"do":"add","what":"dog","name":"Biscuit","at":[1,1]}           what: person minecraft roblox block dog golem villager cat horse bird chicken fish snake spider bee witch cow pig sheep mcChicken creeper zombie skeleton enderman mcSpider mcCat snowGolem
   (in General mode cat horse bird chicken fish snake spider bee are real-looking animals; add "real":true or false to choose)
{"do":"add","what":"build","name":"Arrow","blocks":[[0,0,0,"planks",0.06,0.06,0.6]],"at":[0,0]}   many blocks as one thing ([x,y,z,texture,sx,sy,sz])
{"do":"add","what":"block","block":"stone","at":[3,-2]}      block: grass dirt stone planks log sand brick leaves
{"do":"add","what":"person","name":"Mia","at":[2,0],"appear":90}   appear: comes into the video at frame 90 (hidden before)
{"do":"wear","who":"Noob","items":["baconHair","shades"]}   items (the full list it wears): baconHair hair longHair ponytail spiky afro pigtails bun mohawk curly sideFringe guestCap hood hardHat crown beanie topHat cowboyHat witchHat partyHat pirateHat shades roundGlasses eyePatch headphones catEars bunnyEars horns halo cape goldChain toolBelt wings batWings backpack swordOnBack scarf bowTie
{"do":"hold","who":"Steve","frame":30,"item":"diamond_sword","hand":"R","grip":"forward"}   "item":"none" = empty hand
   items: diamond_sword iron_sword wooden_sword diamond_pickaxe bow arrow stick bread cookie carrot potato emerald apple diamond iron_ingot banHammer laserSword plug wrapper
   hand: R L mouth (animals hold things in the mouth) · grip: forward up down
{"do":"delete","who":"Noob"}
{"do":"clear"}                                                 remove everything and start empty

PLACE / POSE (saved on a frame)
{"do":"place","who":"Steve","frame":0,"at":[1,2],"turn":180}   at [x,z]: it stands on whatever is there (floor, table, stairs, an imported model); [x,y,z] sets the height yourself
{"do":"surfaces","on":true}                  🧲 on (the start): things stand on surfaces when placed, dragged or walking (paths and forward moves go up stairs and hills). false: free
{"do":"place","who":"house","frame":0,"size":1.5}                 size: 1 = as it came in, 2 = twice as big, 0.5 = half (whole things only)
{"do":"pose","who":"Steve","frame":30,"joints":{"armR":[-90,0,0],"head":[0,30,0]}}
   joints: head body armL forearmL armR forearmR legL shinL legR shinR (forearm = elbow, shin = knee)
   values are [x, y, z] degrees from standing straight:
   arms/legs x: minus = forward, plus = back · elbows x: minus = bend · knees x: plus = bend
   left arm z: plus = out to the side · right arm z: minus = out to the side
   head y: plus = look to its left · head x: plus = look down · body x: plus = lean forward

READY-MADE MOVES (start at "frame")
{"do":"move","who":"Steve","move":"run","frame":0,"times":2,"forward":true}
   moves (people, golem, villager): idle walk run jump dance wave cheer mine zombie sneak sit fall
   four legs (dog cat horse): idle walk run jump sit lie wag sniff · birds (bird chicken): idle walk peck flap fly glide
   fish: walk(=swim) run(=fast swim) idle(=float) jump(=leap) · snake: walk(=slither) idle(=sway) strike
   spider: walk run idle jump(=pounce) · bee: walk fly idle flap
{"do":"path","who":"Steve","frame":0,"points":[[0,0],[4,2],[6,6]],"move":"walk","speed":"normal"}
   walks/runs along the points, turning to follow them. move: walk run sneak zombie glide (glide = slide, for objects)
   speed: slow normal fast

FACES (stay until changed)
{"do":"face","who":"Steve","frame":40,"expression":"angry"}
   expressions: normal happy laugh sad cry angry furious shocked scared nervous love sleepy confused smug dizzy wink silly blink
{"do":"face","who":"Steve","frame":50,"eyes":"wide","brows":"raised","mouth":"O","look":"l","blush":true}
   eyes: default open wide half closed happy wink tiny dizzy hearts
   brows: default normal raised angry sad one
   mouth: default closed smile grin sad flat O shout wavy smirk teeth tongue talk
   look: c l r u d    · blush / tears / sweat: true or false   · "eye":"#22aa22" = eye color
{"do":"talk","who":"Steve","frame":60,"seconds":2}       mouth moves as if talking (follows the sound track if there is one)
{"do":"blink","who":"Steve"}                               adds natural blinks over the whole animation

CAMERA
{"do":"camera","frame":0,"at":[0,1.6,6],"lookAt":[0,1,0]}
{"do":"camera","frame":60,"move":"zoomIn","seconds":2}
{"do":"camera","frame":90,"at":[5,1.5,2],"lookAt":[0,1,0],"cut":true}   cut: the video jumps to this view on that frame (no gliding)
   moves: zoomIn zoomOut orbit panLeft panRight shake follow   (follow needs "who")

SOUND EFFECTS AND WORDS ON THE VIDEO
{"do":"sfx","effect":"boing","frame":45}
   effects: pop boing whoosh punch ouch coin levelup ding boom break steps click drum fail
{"do":"text","words":"3 HOURS LATER...","frame":90,"seconds":2,"style":"title"}
   styles: title (big, middle) caption (bottom bar) meme (top, yellow) subscribe (red button; words optional)
If the scene lists "beats" (frames where the music hits), start moves and camera cuts on them.
Add "onBeat":true to a move, path, face, sfx or camera command to move its frame to the nearest beat.

SCENE
{"do":"length","seconds":10}
{"do":"sky","time":"sunset"}                 time of day: sunrise morning day afternoon sunset night (or hours, 0–24)
{"do":"sky","time":"night","frame":150}     with a frame: the sky changes during the video (add one at frame 0 too). Each one shows as a ☀️/🌙 mark on the timeline that the person can drag or delete
{"do":"world","name":"village"}             builds a whole ready-made place: village (blocky houses, trees, farm), big (a big village with houses you can walk into, doors, chests, blacksmith, library, farm, well, bell) town (bright plastic town with an obby), city (Brick City: a big Roblox city with streets, cars, a park and about 15 furnished buildings to walk into, with people) or huge (a very big Minecraft village: 40 houses, temple, market, farms, pens, river, villagers and animals)

LIGHTS AND LOOKS
{"do":"light","kind":"lamp","at":[2,3,0],"brightness":4,"color":"#ffcc88"}   kind: lamp or spot (spot shines down). Invisible in the video, only the light shows
{"do":"glow","who":"Lava block","color":"#ff6600","power":2}                  makes a thing shine (power 0–5). "on":false turns it off
{"do":"texture","who":"My block","texture":"gold","faces":["top"]}          faces: top bottom front back left right (leave out = all)
   textures: grassTop grassSide dirt stone cobble planks logSide logTop leaves sand brick glass water lava snow ice obsidian gold iron diamond bookshelf
             woolWhite woolRed woolBlue woolGreen woolYellow woolPink woolBlack studs plasticRed plasticBlue plasticGreen plasticYellow plasticOrange
             plasticPurple plasticPink plasticWhite plasticBlack plasticBrown smooth concrete metal neon neonRed lantern path farmland crops
   Pick textures that fit the mode: Minecraft = the pixel ones above (not plastic); Roblox = studs, plastic*, smooth, neon, glass and the
   Roblox-style materials rbWood rbPlanks rbBrick rbConcrete rbCobble rbGrass rbSand rbSlate rbMarble rbGranite rbDiamondPlate rbRust rbFabric rbIce rbPebble rbFoil;
   General = realistic photo textures: real:leafy_grass real:sparse_grass real:forrest_ground_01 real:brown_mud_leaves_01 real:dirt_floor real:sand_01
   real:gravel_floor real:rock_face_03 real:snow_02 real:red_brick real:stone_wall real:cobblestone_floor_04 real:asphalt_02 real:concrete_floor_worn_001
   real:grey_plaster real:beige_wall_001 real:weathered_brown_planks real:laminate_floor_02 real:oak_veneer_01 real:bark_brown_02 real:interior_tiles
   real:marble_01 real:roof_slates_03 real:ceramic_roof_01 real:metal_plate real:rusty_metal_02 real:corrugated_iron real:denmin_fabric_02 real:brown_leather
`;

export function buildPrompt(request, scene) {
  return `You are helping me make an animation in "3D Animator", a simple 3D animator for Minecraft-style and Roblox-style videos.
Reply with ONLY a JSON array of commands (no other text). I will paste it into the app and it will run them in order.

COMMANDS
${COMMANDS}
THE SCENE RIGHT NOW
${JSON.stringify(scene, null, 1)}

WHAT I WANT
${request || '(describe your scene here)'}

Tips: plan the timing in frames (${scene.fps} frames = 1 second). Use faces to show feelings, the camera to make it exciting,
and keep the animation shorter than about 60 seconds. Make sure the length is long enough for everything.`;
}

// Pull the JSON array out of an AI reply (it may be wrapped in ``` code fences or text)
export function parseReply(text) {
  const t = text.trim();
  const start = t.indexOf('['), end = t.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('No list of commands found. The reply should start with [ and end with ].');
  const arr = JSON.parse(t.slice(start, end + 1));
  if (!Array.isArray(arr)) throw new Error('The commands must be a list [ … ].');
  return arr;
}

// Run commands with the app's functions (api). Returns a list of lines to show.
export async function runActions(actions, api) {
  const log = [];
  for (const [i, a] of actions.entries()) {
    const n = i + 1;
    try {
      if (a.onBeat && a.frame !== undefined && api.nearestBeat) a.frame = api.nearestBeat(a.frame);
      const who = a.who ? api.find(a.who) : null;
      if (a.who && !who && a.who !== 'camera') throw new Error(`I can't find "${a.who}"`);
      if (!who && ['delete', 'place', 'pose', 'move', 'path', 'face', 'talk', 'blink', 'hold', 'wear'].includes(a.do)) throw new Error(`"who" is needed for "${a.do}" (the name of a character or thing)`);
      switch (a.do) {
        case 'add': await api.add(a); break;
        case 'delete': api.remove(who); break;
        case 'clear': await api.clear(); break;
        case 'place': api.place(who, a.frame ?? 0, a.at, a.turn, a.size); break;
        case 'pose': api.pose(who, a.frame ?? 0, a.joints || {}); break;
        case 'move': api.move(who, a.move, a.frame ?? 0, a.times ?? 2, a.forward !== false); break;
        case 'path': api.path(who, a.frame ?? 0, a.points || [], a.move || 'walk', a.speed || 'normal'); break;
        case 'face': api.face(who, a.frame ?? 0, a); break;
        case 'talk': api.talk(who, a.frame ?? 0, a.seconds ?? 2); break;
        case 'blink': api.blink(who); break;
        case 'camera': api.camera(a); break;
        case 'length': api.length(a.seconds); break;
        case 'sky': api.sky(a.time ?? a.hours ?? 'day', a.frame); break;
        case 'surfaces': api.surfaces(a.on !== false); break;
        case 'hold': api.hold(who, a.frame ?? 0, a.hand || (who.type === 'mob' && who.quad ? 'mouth' : 'R'), a.item ?? null, a.grip); break;
        case 'wear': api.wear(who, a.items || (a.item ? [a.item] : [])); break;
        case 'world': await api.world(a.name || 'village'); break;
        case 'light': await api.light(a.kind, a.at, a.brightness, a.color); break;
        case 'glow': api.glow(who, a.on !== false, a.color, a.power); break;
        case 'texture': api.texture(who, a.texture, a.faces && a.faces.map((f) => ['right', 'left', 'top', 'bottom', 'front', 'back'].indexOf(String(f).toLowerCase())).filter((i) => i >= 0)); break;
        case 'sfx': await api.sfx(a.effect, a.frame ?? 0, a.volume); break;
        case 'text': api.text(a.words ?? a.text, a.frame ?? 0, a.seconds ?? 2, a.style || 'title'); break;
        default: throw new Error(`unknown command "${a.do}"`);
      }
      log.push(`✅ ${n}. ${a.do}${a.who ? ' ' + a.who : ''}${a.move ? ' ' + a.move : ''}${a.expression ? ' ' + a.expression : ''}${a.effect ? ' ' + a.effect : ''}`);
    } catch (e) {
      log.push(`⚠️ ${n}. ${a.do}: ${e.message}`);
    }
  }
  return log;
}
