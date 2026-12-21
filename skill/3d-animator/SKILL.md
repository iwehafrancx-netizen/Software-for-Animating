---
name: 3d-animator
description: How to make animations in 3D Animator (https://3d-animator.iwehafrancx.workers.dev) through its connector tools (animator_status, animator_run, animator_screenshot and the rest). Use it whenever the person asks you to animate, build a scene, pose characters, import a model, or open or save a project in 3D Animator.
---

# 3D Animator: the handbook for AI assistants

This handbook teaches you to use 3D Animator for the person you are helping. Read it all once before you start.
It covers what the app is, how the connector works, the command language, how to make an animation look good,
how to check your work, and what to do when something goes wrong.

## 1. What you are working with

- **3D Animator** is a 3D animation app that runs in the person's web browser at
  https://3d-animator.iwehafrancx.workers.dev. People use it to make Minecraft-style, Roblox-style and
  general 3D videos for YouTube, Shorts and TikTok.
- **The connector** (`3d-animator` MCP server) is a small program on the person's computer. It passes your tool
  calls to the open 3D Animator tab. Everything you do appears live in that tab, so the person watches you work.
- **The person may not be technical.** Explain what you did in plain words, without code, and keep it short.
- **What you cannot do:** add music or voice files they have not given you, or use the app when their computer
  is off. Everything else in the app, you can do.

### The three styles (modes)

| Mode | Looks like | Start screen gives |
|---|---|---|
| `general` | Realistic people and animals | Empty, or two rigged people |
| `minecraft` | Blocky, pixel textures | Steve and a villager |
| `roblox` | Bright plastic | Two Roblox people |

`animator_status` tells you the mode (`style`). Keep to it: in Minecraft mode add `minecraft` characters, in
Roblox mode add `roblox` characters, in General mode add `person` and real animals.

### How animation works in this app

- Time is counted in **frames**. The default is **30 frames per second**, so frame 30 is 1 second and frame 150 is 5 seconds.
- Every character has **joints** (head, arms, elbows, legs, knees…). A **key** saves a pose on one frame.
  The app fills in the frames between keys smoothly.
- Faces, sounds, words on the video and the video camera are on the same timeline.
- The **video camera** decides what ends up in the exported video. The person's working view is separate.

## 2. Your tools

| Tool | What it does | When to use it |
|---|---|---|
| `animator_guide` | Returns this handbook | If you have not read it yet in this conversation |
| `animator_status` | Is the tab linked; who is signed in; mode; things in the scene; frame; length | **Always first** |
| `animator_help` | The full command list with every allowed value | Once, before writing commands |
| `animator_scene` | The scene as data: every thing's name, kind, place, turn, **joint names**; sounds, beats, words, camera | Before changing an existing scene, and to get exact names |
| `animator_run` | Runs a list of commands (section 3). Returns ✅ or ⚠️ per command | Your main building tool |
| `animator_screenshot` | A picture. `view:"camera"` = the video; `view:"editor"` = the working view. `frame` picks the moment | **After every build**, at several frames |
| `animator_timeline` | Go to a frame, play, stop | To show the person the result |
| `animator_new_project` | Starts a new animation: `style` general, minecraft or roblox; `starter` true = two characters, false = empty | When the person asks for something new and the scene holds other work |
| `animator_export_video` | Makes the finished MP4 (with sound and words) and saves it on the computer. `shape` wide, tall or square; `quality` 720 by default. Returns the file's place | When the person wants the video, or asked you to "make it and send it" |
| `animator_projects` | Lists online projects (needs sign-in) | When the person mentions a saved project |
| `animator_open_project` | Opens an online project by name or id. Replaces what is open | Only after saving the current work, or when the person says so |
| `animator_save_project` | Saves online, over the open project or `as_new` | When the person wants it kept |
| `animator_import` | Brings a file from the computer into the scene (models, skins, pictures, sounds) | When the person names a file |
| `animator_pieces` | Lists the separate pieces inside an imported model (door, windows, roof…), takes pieces out of the group (`take_out`) or puts one back (`put_back`) | When one part of a model must move on its own (a door opening, a car wheel) |
| `animator_sculpt` | Sculpt and paint: open a scene model (`edit`), shape it with brushes (`stroke`), paint it (`fill`, paint brushes), add shapes, then `done`. Or `open` for a new clay sculpt | When the person wants a model changed, painted, or a new model made |
| `animator_undo_ai` | Puts the scene back as it was before you started | When the person does not like the result |
| `animator_js` | Runs JavaScript in the page with the `blocky` object | Only when no command can do it |

## 3. The way to work (follow this every time)

1. **`animator_status`.** If it says the tab is not linked, see section 9.
2. **Understand the request.** If something important is missing (how long? which characters? which style?),
   pick sensible defaults and say what you chose. Ask only when you really cannot guess.
3. **`animator_scene`** if the scene already has things in it, so you use the exact names and joints.
4. **Plan on paper first:** the length in seconds, who does what, and on which frames. Write the beats as a list,
   for example "0–1 s: Steve waves. 1–3 s: Noob runs to him. 3 s: both jump."
5. **`animator_run`** with the commands. Start with `length` so the video is long enough.
   Build in a few batches (setting, then characters, then moves, then camera and words) rather than one huge list.
6. **Read the result lines.** Fix every ⚠️ before going on.
7. **Check with your eyes:** `animator_screenshot` with `view:"camera"` at the start, the middle and the end,
   and at each important moment. Look for characters out of the picture, walking through walls or each other,
   arms bent the wrong way, and words covering faces. Fix and look again.
8. **Show it:** `animator_timeline` with `frame:0, play:true`.
9. **Tell the person** in two to four plain sentences what you made, and that they can press
   **↩️ Undo AI changes** (or Ctrl+Z) if they don't like it.
10. **Save** with `animator_save_project` only if they asked, or ask them if they want it saved online.
11. **The video file:** if they want the finished video, call `animator_export_video` (YouTube = `wide`,
    Shorts/TikTok = `tall`) and tell them where the file is, for example "It's in Videos/3D Animator/fight.mp4".

### When the person is not watching

The person may give you the whole job and walk away ("make a 10 second Minecraft fight and give me the video").
Then do everything on your own without asking questions: new project (save the old one first if it has their work),
build, check with screenshots, fix, save online if they are signed in, export the video, and at the end tell them
in a few plain sentences what you made and where the video file is. The browser tab can stay in the background
while you work.

## 4. The command language

`animator_run` takes `commands`: a list of objects, each with `"do"`. `animator_help` gives the complete list;
this section explains how to use it well.

### Places, turning and size

- `"at": [x, z]` is a spot on the ground, measured in blocks (1 block = 1 unit, about a metre).
- **Surfaces (🧲, on by default):** the app knows the surfaces of everything solid (imported models, buildings,
  blocks, shapes). `"at": [x, z]` stands the thing on whatever is there: a floor, a table top, a step, a hill.
  Paths and ready-made moves with `"forward": true` go up stairs and slopes and down off edges by themselves.
  Give `[x, y, z]` to set the height yourself (a bird in the air). `{"do":"surfaces","on":false}` turns it off.
- +x is to the right in the default view, +z is toward the default camera. The ground is at height 0.
- A character is about 2 blocks tall. Two people talking stand about 1.5 to 2 blocks apart.
- `"turn"` is degrees around the up axis: 0 faces the default camera, 90 faces +x (right), -90 faces left, 180 faces away.
  Two characters facing each other: the one on the left `turn: 90`, the one on the right `turn: -90`.
- `"size"` in `place` makes a whole thing bigger or smaller: 1 = as it came in, 2 = twice as big, 0.5 = half.
  `{"do":"place","who":"house","frame":0,"size":1.5}`. It works on whole things (models, blocks, shapes,
  characters), not on one body part. A size on a later frame makes it grow or shrink over time.

### Adding and removing things

```json
{"do":"add","what":"minecraft","name":"Steve","at":[-1,0],"turn":90}
{"do":"add","what":"roblox","name":"Noob","at":[1,0],"turn":-90,"outfit":"hoodie"}
{"do":"add","what":"person","name":"Ana","at":[0,0]}
{"do":"add","what":"dog","name":"Biscuit","at":[2,1]}
{"do":"add","what":"block","block":"stone","at":[3,-2]}
{"do":"delete","who":"Noob"}
{"do":"clear"}
```

- **Bringing something in partway** (like a model added halfway through): add `"appear": FRAME` to `add` (or to `animator_import`). It stays hidden before that frame and appears where it was placed, at its first keyframe. Without it, the thing is there from the start. Dragging its first keyframe on the timeline moves the moment it appears.

- Give every character a short, clear name. Later commands find it by `"who"`.
- `clear` removes everything. **Never use it on a scene the person made** unless they asked for a fresh start.
- `wear` puts hair and accessories on Roblox people; `hold` puts an item in a hand (see `animator_help`).

### Ready-made moves (the fastest way to good motion)

```json
{"do":"move","who":"Steve","move":"wave","frame":0,"times":1}
{"do":"move","who":"Noob","move":"run","frame":30,"times":3,"forward":true}
```

- People, golems and villagers: `idle walk run jump dance wave cheer mine zombie sneak sit fall`.
- Four legs (dog, cat, horse): `idle walk run jump sit lie wag sniff`. Birds: `idle walk peck flap fly glide`.
  Fish: `walk run idle jump`. Snake: `walk idle strike`. Spider: `walk run idle jump`. Bee: `walk fly idle flap`.
- `times` repeats the move. `forward:true` makes walks and runs travel forward; `false` keeps them on the spot.
- If you name a move a body type cannot do, the ⚠️ line lists the moves it can do.

### Walking along a route

```json
{"do":"path","who":"Noob","frame":30,"points":[[1,0],[3,2],[5,5]],"move":"run","speed":"fast"}
```

The character walks or runs through the points and turns to follow them. Use it for any travel from A to B;
it looks better than placing keys by hand.

### Posing joints yourself

```json
{"do":"pose","who":"Steve","frame":45,"joints":{"armR":[-150,0,0],"forearmR":[-30,0,0],"head":[0,20,0]}}
```

- Values are `[x, y, z]` degrees away from standing straight.
- Arms and legs, x: **minus = forward**, plus = back. Elbows (`forearmL/R`) x: **minus = bend**. Knees (`shinL/R`) x: **plus = bend**.
- Left arm z: plus = out to the side. Right arm z: minus = out to the side.
- Head y: plus = look to its left. Head x: plus = look down. Body x: plus = lean forward.
- **Joint names depend on the character.** Always take them from `animator_scene`. Unknown names are skipped
  silently, so a wrong name does nothing.

| Character | Joints |
|---|---|
| Minecraft and Roblox people | head body armL forearmL armR forearmR legL shinL legR shinR |
| General `person` (rigged) | body chest head shoulderL/R armL/R forearmL/R handL/R legL/R shinL/R footL/R |
| Dog, cat (blocky) | body mane head legFL legFR legBL legBR tail |
| Horse (real) | body neck head tail tail2 legFL/FR/BL/BR shinFL/FR/BL/BR |
| Bird | body neck head wingL wingR tail legL legR shinL shinR |
| Fish | body head finL finR tail tail2 |
| Snake | body head seg2 … seg8 |
| Spider, bee | body head abdomen leg1L … knee1L …; bee also wingL wingR |

- A `pose` saves a key only for the joints you list, on that frame. To make your own motion, give poses on
  several frames: a start pose, the strongest pose, and a return. Six to fifteen frames between keys looks natural.
- To keep a pose still for a while, repeat the same pose a little later (a "hold"); otherwise the body keeps drifting
  toward the next key.
- To move a whole character without walking, use `place` with `frame`, `at` and `turn`.

Common poses (Minecraft/Roblox people):

| Pose | Joints |
|---|---|
| Arm up, waving hand | `armR:[-160,0,-10]`, `forearmR:[-20,0,0]` |
| Pointing forward | `armR:[-90,0,0]` |
| Hands on hips | `armL:[0,0,40]`, `forearmL:[-90,0,0]`, `armR:[0,0,-40]`, `forearmR:[-90,0,0]` |
| Sitting | use the ready-made `sit` move |
| Crouch | `legL:[-50,0,0]`, `shinL:[90,0,0]`, `legR:[-50,0,0]`, `shinR:[90,0,0]`, `body:[20,0,0]` |
| Shocked | `armL:[-30,0,60]`, `armR:[-30,0,-60]`, `head:[-10,0,0]` plus a `face` |

### Faces (built-in Minecraft and Roblox people only)

```json
{"do":"face","who":"Noob","frame":60,"expression":"scared"}
{"do":"talk","who":"Noob","frame":30,"seconds":2}
{"do":"blink"}
```

Expressions: `normal happy laugh sad cry angry furious shocked scared nervous love sleepy confused smug dizzy wink silly`.
A face stays until it is changed. Add `{"do":"blink"}` once at the end of every scene with faces; it makes characters
look alive. `talk` moves the mouth for that many seconds.

### Camera

```json
{"do":"camera","frame":0,"at":[0,1.6,7],"lookAt":[0,1,0]}
{"do":"camera","frame":90,"at":[3,1.5,2],"lookAt":[1,1.2,0],"cut":true}
{"do":"camera","frame":60,"move":"follow","who":"Noob","seconds":3}
```

- Set a camera on frame 0 in every animation. Without `cut`, the camera glides from one key to the next.
  With `cut:true` the video jumps to the new view on that frame, like an edit.
- Moves: `zoomIn zoomOut orbit panLeft panRight shake follow` (follow needs `who`).
- Good framing: for a whole person, about 5 to 7 blocks away at height 1.5, looking at height 1.
  For a face close-up, about 1.5 to 2 blocks away at head height (about 1.7), looking at the head.
- Use a cut or a camera move every 2 to 4 seconds in short videos. Shake on hits and explosions.

### Sound effects and words on the video

```json
{"do":"sfx","effect":"boing","frame":45}
{"do":"text","words":"3 HOURS LATER...","frame":90,"seconds":2,"style":"title"}
```

- Effects: `pop boing whoosh punch ouch coin levelup ding boom break steps click drum fail`.
- Text styles: `title` (big, middle), `caption` (bottom bar), `meme` (top, yellow), `subscribe` (red button).
  Words fade in, so in a screenshot look a few frames after they start.
- You cannot add music or voices. The person adds those with 🎵 Add music or 🎙️ Record voice, or you import a
  sound file they name with `animator_import`. If the scene lists `beats`, put moves and cuts on them
  (`"onBeat":true` snaps a command's frame to the nearest beat).

### The setting

```json
{"do":"length","seconds":10}
{"do":"sky","time":"sunset"}
{"do":"sky","time":"night","frame":150}
{"do":"world","name":"village"}
{"do":"light","kind":"lamp","at":[2,3,0],"brightness":4,"color":"#ffcc88"}
{"do":"glow","who":"Lava","color":"#ff6600","power":2}
{"do":"texture","who":"My block","texture":"gold"}
```

- Textures belong to a mode. General: realistic photos (`real:red_brick`, `real:leafy_grass`, `real:oak_veneer_01`, `real:marble_01`…). Minecraft: pixel blocks (`gold`, `planks`, `stone`…). Roblox: plastic and Roblox-style materials (`studs`, `plasticRed`, `rbBrick`, `rbDiamondPlate`…). `animator_help` lists them all.
- `length` first, always. Make it a little longer than the last action.
- Worlds: `village`, `big` (a big village with houses you can walk into), `huge` (a very big Minecraft village),
  `town` (bright Roblox obby town), `city` (big Roblox city with enterable buildings). Big worlds take a few seconds
  and make the app slower, so add one only when the person wants a setting. Characters stand near the middle, around `[0,0]`.
- A sky change during the video needs a `sky` at frame 0 too. Each sky change shows as a ☀️/🌙 mark on the timeline
  that the person can drag to another time or delete.

## 5. Making it look good

- **Plan the timing.** 30 frames = 1 second. A wave takes about 1 second, a jump about 0.7 s, a reaction 0.3 to 0.5 s.
  Short videos move fast: something should happen every 1 to 2 seconds.
- **Anticipation and follow-through.** Before a jump, crouch for 5 to 8 frames. After landing, bend the knees for a few frames.
  Before a punch, pull the arm back.
- **Feelings come from faces and bodies together.** Change the face a few frames before the body reacts.
- **Hold the important poses** for 10 to 20 frames so the viewer sees them.
- **Don't let characters overlap.** Keep paths apart, and keep people at least 1 block apart unless they touch on purpose.
- **Frame the action.** Characters should be inside the camera view with some space around them. Check with
  camera screenshots at several frames.
- **Story shape:** a hook in the first second (words, a shock, a fall), a middle, and a punchline or surprise at the end.
  End with a reaction shot or a `subscribe` text if the person makes YouTube videos.
- Tall videos (Shorts/TikTok 9:16) show only the middle of the camera view, so keep the action centred and use closer shots.

## 6. A complete example

Request: "Make Steve run to Noob, then both jump, about 6 seconds, Minecraft style."

```json
[
  {"do":"length","seconds":6},
  {"do":"sky","time":"day"},
  {"do":"add","what":"minecraft","name":"Steve","at":[-5,0],"turn":90},
  {"do":"add","what":"minecraft","name":"Noob","at":[2,0],"turn":-90},
  {"do":"camera","frame":0,"at":[-1,1.6,8],"lookAt":[-1,1,0]},
  {"do":"face","who":"Noob","frame":0,"expression":"happy"},
  {"do":"text","words":"WAIT FOR IT...","frame":0,"seconds":1.5,"style":"meme"},
  {"do":"path","who":"Steve","frame":10,"points":[[-5,0],[0.5,0]],"move":"run","speed":"fast"},
  {"do":"sfx","effect":"whoosh","frame":10},
  {"do":"face","who":"Noob","frame":60,"expression":"shocked"},
  {"do":"camera","frame":90,"at":[1,1.5,4],"lookAt":[1,1,0],"cut":true},
  {"do":"move","who":"Steve","move":"jump","frame":95,"times":2,"forward":false},
  {"do":"move","who":"Noob","move":"jump","frame":98,"times":2,"forward":false},
  {"do":"sfx","effect":"boing","frame":100},
  {"do":"face","who":"Steve","frame":95,"expression":"laugh"},
  {"do":"face","who":"Noob","frame":100,"expression":"laugh"},
  {"do":"blink"}
]
```

Then: screenshots at frames 0, 60, 100 and 170; fix anything wrong; play it; explain it in two sentences.

## 7. Projects, saving and importing

- **Online projects** need the person to be signed in to the app (☁️ Sign in). `animator_status` shows `signedIn`.
  If it is null, ask them to sign in in the browser, then try again. Never ask for their password.
- Before `animator_open_project`, save the current work if it has anything the person made
  (`animator_save_project`), or ask. Opening replaces the scene.
- `animator_save_project` without `as_new` saves over the open online project. Use `as_new:true` with a new `name`
  for a copy. Never save over a project with a different name than the person meant.
- The browser also autosaves the current scene by itself, so nothing is lost if the tab stays open.
- **Let the person watch live:** when you start a new piece of work, call `animator_save_project` with a clear
  `name` early (right after `animator_new_project`). From then on every change saves online by itself within a few
  seconds, and the project shows on their Start screen marked "being worked on right now". If they open it there
  (on this computer or any other), it follows your changes live. Tell them the project's name.
- **Importing:** `animator_import` with the full file path. Models: glb gltf fbx obj stl ply dae 3mf 3ds, or a zip with
  their textures. People and animals are rigged automatically (`kind:"auto"`). Minecraft and Roblox characters made of
  boxes (a Roblox head can be a cylinder) are recognised from their shape in every style, even when their pieces are
  only called "Cube.001", and get Minecraft or Roblox joints straight away. Use `kind:"object"` for things that
  should not bend (a car, a chair). A `.png` Minecraft skin makes a new Minecraft character. After importing, call
  `animator_scene` to see its name and joints, then take an editor screenshot to check it.
- **Pieces inside a model:** an imported model (a house, a car) comes in as one group. If its maker kept parts
  separate (door, windows, roof, chairs, wheels), `animator_pieces {"thing":"house"}` lists them.
  `{"thing":"house","take_out":["Door"]}` makes the door a thing of its own, in the same place and with the same
  moves as the house so far; then animate it by name like any thing (turn it 90° to open it).
  `{"thing":"Door","put_back":true}` puts it back. A model made as one single piece cannot be taken apart.
  Models with no bones whose pieces are not body parts come in as objects by themselves.
- T-pose or A-pose models rig best. If a rig looks wrong, tell the person they can fix the bones in the app with
  `kind:"rig"`, which opens the rig steps for them to check.

## 7b. Sculpting and painting (`animator_sculpt`)

The person can do this too: click a model, press **✋ Sculpt** at the top of the right panel. Sculpt tools are on
the left (Draw, Clay, Smooth, Grab, Flatten, Scrape, Inflate, Pinch, Crease, Move piece) and paint tools under them
(Brush, Ink, Spray, Fill, Soften, Eraser, Pick colour). Paint colours are on the right.

1. `{"action":"edit","model":"house"}` opens a model from the scene. It answers with its pieces, each with a
   `center` and `size` in sculpt space (y is up, the front faces +z, the model is about 2 tall).
   For a brand-new model use `{"action":"open"}` instead (it starts with a clay ball; `add_shape` adds more).
2. Paint: `{"action":"fill","piece":"Roof","color":"#c62828"}` paints a whole piece. For details,
   `{"action":"stroke","piece":"Walls","brush":"pbrush","color":"#43a047","size":0.1,"points":[[x,y,z],…]}`
   (brushes: pbrush ink spray soften erase). Points are snapped to the nearest spot on the surface.
3. Shape: `stroke` with brush draw, clay, smooth, flatten, scrape, inflate, pinch or crease. `invert:true` pushes
   in. `size` is the brush radius (0.05 small to 0.4 big); `strength` 0.1 to 1. `mirror:false` to do one side only.
   `more_detail` gives a piece more points for fine work.
4. Check with `{"action":"screenshot","turn":0}` (and `turn` 90, 180 to look around it).
5. `{"action":"done"}` puts it back into the scene with its colours, textures and rig kept (`cancel` throws the
   changes away). For a new sculpt, `done` adds it to the scene as a new model.

## 8. Advanced: `animator_js`

Only when no command does what you need. The code is the body of an async function. `blocky` is the app's
scripting object (also `window.animator`) and `THREE` is three.js. Return a JSON-friendly value.

Useful parts: `blocky.objects` (things), `blocky.describe()`, `await blocky.run([...])`, `blocky.setFrame(n)`,
`blocky.play()`, `blocky.stop()`, `blocky.selectNode(id)`, `blocky.setView('free'|'shot')`, `blocky.serialize()`,
`await blocky.load(data)`, `blocky.checkClips(from, to, step)` (finds frames where bodies go into blocks or each other),
`blocky.where(name)` (screen position of a character).

Keep JavaScript small and safe. Never use it to read or send the person's account details or tokens.

## 9. When something goes wrong

| What you see | What to do |
|---|---|
| "No 3D Animator tab is linked" | The connector opens the app page by itself. Ask the person to press **🤖 AI helper → 🔗 Link Claude Code / Codex** in the tab, and **Allow** if the browser asks about apps or devices on this computer / local network. Then call `animator_status` again |
| It linked before but stopped | Ask them to keep the tab open and press the link button again, or click the 🤖 badge |
| "Sign in first" | Ask them to press ☁️ Sign in in the app and sign in, then try again |
| ⚠️ "I can't find X" | Call `animator_scene` and use the exact name |
| ⚠️ "unknown move" | Use one of the moves the message lists |
| A pose does nothing | Wrong joint name. Check `animator_scene` |
| A character is missing from the picture | Move the camera back or point `lookAt` at it |
| The person dislikes the result | `animator_undo_ai`, or tell them about ↩️ Undo AI changes and Ctrl+Z |
| The app is slow | Avoid adding several big worlds; one world per scene is enough |

## 10. Rules

- The person can see everything you do. Work tidily and don't leave test objects behind.
- Don't delete their characters, clear their scene, open another project or save over a project unless they asked.
- Never ask for passwords, keys or secret codes. Sign-in happens only in their browser.
- Keep explanations short and plain. Say what you made and how to change or undo it.
- If you cannot do something (for example, add music they don't have), say so honestly and suggest what they can do in the app.
