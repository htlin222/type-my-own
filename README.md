# type-my-own

Practise typing by retyping your own books. Import an EPUB or text file, pick up where you
left off on any device, and keep every byte in your own Cloudflare account.

## What it does

| | |
|---|---|
| **Books** | EPUB, TXT and pasted text (parsed in a Web Worker in the browser), any Project Gutenberg book, any Wikipedia article. Original files are kept in R2 and can be downloaded again. |
| **Typing** | Live speed and accuracy, three mistake modes, forgiving punctuation (straight quotes for curly, `-` for any dash, `...` for an ellipsis), IME input for Chinese, Japanese and Korean, typewriter scrolling, zen mode (`Alt+Z`), skip or go back a paragraph (`Tab` / `Shift+Tab`), start from any paragraph or chapter. |
| **Word test** | "Complete the Words", after the TOEFL iBT reading task introduced in January 2026: a 70 to 100 word paragraph, first sentence whole, then ten words missing their second half. Workers AI rewrites the pages you are typing into the paragraph; the gaps and answer key are cut by rule. Without AI (offline, local, allowance spent) the book's own sentences are used. |
| **Words** | Double-click a word you are not typing and choose Look up: a short definition of the sense in that sentence (Workers AI, with a free public dictionary as fallback), which you can edit and save. Saved words come back on a spaced schedule as a gap in their original sentence, and typing the word is the review. A miss returns within minutes. |
| **Drills** | From the Progress page: real sentences from the book you are typing, picked because they are dense in your slowest and most-mistyped letter pairs. Drill typing feeds the same measurements. |
| **Notes** | Highlight any passage, attach notes, copy them all as Markdown. |
| **Progress** | Year heat map, speed by day, streak, XP and levels, weakest letter pairs and triples by error rate and by speed, time per book. |
| **People** | XP leaderboard (all time or last 7 days), follow others, see who is typing right now. Everyone on the Access guest list is a member; a profile can be hidden. |
| **Look and sound** | 28 themes plus a custom one, six typefaces, three caret styles, synthesised key and background sounds (no audio files). English and 繁體中文 interface. |
| **Offline** | Installable PWA. Book text is cached on the device; typing done offline is queued and synced later. |
| **Your data** | One-click JSON export of everything, and one-click deletion. |

## Layout

```
apps/web         React + Vite PWA, deployed to Cloudflare Pages
apps/api         Hono API on a Worker: D1 (records), R2 (book text and files),
                 a Durable Object (live presence), Workers AI (one-line summary and genre on import)
packages/shared  Text parsing, matching rules and scoring used by both sides
e2e              Playwright tests that type a book through in a real browser
```

The Pages site forwards `/api/*` to the Worker through a service binding, so one Cloudflare Access
application (email one-time code, allowlist) protects both. The Worker verifies the Access token itself.

## Where an EPUB is parsed, and why

An EPUB is an untrusted zip of untrusted markup. It is parsed **in a one-shot Web Worker in the
browser**, by a DOM-free parser in `packages/shared/src/epub.ts`; the Cloudflare Worker only checks
and stores the result.

| Concern | What this buys |
|---|---|
| Cost | Parsing uses no server CPU, so the API fits the Workers Free plan's 10 ms CPU per request. Server-side parsing would not. |
| Performance | The page never freezes during import; a file that takes over 60 s is abandoned. |
| Security | The parser is a tokenizer (htmlparser2), so nothing in the book is evaluated or rendered. Only text files inside the zip are unpacked, each capped at 16 MB and 96 MB in total, checked before decompression. A hostile file can at worst kill the throwaway worker. |
| Trust boundary | The server does not trust the browser: `checkContent` rejects anything that is not chapters of plain, control-character-free paragraphs of at most 5,000 characters, in one cheap pass. Text is stored as JSON and rendered as text; original files are served only as opaque downloads. |
| Complexity | One parser, no DOM, so the same code can run in a Cloudflare Worker later (an import endpoint for scripts) without a rewrite. |

Workers AI calls are counted per person per day (`AI_DAILY_CALLS`, default 100) and the model is
set by `AI_MODEL`, both optional variables in `apps/api/wrangler.toml`.

## Run it locally

```sh
npm install
npm run dev        # API on :8787, app on http://localhost:5173
```

Local mode uses an on-disk D1 and R2 under `apps/api/.wrangler` and signs you in as `you@localhost`.
Project Gutenberg and Wikipedia imports need internet access; Workers AI is skipped locally.

```sh
npm run typecheck && npm test   # unit tests
npm run build && npm run e2e    # browser tests (PW_CHANNEL=chrome uses your installed Chrome)
```

## Deploy to your Cloudflare account

The production site is [type-my-own.hsiehting.com](https://type-my-own.hsiehting.com/), protected by
Cloudflare Access. To set up a separate deployment in your own account:

1. Create the storage:
   ```sh
   cd apps/api
   npx wrangler d1 create type-my-own       # copy the database_id it prints
   npx wrangler r2 bucket create type-my-own
   ```
2. In Zero Trust, add a self-hosted Access application for the domain you will use, with a policy
   that allows your email addresses (one-time PIN). Copy its **Application Audience (AUD) tag**.
3. Replace the production settings in `apps/api/wrangler.toml` under `[env.production]`:
   `database_id`, `ACCESS_TEAM_DOMAIN` (`<team>.cloudflareaccess.com`), `ACCESS_AUD`.
4. Create the Pages project once with `npx wrangler pages project create type-my-own --production-branch main --force`.
   Use the project name shown by Wrangler when configuring the Pages deployment and its custom domain.
5. Add the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
   Scope the account token to Pages Write, D1 Write, and Individual Workers Editor for the API Worker.

Pushes to `develope` run typecheck, unit tests, the build, and browser tests. A successful push opens a
pull request into `main` if there are new commits and no promotion PR is already open. Set
`PROMOTION_PR_TOKEN` to a fine-grained GitHub token with Pull requests write access on this repository.
The PR runs its own checks. Merging into `main` applies D1 migrations, deploys the API Worker and Pages
site, and publishes a GitHub release after those checks pass. Releases start at `v0.1.0` and increment the patch version.
To deploy by hand, run
`npm run deploy -w @tmo/api && npm run build && npm run deploy -w @tmo/web -- --branch main`.

If the Access variables are left empty in production the API refuses every request rather than
falling back to the local sign-in, because `DEV_USER_EMAIL` is only set in the local config.
