# Architecture

[← README](../README.md) · [Português](pt-BR/ARCHITECTURE.md)

## Layout

```
index.html        page + UI markup
css/style.css     UI
src/main.js       renderer, camera, rules, scoring, the flow of a night
src/world.js      the planet and everything standing on it
src/scenery/      what each biome is built from: trees, houses, lamps, props, the landmark, the ground
src/ghost.js      Boo (body shader, face, hat physics)
src/garland.js    the string of lights + loop detection
src/humbugs.js    the Humbugs, their King, and the snowmen who throw snowballs at them
src/goals.js      the three wishes of the night
src/journey.js    the journey saved in the browser between visits
src/haptics.js    vibration, on the phones that have it
src/presents.js   presents
src/pickups.js    power-ups lying in the snow: shooting star, wreath, candy cane
src/wreath.js     the wreath's guide ring, and the pull that holds Boo to it
src/minimap.js    the globe: the whole planet, projected onto a 2D canvas
src/fx.js         particles, shockwaves, fireworks
src/sky.js        aurora, stars, moon, atmosphere, snowfall
src/audio.js      synthesised music + sound effects
src/ui.js         HUD / menus / screen-edge pointers
src/input.js      keyboard, pointer, touch, gamepad
src/screens.js    which menu is on top: focus, and moving around it with a keyboard or gamepad
src/view.js       the size of the window and the phone's safe areas
src/strings.js    every text the player sees, in English and Brazilian Portuguese
src/i18n.js       the language: t(), number formats, the EN / PT buttons
src/modes.js      the day's challenge and the Advent calendar: dates, seeds, links, saved stars
src/challenges.js the calendar on the title screen and the challenge button
src/share.js      the picture of the result, the phone's share menu and the share panel
src/online.js     talks to the online API: presence, ranking, scores
src/players.js    the players panel (Tab): who is online, the ranking, the world map
src/worldmap.js   a dotted world map drawn from a land mask made from Natural Earth
vendor/three      three.js r187 (unmodified) + the two post-processing addons used
assets/fonts      the Fredoka UI font
scripts/          serve.mjs, build.mjs, site.mjs, check.mjs, smoke.mjs
docs/             these documents, screenshots and the README animation
.github/          CI + GitHub Pages deploy, Dependabot
```

## How it works

- **No image or audio assets.** Geometry, textures, shaders, music and sound effects are all generated in code. The
  only binary files are the UI font and three.js itself.
- **The loop mechanic lives on a sphere.** The trail is a polyline of unit vectors. A loop closes when a new
  great-circle arc crosses an old one (`arcIntersect` in `src/utils.js`), or passes close enough to snap. The enclosed
  region is flattened with a *gnomonic* projection, which maps great circles to straight lines, so an ordinary 2D
  point-in-polygon test stays exact, and triangulated for the glitter fill.
- **The minimap is not a second render.** Everything on it is a point on the unit sphere, so `src/minimap.js` just
  projects those points orthographically onto a 2D canvas, in Boo's own frame (screen-right, up-the-screen,
  out-of-the-planet). Boo is at the centre, and a great circle through him projects to a straight line through the
  centre, so the bearing of any dot is the direction to steer, even for the far side, which you see through the glass.
- **The wreath does spherical geometry.** A circle of angular radius *a* on a sphere of radius R has circumference
  2πR·sin *a*, so the ring that spends a string of length L has a = asin(L / 2πR) (the game leaves a little slack for
  wobbles). `src/wreath.js` tries two dozen such circles through Boo and keeps the one with the most left to light
  inside it.
- **The planet's size is not a constant.** Each night's world sets the radius (30 units on night one, 42 by night six),
  so nothing caches it; distances are world units and get divided by the radius where an angle is needed. A biome is a
  handful of numbers in `src/config.js`: how tall and how busy the terrain noise is, what gets planted, and a palette
  for snow, ice, fog, lights and aurora.
- **A biome is also a kit.** `src/world.js` decides where things stand, from the seed; a file in `src/scenery/` says what
  they are there: the shape of a tree, a house, a lamp and a snowman, the props that exist only in that place and its
  landmark. Everything of one kind is a single instanced mesh, so a richer planet costs fewer draw calls than the first
  version did. What the kits add is placed by a random stream of its own, so the trees and houses of an old seed stay
  exactly where they were.
- **Wind on a sphere has to go round something** (you can't comb a hairy ball flat), so a blizzard blows in circles
  about an axis square to where the night begins: full strength there, dying away toward the axis's two ends. The snow
  is carried round the same axis in its vertex shader.
- **Screen-edge pointers know about the horizon.** Something round the back of the planet still projects to a point on
  screen, through the planet, which is meaningless. Those are pointed at along the tangent you would steer along
  instead.
- **Adaptive music.** `src/audio.js` is a small WebAudio sequencer playing an original music-box carol. It begins sparse
  and minor; as the planet's spirit rises it gains bass, arpeggios, sleigh bells and tempo, and at 50% it modulates to
  the parallel major on a bar line. The chimes you hear when things light up are quantised to whatever key the music is
  currently in.
- **It's a ghost.** It has no collision at all. When something solid is in front of it you see it *through* the thing
  (a second pass of the same mesh with the depth test inverted). It casts no shadow, but its hat does.
- **Humbugs** are beetles striped like the mint. Sorry. Four kinds share one body and one small state machine (emerge,
  wander, seek, gnaw, chase, flee, flipped, dizzy…); a kind is a row of numbers in `src/config.js` plus a material. What
  comes out of the ground, and when a power-up falls, is drawn from the planet's seed, so everyone who plays the day's
  challenge meets the same ones.
- **The rules a ranking was made with stay.** `nightParams().classic` is true for the challenges up to Christmas 2026,
  and everything that came later (landmarks, burrows, the King, wishes, the loop round the Great Tree) checks it.
- **Rendering** uses three.js r187's built-in HDR output pipeline (`outputBufferType` + `renderer.setEffects`): the
  scene renders to a multisampled half-float target, bloom only picks up values above 1.0 (so only things that are
  actually *lit* glow), then ACES tone-mapping.
- **Light pools** on the snow are additive discs drawn straight after the terrain with no depth test, so they hug the
  hills without z-fighting and everything else draws over them.
- **Two languages.** Every text the player sees is a key in `src/strings.js`, in English and Brazilian Portuguese.
  Static markup carries `data-i18n` attributes; code calls `t('key', { values })`. A small inline script in
  `index.html` picks the language before anything loads (the address, the saved choice, then the browser), so the
  loading screen is already in the right one. Numbers and the clock follow the language too: `6,825` and a 12-hour
  clock (9:00 PM) in English, `6.825` and a 24-hour clock (21:00) in Portuguese.
- **Online, without a game server.** The game is still a static site. The online part is a small API in the author's
  portfolio (`lucas-lima.xyz/api/v1/boo`, Next.js on Vercel) backed by Supabase. Each player gets a random id kept in
  the browser; every 15 seconds, and only while the tab is visible, the game reports its nick, night and score and gets
  back who else is online. The secret key stays on the server, which only accepts writes from the game's address,
  limits requests per IP, checks GitHub users against the GitHub API and rounds locations to half a degree. A score is
  only ranked if the server saw that night running for at least 25 seconds. If the API cannot be reached, the game
  plays offline as before.
- **One planet a day, without a server.** The challenge of a date is just the seed `daily-YYYY-MM-DD` and a night number
  worked out from the same date (`src/modes.js`), so every browser builds the same planet on its own. Door N of the Advent
  calendar is the challenge of December N. A challenge starts with no points and the string and speed the game would expect
  on that night, sets the normal run aside and puts it back afterwards. Its scores go to `/challenge` on the API, which
  only takes a date while it is that day somewhere on Earth, and never count for the overall ranking.
- **The shared picture is the game itself.** When a night ends, the renderer draws one extra 720×1280 frame with the same
  orbiting camera, which is copied into a 2D canvas in that very task (so the WebGL buffer needs no
  `preserveDrawingBuffer`) and topped with the stars, the score and the logo, all drawn in code. It is ready before you
  tap Share, because phones only open their share menu straight from a tap.
- **The planet is procedural and seeded:** terrain from Perlin noise on a cube-sphere, villages, groves and ponds placed
  by rejection sampling.

## Third-party

| | License | |
|---|---|---|
| [three.js](https://threejs.org) r187 | MIT | [`vendor/three/LICENSE`](../vendor/three/LICENSE) |
| [Fredoka](https://fonts.google.com/specimen/Fredoka) typeface | SIL Open Font License 1.1 | [`assets/fonts/OFL.txt`](../assets/fonts/OFL.txt) |
| [Natural Earth](https://www.naturalearthdata.com) 1:110m land | Public domain | the land mask in `src/worldmap.js` |
