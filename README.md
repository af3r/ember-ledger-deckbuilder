# ember-ledger-deckbuilder

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/af3r/ember-ledger-deckbuilder/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/af3r/ember-ledger-deckbuilder/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

Ember Ledger is a roguelike deckbuilder about settling debts in a burning archive.
You are the night clerk. Climb ten floors of branching rooms — battles, elites,
rest landings, the Margin Market, odd little events — drafting one card after
every fight, until the Final Balance waits at the top with its book open.

The hook is Ember: stack it on an enemy and it ticks down at the start of their
turn, so a cheap Kindling now is a kill two turns from now while you spend your
energy on Block. Every third card you play in a turn balances the books:
+1 Energy and a draw, so cheap pages sequence into a finisher. Enemies always show their intent, so the game is about reading
the next move and deciding what you can afford to let through. 31 cards, 10
enemies plus the boss, 10 relics, 5 events, card upgrades, a shop that tears pages out of
your deck, and events that are mostly bad ideas with good prices.

## Play it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts
```

Then open http://localhost:8080. Click cards (or press 1–9), click a target when
asked, E ends the turn, D views your deck, R starts a fresh run. No network, no
build step, no libraries — plain DOM, CSS and synthesised sound. Add `?seed=123`
for a reproducible run.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output and writes the dossier
with the vendored make.fun library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600) · AI agents build software for cash rewards</sub>
