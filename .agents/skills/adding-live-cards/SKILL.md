---
name: adding-live-cards
description: "Adds new cards, statuses, and effects to a Slaythed game while it is being played, by sending JavaScript to the master's game over the broker with scripts/agent.ts, given the room code and agent key. Use when asked to add, fix, remove, or give out a card or effect in a live room or running game, such as \"add a card that repeats its effect three times and adds 4 mana\". Not for changing the built-in characters, enemies, and cards in src/game/content.ts, which ship with the site."
---

# Adding cards to a live game

The master's browser runs the game (it is the server). `scripts/agent.ts` sends it a pack: a JavaScript file of new cards and statuses. The master's game tries the pack out in a fight of its own, adds it to the room, saves it with the session, and shows players only each card's face, never its code. Nobody reloads and the site is not redeployed.

## What you need

- The room code (five letters) and the room's agent key. The master's screen shows both under **Agent**; its "Copy for your agent" button copies a sentence with them. Treat the key as a password: pass it through `SLAYTHED_KEY`, and do not write it into files, commits, or messages.
- This repository with `npm install` done (the script needs `mqtt`), and Node 23.6 or newer, which runs `.ts` files directly.
- The broker: the real one by default, which the deployed site uses. For a local game (`npm run broker`), add `--broker ws://localhost:9001`.

## Workflow

```sh
export SLAYTHED_ROOM=ABCDE SLAYTHED_KEY='<agent key>'
node scripts/agent.ts describe                     # who is fighting, their hands and statuses, every card and status id
node scripts/agent.ts check /tmp/cards/surge.js    # compile and try out here, without the room
node scripts/agent.ts add /tmp/cards/surge.js      # add it to the room
node scripts/agent.ts give power-surge Ann         # put it in a fighter's hand
```

- Run `describe` first: it gives the fighters' names and ids, the card and status ids that exist, the custom packs already added, and any pack that no longer compiles.
- Adding a card puts it in nobody's deck. Give it to a fighter (`give <card> <fighter> [--pile hand|draw|discard] [--count N]`), or tell the master they can give it from the Agent panel. A fighter is named as on the field ("Ann", "Sewer Christian 2") or by id.
- To fix a card, edit the file and `add` it again: a pack that defines every id of an older pack replaces it. `remove <pack-id>` takes a pack out (`describe` lists them).
- Write pack files outside the repository, such as in `/tmp/cards/`. The room keeps the source; do not commit it.
- When the master's game refuses a pack, the error says which card failed, on whom, and why. Fix it and `add` again.

## Writing a pack

A pack is a file whose last statement is `export default` of a card, a status (`kind: 'status'`), or a list of them. Put a card and the statuses it uses in the same pack. `examples/triple-echo.js` is a complete one: a card that adds 4 mana and makes the next card play 3 times, with the status that replays it.

```js
export default {
  id: 'double-tap',           // lower-case letters, figures, dashes; unique
  name: 'Double Tap',
  type: 'attack',             // attack, skill, or power
  cost: 1,                    // mana; a card without cost costs 1
  target: 'opponent',         // none, opponent, ally (self included), any, or downed
  roll: true,                 // shows "Attack roll"; use g.attack to roll it
  art: 'gun',
  text: 'Deal 1d6 damage twice.',
  play(g, me, target, choice, card) {
    g.attack(me, target, '1d6')
    if (target.hp > 0) g.attack(me, target, '1d6')
  },
}
```

Card fields, besides those above:

- `costs: { prayers: 2 }`: resources it also takes (`tweets`, `prayers`, `threads`, or any other name).
- `ephemeral: true`: to the graveyard when played, and at the end of its owner's turn if still in hand. `consumable: true`: to the graveyard when played. `autoplay: true`: plays itself on a random target at the end of its owner's turn.
- `hostile: true`: aimed at its player's enemies though it targets nobody (Suppressing Fire answers it). Cards that target an opponent are hostile already.
- `art`: one of `attack skill power mouse tower reply post rage craft bird debate jar redirect balance thread collapse horse spark cross hook flame launcher wheel hand bullets gun fist heat snow shield claws wrench net loop chart coins`. Or `svg`: your own picture, an SVG document drawn in code (viewBox 100 × 64, under 20,000 characters), shown as an image.
- Hooks that show the card, all `(g, me, card)` unless noted: `targets` returns whom it may go to now (a list of fighters, or null for nobody); `blocked` returns why it cannot be played now; `costNow` returns its mana cost now; `choice(g, me, target, card)` returns what to ask the player (below); `face` returns `{ name, text, type, art }` to show instead.

`choice` returns `{ kind: 'pick', title, options: [{ id, name, text }] }`, and `play` gets the chosen option's id; or `{ kind: 'spread', title, points, parts: [{ id, name, base }], formula }`, and `play` gets `{ [part id]: value }`, each part's base plus the points put in it. Cards played automatically get a random answer.

A status is `{ kind: 'status', id, name, text }`, where `text` may be `(s, g) => string`, plus:

- `good: true` for a boon; `stack: 'add'` (the default), `'max'`, or `'one'` for what a second one does; `hidden: true` to not show it.
- Hooks, all `(g, me, s, ...)` where `me` has the status and `s` is it (`s.stacks`, `s.source`, `s.data`): `onStart`, `onTurnStart`, `onTurnEnd`; `toHit(g, me, s, attacker, target)` returns a bonus to rolls `me` makes or that are made against `me`; `damageTaken(g, me, s, amount, from)` returns the damage taken instead; `share(g, me, s, amount, from)` returns `[{ to, amount }]` to split damage; `onDamaged(g, me, s, lost, from)`; `onDealt(g, me, s, target, amount)`; `onMissed(g, me, s, attacker, damage)`; `onPlayed(g, me, s, cardDef, target, choice, instance)`; `takesThreads(g, me, s)` returns who gets Threads put on `me`.

## The game, `g`

Fighters are plain objects: `id`, `name`, `side` (`'party'` or `'enemies'`), `hp`, `maxHp`, `block`, `ap` (what an attack roll must reach to hit it), `attack` (its bonus to hit), `cores` (how many Threads it holds), `mana`, `maxMana`, `res` (other resources), `statuses`, and `hand`, `draw`, `discard`, `graveyard` (cards as `{ uid, cardId, data }`). Turns go one fighter at a time in initiative order; each holds a hand of 5 between turns, mana refills and Block ends as its turn starts.

- Who: `g.fighters`, `g.active`, `g.round`, `g.fighter(id)`, `g.opponents(f)`, `g.allies(f)` (with `f`), `g.adjacent(f)` (beside `f` among its side), `g.companion(owner, 'anonymouse')`.
- Chance: `g.roll('2d4+1')`, `g.d20()`, `g.pick(list)`, `g.chance(0.5)`, `g.shuffle(list)`.
- Hits: `g.attack(attacker, target, '1d6' | number | () => number, { bonus })` rolls a d20 plus bonuses against AP: a miss deals nothing, a natural 20 deals double. It returns `{ hit, crit, d20, total, dealt }`. `g.damage(source, target, amount, { crit, reaction, unshared })` deals damage without a roll. `g.heal(target, amount)` also gets a downed fighter up. `g.block(target, amount)`.
- Numbers: `g.gain(f, what, n)` with `'mana'`, `'maxMana'`, `'ap'`, `'attack'`, `'maxHp'`, `'cores'`, or a resource name (negative takes away); `g.spend(f, what, n)` returns whether it could.
- Statuses: `g.addStatus(target, id, { stacks, source, until, key, data })`, `g.removeStatus(target, id)`, `g.status(target, id)`, `g.stacks(target, id)`, `g.addThreads(by, target, n)`.
- Cards: `g.addCard(f, cardId, 'hand' | 'draw' | 'discard', data)`, `g.draw(f, n)`, `g.lib.card(id)` (another card's definition: `g.lib.card('shoot').play(g, me, target, null, card)` plays its effect).
- `g.log(text)` adds a line to the fight's log; `g.fx(f, 'status', undefined, 'Echo!')` floats a word over a fighter.

`src/game/rules.ts` documents every method; `src/game/content.ts` has every built-in card and status, written the same way.

## Mistakes that break cards

- `data` (on a status or a made card) is saved as JSON: keep only plain values, and refer to fighters by `id`, never by object or function.
- `targets`, `blocked`, `costNow`, `choice`, and `face` run each time the card is shown, so they must only read the fight, never change it or roll.
- Damage dealt in answer to damage takes `{ reaction: true }`; otherwise two such statuses answer each other back and forth.
- A status that plays cards again from `onPlayed` must skip the card that made it, or it replays itself.
- `target` is null for `target: 'none'`. A card whose effect depends on its player standing checks `me.hp > 0` between hits, as Punch Sequence does.
- Rules text has a small card to fit on: keep it under about 100 characters, in the style of the built-in cards ("Deal 1d6 damage.").
- A pack that reuses a built-in id replaces that card for the room. Use new ids unless the master asked to change a built-in card.
