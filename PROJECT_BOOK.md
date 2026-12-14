# Project Book: Blocky Animator + "Minecraft vs Roblox"

This book holds everything we agreed: what was decided, what's allowed, the story, and the plan.
Read this first before doing any work on the animation. Update it whenever something new is decided.

Last updated: 9 December 2026

---

## 1. How we work

- **Phone first.** The owner works from a phone. Everything shared must open on a phone:
  links to GitHub pages, videos in a format phones can play (1080p H.264, level 4.0 or lower,
  alongside the 2K upload copy), and short preview clips/pictures instead of big files.
- **Don't keep asking the same questions.** Decisions written in this book are final unless the owner changes them.
- **Review in parts.** The long video is made in parts of about 3 minutes. The owner watches each part and gives a thumbs up (or changes) before the next part starts.
- **Be honest** about limits, and say plainly what was done and what wasn't.

---

## 2. Lessons from the first video ("A Perfectly Normal Day in the Village")

The owner was not happy with it. What was wrong, so we never repeat it:

- No voices. Captions are not jokes. **Characters must speak (voiceovers).**
- Stiff movement and long stretches of standing still.
- Shots held too long, slow pacing.
- Jokes were explained with captions instead of shown.
- The 2K file would not play on the owner's phone (H.264 level 5.0). **Always also make a 1080p phone copy.**

---

## 3. Quality rules (from the owner, must follow)

- **Detail in everything:** movement, how characters look, face expressions, body expressions.
- **Breathing:** standing characters gently breathe and shift weight. Never frozen.
- **Walking:** proper walk cycles, feet planted, no sliding.
- **Faces:** blinks, reactions, heads turn to whoever is talking.
- **Roblox-style funny faces** are used on both teams (Minecraft characters too) for comedy.
- **The village must look like a real Minecraft village.**
- **NO glitches. Nothing may pass through anything it shouldn't** (no clipping). Check every frame with an automatic overlap check, then fix what it finds.
- Take as long as needed (8–10 hours is fine) to make it look like a real person animated it.

---

## 4. Characters and assets: what's allowed

The owner has decided:

- Use the **real Steve and Alex skins**, real Minecraft textures, Roblox faces and the **real Minecraft and Roblox logos** in this video.
  The owner runs a channel that uses Minecraft and Roblox content and is fine with this. Don't ask about it again.
- **No Creeper as a pet. No Creeper in the main cast at all.** Steve's pet is a dog named **Biscuit**.
- Other things (props, original characters like the Admin) can be made up.

How it's done:

- Downloaded Minecraft/Roblox files are used in the **movie project only**. They are **not** added to the app's code in this repo, so the app stays safe to share.
- Where to get them in this cloud session:
  - **Works:** the npm package registry (`minecraft-assets` package: Steve, Alex, blocks, villager, iron golem, wolf textures, version 1.21.11), and **GitHub release downloads** (Piper voices).
  - **Network update (9 Dec 2026):** the owner later asked for the network card again and approved it (cloud environment "Software-for-Animating").
    It allows minecraft.wiki (the real Minecraft logo came from there), Wikimedia and Hugging Face.
    The Roblox fandom wiki still refuses automated downloads, so Roblox faces and the Roblox logo are drawn to match the real ones.

---

## 5. Voices

- Program: **Piper** (free text-to-speech, `pip install piper-tts`).
- Voices downloaded from the Piper GitHub release v0.0.2:
  en-us-ryan-high, en-us-lessac-medium, en-us-amy-low, en-us-libritts-high (900+ different speakers),
  en-gb-alan-low, en-us-danny-low, en-us-kathleen-low, en-gb-southern_english_female-low.
- Each character gets their own voice. Mouths follow the voice audio (the app's talk feature already does this).
- Honest note: these voices are good but not as good as real actors. If the owner records lines, use those instead.

---

## 6. The movie: MINECRAFT vs ROBLOX, Part 1

- Length: about 16–17 minutes (a YouTube long-form video). 16:9, 2K export, plus a 1080p phone copy.
- **Minecraft wins at the end.**
- **There will be a Part 2.** Part 1 ends on a cliffhanger.

### Opening (owner's request)

1. **Flash-forward cold open:** quick clips cut from later in the movie. The glitch crack opening in the sky,
   villagers panicking, Steve and Alex looking up, the Admin facing Steve, a flash of the battle.
2. **Title card on a black screen:** "MINECRAFT" in the real Minecraft logo style (brown/stone chunky letters),
   then "VS", then "ROBLOX" in the real Roblox logo style (the tilted square O).
3. Then the main video starts.

### Cast

**Minecraft side**
- **Steve:** calm builder, brave, a bit too polite.
- **Alex:** quick, sarcastic, best archer.
- **Biscuit:** Steve's dog. Loyal, funny, steals things.
- **Iron Golem:** village guard, almost never speaks.
- **Villagers:** only say "hmm" in different moods.

**Roblox side**
- **The Admin:** leader (an original character). Rich, loud, cheats with chat commands (`/fly`, `/speed`, `/giant`).
- **Bacon Hair:** cocky, thinks he's a pro.
- **Guest:** quiet, hooded, says very few words.
- **Noob:** sweet, always left behind. The heart of the story.
- **Builderman:** only cares about building.

### Story

**COLD OPEN + TITLE (0:00–1:00).** See "Opening" above.

**ACT 1: TWO WORLDS (1:00–4:30)**

1. **Minecraft village, morning.** A big village with a blacksmith, library, farm, and houses you can walk into.
   The camera follows Steve in and out of his house to show the insides.
   - Steve: "Morning, Biscuit. Who's a good boy?" Biscuit runs off with Steve's bread.
   - Alex on the blacksmith roof, three bullseyes. "You're late. The iron farm doesn't run itself."
   - Steve: "It literally does. That's why it's called a farm."
   - A villager tries to sell Steve a stick for 64 emeralds. An offended "hmm".
2. **Roblox town.** Bacon Hair keeps failing the obby: OOF, respawn. "Lag. That was lag."
   - The Admin flies in: "This town is boring. I want a NEW server. Bigger. Blockier. Mine."
   - Builderman: "I could build you a bigger one." Admin: "I don't want to BUILD one. I want to TAKE one."
   - Noob runs in late, "Guys! Wait for me!" Nobody waits.
3. **The glitch.** The Admin types `/portal`. Errors. A glitch crack tears open (the one from the cold open).
   - Guest: "Bad idea." They jump through. Noob trips and falls in last.

**ACT 2: CULTURE CLASH (4:30–9:30)**

4. **First contact** in the village square. A villager drops a carrot.
   - Bacon Hair: "Why is everything so... square?" Alex: "Says the guy shaped like a LEGO."
   - Biscuit growls; Bacon Hair jumps into Builderman's arms.
   - Steve offers a handshake: "Hi! Welcome. I'm Steve." Admin ignores it: "Nice server. How much?"
   - "It's not for sale." "Everything's for sale. I'll give you 10 Robux." Alex: "What's a Robux?" Admin: "WHAT'S A ROBUX?!"
5. **The house tour.** Noob wanders into Steve's house (bed, chest, furnace, crafting table), finds a cookie in the chest, eats it.
   Steve walks in. Noob: "...I can explain." Steve smiles: "You can have another one." Nobody has ever shared with Noob. (This pays off later.)
6. **The challenge.** A sign on the well: "PROPERTY OF THE ADMIN". The Admin challenges them to a race: winner keeps the village.
   Across rooftops, the farm, to the top of the big tree. Bacon Hair keeps slipping (OOF). Steve and Alex pillar up with blocks.
   The Admin types `/fly` and flies to the finish. Alex: "That's CHEATING!" Admin: "It's called being rich." Villagers boo with sad "hmms".
7. **Things get serious.** At night the Roblox team kicks the villagers out of the library, puts up neon signs,
   Guest takes the village bell, Builderman builds a giant plastic tower in the middle of the village.
   The Iron Golem blocks the Admin; Admin: `/speed 100`, zooms around it and pushes it into the farm water.
   Steve finds the Golem's flower crushed. Quietly: "Okay. Now it's personal." Alex, loading her bow: "Finally."

**ACT 3: WAR (9:30–14:30)**

8. **Getting ready, a music montage.**
   - Steve mines down to diamonds. Alex crafts arrows.
   - Villagers bring emeralds; one brings a single potato with a proud "hmm".
   - **Setup for the ending:** Steve quietly hides TNT under a pressure plate in the square. Alex: "That's either genius or the worst idea you've ever had."
   - Roblox side: Builderman finishes the tower with cannons, Bacon Hair buys a laser sword, the Admin practises typing commands.
   - Noob sits alone on the tower edge holding the cookie wrapper, looking at Steve's house.
9. **First clash.** Red sky. Admin: "Last chance. Leave, or get BANNED." Steve: "We're not going anywhere." Charge.
   - Alex's arrows knock Bacon Hair's laser sword away. "Hey, I paid for that!"
   - Builderman builds walls while Steve breaks them, turning into a building contest mid-fight.
   - Biscuit chases Guest around a tree, then Guest chases Biscuit, then the other way again.
10. **The Admin cheats again.** `/giant`: the Admin grows 3x, throws the Iron Golem into the big tree.
    Alex is out of arrows, Steve's sword breaks. Admin: "GAME OVER, square boy!"
    Noob, on the tower: "...He gave me a cookie." Noob runs over and pulls the plug out of the Admin's command console.
    The Admin shrinks mid-step and faceplants. "NOOB! What are you DOING?!" Noob: "Being nice. You should try it."

**ACT 4: MINECRAFT WINS (14:30–16:30)**

11. **Final duel.** No commands left. The Admin pulls out a red "Ban Hammer". Steve crafts a diamond sword on the spot.
    They clash and circle. Three wild swings, Steve dodges. The fourth swing gets the hammer stuck in the ground.
    Biscuit bites the Admin's leg; the Admin hops backwards... onto Steve's pressure plate.
    Steve: "Biscuit, come!" TNT goes BOOM and launches the Admin straight up into the glitch crack, with an echoing "OOOOOF".
    Alex: "...Genius. Fine. It was genius."
12. **Ending.** Bacon Hair: "...So, uh. Good game?" Alex, new arrow loaded: "Leave the bell."
    Guest puts the bell back gently: "Good game." Steve opens a small portal home for them. Noob stays: "Can I... stay a bit?"
    Steve hands him another cookie: "You're one of us now."
    Sunset wide shot: the village fixed, the Golem with a new flower, happy "hmms".
    Biscuit proudly carries the Ban Hammer in his mouth. Alex: "Biscuit. Drop it." He doesn't.

**AFTER THE CREDITS: Part 2 cliffhanger.** In the Roblox town, the Admin falls into the obby lava. OOF. He respawns, furious, and types `/portal`.
This time the crack opens much bigger, and something huge steps through toward the Roblox town.
"PART 2 COMING SOON". (Part 2's story is planned later with the owner.)

---

## 7. Work plan

1. **Assets:** skins, textures, voices. *(Started: Steve/Alex/blocks/mob textures and 8 voice models downloaded.)*
2. **App upgrades:**
   - A bigger realistic village, with houses you can walk in and out of. Inside: bed, chest, crafting table, furnace, bookshelf, torches, doors.
   - Many more block types.
   - Props: swords, bow and arrows, pickaxe, Ban Hammer, TNT, pressure plate, bell, signs.
   - Animals and mobs: dog, Iron Golem, villagers.
   - Roblox town and tower.
   - Funny Roblox-style faces for everyone.
   - Breathing idle, better walking, and an automatic clipping check.
3. **Voices:** record every line with Piper, one voice per character.
4. **Animate Part 1 in ~3-minute parts.** Send a phone-friendly preview of each part, wait for a thumbs up, then continue.
5. **Final export:** 2K for YouTube plus a 1080p phone copy. Add the description line "Not an official Minecraft or Roblox video".

## 8. Progress log

- 9 Dec 2026: Script approved (with changes: no Creeper, dog Biscuit, flash-forward + logo title card, Part 2 setup).
  Assets started. This book created.
- 9 Dec 2026 (later): app upgrades done and pushed:
  - Animals: dog (Biscuit), iron golem, villager. They walk on the right legs; Add buttons and body map work for them.
  - Texture packs: the movie uses the real Minecraft block, item and mob textures (kept in the movie project, not in the app code).
  - **Big village** world: houses you can walk into (bed, chest with opening lid, furnace, crafting table, bookshelves, carpet, torches),
    doors that open, blacksmith with lava and a flat roof (Alex's spot), library, farm with a water channel, well, bell (can be carried),
    lamp posts, a huge oak for the race finish, flowers, a forest all around, fog on the horizon.
  - Things to wear: bacon hair, Guest hood/cap, hard hat, crown, shades, cape, gold chain, tool belt.
  - Things to hold: real Minecraft swords, bow, pickaxe, bread, cookie, carrot, potato, emerald…, plus the Ban Hammer, laser sword, plug, cookie wrapper.
    A dog holds things in its mouth.
  - Roblox cast looks: Admin (crown, shades, cape, gold chain, purple suit), Bacon Hair (green shirt, jeans), Guest (black hood),
    Noob (classic colors), Builderman (hard hat, orange vest, tool belt).
  - Next: breathing + clipping checker, voices, title card, then animate part by part.

- 9 Dec 2026 (evening): voices, sound effects, music and the title card are made. Animation started.
  - **Section 1A — village morning (68 s):** sunrise over the village; Steve wakes up (Biscuit barks), stretches, gets bread from the chest,
    walks out the door; Biscuit jumps and steals the bread ("Hey! That's my breakfast!" / "Medium boy."); walk to the blacksmith;
    Alex shoots three arrows into the targets from the roof, then jumps down; the stick seller ("A stick? For sixty four emeralds?");
    crane shot up over the village. Clipping check: 0 problems.
  - **Section 1B — Roblox town (52 s):** Bacon fails the obby twice ("Oof!", breaks into pieces, respawns, "Lag."); the Admin flies in;
    "I want to take one!"; "/portal" in chat, ERROR, a crack in the air, a glitch portal; everyone jumps in, Noob last ("Waaaah!");
    the portal snaps shut. Clipping check: 0 problems.
  - Steve's front door opens outward: a 1-block door is exactly as wide as Steve, so an inward door always clipped his arms.
  - Preview (title card + 1A + 1B, about 2 minutes) sent for a thumbs up. Next: Act 2 (the Roblox crew lands in the Minecraft village).

- 9 Dec 2026 (night): the owner asked for the whole movie to be made in one go, sending each part as it finishes (no waiting for approval).
  All sections are now written, checked for clipping (0 problems each) and rendered or rendering in 2K:
  - **2A First contact (36 s), 2B The cookie (44 s), 2C The race (54 s), 2D Night (40 s).**
  - **3A Getting ready (41 s):** montage (diamonds, TNT trap, cannons, laser sword shop, the Admin's console, Noob alone on the well).
  - **3B The clash (34 s):** red sky, "Charge!", the arrow knocks the laser sword away, "Wall!"/"Nope." twice, tower cannons, Biscuit chases Guest.
  - **3C /giant (39 s):** the Admin grows, throws the golem into the big tree, arrows bounce off, Steve's sword breaks, Noob pulls the plug.
  - **4A The duel (34 s):** Ban Hammer vs a freshly crafted diamond sword, Biscuit bites, the pressure plate and the TNT launch.
  - **4B Ending (52 s):** GG, the bell goes back, Builderman's portal home, Noob stays and gets a cookie, the golem's flower, Biscuit's new toy.
  - Cold open (from 3C), credits (with the "Not an official Minecraft or Roblox video" line), after-credits (the Admin's portal lands him
    in Steve's living room), "PART 2 COMING SOON".
  - Lessons: a camera placed by "close shot in front of X" often ends up inside a house or behind another character; in a crowded village,
    set cameras by hand and check every shot with a snapshot. Hide/appear need a hold key first or a character slides across the map.
  - Honest length: the finished Part 1 is about 9 minutes, not the 16–17 first planned. Each section was kept tight rather than padded.

- 14 Dec 2026: animals.
  - Eight new built-in animals: cat, horse, bird, chicken, fish, snake, spider and bee. Each has a body type, and each body type has its own
    ready-made moves (four legs: stand, walk, gallop, jump, sit, lie down, wag, sniff; birds: hop, peck, flap, fly, glide; fish: swim, fast swim,
    float, leap; snake: slither, sway, strike; spider: crawl, run, wait, pounce; bee: crawl, fly, rest, buzz). The dog now uses the four-leg moves.
  - Uploads: when a model is not a person, the scanner looks for an animal. It reads bone and piece names (front/back, left/right, leg, wing,
    fin, tail…), or, for box models, where the pieces are (legs reach the ground, the head is the thicker end, flat side pieces are wings or fins).
    One long smooth piece is cut into slices and becomes a snake. Tested with a rigged fox model and with box models of all the built-in animals.
  - The joint tool lets you change the body type, turn the front, rename, move, add or remove joints and pick which pieces move with each one.
    It is saved with the project.
  - Limits: a model that is one solid piece with no skeleton can only be rigged as a snake (if it is long). Anything else needs separate pieces
    or bones before joints can be added.
