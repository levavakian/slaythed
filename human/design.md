# Base rules

- This file will describe the overall design we want. It may be incrementally built up, so later sections will supercede earlier sections if they contradict.
- Anything in the human folder is to remain untouched. You are allowed to commit and push it, but never edit it. Everything in the human folder describes my intent for what I want you to build. The rest of the repo is completely yours
- all art should be programatically generated, never via image gen but you can code up svgs or 3d meshes, effects, etc. 

## 0

We want to make a one-off throway game with the exact same mechanics as slay the spire, but to be used as the combat system for a dnd game I will be running for my friends.

It should be multiplayer, using the EMQX server just like SaltenSkies from https://ampcode.com/threads/T-01a22c60-fcc4-75da-99d0-3c8987e00050 (feel free to ask that thread questions or use it to inspect the salten skies repo itself).

It should be completely web deployed, being hosted off from github pages. Durable data should all be kept in the local storage of the person that assumes the dungeon master role.

As mentioned, it will be mostly the same mechanics as Slay the Spire 2, except the players will play against the master (usually me). The master itself will control however many characters there are as enemies, so if there are 3 enemies, the dungeon master would be able to play for each of the three characters and their hands/cards and play it out for each of them.

The flow will look like this:
Everyone goes to the website, the master creates the room and loads the latest save data from local storage (it can be saved with a name so multiple sessions can exist), and sends the room code/link to the others. 

The others join and choose their character

The master chooses a set of enemies from a list (hidden to the players), chooses the turn order for the mix of players and enemies, and then drops them into the game.

Unlike slay the spire 2, we will have an initiative order that the master will input before starting the match, only one player or enemy can go at a time.
Players will have mana (and potentially several types of mana) to use.

As a default placeholder, let's start with characters A, B, C. Each have a deck of 10 cards, 5 attacks that do 1d4 damage, and 5 defends that do 1d4 defense. Same for the master but he has enemies A, B, C with the same decks. Everyone has 3 mana per turn to use on cards, all the cards right now cost 1 mana. Everyone starts with 30 health.

For now focus on getting the skeleton of the game. The server joining/multiplayer, the cards and turn order.

## 1

Let's make it so that to play a card you drag it out of your hand, in the case of cards that have no target or a implied self-target (like defense cards) you drag them to anywhere, for attack cards you drag them over the enemy you want to target or it gets pulled back to your hand. Make it a smooth experience. Use actual slay the spire 2 as a reference.

Also, add a bit of sound (that can be disabled via toggle) to when cards are played or the play is rejected and they go back to hand.

## 2

Characters and cards have been added to the human docs, please implement them. Additionally, make it so that there is a way for me to use an agent to add new cards and effects live while the game is happening, given a room code (for example, saying "add a card that repeats its effect three times and adds 4 mana") but such a card did not already exist. It doesn't have to be completely generic but ideally we have the ability to dynamically script in new cards on a live running game without updating the website itself, just communicating to the host + clients.

Let's also have a crit system. On specified cards, you have to roll to hit, and a 20 gives you crit damage (2x) while not hitting the enemies inherent AP causes a miss.