# Cosmic Rush

[Play it][cosmic-rush]

[![Image of Cosmic Rush](cosmic-rush-screenshot.png)][cosmic-rush]

[cosmic-rush]: http://www.fdsimms.com/cosmic-rush

## Summary

Cosmic Rush is an old school-style shooter that draws inspiration from storied classics like Space Invaders and Galaga. It's plain JavaScript and HTML5 Canvas, with no libraries and no build step.

## How to play

| | Keyboard | Touch |
|---|---|---|
| Move | Arrows or WASD | Drag anywhere |
| Shoot | Space (hold) | Automatic while touching |
| Pause | P or Esc | Pause button |
| Music | M | Music button |
| Sound effects | N | Speaker button |
| Full screen | F | Full screen button (where the browser allows it) |

- Flying off one side brings you out of the other.
- Quick kills in a row raise a score multiplier, up to x5.
- Shooting an alien in the middle of a dive scores double.
- Green saucers always drop a power-up: spread shot, rapid fire, shield or extra life.
- Every fifth wave is a boss.

## Running it

```bash
npm start   # serves the folder at http://localhost:8000
npm test    # tests the game's rules, with Node and nothing to install
```

It has to be served, not opened as a file, because the code is in JavaScript modules.

## Where things are

| File | What it does |
|---|---|
| `lib/game.js` | The whole game: movement, attacks, the boss, collisions, scoring. No DOM, so it's tested. |
| `lib/waves.js` | Which aliens each wave has |
| `lib/config.js` | The numbers worth tuning |
| `lib/render.js`, `lib/effects.js` | Drawing |
| `lib/audio.js` | Music and synthesized sound effects |
| `lib/input.js`, `lib/main.js` | Controls, screens and the frame loop |

## Credits

- Original soundtrack created with Logic Pro X
- [Sprites and backgrounds from Gamedevtuts+](http://gamedevelopment.tutsplus.com/articles/enjoy-these-totally-free-space-based-shoot-em-up-sprites--gamedev-2368) by Jacob Zinman-Jeanes, [CC BY 3.0](gamedevtuts_sprites/license.txt)
