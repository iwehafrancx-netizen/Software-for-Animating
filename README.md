# 🧱 3D Animator

A simple 3D animator for any kind of animation: your own characters and models, or Minecraft-style and Roblox-style videos (YouTube, Shorts, TikTok). It runs in your web browser, with nothing to install.

Not made by or connected to Mojang, Microsoft or Roblox.

## What it can do

- **Three styles:** General (any kind of animation, with smooth people and shapes), Minecraft and Roblox. Pick one on the start screen or at the top; the ➕ Add panel changes with it.
- **Start screen:** Empty animation, Animation with characters, Minecraft animation (with a village), Roblox animation (with an obby town), Sculpt, and Open.
- **🦴 Add rig (like Blender's metarigs, but simpler):** ➕ Add → 🦴 Add rig, then pick a person (no fingers, 2 fingers or 5 fingers) or an animal (four legs, bird, fish, snake, spider, insect). If a model is picked, the rig is placed inside it for you. Move any bone point by hand (Tab edits the bones; the mirror copies left to right). Then click the rig, Shift+click the model and press **Ctrl+G** (or Ctrl+P): the app ties the model to the bones with automatic weights, so each part of the skin follows the right bone (the hand no longer pulls the chest along).
- **🧍 One-click human rigging:** upload a person with no skeleton (best in a T-pose or A-pose) and pick "let the app find the joints". The app looks at the body from the inside (it fills it with small cubes), finds the head, hands, feet, hips, knees, elbows and shoulders, places the bones, and does the automatic weights by walking through the body, so an arm never grabs the hip it touches. No dragging of points needed. If something is off, 🦴 Edit bones still lets you move a point.
- **🎨 Skin button:** pick any character (Minecraft guy, Roblox guy, villager, cat, any mob, or an uploaded model) and press 🎨 Skin under its name. The skin opens big: pick a part, paint with the pencil, fill, erase, take a colour, put your own picture on one part, or upload a whole skin (it asks: whole skin or only this part?). Each character keeps its own skin. **🔍 Edit only this part (big)** shows just one side of one cube (like only the face) square by square, so you can draw on each little square with the pencil. Ctrl+Z / Ctrl+Y undo and redo; 🚫 Discard changes throws away what you did. **🎬 Done: change it from this frame on** makes a skin keyframe: the skin stays as it was before that frame, changes there, and stays changed until the next skin keyframe (purple diamonds on the timeline). Drag a purple diamond to move the skin change to another moment; click it and press Delete to take it away. **Pixel art or hand-drawn?** When you upload a skin it asks: 🟩 pixel art stays little sharp squares; ✏️ hand-drawn is made big as clear "smooth pixels", so it is neither blocky nor blurry. You can switch between the two in the skin editor (Look: 🟩 / ✏️).
- **🎵 Sound and words on the timeline (like CapCut):** drag a sound or words to move them; drag their left or right end to cut them shorter or make them longer; sounds that play at the same time go on their own rows; click a sound for its volume (0–200%), fade in, fade out, ✂️ Split at the red line, 📄 Copy and 🗑️ Delete (or press Delete). Each sound has its own volume, so one can be loud and another quiet. Words have a 🔠 Size slider to make them bigger or smaller. Ctrl+C / Ctrl+V copy and paste whatever you clicked last (a sound with its cuts and volume, words, keyframes, or a character pose) at the red line. Ctrl+Z undoes all of it.
- **🚫 Discard changes (timeline):** throws away every change made since you came to this spot of the timeline.
- **📂 More file types:** .glb, .gltf, .vrm, .fbx, .obj (+ .mtl), .dae, .stl, .ply, .3mf, .3ds, and squeezed .glb files (Draco, Meshopt, KTX2). Pick the model and its picture files together, or upload one .zip with everything in it. A .blend file can't be opened in a web page: in Blender use File → Export → glTF 2.0 (.glb).
- **🦴 Armature and 🎯 Controls ticks:** clicking a character does not show its bones. Tick 🦴 Armature to see and edit them. Tick 🎯 Controls for rings and arrows around the body (like Blender's Rigify): grab a box at a hand or foot and drag it straight away, and the arm or leg bends to follow it; the orange/blue diamonds in front of the knees and elbows point them where you want; grab a ring and drag to turn that part; the big circle at the feet moves the whole body.
- **🐾 Real animals (General mode):** Cat, Horse, Bird (a raven), Chicken, Fish, Snake (a cobra), Spider and Bee are real 3D models, rigged by the app when you add them, with their own ready-made moves. In Minecraft and Roblox modes these buttons still give blocky animals.
- **✂️ Camera cuts:** move the red line to where the new shot starts and press ✂️ Cut at red line. Then aim the new shot (🎥 Camera view, or look around and press 📍 Put camera here). The video jumps to it on that frame instead of gliding there.
- **🦴 Bones you can see and edit:** the ➕ Bones tile adds a skeleton you can see. Pick its bones to move them, add new ones, then pick the bones, hold **Shift**, click a model and press **Ctrl+G** to join them (automatic weights). "Copy bones out" shows the bones inside a model that is already rigged.
- **⏱ Longer, smoother timeline:** type the length in seconds in the ⏱ box on the timeline (or press **+10s**), up to one hour. ⚙️ has "Extra smooth (curves)" for softer in-betweens.
- **⛏️ Real Minecraft look:** switch on "Real Minecraft textures" and the blocks and skins come from Mojang's official sample pack, loaded in your browser when you use the app (nothing of theirs is stored in this app). About 260 blocks: wool, concrete, terracotta, glass, every wood, stone, ores, nature, Nether, End and village blocks. Without internet the app's own drawn look is used.
- **🐄 All the Minecraft mobs:** villagers (every job and biome, and zombie villagers), wandering trader, iron and snow golem, cow, mooshroom, pig, sheep, chicken, 11 wolves, 12 cats, zombie, husk, drowned, skeleton, stray, wither skeleton, bogged, creeper, spider, cave spider, enderman, witch, pillager, vindicator, evoker, plus Steve and Alex. Find them in ➕ All mobs.
- **🏘️ Huge Minecraft village:** 40 houses in 8 styles with furniture and workstations, a temple with a bell tower, a market square with a fountain, farms, animal pens, a pond, a river with a bridge, a watchtower, gardens and villagers and animals walking about.
- **🟨 Roblox clothes and hair:** load a real Roblox **Shirt** or **Pants** picture (the 585×559 clothing template), save a blank template to paint, or pick one of 8 ready-made outfits. 30+ things to wear: long hair, ponytail, spiky, afro, pigtails, bun, mohawk, curly, side fringe, bacon hair, beanie, top hat, cowboy hat, witch hat, headphones, cat and bunny ears, horns, halo, wings, backpack and more, with a hair colour you can pick.
- **Upload pop-up:** every uploaded model asks if it is an object (a chair, a car) or something to rig, with the skeleton type in a list. A third choice lets the app find the joints by itself.
- **✋ Sculpt any model:** "Sculpt new" makes a model from clay; "Sculpt this model" changes the shape of any model in your scene. Colours, textures and the rig are kept, and it can be undone.
- **🧭 Guided tour:** shows by itself the first time, and again from ❓ Help, ⚙️ or the start screen.
- **Characters with a full rig:** head, body, arms, **elbows**, legs, **knees**. There's a Minecraft guy (normal and slim skins) and a Roblox guy.
- **Ready-made moves** for any character: Stand, Walk, Run, Jump, Dance, Wave, Cheer, Hit/Mine, Zombie, Sneak, Sit down, Fall over. Pick several characters with **Shift+click** and they all do it.
- **🛤️ Paths:** draw a line on the ground. A character walks, runs, sneaks or zombie-walks along it, turning to follow the line, and stops at the end. Objects can glide along it.
- **😀 Detailed faces** that change over time:
  - 18 one-click expressions (happy, laughing, crying, furious, scared, in love, dizzy…)
  - eyes, eyebrows and mouth changed one by one, plus blush, tears and sweat
  - where the eyes look, and eye color
  - a picture on the face
  - 🗣️ Talk, which follows your voice, and 😌 automatic blinks
- **🎵 Sound lane under the timeline:**
  - music (the app finds the **beat**, and moves can follow it)
  - 🎙️ voice recorded right in the app while the animation plays
  - 14 built-in **sound effects** (boing, punch, coin, boom, footsteps…)
  - drag sounds to move them
- **📝 Words on the video:** a big title, a caption, meme text or a subscribe button.
- **🎥 Camera:** a preview window, Camera view, and one-click camera moves (zoom, go around, pan, shake, follow).
- **📦 Upload scanner:** if you choose "let the app find the joints", it works out what the model is (a skeleton, named parts, loose boxes, or just an object) and rigs it. A `.png` makes a Minecraft guy with that skin.
- **🎨 Skin editor with sections:** the skin is split into named sections (Face, Body – front, Right arm – back…). Click a section (or use the quick buttons), then 🗑️ **Delete section**, 🖼️ **Put my picture** in it, or ↩️ **Bring it back** to how it was. Drag to make your own box. You can still paint, fill, erase and pick colours, and 🔄 Whole original puts everything back. Detailed (HD, hand-drawn) skins up to 1024×1024 keep all their detail: they are not squeezed into 64×64 blocks, and a detailed picture put into one part (like the face) makes the skin more detailed instead of blurring it.
  - Minecraft guy: the 64×64 skin.
  - Roblox guy: three tabs, 🙂 Face, 👕 Shirt and 👖 Pants (the real 585×559 Roblox templates, every side of the body, arms and legs).
  - General mode models: **🎨 Edit its skin pictures** shows the pictures the model is painted with, split into its parts the way Blender's UV editor does. Changes are saved with the project.
- **🧱 Minecraft mobs from Mojang's own model files:** pig, cow, sheep, chicken, wolf, cats, villagers, zombies, skeletons, creeper, spider, enderman, witch, golems, illagers and more are built from the official Bedrock model files and textures (fetched from Mojang's sample pack while you use the app, never stored in it).
- **⛏️ Block by block:** click one block of a building to pick it, then break it, place a new one next to it, take it out as its own object, or split the whole building into single blocks.
- **🏙️ Brick City (Roblox):** a big city with 14 buildings you can go inside (pizza place, café, arcade, cinema, school, hospital, police, fire station, bank, gym, shops, supermarket, apartments, an obby tower), a park, cars, a bus and 34 people. **📍 Go to…** jumps the view inside any building.
- **🕹️ Two ways to look around:**
  - Normal: the mouse wheel zooms toward the mouse with no limit, and turning goes around the thing under the mouse, so close up you turn around that small thing, not the whole world.
  - **Walk & fly** (like Minecraft creative): W A S D or the arrow keys move, Space goes up, Shift goes down, drag the mouse to look around, the wheel sets the speed, Esc stops.
- **🎬 Export video:**
  - YouTube (16:9), Shorts/TikTok (9:16) or Square
  - 180p, 360p, 480p, 720p, 1080p, **2K or 4K**
  - an MP4 with your sound and words, made frame by frame so it stays smooth
- **🤖 AI helper:**
  - describe a scene, copy the message into Claude or ChatGPT, then paste the answer back and it builds the animation
  - every button and command is documented in [`AI_GUIDE.md`](AI_GUIDE.md), so AI tools can understand the app
- **Keyframes like a real animation program:** click a dot on the timeline to pick it, **Shift+click** to pick several, drag to move them, Delete to remove, Ctrl+C / Ctrl+V to copy them.
- **Day and night:** drag the sun around a circle; the sky, sun, moon, stars, clouds and shadows follow. The sky can change during the video.
- **Lights and glow:** lamp lights and spotlights (invisible in the video, only their light shows), and a glow switch for any thing.
- **Textures on every face:** pick one face of a block or all of them, then a texture (40+ built in), a color or your own picture.
- **Ready-made worlds:** a blocky village and a bright obby town, built in one click, every piece movable.
- **Phone, iPad and desktop layouts**, a timeline you can shrink or hide, and a Big view for more room.
- **Camera cuts** (✂️ Cut at red line) can be dragged along the timeline or deleted like any keyframe, whatever is picked.
- **Sign in** with ☁️: Continue with Google, Continue with Apple (once switched on in Supabase, see DEPLOY.md), or email.
- **Zoom the timeline** (🔍+ / 🔍−, Ctrl + mouse wheel; the wheel alone slides left and right) and **drag a box** around many keyframes to pick them all at once.
- **Groups:** pick several things and press **Ctrl+G**; one click then picks the whole group.
- **Undo and Redo** (Ctrl+Z / Ctrl+Y), copy, paste and mirror poses, duplicate, and auto-save in the browser.
- **Shortcuts:** Ctrl+S save, Ctrl+O open, Ctrl+A pick all, F look at the picked thing, Shift+← / → jump between keyframes, Home / End.

## How to animate

1. **➕ Add** a character, or upload your own model and rig it.
2. **📍 Put camera here** when you like the view.
3. **Click the timeline** to pick a moment (30 frames = 1 second).
4. Click a body part and **drag the colored rings**. Or press a **ready-made move**, or draw a **🛤️ path**.
5. Add a **😀 face**, **🎵 sounds** and **📝 words**.
6. **▶️ Play**, then **🎬 Export video**.

## Put it online for free

There's no build step. This folder already is the website.

**Recommended: Cloudflare Pages + Supabase (with online saving).** Step-by-step guide: [DEPLOY.md](DEPLOY.md).

**Option A: GitHub Pages**

1. On GitHub, open this repo → **Settings** → **Pages**.
2. Pick **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. After about a minute it's at `https://iwehafrancx-netizen.github.io/Software-for-Animating/`.

On a free GitHub account, Pages only works when the repo is **public** (Settings → General → Danger Zone → Change visibility).

**Option B: Netlify Drop (no GitHub settings needed)**

1. Unzip the build.
2. Open https://app.netlify.com/drop.
3. Drag the unzipped folder onto the page.

You get a live link in seconds. Make a free account to keep it.

## Run it on your own computer

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000 (double-clicking `index.html` won't work, because browsers block that).

## Files

| File | What it does |
|---|---|
| `index.html` | The page: buttons, panels, timeline, pop-up windows |
| `style.css` | Colors and layout (desktop, tablet and phone) |
| `js/app.js` | The main program: scene, picking, timeline, paths, sound lane, saving, export |
| `js/characters.js` | The Minecraft guy and Roblox guy rigs, skins, face pictures |
| `js/presets.js` | The ready-made moves |
| `js/scanner.js` | Reads uploaded models and finds their joints by itself |
| `js/armature.js` | The rig types (people with 0, 2 or 5 fingers, animals), placing bone points by reading the model's shape, automatic weights, the smooth Person |
| `models/animals/` | The real animals for General mode (all CC0, see `models/animals/CREDITS.txt`) |
| `assets/textures/real/` | Realistic texture photos for General mode, from Poly Haven (all CC0, see `assets/textures/real/CREDITS.md`) |
| `js/sculpt.js` | The sculpt workspace (also used to sculpt models from the scene) |
| `js/tour.js` | The guided tour |
| `js/cloud.js` | Online saving (Supabase) |
| `js/faces.js` | Face parts and expressions |
| `js/sound.js` | Sound clips, mixing and the beat finder |
| `js/sfx.js` | Built-in sound effects (made with math) |
| `js/captions.js` | Words on the video |
| `js/exporter.js` | MP4 export |
| `js/ai.js` | Commands for the AI helper |
| `AI_GUIDE.md`, `llms.txt` | How the app works, for AI tools |
| `js/skineditor.js` | The skin editor |
| `js/textures.js` | Block and grass textures |
| `lib/` | [three.js](https://threejs.org) r170 and [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) 5.2 (both MIT license) |
