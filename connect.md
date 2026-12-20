# Link Claude Code or Codex to 3D Animator

With the 3D Animator connector, an AI on your computer can work inside 3D Animator for you:
add characters, pose them, animate them, add sounds and words, import model files from your computer,
open your online projects, change them and save them. It all happens in the 3D Animator tab in your
browser, so you can watch every change as it is made.

The connector is one small file. It runs only on your computer, it needs no password or key, and it
reaches your online projects only through the account you are signed in to in the browser.

It comes with a **handbook** for the AI (an "Agent Skill", the file `SKILL.md`). The handbook teaches the AI
how 3D Animator works: the right order to do things, every command, joint names and angles, how to make
animation look good, how to save and import, and what to do when something goes wrong. Setting up downloads
it together with the connector, and the connector also hands it to the AI by itself, so any AI that links up
reads it first. You can read it too: https://3d-animator.iwehafrancx.workers.dev/skill/3d-animator/SKILL.md

## What you need

1. **Node.js** (version 18 or newer). With the quick way below, Claude Code installs it for you if it is missing.
   Doing it yourself: type `node -v` in a terminal; if it says "not found", install the LTS version from https://nodejs.org
2. **Claude Code** or **Codex** on the same computer.
3. **Chrome or Edge** (Firefox works too). Safari may block the link.

## The quick way: let Claude Code set it up

Start Claude Code and say:

> Set up the 3D Animator connector for me by following https://3d-animator.iwehafrancx.workers.dev/connect.md

It does everything: if your computer does not have Node.js yet (the small program the connector runs on), it installs
it for you first (it may ask you to say yes, or to type your computer password once). Then it downloads the connector
and the handbook, adds them to Claude Code, and tells you what to do next. The same sentence works in Codex.

## Doing it yourself

**1. Download the connector and the handbook** into a folder called `.3d-animator` in your home folder.

macOS or Linux (Terminal):

```bash
mkdir -p ~/.3d-animator && curl -fsSL https://3d-animator.iwehafrancx.workers.dev/connector/3d-animator-mcp.mjs -o ~/.3d-animator/3d-animator-mcp.mjs && curl -fsSL https://3d-animator.iwehafrancx.workers.dev/skill/3d-animator/SKILL.md -o ~/.3d-animator/SKILL.md
```

Windows (PowerShell):

```powershell
New-Item -ItemType Directory -Force "$HOME\.3d-animator" | Out-Null; Invoke-WebRequest https://3d-animator.iwehafrancx.workers.dev/connector/3d-animator-mcp.mjs -OutFile "$HOME\.3d-animator\3d-animator-mcp.mjs"; Invoke-WebRequest https://3d-animator.iwehafrancx.workers.dev/skill/3d-animator/SKILL.md -OutFile "$HOME\.3d-animator\SKILL.md"
```

**1b. Put the handbook where the AI looks for skills.**

Claude Code, macOS or Linux:

```bash
mkdir -p ~/.claude/skills/3d-animator && cp ~/.3d-animator/SKILL.md ~/.claude/skills/3d-animator/SKILL.md
```

Claude Code, Windows (PowerShell):

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills\3d-animator" | Out-Null; Copy-Item "$HOME\.3d-animator\SKILL.md" "$HOME\.claude\skills\3d-animator\SKILL.md"
```

Codex, macOS or Linux (on Windows, the same idea with `$HOME\.codex\skills\3d-animator`):

```bash
mkdir -p ~/.codex/skills/3d-animator && cp ~/.3d-animator/SKILL.md ~/.codex/skills/3d-animator/SKILL.md
```

If you skip this step, nothing breaks: the connector still gives the handbook to the AI through its
`animator_guide` tool.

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

**3. Restart Claude Code (or Codex)** so it loads the connector and the handbook. In Claude Code, `/mcp` lists the
connector as `3d-animator`. To check the handbook, ask it: "Do you have the 3d-animator skill?"

To update both later, run step 1 (and 1b) again and restart.

## Using it

1. Open https://3d-animator.iwehafrancx.workers.dev in Chrome or Edge, and sign in (☁️ Sign in) if you want
   the AI to reach your online projects.
2. Press **🤖 AI helper → 🔗 Link Claude Code / Codex**. You do this **only once**: the page remembers it, so next
   time your normal link links by itself. (If the AI asks first, it opens the page for you.)
3. The first time, the browser asks if the page may **"access other apps and services on this device"** or **"look for
   devices on your local network"**. Press **Allow**. This is the page talking to the connector on your own computer.
4. A green **🤖 Claude Code linked** badge appears at the top. Now ask in your terminal, for example:
   - "Make Steve run to Noob, then both dance, 8 seconds, with a camera that follows Steve."
   - "Open my project called Village fight and make the ending funnier, then save it."
   - "Import ~/Downloads/robot.glb, rig it and make it wave."
   - "Make a new Roblox animation where two people race, 10 seconds, for TikTok, and give me the video."
     The video is saved in your Videos folder, in "3D Animator".

The AI sees the scene as data and can take pictures of the camera view to check its work.
If you don't like what it did, press **↩️ Undo AI changes** in the 🤖 AI helper window (or Ctrl+Z).
To stop the link, click the green badge.

## For AI assistants setting this up

- Check `node -v` is 18 or newer first. **If Node.js is missing or older, install it yourself for the person; do not
  send them to do it.** Pick what works on their computer:
  - Windows: `winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements`,
    then open a new terminal (or use the full path `"C:\Program Files\nodejs\node.exe"`) so `node` is found.
  - macOS: `brew install node` if Homebrew is there; otherwise download the LTS `.pkg` from https://nodejs.org/en/download
    and run `sudo installer -pkg <file> -target /` (the person types their password once).
  - Linux: the system package manager (for example `sudo apt-get install -y nodejs npm`), or nvm if that gives a version
    older than 18.
  Tell the person in one plain sentence what you are installing and why ("the connector runs on Node.js").
  Check `node -v` again, then go on.
- Download `https://3d-animator.iwehafrancx.workers.dev/connector/3d-animator-mcp.mjs` to `~/.3d-animator/3d-animator-mcp.mjs`
  (Windows: `%USERPROFILE%\.3d-animator\3d-animator-mcp.mjs`).
- Download the handbook `https://3d-animator.iwehafrancx.workers.dev/skill/3d-animator/SKILL.md` to `~/.3d-animator/SKILL.md`, and copy it to
  `~/.claude/skills/3d-animator/SKILL.md` if you are Claude Code, or `~/.codex/skills/3d-animator/SKILL.md` if you are Codex.
- **Read the handbook yourself now** so you can explain to the person what they can ask for.
- Register it as a stdio MCP server named `3d-animator` with the command `node <that file>`
  (Claude Code: `claude mcp add --scope user 3d-animator -- node <file>`; Codex: `codex mcp add 3d-animator -- node <file>`).
- Tell the person, in plain words, to restart Claude Code or Codex, open their normal 3D Animator page, press
  🤖 AI helper → 🔗 Link Claude Code / Codex once (the page remembers it), and press Allow when the browser asks about
  local network access.
- Tools: animator_guide (the handbook; read it first), animator_status, animator_help, animator_scene, animator_run, animator_screenshot, animator_timeline,
  animator_projects, animator_open_project, animator_save_project, animator_new_project, animator_export_video, animator_import, animator_undo_ai, animator_js.
- The connector listens only on 127.0.0.1 (port 47833, or the next two if taken) and only accepts the 3D Animator page.
