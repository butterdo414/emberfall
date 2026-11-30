# EMBERFALL — Survive Five Nights

A 2D top-down survival game built for the make.fun "Make the best survival game" bounty.

Play it here: https://butterdo414.github.io/ai-survival-battle/survival-game/

## How to play

- **Day:** chop trees, mine stone, pick berries and mushrooms (150-second day/night cycle).
- **Dusk:** wolves come out. Build a campfire (its light circle repels wolves and heals you at night), wooden walls (block wolves) and spikes (hurt wolves).
- **Hunger** drains over time — eat berries and mushrooms to restore it.
- **Survive 5 nights.** Dawn of day 6 is victory. If your health or hunger hits zero, it's game over.

## Controls

- WASD / arrow keys — move
- E or click — gather / chop / attack with the axe
- 1 / 2 / 3 — build campfire / wall / spikes (costs resources)
- Q — eat
- I — inventory
- P — pause

## Tech

- Vanilla JavaScript + Canvas, no external assets. Sound is synthesized with WebAudio.
- Built with the make.fun program/v1 harness. Entry: `main.ts` (Node 22), game in `game/`.

## Licence

MIT
