# Housewife: Survive the Day

A survival game to show what a housewife goes through every day.

A stylised 3D stealth game for desktop browsers. You are Dottie (or, if you choose, Harold). There is a list of chores, a clock, and Harold, who patrols the house and has opinions about how it is run. Get through five days, then walk out of the front door.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and production build in dist/
```

## Controls

| Key | Action |
|---|---|
| WASD / arrows | Move |
| Mouse | Look (or click and drag if the browser refuses pointer lock) |
| Shift | Run: loud, uses stamina |
| C | Crouch: silent, harder to see |
| E | Do a chore, open or close doors, hide or climb out |
| Space | Rush a chore (faster, louder), or hold your breath while hiding |
| V | Switch between first and third person |
| Esc / P | Pause |

## Playing as Harold

Pick a role on the main menu. As Harold the game is hide and seek: find Dottie, played by the computer, before the clock runs out.

- Her list starts as question marks. Press E at a chore to see whether it is done. A fresh one tells you which way she went, an unfinished one will bring her back.
- Press E at a hiding place to look inside. Shift runs (she hears it, and doors fly open), C creeps, Space calls her name.
- The arrow and the meter at the top right show what you can hear.
- When her list is done she hides until the clock runs out. On Friday she leaves by the front door instead.
- Finding her plays the same caught scene as in Dottie's game: every blow falls in a cut to black. It is not played as a victory.

Harold's days have their own clock, list length and unlocks. Dottie's nerves for each day are in `WIFE` in `src/game/config.ts`.

## The week (as Dottie)

| Day | Chores | Time | What is new |
|---|---|---|---|
| Monday | 5 | 3:30 | Harold starts asleep |
| Tuesday | 7 | 3:22 | Squeaky floorboards |
| Wednesday | 9 | 3:16 | He opens hiding places on patrol |
| Thursday | 11 | 3:12 | Blackout, and he has a flashlight |
| Friday | 12 | 3:08 | Power cuts, muddy boots, and the front door |

Progress and settings are saved in `localStorage`.

## Code map

| Path | Responsibility |
|---|---|
| `src/game/Game.ts` | Game manager: loop, day flow, interactions, hazards |
| `src/game/config.ts` | All balance numbers: days, speeds, senses |
| `src/game/world/layout.ts` | Floor plan, doors, hiding places, chore definitions |
| `src/game/world/` | House, furniture, lighting, surface shader (`materials.ts`), sky and post-processing |
| `src/game/fx/` | Particles: suds, dust, steam, sparkles |
| `src/game/player/` | Input, and the controllers for both roles |
| `src/game/ai/` | Pathfinding grid, Harold's state machine, and Dottie's AI for when you play Harold |
| `src/game/hunt/` | The day from Harold's side: checking, searching, listening, endings |
| `src/game/chores/` | Chore manager and the visible mess for each chore |
| `src/game/characters/` | Clip blending, faces, tools and springs for Dottie and Harold |
| `art/` | Blender scripts that build and animate both characters |
| `src/game/camera/`, `cinematics/`, `audio/` | Camera, caught cutscene (violence is implied in cuts to black, never shown), synthesised sound and music |
| `src/store/gameStore.ts` | Zustand store, the only link between engine and UI |
| `src/ui/` | React menus and HUD |

No downloaded art or sound is used. The house, textures and audio are generated in code. The two characters are built by Python scripts in Blender and exported to `public/models/`.

## Changing the characters

You need Blender 5.3 (only to rebuild models, not to play). Set `BLENDER` if it is not in the default Steam folder.

```bash
sh art/blender.sh dottie export   # rebuilds public/models/dottie.glb
sh art/blender.sh harold export
sh art/blender.sh dottie only=walk "shot=walk:0.25:0.6" tag=x   # preview render in art/preview
```

Body shapes are in `art/dottie.py` and `art/harold.py`. Dottie's animations are in `art/dottie_clips.py`, Harold's at the end of `art/harold.py`. If you change a stride length there, change `STRIDE` in `Dottie.ts` or `Harold.ts` to match, or the feet will slide.

## Graphics settings

| Quality | What you get |
|---|---|
| Low | Colour grading only: no shadows, moonlight or bloom |
| Medium | Adds lamp and moon shadows, and bloom |
| High | Medium plus ambient occlusion and a higher resolution |

At any setting the resolution drops by itself if the frame rate falls below about 38.

## Tests

These drive the real game in Microsoft Edge through Playwright. Start `npm run dev` first.

```bash
npm run test:play                        # rules for both roles: chores, hiding, senses, catching, day flow
node tests/playtest.mjs bot 1,2,3,4,5 6  # a bot plays each day six times
node tests/scenes.mjs                    # screenshots of key moments
node tests/shots.mjs                     # screenshots of every room
node tests/firstperson.mjs               # every chore and gait through her eyes
node tests/anim.mjs dottie               # close-ups of every animation (or: harold)
URL=http://localhost:5173 node tests/realtime.mjs  # real key presses in real time
```
