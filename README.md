# Funcle

Guess the hidden function from its graph. Type `f(x)`, watch your guess drawn over the target, and adjust until the curves match.

**Play:** https://funcle-three.vercel.app · in Portuguese and English

![A round of Funcle: the guess is drawn over the target and turns green where the curves match](docs/demo.gif)

## How it plays

1. A target graph appears in a fixed window, x and y from −6 to 6.
2. You type `f(x)`. Your guess is drawn live (dashed orange) over the target (solid blue); where the curves agree, the guess turns green.
3. **Check** sends the guess to the server. A miss shows how close you got; a hit scores points.

Any equivalent form counts: `(x+1)^2` and `x^2+2x+1` are the same answer. Portuguese names work too (`sen`, `tg`, `raiz`, decimal commas).

| Mode | Rules | Leaderboard |
| --- | --- | --- |
| Daily | One function a day, the same for everyone. 6 tries, no hints. Resets at midnight Brasília time. | Fewest tries, then fastest |
| Classic | 5 rounds, levels 1 to 5, up to 500 points | Best game of the week |
| Endless | Rounds until you lose 3 lives; skipping or missing 6 times costs one | Most solved in one run this week |
| Transformations | See the base function g(x) and tune a, b, c, d in `a·g(b(x − c)) + d` | None (study mode) |

The daily result shares like Wordle, one square per try colored by closeness, without giving the function away.

## How it works

The browser draws and previews. Supabase Edge Functions pick the function, judge guesses and score them. Postgres keeps everything behind row-level security.

- **The answer never reaches the browser** while a round is in play. The client gets only the 401 sampled points of the target.
- **Guesses are checked by sampling, not by comparing text.** The guess and the target are evaluated at the same 401 points; they must agree within a small tolerance *and* be undefined at the same points (so `sqrt(abs(x))` doesn't pass for `sqrt(x)`).
- **Expressions are parsed with a whitelist.** mathjs parses the input; only `x`, numbers, `pi`, `e`, arithmetic and a short list of functions are allowed, and the tree is compiled to plain `Math.*` calls.
- **One codebase for preview and judge.** The generator and validator in `shared/` run in the browser for the live preview and in Deno on the server as the judge.
- **Functions come from a seeded generator**, `a·g(b(x − c)) + d` over a base function per level, with a playability filter (enough of the curve visible, no near-flat lines). The daily seed is the date, so everyone gets the same function.
- **Accounts start anonymous** on the first visit and can be linked to Google later without losing rounds. Only linked accounts with a username show up on leaderboards.
- **Points and time come from the server**: attempts, hints and timestamps are recorded by database functions; a rate limit allows one guess per second.

## Stack

React · Vite · TypeScript · Zustand · Canvas 2D · mathjs · KaTeX · react-i18next · Supabase (Postgres, Auth, Edge Functions, pg_cron) · Vercel · Vitest

## Development

```sh
npm install
cp .env.example .env.local   # Supabase URL and publishable key; leave empty to play offline
npm run dev
```

Without Supabase settings the game runs in a local mode, with the same rules, entirely in the browser.

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npm run test` | Vitest (watch); `npm run test:run` for a single run |
| `npm run sync:shared` | Copy `shared/` into the edge functions (a test fails if you forget) |

## Layout

```
src/        screens, canvas, game state
shared/     generator, validator, PRNG, scoring (also used by the edge functions)
supabase/
  functions/   start-round, submit-guess, use-hint, daily-challenge
  migrations/  tables, RLS, leaderboard and stats functions, cron jobs
tests/      Vitest
```
