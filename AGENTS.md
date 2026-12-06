# Agent notes

- `human/` is the user's spec. Read it, commit it, and never edit it. Later sections of `human/design.md` override earlier ones.
- All art is drawn in code (SVG, in `src/ui/art.tsx`), never generated images. Sounds are synthesized in code too (Web Audio, in `src/ui/sound.ts`), never audio files.
- `npm test` (types, rules, and multiplayer over a local broker) and `npm run build` must pass. Pushing to `main` deploys to GitHub Pages.
- README.md describes the architecture and the EMQX broker login.
- The built-in characters, enemies, and cards are in `src/game/content.ts`. Cards added to a live game go through `.agents/skills/adding-live-cards` and `scripts/agent.ts`, never into the repository.
