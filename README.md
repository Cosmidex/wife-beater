# Housewife: Survive the Day

A survival game to show what a housewife goes through every day.

A stylised 3D stealth game for desktop browsers. You are Dottie. There is a list of chores, a clock, and Harold, who patrols the house and has opinions about how it is run. Get through five days, then walk out of the front door.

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
| Esc / P | Pause |

## The week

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
| `src/game/world/` | House, furniture, textures and ambient occlusion |
| `src/game/player/` | Input and player controller |
| `src/game/ai/` | Pathfinding grid and Harold's state machine |
| `src/game/chores/` | Chore manager and the visible mess for each chore |
| `src/game/characters/` | Procedural rig, Dottie and Harold |
| `src/game/camera/`, `cinematics/`, `audio/` | Camera, caught cutscene, synthesised sound and music |
| `src/store/gameStore.ts` | Zustand store, the only link between engine and UI |
| `src/ui/` | React menus and HUD |

There are no external art or sound files: models, textures and audio are all generated in code. To swap in a real character model, replace the meshes in `Dottie.ts` or `Harold.ts` and keep the `update()` method.

## Tests

These drive the real game in Microsoft Edge through Playwright. Start `npm run dev` first.

```bash
npm run test:play                        # rules: chores, hiding, senses, catching, day flow
node tests/playtest.mjs bot 1,2,3,4,5 6  # a bot plays each day six times
node tests/scenes.mjs                    # screenshots of key moments
node tests/shots.mjs                     # screenshots of every room
URL=http://localhost:5173 node tests/realtime.mjs  # real key presses in real time
```
