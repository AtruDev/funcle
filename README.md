# Funcle

Guess the hidden function from its graph. Type `f(x)`, see your guess drawn over the target, and adjust until the curves match.

Status: phase 0 done, live at https://funcle-three.vercel.app. See the planning doc (in Portuguese) for the full design.

## Stack

React + Vite + TypeScript · Canvas 2D · mathjs · Supabase (Postgres, Auth, Edge Functions) · Vercel · Vitest

## Development

```sh
npm install
cp .env.example .env.local   # fill in Supabase URL and publishable key
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npm run test` | Vitest (watch) |
| `npx supabase start` | Local Supabase stack (needs Docker) |

## Layout

```
src/        screens, canvas, state
shared/     generator, validator, PRNG (shared with edge functions)
supabase/   config, migrations, edge functions
tests/      Vitest
```
