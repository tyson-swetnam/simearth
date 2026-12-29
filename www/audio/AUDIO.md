# Music and sound for Tellurion

`manifest.json` lists every theme, landmark sting, action, animal, weather and interface sound, with
the notes or the recipe to make it, and the **cues** that set it off. Cues are the keys that events,
tools, animals, biomes and climate states carry, shared with the pictures in `art/manifest.json`.
`node audio/check.mjs` makes sure nothing in the game is left without a picture or a sound.

Nothing here is recorded yet. Every entry can be made in the browser with the Web Audio API, or
handed to a composer and replaced by a file of the same key. All of it is original: no quoting or
imitating of film or game scores.

## One tune

Everything grows from five notes, **D A B F♯ E**: up to the horizon, a step past it, and home by way
of a question. Earth plays it plainly. Mars bends it, Venus will not play it until it cools, Rime
freezes it, Petalworld dances it against its own mirror. It is whole for the first time when life
begins, sung when sapience arrives, turned backwards when civilization ends, and finished only once,
when the arks lift.

## Layers, from the bottom

| Bus | What plays | Level | Gives way to |
|---|---|---|---|
| Place | the bed for the biome under the camera, plus weather | −24 dB zoomed out, −12 dB close in | everything |
| Animals | up to three voices living near the view | −18 dB, only when close | stings, music |
| Music | the planet's theme until there is a people, then the theme of the leading age | −16 dB | stings |
| Stings | one landmark at a time; level 3 events and new ages | −9 dB | nothing |
| Actions | what the player does | −10 dB | nothing |
| Interface | small brass and paper | −22 dB | everything |

- **Choosing the music.** `world.<preset>` plays on its own, except on First Light, where `phase.<n>` themes stand in
  until a people light a fire. From then on `civ.age.<n>` leads and the planet theme returns when they are gone.
  Changes between ages wait for a bar line and cross over four beats. A new world is a hard cut, so its theme starts at
  once, crossing over the same four beats.
- **Sea peoples** (`sea.*` cues) use the same tunes through the `deep-sea-people` voicing.
- **Landmarks** quieten music by 8 dB and rise in the key now playing. If two land together the higher level wins and the
  other is dropped, never queued: at geological speed a queue would lag the world.
- **Speed.** Music never follows the speed of time. Action and event sounds are limited to one of a kind every
  1.5 seconds and four at once.

## Air decides what you hear

Sound needs something to travel through. One filter over Place, Animals and Actions follows surface pressure:
below 0.05 bar nearly everything is gone but thumps through the ground; near one bar it is open; under ninety bars
it is close, heavy and dark. As a world gains air, it gains a voice. Close to the sea the view goes under and the
top end is lost.

Animal voices scale with the simulation: pitch falls with body mass to the power −0.4, cold-blooded calls quicken
with warmth, and how often you hear a kind follows its share of the living.

## Where it stands

Built: the seven planet themes. They are notes, not recordings: `www/src/audio/themes.js` holds the score and
`voices.js` the instruments, performed live so that parts can follow the planet (`level`, `skew`, `order`). After every
second time through there are 25 seconds of quiet. Until the ages are written, a planet keeps its theme throughout.

`node audio/render.mjs earth out.wav 60 '{"flora":0.5}'` performs a theme into a file for a given planet. Aim for
−20 LUFS, peaks under −3 dB, and the tune no quieter than the rest (`"only"` and `"without"` take part names).

## Care

- Off until the player first clicks, as browsers require. Four sliders: music, place and animals, events, interface.
- Nothing carries meaning by sound alone; every sound has a line in the log or a picture beside it.
- Peaks at −1 dB, no sudden jump over 12 dB. The nuclear and impact stings open with quiet, not with a bang.
- With "reduce motion" set, drop sub-bass swells and stereo circling.
