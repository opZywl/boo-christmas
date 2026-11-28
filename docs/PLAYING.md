# Playing Boo-christmas

[← README](../README.md) · [Português](pt-BR/PLAYING.md)

Play at **[opzywl.github.io/boo-christmas](https://opzywl.github.io/boo-christmas/)**. It runs in any recent browser with
WebGL 2, on a computer or a phone. There is nothing to install.

![Title screen](assets/title.jpg)

## The goal

The lights have gone out on a snow-globe-sized planet, the Humbugs are loose and midnight is coming. Light the whole
planet before midnight to save Christmas: three minutes on night one, a little longer as the planet grows. Then move on
to a harder night.

![Playing](assets/play.jpg)

## Controls

| | Mouse and keyboard | Touch screen |
|---|---|---|
| **Float** | Boo heads for the mouse: the further the pointer is from the middle of the screen, the faster he goes. `WASD`, the arrow keys and gamepads work too. | The thumb-stick at the bottom left, or drag anywhere else to steer toward your finger. |
| **BOO!** | `Space` or click | Tap, with either thumb |
| **Use a wreath** | `E` or its button | Its button |
| **Pause** | `Esc` | The pause button |
| **Mute** | `M` | The speaker button |
| **Big globe** | `G`, or click the globe | Tap the globe |
| **Hide the HUD** | `H` | |
| **Players online** | `Tab` (`Esc` closes it) | The ● online button, or Players online in the pause menu |
| **Language** | The EN / PT buttons on the title screen or in the pause menu | The same buttons |

The game speaks English and Brazilian Portuguese. On the first visit it follows the browser's language, then it
remembers the one you pick.

## The rules

| | |
|---|---|
| **Loop** | Close a loop with your string of lights and everything inside lights up. Bigger loops, bigger multiplier. Quick consecutive loops build a *jolly streak*. |
| **BOO!** | Flips nearby Humbugs onto their backs. Loop a Humbug to gift-wrap it. |
| **Bonuses** | Loop a Humbug while it is still on its feet and that's a *live catch*: ×2, and it wraps up as a golden present. Two or more Humbugs in one loop is a pair, a trio or a swarm. A streak, a live catch, a pack and a perfect circle each multiply the whole loop, and they stack. |
| **Presents** | Every present you collect makes your string of lights longer; a golden one, twice as much. |
| **Power-ups** | One at a time, something falls out of the sky. A **shooting star** makes your string enormous for ten seconds. A **wreath** is yours to keep until you set it off: it paints the biggest circle your string can close, round as much as it can find, and holds you to it while you steer round. While you carry one, the number on its button is how much the ring would catch from where you are, and it pulses when that is a good haul. A **candy cane** is a sugar rush. |
| **The globe** | The bauble under the spirit meter is the whole planet. Pale dots are still dark, gold ones are lit, and Boo is always in the middle, so the direction of a dot from the middle is the direction to steer. Dimmer dots are round the far side. |
| **Pointers** | Markers at the edge of the screen point at what you can't see: a Humbug chewing (the ring shows how long the lights have left), a power-up, a present, and the nearest dark things, rolled together with a count when they lie the same way. Stragglers get a pip of their own. |
| **Your hat** | A Humbug that bumps you knocks your hat off. No hat, no lights, and if you dawdle, the Humbug will put it on and run. |
| **Night after night** | Every star you earn carries over: you keep part of the string you gained, and fly a little faster, on the next night. The planet is bigger each night (for the first six), and it's somewhere new. |
| **Biomes** | After Pine Hollow come the Frozen Lakes, Icicle Peaks, Sugarplum Fields and the Long Dark, in an order that depends on the planet's seed. |
| **Weather** | A **blizzard**'s gusts push you about. **Clear skies** drop power-ups more often. In **heavy snow** the Humbugs wade slowly. In **freezing fog** you can't see far, so trust the globe. |

![Four of the biomes](assets/biomes.jpg)

## Playing online

Click **● online** on the title screen, or press `Tab` anywhere, to open the players panel:

- **Join** with a nickname and, if you like, your GitHub user: your avatar and a link to your profile show up next to
  your nick.
- **Online now** lists everyone playing at this moment, the night they are on and their score.
- **Ranking** keeps everyone's best score, the furthest night they reached and how many nights they won.
- **The map** shows where people are playing from, to about 50 km, with the players online right now in gold.

Your score goes to the ranking when a night ends. A run that uses the console API, or the `?autopilot`, `?manual` or
`?night` flags, counts as practice and is not ranked. Your nick, your GitHub and your country are visible to other
players. If the online service is down, the game plays exactly the same, offline.

## Sharing a planet

Every planet comes from a seed, shown at the bottom of the title screen. **Copy result** on the results card copies your
score with a link to the same planet, and you can add flags to the address yourself:

| Address flag | |
|---|---|
| `?seed=holly-42` | pick the planet (same seed, same planet) |
| `?night=3` | start on a later, harder night: a bigger planet, another biome, other weather |
| `?lang=pt-BR` | open in Portuguese (`?lang=en` for English) |
| `?autopilot` | Boo plays by himself (badly), handy for watching things happen |
| `?manual` | don't start the frame loop; drive it from the console, see [WORKSPACE.md](WORKSPACE.md#the-console-api) |

![Christmas is saved](assets/finale.jpg)
