# Security policy

[← README](../README.md) · [Português](pt-BR/SECURITY.md)

## Supported versions

There are no numbered releases to keep up. Security fixes go to `main`, which is the version online.

## Reporting a vulnerability

Do not open a public issue. Use one of these private channels:

- the **Report a vulnerability** button in the repository's [Security](https://github.com/opZywl/boo-christmas/security/advisories/new) tab;
- or the email contato@lucas-lima.dev.

Say what happens, how to reproduce it and what the impact is. One person maintains the game, so there is no set deadline
for the answer.

Test on your own copy, with `abrir.cmd` or `npm start`. Do not run scanners or load tests on the published game or on the
ranking, and do not send made-up scores to it.

## What is in scope

| Part | How it works | What would be a flaw |
|---|---|---|
| The page | A static site: HTML, CSS and one script, all served from the same address | Code from someone else running in the page |
| Text from other players | Nicknames and GitHub users arrive from the ranking and are written as text | A nickname that becomes HTML or a script on another player's screen |
| Links to a planet | `?seed`, `?daily`, `?advent`, `?vs` and the other flags in the address | A link that changes or reads the game data of whoever opens it |
| The ranking | A small API that only accepts scores from the game's own address | Writing as another player, or reading something that is not in the players panel |

A key that ends up in the code or in the git history is also in scope.

## What happens to your data

- **Playing:** your journey, your best score, your stars, the language, the sound and the vibration stay in your browser,
  in `localStorage`. The page
  asks the ranking who is online, to show the number on the title screen, and sends nothing about you or your night.
- **Playing online, only if you join:** the game sends your nickname, your GitHub user if you typed one, the language, the
  night and the score, every 15 seconds while the tab is visible. Other players see your nickname, your GitHub, your
  country and a dot on the map, rounded to about 50 km. Pictures of players come from GitHub.
- **Tracking:** there are no analytics, ads or tracking cookies.

To erase what is on your computer, clear the site's data in your browser. To leave the ranking, write to the email above.

## Out of scope

- Flaws in GitHub, Vercel or Supabase. Report them to each service.
- A score you got with the console: those runs count as practice and are not ranked.
- Bringing the game down with too many requests.
- Attacks that need someone already in control of your computer or browser.
