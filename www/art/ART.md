# Drawing for Tellurion

`manifest.json` lists every picture, what it shows, and the cues that call it up. Each one is a
hand-written SVG at `public/art/<set>/<key>.svg`. The look is a **screen-printed field guide**:
flat layers of ink, one light, big shapes, a little cut-paper crispness. Look at the two
reference pieces first: `public/art/geology/volcano.svg` and `public/art/species/finbacks.svg`.

## Rules the checker enforces (`node art/check.mjs <set>`)

- `viewBox="0 0 640 400"` for scenes, `viewBox="0 0 240 240"` for species, minds and microbes. No width or height.
- Only the inks below, as hex. Use `opacity` or a two-stop gradient between inks for anything between.
- 14 KB at most. No `<text>`, `<image>`, `<filter>`, `<script>`, `<style>`, `<foreignObject>`, animation or outside links.
- The background fills the whole canvas, corner to corner. No frame, no rounded corners.

## Inks

| | | | | |
|---|---|---|---|---|
| night `#0f1a2b` | deep `#16324a` | sea `#2a6178` | shoal `#5fa39b` | foam `#d9e8df` |
| sky `#8fb7c4` | ice `#b9d3dc` | snow `#f3f1e6` | dusk `#e2a58a` | petal `#c7788f` |
| plum `#4a2f4f` | ember `#c8412b` | flame `#ee8a3c` | glow `#f9d27a` | brass `#dcb35c` |
| soot `#1b1a1d` | ash `#5a5660` | smoke `#9a939a` | umber `#3a2a24` | clay `#8a5038` |
| sand `#d5a465` | bone `#efe0bf` | moss `#2c4a33` | leaf `#5d8a45` | sprout `#a9bf5e` |

Choose five to eight for one picture: one leads, one supports, one small accent is the brightest thing in it.

## Drawing

- **One subject**, filling 40 to 65% of the picture, readable at 72 px wide. Few confident shapes before many small ones.
- **One light**, from the upper left unless the scene has its own (fire, a star). Every solid form gets a base,
  a shadow side clipped to it, and a thin light edge. Things standing on ground cast a flat shadow.
- **Depth** in three to five layers; far layers are paler and nearer the sky's colour.
- Curves with purpose: `C`, `S` and `Q` paths for anything grown or flowing, straight edges for rock, ice and made things.
  Repeat with `<use>` or `<pattern>`, but vary size and tilt so nothing looks stamped.
- No outlines round shapes. Lines are for rain, wires, threads, ribs and cracks.
- Keep the centre 80% whole: cards crop the edges.

## Who lives here

- **Never draw people as humans.** The people of a world may be squid, birds, fungi or beetles. Show what they make
  and leave. Where figures cannot be avoided, use tiny far-off shapes nobody could name. No hands, faces or human clothes.
- Animals are invented. Nothing that is plainly a living Earth species, and nothing from any film or game.
- No letters, numbers, flags or symbols from the real world.
- No gore and no bodies. Loss is shown by what is left behind.

## Minds

The `minds` set shows a species as it learns to think. Each picture is **the same animal as `species/<key>.svg`**, a long way on:

- Open the species drawing first. Keep its body plan, its main colours and its markings, so anyone can tell the family at 40 px.
- It must **never turn into a person in costume**. It keeps its own number of limbs and its own way of standing, and holds
  things with whatever it has. Wraps, harnesses and suits are cut for that body.
- *Clever*: still wild. A larger head or brow, a livelier eye, one natural tool. No fire, cloth or metal.
- *Sapient*: made things. Ornament, a wrap or harness, a lamp or hearth, its own kind of town small in the distance.
- *Spacefaring*: a suit or vessel made for this body, against stars, a moon or the planet. The animal still shows inside it.
- The three should tell a story side by side: from daylight to firelight to starlight.

## Checking

`node art/check.mjs species` checks a set, and writes a contact sheet with each picture large and at list size.
Look at the sheet, fix what does not read, and look again.
