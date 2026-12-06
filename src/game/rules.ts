// The rules that every card and status is written against: the `g` their scripts get. One Game
// is made for each action, around the fight it changes. Built-in cards (content.ts) and the cards
// an agent adds to a room (library.ts) use the same methods, so this is the API agents script
// against: see .agents/skills/adding-live-cards.

import type { CardInstance, Combat, Fighter, Fx, Side, Status } from './combat.ts'
import { die, roll, shuffle, type Rng } from './dice.ts'
import { message, resourceName, type Answer, type CardDef, type Choice, type Library } from './library.ts'

const LOG_KEPT = 150
const FX_KEPT = 60
/** A hand is this many cards, drawn as its owner's turn ends (and as the fight starts). */
export const HAND_SIZE = 5
/** The most cards a hand holds: more drawn or made go to the discard pile. */
export const MAX_HAND = 10
/** The most damage one hit deals: System Collapse can roll numbers too large to show. */
const MOST_DAMAGE = 999_999

/** A whole number of damage, from 0 to the most: none for what is not a number. */
function whole(n: number): number {
  return Number.isFinite(n) ? Math.min(MOST_DAMAGE, Math.max(0, Math.floor(n))) : Number.isNaN(n) ? 0 : MOST_DAMAGE
}

export interface AttackRoll {
  hit: boolean
  crit: boolean
  /** The d20's face. */
  d20: number
  /** The d20 plus every bonus. */
  total: number
}

export interface StatusOptions {
  /** How many stacks: 1 if not said. */
  stacks?: number
  /** Who put it there. */
  source?: Fighter | null
  /** It ends when this fighter's next turn begins. */
  until?: Fighter | null
  /** Tells apart statuses of one kind, such as a to-hit bonus against one fighter and against another. */
  key?: string
  /** Plain data only (it is saved as JSON). */
  data?: Record<string, unknown>
}

export interface DamageOptions {
  /** Doubled, from a natural 20. */
  crit?: boolean
  /** Damage dealt in reaction to damage, which no further reactions answer (so two Trojans do not go back and forth). */
  reaction?: boolean
  /** Not shared out by Hedge, Packet Redirect, or the like. */
  unshared?: boolean
}

export type Pile = 'hand' | 'draw' | 'discard' | 'graveyard'

export class Game {
  readonly combat: Combat
  readonly lib: Library
  readonly rng: Rng

  constructor(combat: Combat, lib: Library, rng: Rng) {
    this.combat = combat
    this.lib = lib
    this.rng = rng
  }

  // Who is who.

  /** Everyone in the fight, down or not, in the order the field shows them: by turn order, each with its companions after it. */
  get fighters(): Fighter[] {
    return this.combat.fighters
  }

  /** Whoever is taking their turn. */
  get active(): Fighter {
    return this.fighter(this.combat.order[this.combat.turn])!
  }

  get round(): number {
    return this.combat.round
  }

  fighter(id: unknown): Fighter | undefined {
    return this.combat.fighters.find((f) => f.id === id)
  }

  isDown(f: Fighter): boolean {
    return f.hp <= 0
  }

  /** The living fighters on the other side. */
  opponents(f: Fighter): Fighter[] {
    return this.combat.fighters.filter((o) => o.side !== f.side && o.hp > 0)
  }

  /** The living fighters on f's side, f among them. */
  allies(f: Fighter): Fighter[] {
    return this.combat.fighters.filter((o) => o.side === f.side && o.hp > 0)
  }

  /** The living fighters just before and after f among its own side, as the field shows them (by turn order). */
  adjacent(f: Fighter): Fighter[] {
    const line = this.combat.fighters.filter((o) => o.side === f.side && (o.hp > 0 || o === f))
    const at = line.indexOf(f)
    return [line[at - 1], line[at + 1]].filter((o): o is Fighter => !!o && o.hp > 0)
  }

  /** The companion of this kind that came into the fight with owner, such as Anonymouse, down or not. */
  companion(owner: Fighter, defId: string): Fighter | undefined {
    return this.combat.fighters.find((f) => f.owner === owner.id && f.defId === defId)
  }

  // Chance.

  /** Rolls dice, such as "1d6", "2d4+1", or "1d3-1", or takes a number as it is. Never below 0. */
  roll(dice: string | number): number {
    return roll(dice, this.rng).total
  }

  d20(): number {
    return die(20, this.rng)
  }

  pick<T>(items: readonly T[]): T | undefined {
    return items.length ? items[Math.floor(this.rng() * items.length)] : undefined
  }

  chance(p: number): boolean {
    return this.rng() < p
  }

  shuffle<T>(items: T[]): T[] {
    return shuffle(items, this.rng)
  }

  // Attacks and damage.

  /**
   * Rolls to hit: a d20 plus the attacker's attack modifier, any bonus, and what statuses add,
   * against the target's AP. It hits when it reaches the AP; a natural 20 always hits, as a critical hit.
   */
  attackRoll(attacker: Fighter, target: Fighter, bonus = 0): AttackRoll {
    const d20 = this.d20()
    let total = d20 + attacker.attack + bonus
    for (const f of new Set([attacker, target])) {
      for (const s of [...f.statuses]) total += this.lib.status(s.id).toHit?.(this, f, s, attacker, target) ?? 0
    }
    const crit = d20 === 20
    const hit = crit || total >= target.ap
    const sum = total === d20 ? `${d20}` : `${d20} ${total > d20 ? '+' : '-'} ${Math.abs(total - d20)} = ${total}`
    this.log(`${attacker.name} rolls to hit ${target.name}: ${sum} against AP ${target.ap}, ${crit ? 'a natural 20: critical hit!' : hit ? 'a hit.' : 'a miss.'}`)
    this.fx(target, 'roll', d20, crit ? 'Critical!' : hit ? 'Hit' : 'Miss')
    return { hit, crit, d20, total }
  }

  /**
   * An attack that rolls to hit, then deals damage on a hit, doubled on a critical hit. damage is
   * dice, a number, or a function that works it out. Returns the roll and the HP it took.
   */
  attack(attacker: Fighter, target: Fighter, damage: string | number | (() => number), options: { bonus?: number } = {}): AttackRoll & { dealt: number } {
    const amount = () => (typeof damage === 'function' ? damage() : this.roll(damage))
    const result = this.attackRoll(attacker, target, options.bonus)
    if (!result.hit) {
      for (const s of [...target.statuses]) this.lib.status(s.id).onMissed?.(this, target, s, attacker, amount)
      return { ...result, dealt: 0 }
    }
    return { ...result, dealt: this.damage(attacker, target, amount(), { crit: result.crit }) }
  }

  /**
   * Deals damage from source (null for none) to target: dice or a number, doubled on a critical
   * hit, changed by the target's statuses, perhaps shared out among others, then taken from Block
   * before HP. Returns the HP lost, by everyone who took a share.
   */
  damage(source: Fighter | null, target: Fighter, amount: string | number, options: DamageOptions = {}): number {
    return this.deal(source, target, amount, options, false)
  }

  /** damage(), and for a share passed on from someone else: changed by its taker's statuses, but not shared again or counted as dealt again. */
  private deal(source: Fighter | null, target: Fighter, amount: string | number, options: DamageOptions, passed: boolean): number {
    if (target.hp <= 0) return 0
    let n = this.roll(amount)
    if (options.crit) n *= 2
    for (const s of [...target.statuses]) n = this.lib.status(s.id).damageTaken?.(this, target, s, n, source) ?? n
    n = whole(n)
    if (source && !passed) for (const s of [...source.statuses]) this.lib.status(s.id).onDealt?.(this, source, s, target, n)
    if (!options.unshared && !passed) {
      for (const s of [...target.statuses]) {
        const shares = this.lib.status(s.id).share?.(this, target, s, n, source)
        if (!shares) continue
        const split = shares.map((share) => ({ to: share.to, amount: whole(share.amount) }))
        this.log(`${target.name}'s ${this.lib.status(s.id).name} shares out ${n} damage: ${split.map((share) => `${share.amount} to ${share.to.name}`).join(', ')}.`)
        let lost = 0
        for (const share of split) {
          lost += share.to === target ? this.hurt(target, share.amount, source, options) : this.deal(source, share.to, share.amount, { reaction: options.reaction }, true)
        }
        return lost
      }
    }
    return this.hurt(target, n, source, options)
  }

  /** Takes damage from Block, then HP, and answers it with the statuses that react to damage. */
  private hurt(who: Fighter, amount: number, from: Fighter | null, options: DamageOptions): number {
    if (who.hp <= 0) return 0
    const blocked = Math.min(who.block, amount)
    who.block -= blocked
    const lost = Math.min(who.hp, amount - blocked)
    who.hp -= lost
    this.fx(who, 'damage', amount - blocked, blocked && blocked === amount ? 'Blocked' : undefined)
    const note = blocked ? (blocked === amount ? `blocks all ${amount} damage` : `blocks ${blocked} and takes ${amount - blocked} damage`) : `takes ${amount} damage`
    this.log(`${who.name} ${note}${options.crit ? ' (doubled)' : ''}.`)
    if (lost > 0 && !options.reaction) {
      for (const s of [...who.statuses]) if (who.statuses.includes(s)) this.lib.status(s.id).onDamaged?.(this, who, s, lost, from)
    }
    if (who.hp <= 0 && lost > 0) this.log(`${who.name} ${who.side === 'enemies' ? 'is defeated' : 'is down'}.`)
    return lost
  }

  /** Restores HP, up to the maximum: also to someone who is down, who gets back up. Returns how much. */
  heal(target: Fighter, amount: string | number): number {
    const was = target.hp
    target.hp = Math.min(target.maxHp, target.hp + this.roll(amount))
    const healed = target.hp - was
    if (healed > 0) {
      this.fx(target, 'heal', healed)
      this.log(was <= 0 ? `${target.name} gets back up with ${healed} HP.` : `${target.name} heals ${healed}.`)
    }
    return healed
  }

  /** Gives Block, which takes damage before HP and lasts until its owner's next turn. Returns how much. */
  block(target: Fighter, amount: string | number): number {
    const gained = this.roll(amount)
    target.block += gained
    if (gained > 0) this.fx(target, 'block', gained)
    this.log(`${target.name} gains ${gained} Block.`)
    return gained
  }

  // Stats and resources.

  /**
   * Adds to a stat or resource (a negative amount takes away): "mana", "maxMana", "ap", "attack"
   * (the attack modifier), "maxHp", "cores", or any other name, kept in f.res, such as "prayers".
   * None goes below 0, except ap and attack.
   */
  gain(f: Fighter, what: string, amount: number) {
    amount = Number.isFinite(amount) ? Math.trunc(amount) : 0
    if (!amount) return
    const signed = `${amount > 0 ? '+' : ''}${amount}`
    switch (what) {
      case 'mana':
        f.mana = Math.max(0, f.mana + amount)
        this.fx(f, 'mana', amount)
        return this.log(`${f.name} ${amount > 0 ? 'gains' : 'loses'} ${Math.abs(amount)} mana.`)
      case 'maxMana':
      case 'cores':
        f[what] = Math.max(0, f[what] + amount)
        return this.log(`${f.name}: ${signed} ${what === 'cores' ? 'cores' : 'mana a turn'}.`)
      case 'maxHp':
        f.maxHp = Math.max(1, f.maxHp + amount)
        f.hp = Math.min(f.hp, f.maxHp)
        return this.log(`${f.name}: ${signed} max HP.`)
      case 'ap':
      case 'attack':
        f[what] += amount
        this.fx(f, 'status', undefined, `${signed} ${what === 'ap' ? 'AP' : 'to hit'}`)
        return this.log(`${f.name}: ${signed} ${what === 'ap' ? 'AP' : 'to hit'} (now ${f[what]}).`)
      default:
        f.res[what] = Math.max(0, (f.res[what] ?? 0) + amount)
        this.fx(f, 'status', undefined, `${signed} ${resourceName(what, Math.abs(amount))}`)
        return this.log(`${f.name} ${amount > 0 ? 'gains' : 'loses'} ${Math.abs(amount)} ${resourceName(what, Math.abs(amount))}.`)
    }
  }

  /** Takes mana or a resource if f has enough: whether it did. */
  spend(f: Fighter, what: string, amount: number): boolean {
    const has = what === 'mana' ? f.mana : (f.res[what] ?? 0)
    if (has < amount) return false
    if (what === 'mana') f.mana -= amount
    else f.res[what] = has - amount
    return true
  }

  // Statuses.

  /** Puts a status on target, or adds to the one there (by its stack rule). Returns it. */
  addStatus(target: Fighter, id: string, options: StatusOptions = {}): Status {
    const def = this.lib.status(id)
    const stacks = options.stacks ?? 1
    let s = target.statuses.find((x) => x.id === id && x.key === options.key)
    if (s) {
      s.stacks = def.stack === 'one' ? 1 : def.stack === 'max' ? Math.max(s.stacks, stacks) : s.stacks + stacks
      if (options.source) s.source = options.source.id
      if (options.until) s.until = options.until.id
      if (options.data) s.data = { ...s.data, ...options.data }
    } else {
      s = { id, stacks: def.stack === 'one' ? 1 : stacks }
      if (options.key !== undefined) s.key = options.key
      if (options.source) s.source = options.source.id
      if (options.until) s.until = options.until.id
      if (options.data) s.data = options.data
      target.statuses.push(s)
    }
    if (s.stacks <= 0) {
      this.removeStatus(target, id, options.key)
      return s
    }
    if (!def.hidden) {
      this.fx(target, 'status', undefined, def.name)
      this.log(`${target.name}: ${def.name}${def.stack === 'one' ? '' : ` ${s.stacks}`}.`)
    }
    return s
  }

  /** Takes a status off: only the one of this key, if a key is given. */
  removeStatus(target: Fighter, id: string, key?: string) {
    target.statuses = target.statuses.filter((s) => s.id !== id || (key !== undefined && s.key !== key))
  }

  status(target: Fighter, id: string, key?: string): Status | undefined {
    return target.statuses.find((s) => s.id === id && (key === undefined || s.key === key))
  }

  /** The stacks of a status: of every one of that id, if no key is given. */
  stacks(target: Fighter, id: string, key?: string): number {
    return target.statuses.filter((s) => s.id === id && (key === undefined || s.key === key)).reduce((sum, s) => sum + s.stacks, 0)
  }

  /** Ends the statuses that last until this fighter's next turn, as its turn comes round. */
  expire(f: Fighter) {
    for (const fighter of this.combat.fighters) fighter.statuses = fighter.statuses.filter((s) => s.until !== f.id)
  }

  /** Who would get the Threads put on target (someone may intercept them), and how many more that one can hold: no more than its cores. */
  threadRoom(target: Fighter): { to: Fighter; room: number } {
    let to = target
    for (const s of [...target.statuses]) {
      const instead = this.lib.status(s.id).takesThreads?.(this, target, s)
      if (instead && instead.hp > 0) {
        to = instead
        break
      }
    }
    return { to, room: Math.max(0, to.cores - this.stacks(to, 'thread')) }
  }

  /** Puts Thread debuffs on target, from by, or on whoever intercepts them. Returns how many it got. */
  addThreads(by: Fighter | null, target: Fighter, count: number): number {
    const { to, room } = this.threadRoom(target)
    if (to !== target) this.log(`${to.name} intercepts the Threads meant for ${target.name}.`)
    const added = Math.min(room, count)
    if (added > 0) this.addStatus(to, 'thread', { stacks: added, source: by })
    if (added < count) this.log(`${to.name} has no room for ${count - added === 1 ? 'a Thread' : `${count - added} Threads`} (${to.cores} ${to.cores === 1 ? 'core' : 'cores'}).`)
    return added
  }

  // Cards.

  /** A new copy of a card, made in the fight. data is plain data the card's hooks read, such as the enemies a Replyguy is for. */
  makeCard(cardId: string, data?: Record<string, unknown>): CardInstance {
    const card: CardInstance = { uid: `made#${++this.combat.made}`, cardId }
    if (data) card.data = data
    return card
  }

  /**
   * Makes a card and puts it in f's hand, shuffles it into the draw pile, or puts it on the discard
   * pile. A card that does not fit in a full hand goes to the discard pile; an ephemeral one is gone.
   */
  addCard(f: Fighter, cardId: string, to: 'hand' | 'draw' | 'discard' = 'hand', data?: Record<string, unknown>): CardInstance {
    const card = this.makeCard(cardId, data)
    if (to === 'hand' && f.hand.length < MAX_HAND) f.hand.push(card)
    else if (to === 'draw') f.draw.splice(Math.floor(this.rng() * (f.draw.length + 1)), 0, card)
    else (to === 'hand' && this.lib.card(cardId).ephemeral ? f.graveyard : f.discard).push(card)
    return card
  }

  /** Draws cards into f's hand, shuffling the discard pile into the draw pile when it runs out. Returns those drawn. */
  draw(f: Fighter, count: number): CardInstance[] {
    const drawn: CardInstance[] = []
    for (let i = 0; i < count && f.hand.length < MAX_HAND; i++) {
      if (f.draw.length === 0) {
        if (f.discard.length === 0) break
        f.draw = this.shuffle(f.discard.splice(0))
      }
      const card = f.draw.pop()!
      f.hand.push(card)
      drawn.push(card)
    }
    return drawn
  }

  /** Discards f's hand (ephemeral cards go to the graveyard) and draws a new one. */
  redraw(f: Fighter) {
    for (const card of f.hand.splice(0)) (this.lib.card(card.cardId).ephemeral ? f.graveyard : f.discard).push(card)
    this.draw(f, HAND_SIZE)
  }

  /** Moves a card that f has, from wherever it is, to a pile. */
  move(f: Fighter, card: CardInstance, to: Pile) {
    for (const pile of [f.hand, f.draw, f.discard, f.graveyard]) {
      const at = pile.indexOf(card)
      if (at >= 0) pile.splice(at, 1)
    }
    f[to].push(card)
  }

  // Playing cards.

  /** A card's mana cost for me, now. */
  costOf(me: Fighter, card: CardInstance): number {
    const def = this.lib.card(card.cardId)
    return def.costNow?.(this, me, card) ?? def.cost ?? 1
  }

  /** Whom the card may be played on now, or null when it needs nobody. */
  targetsOf(me: Fighter, card: CardInstance): Fighter[] | null {
    const def = this.lib.card(card.cardId)
    if (def.targets) return def.targets(this, me, card)
    switch (def.target) {
      case 'none':
        return null
      case 'opponent':
        return this.opponents(me)
      case 'ally':
        return this.allies(me)
      case 'any':
        return this.fighters.filter((f) => f.hp > 0)
      case 'downed':
        return this.fighters.filter((f) => f.hp <= 0)
    }
  }

  /** Why me cannot play this card now, if it cannot: its costs (mana too, unless mana is false), what the card itself says, and whom it could go to. */
  whyNot(me: Fighter, card: CardInstance, mana = true): string | null {
    const def = this.lib.card(card.cardId)
    if (me.hp <= 0) return `${me.name} is down.`
    if (mana && this.costOf(me, card) > me.mana) return 'Not enough mana.'
    for (const [what, amount] of Object.entries(def.costs ?? {})) {
      if ((me.res[what] ?? 0) < amount) return `It takes ${amount} ${resourceName(what, amount)}.`
    }
    const blocked = def.blocked?.(this, me, card)
    if (blocked) return blocked
    const allowed = this.targetsOf(me, card)
    if (allowed && allowed.length === 0) return 'There is nobody to play it on.'
    return null
  }

  /** Whether a card is aimed at its player's enemies, for Suppressing Fire. Cards that target an opponent are. */
  isHostile(def: CardDef): boolean {
    return def.hostile ?? def.target === 'opponent'
  }

  /** Pays for a card and plays it from me's hand: on target, with what was chosen. The caller has checked that it may. */
  play(me: Fighter, card: CardInstance, target: Fighter | null, choice: Answer | null) {
    const def = this.lib.card(card.cardId)
    me.mana -= this.costOf(me, card)
    for (const [what, amount] of Object.entries(def.costs ?? {})) me.res[what] = (me.res[what] ?? 0) - amount
    this.resolve(me, card, target, choice)
  }

  /**
   * Plays a card from me's hand on a random target, with a random choice, as Honeypot does when
   * its owner's turn ends and Jesus Take the Wheel does with a whole hand. free plays it without
   * paying. Returns whether it played: not when it cannot be played, or paid for.
   */
  autoplay(me: Fighter, card: CardInstance, free = false): boolean {
    if (!me.hand.includes(card) || this.whyNot(me, card, !free)) return false
    const def = this.lib.card(card.cardId)
    const allowed = this.targetsOf(me, card)
    const target = allowed ? this.pick(allowed)! : null
    const spec = def.choice?.(this, me, target, card) ?? null
    const choice = spec ? this.randomAnswer(spec) : null
    this.log(`${me.name}'s ${this.faceName(me, card)} plays itself.`)
    if (free) this.resolve(me, card, target, choice)
    else this.play(me, card, target, choice)
    return true
  }

  /** Takes the card out of the hand, plays it, and puts it on its pile (unless it moved itself). */
  private resolve(me: Fighter, card: CardInstance, target: Fighter | null, choice: Answer | null) {
    const def = this.lib.card(card.cardId)
    const at = me.hand.indexOf(card)
    if (at >= 0) me.hand.splice(at, 1)
    this.log(`${me.name} plays ${this.faceName(me, card)}${target && target !== me ? ` on ${target.name}` : ''}.`)
    try {
      def.play(this, me, target, choice, card)
    } catch (error) {
      throw new Error(`${def.name} failed: ${message(error)}`)
    }
    if (![me.hand, me.draw, me.discard, me.graveyard].some((pile) => pile.includes(card))) {
      ;(def.ephemeral || def.consumable ? me.graveyard : me.discard).push(card)
    }
    for (const s of [...me.statuses]) if (me.statuses.includes(s)) this.lib.status(s.id).onPlayed?.(this, me, s, def, target, choice, card)
    this.settle()
  }

  /** The name on a card in me's hand, which may differ from its card's (a Honeypot's). */
  faceName(me: Fighter, card: CardInstance): string {
    const def = this.lib.card(card.cardId)
    try {
      return def.face?.(this, me, card)?.name ?? def.name
    } catch {
      return def.name
    }
  }

  /** What was chosen, if it is one of the choices; null if not. */
  checkAnswer(spec: Choice, answer: unknown): Answer | null {
    if (spec.kind === 'pick') return typeof answer === 'string' && spec.options.some((o) => o.id === answer) ? answer : null
    if (typeof answer !== 'object' || answer === null) return null
    const values = answer as Record<string, unknown>
    let spent = 0
    const checked: Record<string, number> = {}
    for (const part of spec.parts) {
      const value = values[part.id] ?? part.base
      if (!Number.isInteger(value) || (value as number) < part.base) return null
      checked[part.id] = value as number
      spent += (value as number) - part.base
    }
    return spent <= spec.points ? checked : null
  }

  randomAnswer(spec: Choice): Answer {
    if (spec.kind === 'pick') return this.pick(spec.options)!.id
    const values = Object.fromEntries(spec.parts.map((part) => [part.id, part.base]))
    for (let i = 0; i < spec.points; i++) values[this.pick(spec.parts)!.id] += 1
    return values
  }

  /** Ends the fight when one side has nobody standing who takes turns: a companion alone cannot fight on. */
  settle() {
    const { combat } = this
    if (combat.winner) return
    const standing = (side: Side) => combat.fighters.some((f) => f.side === side && f.hp > 0 && combat.order.includes(f.id))
    if (standing('party') && standing('enemies')) return
    combat.winner = standing('party') ? 'party' : 'enemies'
    this.log(combat.winner === 'party' ? 'Victory! Every enemy is defeated.' : 'Defeat. The whole party is down.')
  }

  // What everyone sees.

  log(text: string) {
    const { log } = this.combat
    log.push({ n: (log.at(-1)?.n ?? 0) + 1, text })
    if (log.length > LOG_KEPT) log.splice(0, log.length - LOG_KEPT)
  }

  /** Something to show over a fighter for a moment: damage, healing, Block, an attack roll, a status, mana. */
  fx(at: Fighter, kind: Fx['kind'], amount?: number, text?: string) {
    const { fx } = this.combat
    const entry: Fx = { n: (fx.at(-1)?.n ?? 0) + 1, at: at.id, kind }
    if (amount !== undefined) entry.amount = amount
    if (text !== undefined) entry.text = text
    fx.push(entry)
    if (fx.length > FX_KEPT) fx.splice(0, fx.length - FX_KEPT)
  }
}
