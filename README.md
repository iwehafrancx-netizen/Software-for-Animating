# 🧱 Blocky Animator

A very simple 3D animator for Minecraft-style and Roblox-style videos. It runs in your web browser. Nothing to install.

Not made by or connected to Mojang, Microsoft or Roblox.

## How to animate

1. **➕ Add stuff** – a Minecraft guy, a Roblox guy, blocks, or your own 3D model (.glb).
2. **🎥 Place the camera** – look around, then click **Put camera here**. Click **Camera view** to see what the video will show.
3. **🕐 Pick a frame** – click on the timeline at the bottom. At 30 FPS, 30 frames = 1 second.
4. **🤸 Move parts** – click an arm, leg, head or the body and drag the colored rings. The pose is saved on that frame (a 🟡 dot appears).
5. Go further on the timeline and pose again. The app fills in the frames in between.
6. **▶️ Play** to watch, **🎬 Make video** to download an .mp4 (or .webm) file.

Tips:
- Click a guy's chest to pick the whole guy (to walk him around). Click it again to bend just the body.
- Minecraft guy: pick him and click **Upload skin** to use any normal 64×64 skin .png.
- Your work is kept in the browser by itself. Use **💾 Save** to download a project file, **📂 Open** to load it.

## Put it online for free (GitHub Pages)

1. On GitHub, open this repo → **Settings** → **Pages**.
2. Under "Build and deployment", pick **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. Wait a minute. Your site will be at `https://<your-username>.github.io/blocky-animator/`.

## Run it on your own computer

It has to be opened through a small local web server (double-clicking `index.html` will not work, because browsers block it):

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000

## What's inside

| File | What it does |
|---|---|
| `index.html` | The page: buttons, panels, timeline |
| `style.css` | Colors and layout |
| `app.js` | Everything else: the 3D scene, characters, posing, timeline, video making |
| `lib/` | [three.js](https://threejs.org) (MIT license), the free 3D library that draws everything |
