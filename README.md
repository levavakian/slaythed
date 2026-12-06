# Slaythed

Slay the Spire's card combat for a D&D table: the players fight the master, who plays every enemy. It runs in the browser, from GitHub Pages: https://levavakian.github.io/slaythed/

What to build is described in [`human/`](human/design.md).

## Playing

- **The master** opens the site, creates a session (or continues the last one), and sends the players the invite link or the five-letter room code. Sessions are saved under a name in the master's browser (localStorage). A session keeps its room code, so the players can come back to it.
- **Players** open the link, enter a name, and choose a character: Based Sauren Lanchez (who fights beside Anonymouse, a robot mouse), Kelvin Bardo, or Levitica Bones, from [`human/characters`](human/characters). A seat belongs to a name: whoever joins under the same name, from any tab or device, gets the seat and character back.
- The master picks the enemies from [`human/enemies`](human/enemies) (the players can't see them), enters initiative rolls (highest first; the arrows break ties), and starts the fight.
- Fighters take turns one at a time, in initiative order. Each holds a hand of 5 between turns; its mana refills and its Block ends as its turn starts. Tweets and Prayers are kept from turn to turn. The master plays every enemy's cards, and can skip the turn of a player who is away.
- To play a card, drag it out of the hand, as in Slay the Spire 2. A card without a target plays when let go anywhere above the hand. A card with one points an arrow: let go over an opponent, or over an ally for a card that helps (the arrow is blue), or anywhere else and it goes back to the hand. Clicking or tapping a card, then its target, works too, and so do the keyboard's Tab and Enter. Cards that ask something, such as Ragebait or System Collapse, ask in a dialog.
- Cards marked **Attack roll** roll a d20 and add the attacker's attack modifier: below the target's AP it misses, and a natural 20 is a critical hit, which always hits and deals double damage.
- An **ephemeral** card goes to the graveyard when played, or at the end of its owner's turn if it is still in the hand. A **consumable** card goes to the graveyard when played. Cards in the graveyard are out of the fight.
- A few sounds play when you play a card or it is refused. The speaker button in the top bar turns them off, for that browser.
- Anyone can reload or lose their connection: the master's game reopens the room from its save, and the players rejoin by themselves.

## Adding cards while playing

The master can have a coding agent, such as Amp in a thread on this repository, add cards and effects to a game while it is played:

1. The master's screen has an **Agent** panel, hidden from players, with the room's agent key. **Copy for your agent** copies a request with the room code and the key. Paste it to the agent, with what you want, such as "add a card that repeats its effect three times and adds 4 mana".
2. The agent follows [`.agents/skills/adding-live-cards`](.agents/skills/adding-live-cards/SKILL.md). It writes the cards in JavaScript, against the same `Game` as the built-in cards, and sends them with `node scripts/agent.ts`, signed with the key. The key itself is never sent.
3. The master's game tries the cards out in a fight of its own, adds them to the room, and saves them with the session. Only the master's game runs their code; the players' games get each card's face. Nobody reloads, and the site is not redeployed.
4. A new card is in nobody's deck until it is given to a fighter, from the panel's **Give a card** or by the agent.

The panel lists the cards the agent added, each with **Remove**. Anyone with the key can change the game: **New key** makes another, and the old one stops working.

## How it works

- `src/game/` has the rules, as functions on plain data:
  - `combat.ts`: one fight, with its turns, piles, and playing a card.
  - `rules.ts`: the `Game` that every card and status is written against, with attack rolls, damage, statuses, and resources.
  - `content.ts`: the characters, enemies, cards, and statuses from `human/`. Where the spec leaves something open, the choice made is noted by the card.
  - `library.ts`: where the game finds cards, and compiling the ones an agent adds. `check.ts` tries those out before they reach a room.
  - `room.ts`: seats, the master's setup, who may do what, and what each player may see.
  - `dice.ts` rolls dice expressions such as `1d4`.
- `src/net/` is the multiplayer, through an MQTT broker. The master's browser is the server: it holds the room, applies every action, saves the room, and sends each player their own view of it. Players talk only to the master. Topics are `slaythed/v2/<CODE>/all`, `.../from/<tab>`, and `.../to/<tab>`; `protocol.ts` lists the messages.
- `src/ui/` has the React screens. `Hand.tsx` is the hand and dragging cards out of it. All art is SVG drawn in code, in `art.tsx`, and the sounds are synthesized with the Web Audio API, in `sound.ts`.

## Development

```sh
npm install
npm run dev      # the game, against the real broker
npm test         # types, rules, and multiplayer over a broker on this machine
npm run build
```

To play without the internet, run `npm run broker` (a broker on port 9001), then `VITE_BROKER_URL=ws://localhost:9001 npm run dev`.

Pushing to `main` deploys to GitHub Pages (`.github/workflows/pages.yml`).

## The broker

The game uses the EMQX Serverless deployment that Saltenskies uses, over secure WebSockets (port 8084). It has a login of its own, `slaythed`, which may only publish and subscribe under `slaythed/#`. Its password is in `src/net/config.ts`. A static site can't keep a secret, so the password is public on purpose, and the topic rule limits what it can do.

To make the login again, or change its password, use the deployment's API key (`EMQX_APP_ID`, `EMQX_APP_SECRET`) against its API at `https://q661122a.ala.eu-central-1.emqxsl.com:8443/api/v5`:

```sh
API=https://q661122a.ala.eu-central-1.emqxsl.com:8443/api/v5
# Make the login (or PUT $API/authentication/password_based%3Abuilt_in_database/users/slaythed to change its password).
curl -u "$EMQX_APP_ID:$EMQX_APP_SECRET" -H 'Content-Type: application/json' \
  -X POST "$API/authentication/password_based%3Abuilt_in_database/users" \
  -d '{"user_id": "slaythed", "password": "<new password>"}'
# Let it use slaythed/# and nothing else.
curl -u "$EMQX_APP_ID:$EMQX_APP_SECRET" -H 'Content-Type: application/json' \
  -X POST "$API/authorization/sources/built_in_database/rules/users" \
  -d '[{"username": "slaythed", "rules": [{"topic": "slaythed/#", "permission": "allow", "action": "all"}, {"topic": "#", "permission": "deny", "action": "all"}]}]'
```
