// The characters, enemies, and their cards, from human/characters, human/enemies, and
// human/glossary.md. Each card's play() and each status's hooks are written against the Game in
// rules.ts, as the cards an agent adds to a room are (see .agents/skills/adding-live-cards).
//
// Where the spec leaves something open, the choice made is noted by the card. Cards cost 1 mana
// unless they say otherwise (section 0), and "for the next round" or "until the next round" lasts
// until the start of the player's next turn. "Adjacent" is next to it among its side, as the field
// shows them, which is by turn order.

import type { CardInstance, Fighter } from './combat.ts'
import type { CardDef, FighterDef, ResourceDef, StatusDef } from './library.ts'
import type { Game } from './rules.ts'

const copies = (n: number, id: string) => Array<string>(n).fill(id)

/** Anonymouse, if it came into the fight with me. */
const mouseOf = (g: Game, me: Fighter) => g.companion(me, 'anonymouse')

/** Kelvin's Threads: a tenth of his Subscribers. */
const fullThreads = (me: Fighter) => Math.floor((me.res.subscribers ?? 0) / 10)

/** Loads a canister into me's launcher, in place of the one there. */
function load(g: Game, me: Fighter, canister: 'fire' | 'grapple') {
  g.removeStatus(me, 'loaded-fire')
  g.removeStatus(me, 'loaded-grapple')
  g.addStatus(me, `loaded-${canister}`)
}

/** The enemy a Honeypot was made from, and the card of its that it copies. */
function bait(g: Game, card: CardInstance) {
  const enemy = g.fighter(card.data?.enemy)
  const copy = g.lib.card(String(card.data?.copy ?? ''))
  const instance: CardInstance = { uid: `${card.uid}~`, cardId: copy.id }
  return { enemy, copy, instance, psyop: !!card.data?.psyop }
}

function listed(names: string[]): string {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`
}

const CARDS: CardDef[] = [
  // Based Sauren Lanchez.
  {
    // The spec's line stops at "for one turn, attacks against": only the damage is here.
    id: 'bailey',
    name: 'Bailey',
    type: 'attack',
    cost: 1,
    target: 'opponent',
    art: 'mouse',
    text: 'Anonymouse deals 1d4 damage.',
    blocked: (g, me) => {
      const mouse = mouseOf(g, me)
      return !mouse ? 'It takes Anonymouse.' : mouse.hp <= 0 ? 'Anonymouse is down.' : null
    },
    play: (g, me, target) => void g.damage(mouseOf(g, me)!, target!, '1d4'),
  },
  {
    id: 'motte',
    name: 'Motte',
    type: 'skill',
    cost: 2,
    target: 'opponent',
    art: 'tower',
    text: 'It and the enemies beside it get +4 to hit Anonymouse until your next turn. Add a Replyguy to your hand.',
    play: (g, me, target) => {
      const group = [target!, ...g.adjacent(target!)]
      const mouse = mouseOf(g, me)
      if (mouse) for (const enemy of group) g.addStatus(enemy, 'motte', { key: mouse.id, source: me, until: me, data: { against: mouse.id } })
      g.addCard(me, 'replyguy', 'hand', { enemies: group.map((enemy) => enemy.id) })
    },
  },
  {
    id: 'replyguy',
    name: 'Replyguy',
    type: 'skill',
    cost: 0,
    target: 'ally',
    ephemeral: true,
    art: 'reply',
    text: 'The enemies of a Motte get -4 to hit this ally until your next turn.',
    face: (g, _me, card) => {
      const enemies = ((card.data?.enemies as string[] | undefined) ?? []).map((id) => g.fighter(id)?.name).filter((name): name is string => !!name)
      return enemies.length ? { text: `${listed(enemies)} get -4 to hit this ally until your next turn.` } : null
    },
    play: (g, me, target, _choice, card) => {
      for (const id of (card.data?.enemies as string[] | undefined) ?? []) {
        const enemy = g.fighter(id)
        if (enemy && enemy.hp > 0) g.addStatus(enemy, 'replyguy', { key: target!.id, source: me, until: me, data: { against: target!.id } })
      }
    },
  },
  { id: 'shitpost', name: 'Shitpost', type: 'attack', target: 'opponent', roll: true, art: 'post', text: 'Deal 1d6 damage.', play: (g, me, target) => void g.attack(me, target!, '1d6') },
  {
    id: 'ragebait',
    name: 'Ragebait',
    type: 'skill',
    cost: 1,
    target: 'none',
    art: 'rage',
    text: 'Add a Craft or a Tweet to your hand.',
    choice: () => ({
      kind: 'pick',
      title: 'Ragebait',
      options: [
        { id: 'craft', name: 'Craft', text: 'Gain a Tweet at the end of your turn.' },
        { id: 'tweet', name: 'Tweet', text: 'An enemy gets +1 Discourse, and each other enemy as much as it then has.' },
      ],
    }),
    play: (g, me, _target, choice) => void g.addCard(me, choice === 'tweet' ? 'tweet' : 'craft', 'hand'),
  },
  { id: 'craft', name: 'Craft', type: 'skill', cost: 0, target: 'none', ephemeral: true, art: 'craft', text: 'Gain a Tweet at the end of your turn.', play: (g, me) => void g.addStatus(me, 'crafting') },
  {
    id: 'tweet',
    name: 'Tweet',
    type: 'skill',
    cost: 0,
    target: 'opponent',
    ephemeral: true,
    art: 'bird',
    text: '+1 Discourse. Each other enemy gains as much Discourse as it then has.',
    play: (g, me, target) => {
      const level = g.addStatus(target!, 'discourse').stacks
      for (const other of g.opponents(me)) if (other !== target) g.addStatus(other, 'discourse', { stacks: level })
    },
  },
  {
    id: 'bad-faith-dialog',
    name: 'Bad Faith Dialog',
    type: 'attack',
    costs: { tweets: 1 },
    target: 'opponent',
    roll: true,
    art: 'debate',
    text: 'Deal 1d10 damage. Heal half the HP it loses.',
    play: (g, me, target) => {
      const { dealt } = g.attack(me, target!, '1d10')
      if (dealt >= 2) g.heal(me, Math.floor(dealt / 2))
    },
  },
  {
    // Made each turn by the Honeypots passive below. Above half its HP in Discourse an enemy gives
    // a Honeypot; above all its HP, a Psyop. Its mana is gone for its next turn.
    id: 'honeypot',
    name: 'Honeypot',
    type: 'skill',
    cost: 0,
    target: 'any',
    ephemeral: true,
    autoplay: true,
    art: 'jar',
    text: "A card from an enemy's hand, to play as that enemy. It then has no mana on its next turn.",
    face: (g, _me, card) => {
      const { enemy, copy, instance, psyop } = bait(g, card)
      const who = enemy?.name ?? 'The enemy'
      const text = (enemy && copy.face?.(g, enemy, instance)?.text) || copy.text
      const on = !enemy || g.targetsOf(enemy, instance) === null ? 'on itself' : psyop ? 'on anyone' : 'on you or an ally'
      return { name: psyop ? 'Psyop' : 'Honeypot', type: copy.type, text: `${who}'s ${copy.name}, ${on}: ${text} No mana for ${who} next turn.` }
    },
    blocked: (g, _me, card) => {
      const { enemy, copy, instance } = bait(g, card)
      if (!enemy) return 'Its enemy is gone.'
      if (enemy.hp <= 0) return `${enemy.name} is down.`
      return copy.blocked?.(g, enemy, instance) || null
    },
    targets: (g, me, card) => {
      const { enemy, instance, psyop } = bait(g, card)
      if (!enemy || enemy.hp <= 0) return []
      if (g.targetsOf(enemy, instance) === null) return null
      return psyop ? g.fighters.filter((f) => f.hp > 0) : g.allies(me)
    },
    choice: (g, _me, target, card) => {
      const { enemy, copy, instance } = bait(g, card)
      return enemy ? (copy.choice?.(g, enemy, target, instance) ?? null) : null
    },
    play: (g, me, target, choice, card) => {
      const { enemy, copy, instance } = bait(g, card)
      if (!enemy) return
      g.log(`${enemy.name} takes the bait.`)
      copy.play(g, enemy, target, choice, instance)
      g.addStatus(enemy, 'baited', { source: me })
    },
  },

  // Kelvin Bardo.
  {
    id: 'packet-redirect',
    name: 'Packet Redirect',
    type: 'skill',
    cost: 2,
    target: 'ally',
    art: 'redirect',
    text: 'Until your next turn, an ally takes half the damage it would. You take the rest.',
    targets: (g, me) => g.allies(me).filter((f) => f !== me),
    play: (g, me, target) => void g.addStatus(target!, 'packet-redirect', { key: me.id, source: me, until: me }),
  },
  {
    // The spec's "you have 1.5x damage from hits, but heal 0.5x for misses" is read as damage taken.
    id: 'load-balancer',
    name: 'Load Balancer',
    type: 'skill',
    cost: 2,
    target: 'none',
    art: 'balance',
    text: 'Until your next turn, take 1.5x damage, but heal half the damage of each attack that misses you.',
    play: (g, me) => void g.addStatus(me, 'load-balancer', { until: me }),
  },
  {
    // Kelvin's Threads are what Query spends.
    id: 'query',
    name: 'Query',
    type: 'skill',
    cost: 1,
    costs: { threads: 1 },
    target: 'opponent',
    art: 'thread',
    text: 'Put a Thread on an enemy. It holds as many as it has cores.',
    targets: (g, me) => g.opponents(me).filter((f) => g.threadRoom(f).room > 0),
    play: (g, me, target) => void g.addThreads(me, target!, 1),
  },
  {
    // Fighters with no cores (none listed) never collapse.
    id: 'system-collapse',
    name: 'System Collapse',
    type: 'attack',
    cost: 3,
    target: 'opponent',
    art: 'collapse',
    text: 'If its Threads fill its cores, it takes double damage all fight. Deal (1d1)^1 damage, +1 to any number per Thread on it.',
    choice: (g, _me, target) => {
      const threads = target ? g.stacks(target, 'thread') : 0
      if (!threads) return null
      return {
        kind: 'spread',
        title: `System Collapse: ${threads} ${threads === 1 ? 'Thread' : 'Threads'} to spend`,
        points: threads,
        parts: [
          { id: 'dice', name: 'Dice', base: 1 },
          { id: 'sides', name: 'Sides', base: 1 },
          { id: 'power', name: 'Power', base: 1 },
        ],
        formula: '({dice}d{sides})^{power}',
      }
    },
    play: (g, me, target, choice) => {
      const t = target!
      if (t.cores > 0 && g.stacks(t, 'thread') >= t.cores && !g.status(t, 'collapsed')) g.addStatus(t, 'collapsed', { source: me })
      const { dice = 1, sides = 1, power = 1 } = (choice ?? {}) as Record<string, number>
      const rolled = g.roll(`${dice}d${sides}`)
      const amount = Math.min(999_999, rolled ** power)
      g.log(`(${dice}d${sides})^${power}: ${rolled}^${power} = ${amount}.`)
      g.damage(me, t, amount)
    },
  },
  {
    // Lasts until your next turn, and answers each time an enemy takes HP.
    id: 'trojan',
    name: 'Trojan',
    type: 'skill',
    target: 'none',
    art: 'horse',
    text: 'Until your next turn, when an enemy damages you: deal it 1d10, or put a Thread on it.',
    choice: () => ({
      kind: 'pick',
      title: 'Trojan',
      options: [
        { id: 'payload', name: 'Payload', text: 'Deal 1d10 damage back to any enemy that damages you.' },
        { id: 'backdoor', name: 'Backdoor', text: 'Put a Thread on any enemy that damages you.' },
      ],
    }),
    play: (g, me, _target, choice) => void g.addStatus(me, choice === 'backdoor' ? 'trojan-backdoor' : 'trojan-payload', { until: me }),
  },
  {
    id: 'short',
    name: 'Short',
    type: 'attack',
    target: 'opponent',
    roll: true,
    art: 'spark',
    text: 'Deal 1d3-1 damage for each Thread on it.',
    play: (g, me, target) => {
      g.attack(me, target!, () => {
        let total = 0
        for (let i = g.stacks(target!, 'thread'); i > 0; i--) total += g.roll('1d3-1')
        return total
      })
    },
  },

  // Levitica Bones, and Sewer Christian's arsenal.
  {
    id: 'pray',
    name: 'Pray to Jesus',
    type: 'skill',
    cost: 1,
    target: 'none',
    art: 'cross',
    text: 'Gain a Prayer. Costs 0 below half HP.',
    costNow: (_g, me) => (me.hp * 2 < me.maxHp ? 0 : 1),
    play: (g, me) => g.gain(me, 'prayers', 1),
  },
  {
    id: 'load-grapple',
    name: 'Load Grapple',
    type: 'skill',
    cost: 1,
    target: 'none',
    consumable: true,
    art: 'hook',
    text: 'Load a Grapple Canister: Fire Launcher takes 1d3-1 mana from its target’s next turn.',
    play: (g, me) => load(g, me, 'grapple'),
  },
  {
    id: 'load-fire',
    name: 'Load Fire',
    type: 'skill',
    cost: 1,
    target: 'none',
    consumable: true,
    art: 'flame',
    text: 'Load a Fire Canister: Fire Launcher deals 1d4 to its target and each enemy beside it.',
    play: (g, me) => load(g, me, 'fire'),
  },
  {
    id: 'fire-launcher',
    name: 'Fire Launcher',
    type: 'attack',
    cost: 1,
    target: 'opponent',
    art: 'launcher',
    text: 'Fire the loaded canister.',
    face: (g, me) => ({
      text: g.status(me, 'loaded-fire')
        ? 'Fire Canister: deal 1d4 damage to it and each enemy beside it, rolled for each.'
        : g.status(me, 'loaded-grapple')
          ? 'Grapple Canister: it has 1d3-1 less mana on its next turn.'
          : 'Fire the loaded canister. Nothing is loaded.',
    }),
    blocked: (g, me) => (g.status(me, 'loaded-fire') || g.status(me, 'loaded-grapple') ? null : 'Nothing is loaded.'),
    play: (g, me, target) => {
      const t = target!
      if (g.status(me, 'loaded-fire')) {
        g.removeStatus(me, 'loaded-fire')
        for (const f of [t, ...g.adjacent(t)]) g.damage(me, f, '1d4')
      } else if (g.status(me, 'loaded-grapple')) {
        g.removeStatus(me, 'loaded-grapple')
        const lost = g.roll('1d3-1')
        if (lost > 0) g.addStatus(t, 'grappled', { stacks: lost, source: me })
        else g.log(`The grapple slips off ${t.name}.`)
      }
    },
  },
  {
    // The turn starts over without losing Block; the new hand plays itself once, in order.
    id: 'jesus-take-the-wheel',
    name: 'Jesus Take the Wheel',
    type: 'skill',
    cost: 1,
    costs: { prayers: 2 },
    target: 'none',
    art: 'wheel',
    text: 'Start your turn over: full mana, a new hand. Then each card plays itself, while mana and resources last.',
    play: (g, me) => {
      g.log(`${me.name} starts the turn over.`)
      g.redraw(me)
      me.mana = me.maxMana
      for (const card of [...me.hand]) if (card.cardId !== 'jesus-take-the-wheel') g.autoplay(me, card)
    },
  },
  {
    id: 'get-up',
    name: 'Get Up, You Pansy',
    type: 'skill',
    cost: 1,
    costs: { prayers: 2 },
    target: 'downed',
    art: 'hand',
    text: 'Someone who is down gets back up with 1d5 HP.',
    play: (g, _me, target) => void g.heal(target!, '1d5'),
  },
  {
    // Lasts until your next turn.
    id: 'suppressing-fire',
    name: 'Suppressing Fire',
    type: 'skill',
    cost: 3,
    target: 'opponent',
    art: 'bullets',
    text: 'Until your next turn, when it or an enemy beside it plays a card on your side, roll to hit it for 1d10.',
    play: (g, me, target) => {
      for (const f of [target!, ...g.adjacent(target!)]) g.addStatus(f, 'suppressed', { key: me.id, source: me, until: me })
    },
  },
  { id: 'shoot', name: 'Shoot', type: 'attack', target: 'opponent', roll: true, art: 'gun', text: 'Deal 1d6 damage.', play: (g, me, target) => void g.attack(me, target!, '1d6') },

  // Bodymod. None of its cards roll to hit, so its attack modifier matters only for cards an agent adds.
  {
    id: 'punch-sequence',
    name: 'Punch Sequence',
    type: 'attack',
    target: 'opponent',
    art: 'fist',
    text: 'Deal 1d3 damage 3 times.',
    // A fighter who goes down partway, as to Trojan's answer, stops.
    play: (g, me, target) => {
      for (let i = 0; i < 3 && me.hp > 0; i++) g.damage(me, target!, '1d3')
    },
  },
  {
    id: 'overheat',
    name: 'Overheat',
    type: 'skill',
    target: 'none',
    art: 'heat',
    text: '+1 to hit. Shuffle 2 Cooldowns into your draw pile.',
    play: (g, me) => {
      g.gain(me, 'attack', 1)
      g.addCard(me, 'cooldown', 'draw')
      g.addCard(me, 'cooldown', 'draw')
    },
  },
  { id: 'cooldown', name: 'Cooldown', type: 'skill', cost: 1, target: 'none', consumable: true, art: 'snow', text: '-1 to hit.', play: (g, me) => g.gain(me, 'attack', -1) },
  {
    id: 'shield-stance',
    name: 'Shield Stance',
    type: 'skill',
    target: 'none',
    art: 'shield',
    text: '+5 AP, -5 to hit.',
    play: (g, me) => {
      g.gain(me, 'ap', 5)
      g.gain(me, 'attack', -5)
    },
  },
  {
    id: 'aggro-stance',
    name: 'Aggro Stance',
    type: 'skill',
    target: 'none',
    art: 'claws',
    text: '-5 AP, +5 to hit.',
    play: (g, me) => {
      g.gain(me, 'ap', -5)
      g.gain(me, 'attack', 5)
    },
  },

  // Seeber (with System Collapse and Trojan above).
  { id: 'tool-call', name: 'Tool Call', type: 'skill', target: 'ally', art: 'wrench', text: 'Give 1d4 Block.', play: (g, _me, target) => void g.block(target!, '1d4') },
  {
    // Lasts until your next turn.
    id: 'intercept-query',
    name: 'Intercept Query',
    type: 'skill',
    cost: 1,
    target: 'ally',
    art: 'net',
    text: 'Until your next turn, Threads put on an ally land on you instead.',
    targets: (g, me) => g.allies(me).filter((f) => f !== me),
    play: (g, me, target) => void g.addStatus(target!, 'intercept', { key: me.id, source: me, until: me }),
  },
  {
    id: 'loopback',
    name: 'Loopback',
    type: 'skill',
    target: 'opponent',
    art: 'loop',
    text: 'Take 1d3-1 damage. Pass every Thread on you to an enemy.',
    blocked: (g, me) => (g.stacks(me, 'thread') ? null : 'No Threads to pass on.'),
    play: (g, me, target) => {
      g.damage(me, me, '1d3-1', { unshared: true })
      const threads = g.stacks(me, 'thread')
      g.removeStatus(me, 'thread')
      g.addThreads(me, target!, threads)
    },
  },

  // VC.
  {
    // Lasts until your next turn.
    id: 'hedge',
    name: 'Hedge',
    type: 'skill',
    target: 'none',
    art: 'chart',
    text: 'Until your next turn, damage you take is split evenly with the allies beside you, rounded down.',
    play: (g, me) => void g.addStatus(me, 'hedge', { until: me }),
  },
  {
    id: 'board-meeting',
    name: 'Board Meeting',
    type: 'attack',
    target: 'none',
    hostile: true,
    art: 'coins',
    text: 'Deal 1d3 damage to a random enemy, 4 times.',
    play: (g, me) => {
      for (let i = 0; i < 4 && me.hp > 0; i++) {
        const target = g.pick(g.opponents(me))
        if (target) g.damage(me, target, '1d3')
      }
    },
  },
]

const STATUSES: StatusDef[] = [
  {
    id: 'thread',
    name: 'Threads',
    text: (s, g) => {
      const holder = g.fighters.find((f) => f.statuses.includes(s))
      return `${s.stacks}${holder ? ` of ${holder.cores}` : ''} Threads. Short deals damage for each; System Collapse grows with them, and collapses it when they fill its cores.`
    },
  },
  { id: 'collapsed', name: 'Collapsed', stack: 'one', text: 'Takes double damage for the rest of the fight.', damageTaken: (_g, _me, _s, amount) => amount * 2 },
  {
    id: 'discourse',
    name: 'Discourse',
    text: (s) => `Discourse ${s.stacks}. Above half its HP, Based Sauren Lanchez gets a Honeypot of one of its cards each turn; above all its HP, a Psyop.`,
  },
  {
    id: 'grappled',
    name: 'Grappled',
    text: (s) => `${s.stacks} less mana on its next turn.`,
    onTurnStart: (g, me, s) => {
      const lost = Math.min(me.mana, s.stacks)
      me.mana -= lost
      g.log(`${me.name} is grappled: ${lost} less mana this turn.`)
      g.removeStatus(me, 'grappled')
    },
  },
  {
    id: 'baited',
    name: 'Baited',
    stack: 'one',
    text: 'No mana on its next turn.',
    onTurnStart: (g, me) => {
      me.mana = 0
      g.log(`${me.name} took the bait: no mana this turn.`)
      g.removeStatus(me, 'baited')
    },
  },
  {
    id: 'crafting',
    name: 'Crafting',
    good: true,
    text: (s) => `Gains ${s.stacks} ${s.stacks === 1 ? 'Tweet' : 'Tweets'} at the end of this turn.`,
    onTurnEnd: (g, me, s) => {
      g.gain(me, 'tweets', s.stacks)
      g.removeStatus(me, 'crafting')
    },
  },
  {
    id: 'motte',
    name: 'Motte',
    stack: 'one',
    good: true,
    text: '+4 to hit Anonymouse.',
    toHit: (_g, me, s, attacker, target) => (attacker === me && target.id === s.data?.against ? 4 : 0),
  },
  {
    id: 'replyguy',
    name: 'Replyguy',
    stack: 'one',
    text: (s, g) => `-4 to hit ${g.fighter(s.data?.against)?.name ?? 'someone'}.`,
    toHit: (_g, me, s, attacker, target) => (attacker === me && target.id === s.data?.against ? -4 : 0),
  },
  {
    id: 'packet-redirect',
    name: 'Packet Redirect',
    stack: 'one',
    good: true,
    text: (s, g) => `Takes half the damage it would; ${g.fighter(s.source)?.name ?? 'its redirector'} takes the rest.`,
    share: (g, me, s, amount) => {
      const redirector = g.fighter(s.source)
      if (!redirector || redirector.hp <= 0 || redirector === me) return null
      const half = Math.floor(amount / 2)
      return [
        { to: me, amount: half },
        { to: redirector, amount: amount - half },
      ]
    },
  },
  {
    id: 'load-balancer',
    name: 'Load Balancer',
    stack: 'one',
    text: 'Takes 1.5x damage, but heals half the damage of each attack that misses it.',
    damageTaken: (_g, _me, _s, amount) => Math.floor(amount * 1.5),
    onMissed: (g, me, _s, _attacker, damage) => void g.heal(me, Math.floor(damage() / 2)),
  },
  {
    id: 'trojan-payload',
    name: 'Trojan: Payload',
    good: true,
    text: (s) => `Deals ${s.stacks === 1 ? '1d10' : `${s.stacks} × 1d10`} damage back to any enemy that damages it.`,
    onDamaged: (g, me, s, _lost, from) => {
      if (!from || from.side === me.side) return
      for (let i = 0; i < s.stacks; i++) g.damage(me, from, '1d10', { reaction: true })
    },
  },
  {
    id: 'trojan-backdoor',
    name: 'Trojan: Backdoor',
    good: true,
    text: (s) => `Puts ${s.stacks === 1 ? 'a Thread' : `${s.stacks} Threads`} on any enemy that damages it.`,
    onDamaged: (g, me, s, _lost, from) => {
      if (from && from.side !== me.side) g.addThreads(me, from, s.stacks)
    },
  },
  {
    id: 'intercept',
    name: 'Intercepted',
    stack: 'one',
    good: true,
    text: (s, g) => `Threads put on it land on ${g.fighter(s.source)?.name ?? 'its interceptor'} instead.`,
    takesThreads: (g, _me, s) => g.fighter(s.source),
  },
  { id: 'loaded-fire', name: 'Fire Canister', good: true, stack: 'one', text: 'Loaded: Fire Launcher deals 1d4 damage to its target and each enemy beside it.' },
  { id: 'loaded-grapple', name: 'Grapple Canister', good: true, stack: 'one', text: 'Loaded: Fire Launcher takes 1d3-1 mana from its target’s next turn.' },
  {
    id: 'suppressed',
    name: 'Suppressed',
    stack: 'one',
    text: (s, g) => `${g.fighter(s.source)?.name ?? 'Someone'} rolls to hit it for 1d10 whenever it plays a card on their side.`,
    onPlayed: (g, me, s, card) => {
      const shooter = g.fighter(s.source)
      if (!g.isHostile(card) || !shooter || shooter.hp <= 0 || me.hp <= 0) return
      g.log(`${shooter.name}'s Suppressing Fire!`)
      g.attack(shooter, me, '1d10')
    },
  },
  {
    id: 'hedge',
    name: 'Hedge',
    good: true,
    stack: 'one',
    text: 'Damage it takes is split evenly with the allies beside it, rounded down.',
    share: (g, me, _s, amount) => {
      const near = g.adjacent(me)
      if (!near.length) return null
      const each = Math.floor(amount / (near.length + 1))
      return [me, ...near].map((to) => ({ to, amount: each }))
    },
  },
  {
    // Based Sauren Lanchez's passive.
    id: 'honeypots',
    name: 'Honeypots',
    hidden: true,
    text: 'Each turn, a Honeypot for every enemy whose Discourse is above half its HP.',
    onTurnStart: (g, me) => {
      for (const enemy of g.opponents(me)) {
        const discourse = g.stacks(enemy, 'discourse')
        if (discourse * 2 <= enemy.hp) continue
        const copy = g.pick(enemy.hand)
        if (!copy) continue
        const psyop = discourse > enemy.hp
        g.addCard(me, 'honeypot', 'hand', { enemy: enemy.id, copy: copy.cardId, psyop })
        g.log(`${me.name} gets a ${psyop ? 'Psyop' : 'Honeypot'} for ${enemy.name}.`)
      }
    },
  },
  {
    // Kelvin Bardo's passive.
    id: 'subscribers',
    name: 'Subscribers',
    hidden: true,
    text: 'Threads: one for every 10 Subscribers, at the start of a fight, and all back after dealing a target its max HP at once.',
    onStart: (_g, me) => {
      me.res.threads = fullThreads(me)
    },
    onDealt: (g, me, _s, target, amount) => {
      if (amount < target.maxHp || (me.res.threads ?? 0) >= fullThreads(me)) return
      me.res.threads = fullThreads(me)
      g.fx(me, 'status', undefined, 'Threads back')
      g.log(`${me.name} dealt ${target.name} its max HP at once, and gets every Thread back.`)
    },
  },
]

const FIGHTERS: FighterDef[] = [
  {
    id: 'sauren',
    name: 'Based Sauren Lanchez',
    kind: 'character',
    maxHp: 10,
    ap: 10,
    attack: 0,
    cores: 3,
    mana: 3,
    res: { tweets: 0 },
    deck: ['bailey', 'motte', ...copies(4, 'shitpost'), 'ragebait', 'bad-faith-dialog'],
    statuses: ['honeypots'],
    companions: ['anonymouse'],
    look: 'sauren',
    hue: 268,
    blurb: 'Fights beside Anonymouse, a robot mouse (10 HP, AP 10, +9 to hit). Each turn, gets a Honeypot for every enemy whose Discourse is above half its HP: one of its cards, to play as it, which takes its mana for its next turn.',
  },
  { id: 'anonymouse', name: 'Anonymouse', kind: 'companion', maxHp: 10, ap: 10, attack: 9, cores: 0, mana: 0, deck: [], look: 'mouse', hue: 190 },
  {
    id: 'kelvin',
    name: 'Kelvin Bardo',
    kind: 'character',
    maxHp: 20,
    ap: 10,
    attack: 0,
    cores: 10,
    mana: 3,
    res: { subscribers: 37, threads: 0 },
    deck: ['packet-redirect', 'load-balancer', 'query', 'system-collapse', ...copies(4, 'trojan'), 'short'],
    statuses: ['subscribers'],
    look: 'kelvin',
    hue: 150,
    blurb: 'Starts each fight with a Thread for every 10 Subscribers, for Query to spend. Dealing a target its max HP at once gets them all back.',
  },
  {
    id: 'levitica',
    name: 'Levitica Bones',
    kind: 'character',
    maxHp: 15,
    ap: 10,
    attack: 0,
    cores: 0,
    mana: 3,
    res: { prayers: 0 },
    deck: ['pray', ...copies(3, 'load-grapple'), ...copies(3, 'load-fire'), 'fire-launcher', 'jesus-take-the-wheel', 'get-up', 'suppressing-fire', ...copies(6, 'shoot')],
    look: 'levitica',
    hue: 28,
    blurb: 'Loads Grapple and Fire Canisters into her launcher, and saves up Prayers for a miracle.',
  },
  { id: 'bodymod-1', name: 'Bodymod', kind: 'enemy', level: 1, maxHp: 10, ap: 10, attack: 0, cores: 0, mana: 3, deck: [...copies(4, 'punch-sequence'), ...copies(4, 'overheat'), 'shield-stance', 'aggro-stance'], look: 'bodymod', hue: 355 },
  { id: 'seeber-1', name: 'Seeber', kind: 'enemy', level: 1, maxHp: 10, ap: 10, attack: 0, cores: 20, mana: 3, deck: [...copies(4, 'tool-call'), 'intercept-query', 'loopback', 'system-collapse', ...copies(4, 'trojan')], look: 'seeber', hue: 205 },
  {
    id: 'sewer-christian-1',
    name: 'Sewer Christian',
    kind: 'enemy',
    level: 1,
    maxHp: 10,
    ap: 10,
    attack: 0,
    cores: 3,
    mana: 3,
    deck: ['suppressing-fire', ...copies(6, 'shoot'), ...copies(3, 'load-grapple'), ...copies(3, 'load-fire'), 'fire-launcher'],
    look: 'sewer',
    hue: 95,
  },
  { id: 'vc-1', name: 'VC', kind: 'enemy', level: 1, maxHp: 10, ap: 10, attack: 0, cores: 3, mana: 3, deck: [...copies(4, 'hedge'), ...copies(4, 'board-meeting')], look: 'vc', hue: 48 },
]

const RESOURCES: ResourceDef[] = [
  { id: 'tweets', name: 'Tweets', text: 'Bad Faith Dialog spends them. Kept from turn to turn.' },
  { id: 'prayers', name: 'Prayers', text: 'Jesus Take the Wheel and Get Up, You Pansy spend them. Kept from turn to turn.' },
  { id: 'threads', name: 'Threads', text: 'Query spends them. Back to full after dealing a target its max HP at once.' },
  { id: 'subscribers', name: 'Subscribers', text: 'A Thread for every 10, at the start of a fight.' },
]

export const BUILT_IN = { cards: CARDS, statuses: STATUSES, fighters: FIGHTERS, resources: RESOURCES }
