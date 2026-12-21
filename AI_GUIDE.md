# 3D Animator: guide for AI assistants

This file explains the whole app to an AI assistant (Claude, ChatGPT and others) or to a developer. With it, an assistant can:

- answer "how do I…?" questions about the app
- write animation commands
- drive the page in a browser

A short version for crawlers is in [`llms.txt`](llms.txt).

## 1. What the app is

3D Animator is a 3D animator that runs in a web browser. It makes Minecraft-style and Roblox-style videos for YouTube, Shorts and TikTok.

- Everything runs in the page. There is no server and no account.
- Work is saved in the browser's `localStorage` (key `blocky-animator-project`). The user can also save it as a `.blocky.json` file.
- The default is **30 frames per second**. Frame 0 is the start, and 30 frames make 1 second.

The animation model:

- Every thing in the scene (character, block, uploaded model, the video camera) has **parts** (joints).
- A **key** (a "saved pose") stores the position, rotation and size of parts on one frame. The frames in between are filled in smoothly.
- Faces, sounds and words on the video sit on the same timeline.

## 2. Screen map: every button

Each button also has a tooltip (`title`) in plain words, and the ids below are stable. You can click a button by its id, for example `document.getElementById('tPlay').click()`.

### Top bar

| id | Label | What it does |
|---|---|---|
| `btnUndo` | ↩️ Undo | Undo the last change (Ctrl+Z) |
| `btnRedo` | ↪️ Redo | Redo what was undone (Ctrl+Y or Ctrl+Shift+Z) |
| `btnSave` | 💾 Save | Download the project as a `.blocky.json` file |
| `btnOpen` | 📂 Open | Open a saved project file |
| `btnNew` | 🆕 New | Start over (asks first) |
| `btnHelp` | ❓ Help | Show the how-to window |
| `btnStart` | ⊞ Start | Open the start screen (`startModal`): `stNewEmpty` (General, empty), `stNewStarter` (General, two rigged Persons), `stNewMinecraft` (Minecraft characters + village), `stNewRoblox` (Roblox characters + obby town), `stSculpt`, continue, open file, import, online projects, `stTour`. It also shows when the app opens unless "Show this when the app opens" (`stShow`) is off |
| `modeSel` | General / Minecraft / Roblox | The style of the animation (project field `mode`). Tiles and options with a `data-for` attribute only show in those styles |
| `wsAnimate`, `wsSculpt` | Animate / Sculpt | Switch between the animator and the sculpt workspace |
| `btnCloud` | ☁️ Sign in | Online projects window (`cloudModal`): sign in, create account, save online, open, delete. Needs `config.js` filled in (DEPLOY.md) |
| `btnAI` | 🤖 AI helper | Open the AI helper window (section 4) |
| `btnRender` | 🎬 Export video | Open the export window (section 6) |

### Left panel: adding things and the world

| id | What it does |
|---|---|
| `addPixel` | Add a Minecraft-style character ("Minecraft guy") |
| `addBlocky` | Add a Roblox-style character ("Roblox guy") |
| `addBlock` | Add a block of the type chosen in `blockType` (grass, dirt, stone, planks, log, sand, brick, leaves) |
| `addDog`, `addGolem`, `addVillager`, `addCat`, `addHorse`, `addBird`, `addChicken`, `addFish`, `addSnake`, `addSpider`, `addBee` | Add an animal. In General mode Cat, Horse, Bird, Chicken, Fish, Snake, Spider and Bee are real 3D models (`models/animals/`, CC0), rigged by the app as they are added; in Minecraft and Roblox modes they are blocky mobs. Each body type has its own ready-made moves |
| `addBones` | 🦴 Add rig: asks person (no fingers, 2 fingers, 5 fingers) or animal. With a model picked, the rig is fitted inside it. Then click the rig, Shift+click the model, Ctrl+G (or Ctrl+P) binds with automatic weights. Tab edits the bones of the picked rig or rigged model (Enter/Tab = done, Esc = cancel) |
| `addUpload` | Upload one or more files: a model (`.glb .gltf .vrm .fbx .obj .dae .stl .ply .3mf .3ds`, with its `.mtl`/`.bin`/pictures picked together, or one `.zip`), a `.png` Minecraft skin (makes a new Minecraft guy), or a sound. A person with no skeleton is rigged in one go (`autoRigHuman`) |
| `soundAdd` | Add music, a voice or any sound file at the red line |
| `recordVoice` | Record from the microphone while the animation plays. Click again to stop |
| `sfxGrid` buttons | Built-in sound effects: pop, boing, whoosh, punch, ouch, coin, level up, ding, boom, block break, footsteps, click, drum, fail |
| `clipBox` | Shown when a sound is picked: `clipKind` (music, voice or effect), `clipVol` (volume), `clipPlay` (listen), `clipHere` (move to the red line), `clipRemove` |
| `textInput`, `textStyles`, `textSecs`, `textAdd` | Words on the video, from the red line. The styles are Big title, Caption, Meme and Subscribe button. When words are picked, `textAdd` updates them, `textRemove` deletes them and `textNew` starts new words |
| `pickCamera` | Pick the video camera (for camera moves) |
| `dayDial` / `dayKnob` / `dayLabel` | The day-and-night circle: drag the sun around (top = midday, bottom = midnight). Arrow keys work when it is focused. Quick buttons in `.day-quick` (sunrise, midday, sunset, night) |
| `dayAnim` | Each dial change is saved at the red line as a `sky` keyframe (turning the dial switches this on), shown as a ☀️ / 🌅 / 🌙 chip (`.mark.sky`) on the timeline that can be dragged or picked and deleted like a camera cut. Switching it off removes the sky marks: one sky for the whole video |
| `snapBtn` | 🧲 Surfaces (Shift+Tab, on by default, remembered). Things stand on whatever solid surface is under them: when added (`spawnSpot`), dragged with the X/Z arrows (onto the surface the mouse points at, else the one under it it can step onto; the Y arrow lifts freely), walking a path (`followPath`) and ready-made moves going forward (`applyPreset`). `surfaceAt(x, z, fromY, except)` finds the highest upward-facing surface below `fromY`; solid = blocks, builds, shapes and models that are objects |
| `fogAmt`, `showClouds`, `showShadows`, `showGround` | Fog amount (0–1), clouds, shadows, the grass floor |
| `worldVillage`, `worldTown` | Build a ready-made world (asks first; characters stay, placed blocks are swapped; Ctrl+Z undoes it) |
| `addLamp`, `addSpot` | Add a lamp light or a spotlight (invisible in the video, only the light shows) |

### Center: the 3D view

| id | What it does |
|---|---|
| `viewFree` | 👀 Look around. Free view for setting up the scene |
| `viewShot` | 🎥 Camera view. Exactly what the video shows. A dashed box marks the Shorts/TikTok area |
| `camHere` | 📍 Put camera here. Moves the video camera to the current view |
| `camCut` | ✂️ Cut at red line. Cuts the camera shot in two on the current frame (the red line), keeping the camera where it is on that frame; the person then aims the new shot (Camera view or 📍 Put camera here), which changes only the part after the cut (no gliding across the cut). Cut keys have `pose[10] = 3` and show a ✂ on the timeline |
| `bonesToggle` | 🦴 Armature: show the bones inside rigged characters (hidden by default, also when a character is clicked) |
| `ctlToggle` | 🎯 Controls: Rigify-like rings, root arrows and IK boxes around rigged characters. Drag a box at a hand or foot and the limb bends to reach it; pole diamonds aim knees/elbows; rings turn by dragging (no click first) |
| `pipToggle` | Show or hide the small camera-preview window (`pip`). Clicking `pip` switches to Camera view |
| `pathBar` | Shown while drawing a path: `pathUndo2` removes the last point, `pathDone` finishes |

Mouse controls:

- Left-drag spins the view, right-drag slides it, and the wheel zooms.
- **Click** a body part to pick it. Clicking a chest picks the whole body; click again for just the body.
- **Shift+click** adds or removes things from the picked set. Ctrl+A picks everything.
- **Groups:** with 2+ things picked, `btnGroup` (🔗 Group, Ctrl+G) joins them into a named group (saved as `data.group` / `data.groupName` on each thing). Clicking any member then picks the whole group; clicking a member again picks only it (Alt+click always picks just the one). `btnUngroup` (✂️ Ungroup, Ctrl+Shift+G) splits it. ➕ Copy of a group makes a new group.
- Drag the colored gizmo arrows or rings to move or turn what is picked.

### Right panel: the picked thing

Sections appear only when they make sense.

- `selNone` shows when nothing is picked. `selName` and `selKind` give the picked thing's name and type.
- **Body map** (`bodyMap`, buttons with `data-j` = `root body head armL forearmL armR forearmR legL shinL legR shinR`). These pick one part. forearm = elbow and shin = knee.
- **Pose tools:**
  - `copyPose` (Ctrl+C) copies the pose.
  - `pastePose` (Ctrl+V) pastes it.
  - `pasteMirror` (Ctrl+Shift+V) pastes it flipped left↔right.
  - `boneSelect` lists extra bones of uploaded models.
- **Tool:** `modeMove` (W/G), `modeTurn` (E/R), `modeSize` (S, whole things only: a body part picked switches to the whole character). The size row (`sizeRow`: `sizeDown` ➖, `sizeNum`, `sizeUp` ➕, `sizeReset`) resizes in 10% steps; sizes are saved in keyframes like position.
- **🧩 Pieces** (`secPieces`): an imported model is one group; clicking a separate piece of it (door, window, roof…) outlines it in yellow and fills `pieceList`; `pieceOut` takes it out as its own `model` object (`data.piece` = path of the piece in the file, `data.pieceOf` = the model's id; the model keeps `data.hidePieces`). `pieceBack` puts it back. Saved projects keep the model file once (`modelSame`).
- **🕺 Ready-made moves** (`secMoves`):
  - `presetGrid` holds idle, walk, run, jump, dance, wave, cheer, mine, zombie, sneak, sit and fall.
  - `repeatSeg` sets how many times a move repeats (1–4).
  - `moveForward` makes walk and run go forward.
  - `beatSync` (shown when music has a beat) starts the move on a beat and matches its speed to the music.
  - A move works on every picked character.
- **🛤️ Path** (`secPath`):
  - `pathDraw` turns on drawing: click the ground or blocks to add points.
  - `pathClear` removes the path.
  - `pathMove` sets how to move: walk, run, sneak, zombie, or glide (for objects).
  - `pathSpeed` is slow, normal or fast.
  - `pathGo` makes the thing follow the line from the red line, turning to face where it goes, and stop at the end.
- **😀 Face** (`secFace`; Minecraft and Roblox guys only). A face change lasts until the next one:
  - `exprGrid`: 18 one-click expressions.
  - "Face parts": `eyesSeg`, `browsSeg`, `mouthSeg`, plus the extras `fxBlush`, `fxTears` and `fxSweat`.
  - `lookPad`: where the eyes look.
  - `eyeColor` and `eyeColorOff` set or reset the eye color.
  - `facePicBtn` puts a picture on the face; `faceNormal` goes back to the normal face.
  - `autoTalk` with `talkSecs` adds mouth movement that follows the voice sound if there is one.
  - `autoBlink` adds natural blinks.
  - `faceClear` removes all face changes.
- **🎥 Camera moves** (`secCamera`, when the camera is picked): `camGrid` holds zoomIn, zoomOut, orbit, panLeft, panRight, shake and follow. `camSecs` sets how long it lasts; `camFollow` sets who to follow.
- **🎨 Look and skin** (`secLook`):
  - Minecraft guy: `btnSkinEdit` (skin editor) and `btnSkinUpload`.
  - Roblox guy: `partColor`, `shirtPicBtn` and `shirtPicOff`.
- **Actions:** `btnGroup` / `btnUngroup` (shown when they apply), `btnDuplicate` (Ctrl+D), `btnResetPart`, `btnDelete` (Delete key).

### Bottom: the timeline

| id | What it does |
|---|---|
| `tFirst` `tPrev` `tPlay` `tNext` `tLast` | Go to start, back 1 frame (←), play/stop (Space), forward 1 frame (→), go to end |
| `frameLabel` | The current frame and time |
| `keySave` / `keyDelete` | Save or remove the picked thing's pose on this frame (if keyframes are picked, `keyDelete` removes those) |
| `keySelBar` | Shown when keyframes are picked: `keySelInfo` (how many), `keySelCopy`, `keySelDelete`, `keySelNone` |
| `autoKey` | Auto-save: moving something saves its pose by itself (on by default) |
| `seconds` | How long the animation is (inside the ⚙️ `settingsPop`) |
| `tlGrip`, `tlToggle` | Drag the grip (or click ▾) to make the timeline big, small (no sound/words rows) or hidden |
| `btnBig` | Big view: hide the side panels (Tab key) |
| `tabAdd`, `tabEdit` | Phones only: switch between the two panels; tapping the open tab folds the panel away |
| `btnSettings` | `fps` (24/30/60) and `ease` (smooth or straight in-betweens) |
| `track` | Click or drag to pick a moment (the **red line**). Dots are saved poses: yellow = the picked thing, small = from a ready-made move, pink diamonds = face changes. Blue marks are music beats (tall = every 4th). The B key jumps to the next beat. **Keyframes:** click a dot to pick it, Shift+click more dots to pick several, drag a picked dot to move them all, Delete removes them, Ctrl+C / Ctrl+V copies them to the red line, Esc unpicks. They act on the picked things' keys, or on everything when nothing is picked |
| `ruler` | The time numbers at the top of `track`. Click or drag here to move the red line (never picks keyframes) |
| box select | Press on an empty part of `track` below the ruler and drag: a dashed box (`boxSel`) picks every keyframe inside it (Shift keeps the earlier picks). Ctrl+A after clicking the timeline picks all keyframes |
| `zoomIn` / `zoomOut` / `zoomFit` / `zoomLabel` | Timeline zoom (also Ctrl + mouse wheel, or the + / − keys). When zoomed, `tlScroll` scrolls sideways and follows the red line while playing |
| `audioLane` | Sound clips (green = music, blue = voice, orange = effect). Drag to move them; they snap to the red line and to beats. Click to pick |
| `textLane` | Words on the video (purple). Drag to move them, click to edit |

## 3. Commands (the AI command language)

The AI helper and `blocky.run()` take a **JSON array** of commands. Each one has `"do"`. The full list, with every allowed value, is in [`js/ai.js`](js/ai.js) (`COMMANDS`), and `blocky.help()` returns it.

The basics:

- **Positions:**
  - `"at": [x, z]` is a spot on the ground, in blocks.
  - +x is right in the default view, and +z is toward the default camera.
  - A character is about 2 blocks tall.
- **Turning:** `"turn"` is in degrees. 0 faces the default camera, 90 faces +x, 180 faces away.
- **Timing:** `"frame"` is the frame number (30 = 1 s at 30 fps). Add `"onBeat": true` to snap to the nearest music beat.
- **Pose angles:** values are `[x, y, z]` degrees away from standing straight.
  - Arms and legs: x minus = forward.
  - Elbows: x minus = bend. Knees: x plus = bend.
  - Left arm: z plus = out to the side. Right arm: z minus = out to the side.

```json
[
  {"do":"length","seconds":8},
  {"do":"add","what":"minecraft","name":"Steve","at":[-2,0],"turn":90},
  {"do":"add","what":"roblox","name":"Noob","at":[2,0],"turn":-90},
  {"do":"camera","frame":0,"at":[0,1.6,7],"lookAt":[0,1,0]},
  {"do":"text","words":"NOOB vs PRO","frame":0,"seconds":2,"style":"title"},
  {"do":"move","who":"Steve","move":"wave","frame":0,"times":1},
  {"do":"face","who":"Noob","frame":0,"expression":"happy"},
  {"do":"talk","who":"Noob","frame":30,"seconds":2},
  {"do":"face","who":"Noob","frame":90,"expression":"scared"},
  {"do":"sfx","effect":"boing","frame":90},
  {"do":"path","who":"Noob","frame":95,"points":[[2,0],[4,3],[6,6]],"move":"run","speed":"fast"},
  {"do":"camera","frame":95,"move":"follow","who":"Noob","seconds":3},
  {"do":"pose","who":"Steve","frame":120,"joints":{"armR":[-150,0,0],"forearmR":[-30,0,0]}},
  {"do":"text","words":"like and subscribe","frame":200,"seconds":2,"style":"subscribe"},
  {"do":"blink"}
]
```

All commands: `add`, `delete`, `clear`, `place`, `pose`, `move`, `path`, `face`, `talk`, `blink`, `camera`, `sfx`, `text`, `length`, `sky` (time of day, optionally at a frame), `world` (village or town), `light`, `glow`, `texture`.

Some limits apply:

- Music and voice files must be added by the user, through 🎵 Add music or 🎙️ Record voice. Commands can add only built-in effects.
- Faces work only on the built-in Minecraft and Roblox guys.
- `pose` sets a key on one frame; the frames in between are filled in. Use several `pose` commands for your own moves.

## 4. The AI helper window (no API key needed)

1. The user types what they want in `aiAsk`.
2. `aiCopy` copies a ready-made message. It holds the command list and a description of the scene (`blocky.describe()`): things, positions, joints, sounds, beats, words and the camera.
3. The user pastes it into any AI chat. The AI answers with a JSON array.
4. The user pastes the answer into `aiReply` and presses `aiRun`. The app reports ✅ or ⚠️ for each command in `aiLog`, and one Undo removes them all.

**For an assistant answering that message:** reply with only the JSON array, keep frames inside the length (or add a `length` command), and use names from the scene description.

## 4b. Claude Code, Codex and other MCP apps (the connector)

`connector/3d-animator-mcp.mjs` is a small MCP server (Node 18+, no packages). The AI app starts it; it listens on
127.0.0.1:47833 (or the next two ports) and the 3D Animator tab links to it after the person presses
🤖 AI helper → 🔗 Link Claude Code / Codex once on the normal page; the page remembers it (opening the page with `?ai=1` does the same). Tools: animator_status, animator_help,
animator_guide (the handbook, `skill/3d-animator/SKILL.md`), animator_scene, animator_run (the commands of section 3), animator_screenshot, animator_timeline, animator_projects,
animator_open_project, animator_save_project, animator_new_project, animator_export_video (saves the MP4 on the computer), animator_import, animator_undo_ai, animator_js.
The page side is `js/ailink.js` plus `aiOps` at the end of `js/app.js`. Setup steps for people: `connect.md`.
The AI handbook (an Agent Skill) is `skill/3d-animator/SKILL.md`; the connector also serves it as the resource `animator://guide`.

## 5. JavaScript access (for browser-automation tools)

`window.blocky` is open in the page:

| Call | Result |
|---|---|
| `blocky.help()` | The command reference text |
| `blocky.describe()` | The scene as plain data |
| `await blocky.run([...])` | Runs commands and returns the log lines |
| `blocky.where('Steve')` | Screen `{x, y}` of a character, so a tool can click it |
| `blocky.setFrame(n)`, `blocky.play()`, `blocky.stop()` | Move through time |
| `blocky.selectNode(id)`, `blocky.selectMany([objIds])` | Pick things. Object ids are in `blocky.objects[i].id`; joint ids look like `o1/armR` |
| `blocky.setView('free' \| 'shot')` | Switch views |
| `blocky.serialize()` / `await blocky.load(data)` | Read or replace the whole project |
| `await blocky.exportVideo(W, H)` | Export (normally done through the `btnRender` window) |
| `blocky.checkClips(from, to, step)` | Finds frames where a character's body goes into a solid block or another character. Returns `[{from, to, who, part, into}]`. Run it before exporting |
| `blocky.frameDrawer(W, H).draw(frame)` | Draws one finished video frame (3D + words) into a canvas. For very long videos you can draw parts in several tabs and join them. Call `blocky.editorStuff(false)` first to hide editor-only things |
| `blocky.sound.clips`, `blocky.texts` | Sounds and words |
| `await blocky.handleFile(file, how)` | Bring in a file without the upload pop-up. `how` is `{kind:'auto'}` (default: the app finds the joints), `{kind:'object'}` or `{kind:'rig', type:'humanoid'\|'quad'\|'bird'\|'fish'\|'snake'\|'spider'\|'insect'}` (opens the rig steps) |
| `await blocky.startRig(obj, type, {fresh})`, `blocky.rig` | Open the rig steps for a model object; `blocky.rig` is their state. Click `rpDone` to finish |
| `blocky.tour()` | Start the guided tour |
| `await blocky.useRealTextures(true)` | Load the real Minecraft textures and skins from Mojang's official sample pack (true when it worked; false with no internet) |
| `blocky.mobSkins()`, `await blocky.addMobWithSkin('Creeper')` | List and add Minecraft mobs with their real skin |
| `await blocky.playerSkin('Alex', guy)` | Put Steve, Alex, Zombie, Husk or Drowned on a Minecraft guy |
| `blocky.outfits()`, `await blocky.putOutfit('suit', guy)` | Ready-made Roblox outfits |
| `await blocky.clothes(guy, shirtUrl, pantsUrl)` | Roblox Shirt and Pants pictures (585×559 template). `null` takes them off |
| `blocky.hairColor(guy, '#e8c66a')` | Colour of the hair things the guy wears |

## 6. Export

`btnRender` opens the export window:

- **Shape** (`shapeSeg`): YouTube 16:9, Shorts/TikTok 9:16, or Square 1:1.
- **Quality** (`renderQuality`): 180p, 360p, 480p, 720p, 1080p, 1440p (2K) or 2160p (4K). "1080p" means the short side is 1080 pixels.
- `fadeOut` fades the sound out at the end.

How the video is made:

- In Chrome, Edge and other browsers with **WebCodecs**, the app draws every frame and encodes it into an **MP4** (H.264). This happens frame by frame, not in real time, so 4K stays smooth; it just takes longer.
- The sound is AAC where the browser can encode it, otherwise Opus.
- Other browsers record in real time (MediaRecorder) and give `.mp4` or `.webm`.
- Tall and square videos show the middle of the camera view, which is the dashed box in Camera view.

## 7. Project file format (version 4)

```text
{ app:"blocky-animator", version:4, fps, seconds, ease, autoKey, frame, ground, nextId,
  world: { fog, clouds, shadows, skyChanges },   // the time of day is pose.sky[0] (hours); sky keyframes are keys[…].sky
  mode:"general"|"minecraft"|"roblox",
  objects:[{id, type:"pixel"|"blocky"|"block"|"model"|"shape"|…, data:{name, skin?, colors?, faceKeys:[[frame, face]], path?:[[x,y,z]], model?, format?, builtin?, armature?, asObject?, sculpted?}}],
  pose:{nodeId:[px,py,pz, qx,qy,qz,qw, sx,sy,sz]},
  keys:[[frame, {nodeId: [..10 numbers.., linearFlag?]}]],
  sounds:[{id, name, data(dataURL), start(seconds), kind:"music"|"voice"|"sfx", volume}],
  texts:[{id, text, style, start, secs}],
  editCam:{p, t} }
```

A face is `{eyes, brows, mouth, look, eye, blush, tears, sweat, pic}`. The allowed values are in `js/faces.js`.

## 8. Code map

| File | Role |
|---|---|
| `js/app.js` | Main program: scene, picking, timeline, keys, paths, camera moves, sound lane, export window, AI api |
| `js/ai.js` | Command reference, prompt builder, reply parser, command runner |
| `js/characters.js` | Minecraft and Roblox guy rigs, skins, face drawing hooks |
| `js/faces.js` | Face parts, the 18 expressions, face painting |
| `js/presets.js` | Ready-made moves as functions of time |
| `js/scanner.js` | Recognises uploaded models (bones, named parts, loose boxes) and rigs them. `scanModel(model, {peopleOnly:true})` is used first when a model's pieces have no body-part names, so blocky Minecraft/Roblox characters are not mistaken for a house made of pieces. People first; if it is not a person it looks for an animal (legs, wings, fins, tail; one long smooth piece becomes a snake) |
| `js/sound.js` | Sound clips, playback, mixing and the beat finder |
| `js/sfx.js` | Built-in sound effects, made with math |
| `js/captions.js` | Words on the video |
| `js/exporter.js` | MP4 export (WebCodecs + mp4-muxer) and the fallback recorder |
| `js/skineditor.js` | Skin editor |
| `js/textures.js` | Block textures |
| `js/sculpt.js` | Sculpt workspace: pieces (sphere, box…), brushes, mirror, undo, OBJ export, kept in IndexedDB |
| `js/cloud.js` | Online saving with Supabase over plain fetch: accounts, project list, save/open/delete |
| `config.js` | Supabase address and public anon key (empty = online saving off) |
| `supabase/schema.sql` | Table, storage bucket and access rules for Supabase |

## 9. Ideas for a built-in AI later

The command language is meant for a future "ask the AI right here" box. A small server (or a serverless function) would:

1. take the user's request and `blocky.describe()`
2. send it to the Claude API, with the `COMMANDS` text as the system prompt
3. return the JSON array to `blocky.run()`

The API key must stay on the server, never in the page.

## Textures, glow, lights and builds (things' `data`)

- `data.faces`: 6 entries for a block's faces in the order right, left, top, bottom, front, back. Each is `null` (normal look), `{ "t": "gold" }` (a built-in texture), `{ "c": "#ff0000" }` (a color) or `{ "img": "data:image/png;base64,…" }` (your picture). Uploaded models use entry 0 for the whole model. Built-in textures are per mode: General uses realistic photo textures from Poly Haven (`real:<name>`, files in `assets/textures/real/`, CC0); Minecraft uses the pixel block textures; Roblox uses `studs`, `plastic*`, `smooth`, `neon` and the Roblox-style materials `rb*` drawn in `js/textures.js`. The texture panel only shows the open mode's textures.
- `data.glow`: `{ on, color, power (0–5), light (true = a real light inside lights up things nearby) }`. Works on any thing.
- Lights are things with `type: "light"`, `data.kind` `lamp` or `spot`, `data.color`, `data.range`. Their **brightness is their size** (scale × 3 = brightness 0–10), so it is saved on keyframes and can flicker or fade. Spotlights shine along their local −Y (aim with Turn).
- Builds are things with `type: "build"`: many blocks that move as one (houses, trees…). `data.blocks` entries: `[x, y, z, texture]`, `[x, y, z, texture, sx, sy, sz]` or `["fill", x0, y0, z0, x1, y1, z1, texture, height]`; `data.lights`: `[[x, y, z, color, brightness, reach]]`. See `js/worlds.js`.
- In the 3D view, clicking a face of a block that is already picked picks that face for texturing (Ctrl+click adds faces).



## Animals and the joint tool

- Built-in animals are in `js/mobs.js` (`CREATURES`). Each has a `body` type: `humanoid`, `quad`, `bird`, `fish`, `snake`, `spider` or `insect`.
- Moves for each body type are in `js/presets.js` (`FAMILY_PRESETS`). Moves share ids where it makes sense (`idle`, `walk`, `run`, `jump`, `sit`…),
  so `{"do":"move","move":"walk"}` works for every body type (a fish swims, a snake slithers). Unknown ids give an error that lists what that animal can do.
- Joint names for animals: `body head neck tail tail2`, four legs `legFL legFR legBL legBR` (+ `shinFL`… for lower legs), birds `wingL wingR legL legR`,
  fish `finL finR`, snakes `seg2`…`seg12`, spiders and insects `leg1L`…`leg4R` and `knee1L`… (lower legs), `abdomen`.
- `#jointChips`: for animals, one button per part (instead of the person-shaped `#bodyMap`).
- `#secJoints` → `#jtOld` (models the app rigged by itself, without placed bones): the joint tool.
  - `jtFamily` sets the body type; `jtTurn` / `jtFlip` turn which way is its front.
  - `jtList` lists the joints. Clicking one shows `jtRole` (rename), `jtParent` (what it hangs on), `jtPivot` (then click on the model where it bends; with a skeleton it picks the nearest bone), `jtPieces` (then click pieces of the model to move them with this joint) and `jtDelete`.
  - `jtNewRole` + `jtAdd` add a joint. `jtDone` stops waiting for clicks. `jtAuto` forgets the hand-set joints and scans again.
  - Saved in the model's `data.rig`: `{ family, face, joints: { name: { at:[x,y,z], parent, pieces:["mesh:piece"], bone } } }`, used again every time the project opens.
- `blocky.toScreen([x,y,z])` gives where a 3D point is on the screen (for tools that click the page).

## Camera: unlimited zoom and Home view

The free view has no zoom limit (in or out). Zooming in very close moves through the point you aim at. If the view gets far from everything, a "Lost? Back to your scene" pill (`lostPill`) appears. `viewHome` (⌂ Home view) or the **H** key frames everything in the scene again.

## Sculpt workspace

Open with `wsSculpt` or Start → Sculpt. A sculpt is made of separate pieces (sphere, box, cylinder, capsule, ring, flat sheet). Brushes: Draw (D), Clay (C), Smooth (S, or Shift), Grab (G), Flatten (T), Scrape (A), Inflate (I), Pinch (P), Crease (E), Move piece (M, then W/E/R). Paint tools: Brush (B), Ink (N), Spray (V), Fill (F), Soften (J), Eraser (K), Pick colour (O, or Alt+click). A brush smaller than the gaps between points first gives the piece more points by itself. Ctrl or the "＋ Add / － Dig in" switch pushes in instead of out. Mirror X (X key) works on both sides. [ and ] change brush size, H frames the sculpt, Ctrl+Z / Ctrl+Y undo and redo, Esc goes back. "Use in animation" adds the sculpt as a `model` object (OBJ with vertex colours); each piece is a separate mesh, so the joint tool can turn pieces into joints. "Export .obj" downloads it.

## Rigs placed step by step (`js/armature.js`)

- Rig types (`RIG_TYPES`): `humanoid` (Person), `quad` (four legs), `bird`, `fish`, `snake`, `spider`, `insect`. Each lists its bone points (`points`, with a label and hint) and bones.
- `#uploadModal` asks only when the app cannot tell what an uploaded model is: a model with its own skeleton, or Minecraft/Roblox boxes standing like a body (head, body, two arms, two legs; even with plain names like "Cube.001" and an outer skin layer) is rigged at once with no question. Choices: `upKind` = `rig` (with `upRigType`), `object` or `auto`.
- The rig steps (`#rigPanel`): step 1 turns the model so its front faces you (`rpTurnL`, `rpTurnR`, `rpTurn180`), then one step per point: click on the model (the point goes to the middle of the body under the click) or drag a dot. `rpBack` / `rpNext`, `rpSkip` (optional parts only, "It has none"), `rpMirror` (left places right too), `rpAuto` (guess again), `rpView` (front / side / top), `rpCancel`, `rpDone`. Keys: Enter or → next, ← back, Esc cancel.
- Done binds the model to real bones (automatic weights) and saves `data.armature = {type, face, points:{id:[x,y,z]}, mirror}` in the model's own space. The joint names follow the body type (see "Animals and the joint tool"), so every ready-made move for that type works.
- In the right panel, `#secJoints` (🦴 Rig & joints): `rigSculpt` (✋ Sculpt this model), `rigType` + `rigStart` (rig it), `rigEdit` (move the bones), `rigRemove` (back to an object).
- The General-style Person (`addPerson`) is a smooth mannequin (`data.builtin = 'mannequin'`) with a ready humanoid rig. `addShape` adds a `shape` object (`data.shape`: cube, sphere, cylinder, cone, capsule, torus, plane; `data.color`).

## Sculpting a model from the scene

`btnSculptQuick` (✋ Sculpt, top of the right panel for any model) and `rigSculpt` open the model in the sculpt workspace (its pieces are listed). "＋ More detail" (`scMore`) splits every triangle in four. "✔ Done sculpting" writes the shape back; colours, textures and the rig are kept. The change is saved in `data.sculpted.meshes` (per piece `m0`, `m1`…, plus added pieces `add0`… and removed ones), and Ctrl+Z undoes it.

## Guided tour (`js/tour.js`)

Shows by itself on the first visit (then `localStorage['blocky-tour-done'] = '1'`), then the start screen. Also from `helpTour` (❓ Help), `setTour` (⚙️) and `stTour` (start screen). Keys: → / Enter next, ← back, Esc close.

## Online saving (Supabase)

`js/cloud.js` talks to Supabase with fetch: `/auth/v1/*` for accounts, the `projects` table for the list (name, thumbnail, size, dates) and the private `projects` storage bucket for the project file at `<user id>/<project id>.json`. Row level security keeps each person to their own projects. Hosting and setup: DEPLOY.md.

## Roblox clothes (`js/roblox.js`)

- A Roblox-style guy (`blocky`) can wear a **Shirt** and **Pants** picture made on the standard 585×559 clothing template, saved in `data.shirt` and `data.pants` (data URLs).
- The shirt covers the torso and both arms; the pants cover the bottom of the torso and both legs. The body colours show where the pictures are see-through.
- Right panel, Look & skin: `rbx_shirt`, `rbx_pants`, `rbx_off`, `rbx_template` (saves a blank template), `rbx_outfit` (8 ready-made outfits drawn by the app).
- Hair: `data.hairColor`, set with `hairColor` or the round `#hairSwatches` buttons. Every hair item uses it.

## Real Minecraft textures and mobs (`js/mcpack.js`, `js/mcblocks.js`)

- `#realTex` switches the real look on. Pictures are fetched at run time from `raw.githubusercontent.com/Mojang/bedrock-samples` (Mojang's official sample pack) and nothing of Mojang's is stored in the app. The project saves `realTextures: true`.
- `MC_BLOCKS` lists about 260 blocks (id, label, group, picture path). Without internet each block falls back to a drawn look.
- `#addMobs` opens `#mobModal` with every mob skin; villagers can be picked by job, biome and zombie.
- `world('huge')` builds `js/hugevillage.js`.

## Skin editor tools

- Opened by `btnSkinEdit` (Minecraft guy: one 64×64 sheet), `btnSkinEditR` (Roblox guy: sheets Face 128×128, Shirt and Pants 585×559) and `btnSkinEditM` (a model: the pictures its materials use, split into UV islands "Part 1, 2…").
- `#skinSheets` switches sheets; `#skinAreas` holds quick section buttons; `#skinPicked` names the picked section.
- `#skinTools`: `section` (click picks the smallest section under the mouse, drag makes your own box), paint, fill, erase, pick.
- `#secDelete` clears the picked section (see-through on overlay layers and clothes, plain colour otherwise), `#skinPicBtn` puts a picture in it, `#secBack` brings that section back from the original, `#skinReset` brings the whole sheet back. `#skinLock` keeps a stroke inside one section.
- Saved data: Minecraft `data.skin`; Roblox `data.skinFace`, `data.shirt`, `data.pants`; models `data.paint` (one picture per texture, put back when the project loads).

## Camera (working view)

- The wheel zooms toward the mouse with no limit; before zooming and turning, the turning point moves to the depth of the thing under the mouse.
- `#viewFly` (Walk & fly): W A S D / arrows move, Space up, Shift down, drag looks, wheel sets speed, Esc stops.


## Rigs, controls and helpers for scripts

- `{"do":"add","what":"person"}` adds the smooth Person (a 5-finger-ready human rig). In General mode `what` cat/horse/bird/chicken/fish/snake/spider/bee adds the real animal (`"real": false` gives the blocky one).

- **Bringing something in partway** (like a model added halfway through): add `"appear": FRAME` to `add` (or to `animator_import`). It stays hidden before that frame and appears where it was placed, at its first keyframe. Without it, the thing is there from the start. Dragging its first keyframe on the timeline moves the moment it appears.
- `blocky.reach(obj, 'handL' | 'handR' | 'footL' | 'footR' | ..., [x, y, z])` bends the arm or leg so the hand or foot reaches that point (two-bone IK) and saves a key.
- `blocky.controls(obj)` lists the controls of a rigged character (root arrows, IK boxes, rings).
- `blocky.lookFrom([x, y, z], [x, y, z])` moves the working view (not the video camera).
- Voxel fit (`fitHumanVoxel`): the body is filled with up to 900k small cubes; the deepest cube near hip height is the centre; the farthest tips through the body are head, hands and feet; the crotch, neck (narrowest slice) and chest width place the rest. Used for people; falls back to the older shape reading.
- Automatic weights use distances measured through the inside of the body (`boneField`, like geodesic voxel binding), so skin follows a bone only if the way to it stays inside the body.
- Extra files of an upload are kept in `data.files` {name: dataURL} and handed to the loaders by name (`fileManager`).
- Automatic weights (`js/armature.js`, `weigh`): each skin point takes the nearest bones it can "see" from inside the body, left skin never follows right bones, the skin where left meets right follows the middle bone, small separate pieces (hair strands, a tail) follow one bone chain, then the weights are smoothed over the skin.
