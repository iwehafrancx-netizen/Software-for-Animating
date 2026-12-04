# 🧱 Blocky Animator

A very simple 3D animator for Minecraft-style and Roblox-style videos (YouTube, Shorts, TikTok). It runs in your web browser, with nothing to install.

Not made by or connected to Mojang, Microsoft or Roblox.

## What it can do

- **Characters with a full rig:** head, body, arms, **elbows**, legs, **knees**. There's a Minecraft guy (normal and slim skins) and a Roblox guy.
- **Ready-made moves** for any character: Stand, Walk, Run, Jump, Dance, Wave, Cheer, Hit/Mine, Zombie, Sneak, Sit down, Fall over.
- **Upload scanner:** upload a `.glb`, `.fbx` or `.obj` model and the app works out what it is:
  - a model with a **skeleton** (Mixamo, Roblox R15, Unreal, Blender…): it reads the bones
  - a model with **named parts** (Roblox R6/R15 parts, Blockbench groups): it adds joints in the right places
  - a model made of **loose boxes in one piece**: it splits it into head, body, arms and legs and rigs it
  - anything else counts as an **object** you can move, turn and resize
- **Minecraft skins:** upload a `.png` skin to make a new Minecraft guy. Slim (Alex-type) arms are detected.
- **Faces that change over time:** Happy, Sad, Angry, Shocked, Scared, Talking, Eyes shut and Wink, plus eye direction, eye color and **a picture on the face**. "Normal face" puts it back.
- **Skin editor:** see the whole skin, paint, fill, put a picture on the face or shirt, go back to the original skin, or download it.
- **Camera preview** window that shows what the video camera films while you animate.
- **Make video:** 720p, 1080p, or vertical Shorts/TikTok size (.mp4 in Chrome/Edge, .webm in Firefox).

## How to animate

1. **➕ Add** a character (or upload one).
2. **📍 Put camera here** when you like the view.
3. **Click the timeline** to pick a moment (30 frames = 1 second).
4. Click a body part (or use the little body map on the right) and **drag the colored rings**. Or press a **ready-made move**.
5. **▶️ Play**, then **🎬 Make video**.

## Put it online for free (GitHub Pages)

1. On GitHub, open this repo → **Settings** → **Pages**.
2. Pick **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. After about a minute it's at `https://<your-username>.github.io/blocky-animator/`.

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
| `js/app.js` | The main program: scene, picking, timeline, saving, video |
| `js/characters.js` | The Minecraft guy and Roblox guy rigs, skins, face pictures |
| `js/presets.js` | The ready-made moves |
| `js/scanner.js` | Reads uploaded models and rigs them |
| `js/faces.js` | Face expressions |
| `js/skineditor.js` | The skin editor |
| `js/textures.js` | Block and grass textures |
| `lib/` | [three.js](https://threejs.org) r170 (MIT license), the free 3D library |
