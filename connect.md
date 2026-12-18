# Link Claude Code or Codex to 3D Animator

With the 3D Animator connector, an AI on your computer can work inside 3D Animator for you:
add characters, pose them, animate them, add sounds and words, import model files from your computer,
open your online projects, change them and save them. It all happens in the 3D Animator tab in your
browser, so you can watch every change as it is made.

The connector is one small file. It runs only on your computer, it needs no password or key, and it
reaches your online projects only through the account you are signed in to in the browser.

## What you need

1. **Node.js** (version 18 or newer). Check by typing `node -v` in a terminal. If it says "not found",
   install the LTS version from https://nodejs.org
2. **Claude Code** or **Codex** on the same computer.
3. **Chrome or Edge** (Firefox works too). Safari may block the link.

## The quick way: let Claude Code set it up

Start Claude Code and say:

> Set up the 3D Animator connector for me by following https://3d-animator.iwehafrancx.workers.dev/connect.md

## Doing it yourself

**1. Download the connector** into a folder called `.3d-animator` in your home folder.

macOS or Linux (Terminal):

```bash
mkdir -p ~/.3d-animator && curl -fsSL https://3d-animator.iwehafrancx.workers.dev/connector/3d-animator-mcp.mjs -o ~/.3d-animator/3d-animator-mcp.mjs
```

Windows (PowerShell):

```powershell
New-Item -ItemType Directory -Force "$HOME\.3d-animator" | Out-Null; Invoke-WebRequest https://3d-animator.iwehafrancx.workers.dev/connector/3d-animator-mcp.mjs -OutFile "$HOME\.3d-animator\3d-animator-mcp.mjs"
```

**2. Tell your AI about it.**

Claude Code, macOS or Linux:

```bash
claude mcp add --scope user 3d-animator -- node ~/.3d-animator/3d-animator-mcp.mjs
```

Claude Code, Windows (use your real user folder):

```powershell
claude mcp add --scope user 3d-animator -- node "$HOME\.3d-animator\3d-animator-mcp.mjs"
```

Codex (any system; on Windows use the Windows path from above):

```bash
codex mcp add 3d-animator -- node ~/.3d-animator/3d-animator-mcp.mjs
```

**3. Restart Claude Code (or Codex)** so it loads the connector. In Claude Code, `/mcp` lists it as `3d-animator`.

## Using it

1. Open https://3d-animator.iwehafrancx.workers.dev in Chrome or Edge, and sign in (☁️ Sign in) if you want
   the AI to reach your online projects.
2. Press **🤖 AI helper → 🔗 Link Claude Code / Codex**. (If the AI asks first, it opens the page for you.)
3. The first time, the browser asks if the page may **"access other apps and services on this device"** or **"look for
   devices on your local network"**. Press **Allow**. This is the page talking to the connector on your own computer.
4. A green **🤖 Claude Code linked** badge appears at the top. Now ask in your terminal, for example:
   - "Make Steve run to Noob, then both dance, 8 seconds, with a camera that follows Steve."
   - "Open my project called Village fight and make the ending funnier, then save it."
   - "Import ~/Downloads/robot.glb, rig it and make it wave."

The AI sees the scene as data and can take pictures of the camera view to check its work.
If you don't like what it did, press **↩️ Undo AI changes** in the 🤖 AI helper window (or Ctrl+Z).
To stop the link, click the green badge.

## For AI assistants setting this up

- Download `https://3d-animator.iwehafrancx.workers.dev/connector/3d-animator-mcp.mjs` to `~/.3d-animator/3d-animator-mcp.mjs`
  (Windows: `%USERPROFILE%\.3d-animator\3d-animator-mcp.mjs`). Check `node -v` is 18 or newer first.
- Register it as a stdio MCP server named `3d-animator` with the command `node <that file>`
  (Claude Code: `claude mcp add --scope user 3d-animator -- node <file>`; Codex: `codex mcp add 3d-animator -- node <file>`).
- Tell the person to restart the app and to press Allow when the browser asks about local network access.
- Tools: animator_status, animator_help, animator_scene, animator_run, animator_screenshot, animator_timeline,
  animator_projects, animator_open_project, animator_save_project, animator_import, animator_undo_ai, animator_js.
- The connector listens only on 127.0.0.1 (port 47833, or the next two if taken) and only accepts the 3D Animator page.
