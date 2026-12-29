# Music and sound for Tellurion

`manifest.json` lists every theme, landmark sting, action, animal, weather and interface sound, with
the notes or the recipe to make it, and the **cues** that set it off. Cues are the keys that events,
tools, animals, biomes and climate states carry, shared with the pictures in `art/manifest.json`.
`node audio/check.mjs` makes sure nothing in the game is left without a picture or a sound.

Everything is made in the browser with the Web Audio API, from notes and recipes; there are no
recordings. A composer could replace any entry with a file of the same key. All of it is original: no quoting or
imitating of film or game scores.

## One tune

Everything grows from five notes, **D A B F♯ E**: up to the horizon, a step past it, and home by way
of a question. Earth plays it plainly. Mars bends it, Venus will not play it until it cools, Rime
freezes it, Petalworld dances it against its own mirror. It is whole for the first time when life
begins, sung when sapience arrives, turned backwards when civilization ends, and finished only once,
when the arks lift.

## Layers, from the bottom

| Slider | What plays | Made to measure |
|---|---|---|
| Weather and animals | the landscape and weather in the middle of the view, and the animals near it when close | animal calls −24 LUFS |
| Music | the planet's theme, and that of the phase or the leading age | about −20 LUFS |
| Landmarks and tools | landmarks one at a time, and what the player does | great landmarks −16, small −19, tools −18, brushes −23 |
| Buttons | small brass and paper | quietest |

Sliders start at 0.7, 0.7, 0.8 and 0.5. The trims that bring each effect to its level are in `levels.js`; a limiter catches pile-ups.

- **Choosing the music.** `world.<preset>` plays on its own, except on First Light, where `phase.<n>` themes stand in
  until a people light a fire. Once there is a people, the piece for their age and the planet's theme take turns: twice through,
  20 seconds of quiet, then the other. A new age lets its fanfare finish and the present piece play for 40 seconds, then waits for a
  bar line and crosses over four beats. A new world is a hard cut, so its theme starts at
  once, crossing over the same four beats.
- **Sea peoples** (`sea.*` cues) use the same tunes through the `deep-sea-people` voicing.
- **Landmarks** quieten the music and rise in the key now playing. If two land together the higher level wins and the
  other is dropped, never queued: at geological speed a queue would lag the world.
- **Speed.** Music never follows the speed of time. Action and event sounds are limited to one of a kind every
  1.5 seconds and four at once.

## Air decides what you hear

Sound needs something to travel through. One filter over landscape, weather and animals follows surface pressure:
below 0.05 bar nearly everything is gone but thumps through the ground; near one bar it is open; under ninety bars
it is close, heavy and dark. As a world gains air, it gains a voice. Close to the sea the view goes under and the
top end is lost.

Animal voices scale with the simulation: pitch falls with body mass to the power −0.4, cold-blooded calls quicken
with warmth, and how often you hear a kind follows its share of the living.

## Where it stands

Every entry is built: 19 themes (`themes.js`, `ages.js`), the landmarks, tools and buttons (`effects.js`), the animals (`calls.js`), and
weather and landscapes (`nature.js`). `voices.js` holds the instruments, performed live so that parts can follow the planet
(`level`, `skew`, `order`), and `sound.js` decides what is heard when.

`node audio/render.mjs earth out.wav 60 '{"flora":0.5}'` performs a theme into a file for a given planet. Aim for
−20 LUFS, peaks under −3 dB, and the tune no quieter than the rest (`"only"` and `"without"` take part names).
`stings`, `actions`, `touches`, `calls` and `places` in place of a theme write the whole group into a folder.

## Care

- Off until the player first clicks, as browsers require. Four sliders: music, place and animals, events, interface.
- Nothing carries meaning by sound alone; every sound has a line in the log or a picture beside it.
- Peaks at −1 dB, no sudden jump over 12 dB. The nuclear and impact stings open with quiet, not with a bang.
- Still to do: with "reduce motion" set, drop sub-bass swells and stereo circling.
