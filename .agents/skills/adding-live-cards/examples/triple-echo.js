// A card that adds 4 mana and plays the next card three times, with the status that does the playing.
export default [
  {
    id: 'triple-echo',
    name: 'Triple Echo',
    type: 'skill',
    cost: 1,
    target: 'none',
    art: 'loop',
    text: 'Gain 4 mana. The next card you play this turn is played 3 times.',
    play(g, me) {
      g.gain(me, 'mana', 4)
      g.addStatus(me, 'echo', { stacks: 2, until: me })
    },
  },
  {
    kind: 'status',
    id: 'echo',
    name: 'Echo',
    good: true,
    stack: 'max',
    text: (s) => `The next card played is played ${s.stacks} more times.`,
    onPlayed(g, me, s, card, target, choice, instance) {
      if (card.id === 'triple-echo') return
      g.removeStatus(me, 'echo')
      for (let i = 0; i < s.stacks && !(target && target.hp <= 0); i++) {
        g.log(`Echo: ${card.name} again.`)
        card.play(g, me, target, choice, instance)
      }
    },
  },
]
