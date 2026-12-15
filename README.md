# Type My Own

A self-hosted typing practice app that turns your EPUB books, text files, Markdown, and pasted passages into typing exercises. Build speed and accuracy by retyping material you want to read, then pick up at the same paragraph on another device.

[![CI and release](https://github.com/htlin222/type-my-own/actions/workflows/ci.yml/badge.svg?branch=develope&event=push)](https://github.com/htlin222/type-my-own/actions/workflows/ci.yml?branch=develope)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Cloudflare Workers and Pages](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20Pages-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/)

The [hosted app](https://type-my-own.hsiehting.com/) uses Cloudflare Access and requires an invited email address. Anyone with the repository can [run it locally](#run-locally).

## What you can do

- **Practise with your own books.** Import DRM-free EPUB, TXT, or Markdown files up to 50 MB each, paste a passage, or find reading material on Project Gutenberg and Wikipedia.
- **Work on speed and accuracy.** Choose how mistakes affect typing, use forgiving punctuation or an input method for Chinese, Japanese, or Korean, and use the Progress page to drill your weakest letter combinations.
- **Build vocabulary.** Look up words in context, save them for spaced repetition, and practise with fill-in-the-blank exercises generated from the pages you type.
- **Keep your place.** Resume at the last paragraph, bookmark passages with highlights and notes, and install the app as a PWA for offline typing. Progress syncs when you reconnect.
- **Make the reader yours.** Choose a theme, typeface, keyboard sound, and English or Traditional Chinese interface. Use `Alt+Z` for focus mode and `Tab` or `Shift+Tab` to move between paragraphs.
- **Practise with friends.** Share selected books with your invited group, follow other members, and see who is typing. The People page profile is optional.

## Run locally

Use Node.js 22.12 or newer on an LTS line with npm.

```sh
git clone https://github.com/htlin222/type-my-own.git
cd type-my-own
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). The API runs on port 8787. Local development signs you in as `you@localhost` and keeps D1 and R2 state under `apps/api/.wrangler`. Gutenberg and Wikipedia use the network. The local configuration runs without a Workers AI binding.

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run e2e
```

Set `PW_CHANNEL=chrome` to run the browser tests with an installed copy of Chrome.

## Storage and privacy

- **Browser.** A Web Worker extracts EPUB text and filters book markup. The reader caches text and queues progress for offline use.
- **Cloudflare D1.** Stores book metadata, progress, settings, notes, vocabulary, and typing statistics.
- **Cloudflare R2.** Stores extracted book text. The **Keep the original file** checkbox controls whether R2 also keeps a downloadable copy of the upload. It is selected by default.
- **Workers AI.** Uses excerpts for book summaries, vocabulary definitions, and word exercises when configured. Vocabulary lookup can also use a public dictionary. Word exercises can use sentences from the book when AI is unavailable.

Books start private. The Settings page can export account data as JSON or delete the account and its books. Original files can be downloaded individually from the shelf when retained.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (React + Vite PWA)"]
    UI["Pages: Shelf, Reader, Words, Stats, People"]
    W["Web Worker<br/>EPUB / text parsing"]
    SW["Service worker<br/>offline cache"]
    Q["Local store<br/>progress queue"]
  end

  subgraph CF["Cloudflare"]
    ACCESS["Cloudflare Access<br/>invite-only login, signs JWT"]
    PAGES["Cloudflare Pages<br/>static assets"]
    FN["Pages Function<br/>/api/* proxy"]
    subgraph Worker["Workers: type-my-own-api (Hono)"]
      API["REST API<br/>verifies Access JWT"]
    end
    D1[("D1<br/>users, books, progress,<br/>notes, words, stats")]
    R2[("R2<br/>book text +<br/>original files")]
    AI["Workers AI<br/>Llama 3.1 8B"]
    DO["Durable Object<br/>Presence (WebSockets)"]
  end

  EXT["Gutenberg · Wikipedia<br/>public dictionaries"]

  UI --> W
  UI <--> Q
  SW -.-> UI
  Browser -- HTTPS --> ACCESS
  ACCESS --> PAGES
  ACCESS --> FN
  FN -- service binding --> API
  API --> D1
  API --> R2
  API --> AI
  API -- WebSocket /api/live --> DO
  API --> EXT
```

| Cloudflare service | Binding | Used for |
| --- | --- | --- |
| Access | — | Invite-only sign-in in front of the whole hostname. The Worker checks the `Cf-Access-Jwt-Assertion` token. |
| Pages + Pages Functions | `API` service binding | Serves the PWA and forwards `/api/*` to the Worker, so the app uses a single origin. |
| Workers | — | Hono API in [`apps/api/src/index.ts`](apps/api/src/index.ts). |
| D1 | `DB` | Relational data: accounts, book metadata, progress, highlights, vocabulary, typing stats. |
| R2 | `BUCKET` | `books/{id}/content.json` (extracted text) and `books/{id}/original` (optional upload copy). |
| Workers AI | `AI` | Book summaries, word definitions, and cloze exercises, capped per day. Production only. |
| Durable Objects | `PRESENCE` | One hibernating room that broadcasts who is online and what they are typing. |

## Repository layout

| Path | Purpose |
| --- | --- |
| [`apps/web`](apps/web) | React and Vite PWA on Cloudflare Pages |
| [`apps/api`](apps/api) | Hono API on Cloudflare Workers with D1, R2, Workers AI, and a Durable Object for live presence |
| [`packages/shared`](packages/shared) | EPUB and text parsing, typing rules, scoring, and vocabulary scheduling |
| [`e2e`](e2e) | Playwright coverage for importing, typing, offline sync, and language settings |

Pages forwards `/api/*` to the Worker through a service binding. The Worker verifies the Cloudflare Access token before serving account data. The [EPUB parser](packages/shared/src/epub.ts) limits decompression, and the API validates the parsed text before storing it.

## Self-host on Cloudflare

1. Create a D1 database and R2 bucket. For the names used in this repo, run `npx wrangler d1 create type-my-own` and `npx wrangler r2 bucket create type-my-own`.
2. Create a self-hosted Cloudflare Access application for your hostname and allow the email addresses you want to invite.
3. Set the D1 database ID, `ACCESS_TEAM_DOMAIN`, and `ACCESS_AUD` in the production environment in [`apps/api/wrangler.toml`](apps/api/wrangler.toml). If you rename the Worker, update the service binding in [`apps/web/wrangler.toml`](apps/web/wrangler.toml).
4. From `apps/web`, run `npx wrangler pages project create type-my-own --production-branch main --force`. If you choose a different project name, set it in [`apps/web/package.json`](apps/web/package.json) and [`apps/web/wrangler.toml`](apps/web/wrangler.toml).
5. Run the initial deployment with an authenticated Wrangler session, then [attach the custom domain](https://developers.cloudflare.com/pages/configuration/custom-domains/) to the Pages project.

```sh
npm run deploy -w @tmo/api
npm run build
npm run deploy -w @tmo/web -- --branch main
```

### CI and releases

The [GitHub Actions workflow](.github/workflows/ci.yml) runs typecheck, unit tests, the build, and browser tests. A passing push to `develope` opens a promotion PR to `main` when needed. A merge to `main` applies D1 migrations, deploys the Worker and Pages, and publishes the next patch release starting at `v0.1.0`.

| Repository secret | Scope |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Account that owns the Cloudflare resources |
| `CLOUDFLARE_API_TOKEN` | Pages Write, D1 Write, and Individual Workers Editor for the deployed API Worker |
| `PROMOTION_PR_TOKEN` | Fine-grained GitHub token with Pull requests write access on this repository |
