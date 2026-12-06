AP: 10
Health: 20
Attack Modifier: 0
Cores: 10

Resources:
Mana - 3
Subscribers - 37
Threads - floor(Subscribers / 10) -- do not refresh every round, only on combat start

Character Image: balding nerdy programmer looking guy, vr visor around face

- Doing damage >= max health recovers all threads

Cards:

Packet Redirect - 2 mana, for the next round, you halve the damage that would go on the target, and receive it yourself instead
Load Balancer - 2 mana, for the next round you have 1.5x damage from hits, but heal 0.5x for misses
Query - 1 mana, stacks a thread debuff on one enemy. Enemies can only have as many thread debuffs as they have cores
System Collapse - 3 mana - if an enemy has an equal amount of thread debuffs to cores, all damage to that target is doubled for the rest of combat. Immediately apply (1d1)^1 damage, you can increment any of those numbers for each thread currently on the target (for example, if they have 5 threads, you could make it into (3d2)^3
(4x) Trojan - apply 1 of 2 statuses to self, if any enemy damages you, you either apply 1d10 daamge back, or stack a thread debuff on the enemy - counts damage from packet redirect
Short - roll to attack, apply (1d3 - 1) damage per thread debuff on target