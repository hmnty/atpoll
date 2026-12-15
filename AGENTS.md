# AGENTS.md

Instructions for coding agents (and people) working in this repo.

## What this is

atpoll is an open standard for polls and surveys on atproto: lexicons under
`space.atpoll.*`, published at atpoll.space, and an engine that apps build
into themselves. Nobody hosts the engine for others; each app runs its own
copy.

## Layout

| Path | What |
|---|---|
| `lexicons/space/atpoll/` | The lexicons. The source of truth for everything else. |
| `examples/` | One valid record per shape. Each names its collection in `$type`. |
| `scripts/check-lexicons.js` | Validates the lexicons, their refs, and every example. |
| `scripts/vendor/` | Copies of the outside lexicons ours refer to, for the check only. |
| `site/pages/` | The hand-written pages of atpoll.space, in Markdown with a front matter block (`path`, `title`, `description`). |
| `site/tokens.css` | Zeens' tokens, by name and value. The site, the console and the components all read them. |
| `site/style.css` | The site's styles. |
| `scripts/build-site.js` | Builds `site/dist/`: the pages, plus a reference page for each lexicon generated from its JSON. |
| `packages/lexicons/` | `@atpoll/lexicons`: record types and the standard's rules (response key, survey checks, logic, validity, counting). |
| `packages/engine/` | `@atpoll/engine`: indexing, counting, access, audiences, `checkAccess`, ballot reading. Storage (`Store`) and the record feed are the app's; `postgresStore` and `remoteStore` are ready-made ones. |
| `packages/svelte/` | `@atpoll/svelte`: the poll card, the locked-poll notice, the poll editor, the people picker and pills. |
| `apps/console/` | The console: a SvelteKit app run locally (`npm run console`, Node 22.19 or later) against PGlite in `apps/console/.data/`. Where each feature is built and tried before apps use it. Not published, not hosted. |
| `ROADMAP.md` | What's built next, in order. |
| `scripts/gen-schemas.js` | Generates `packages/lexicons/src/schemas.gen.ts` from `lexicons/`, so the package ships the schemas without a second copy in git. |

Generated, never edited or committed: `site/dist/`, `packages/*/dist/`,
`packages/lexicons/src/schemas.gen.ts`.

Planned (ROADMAP.md): private ballots, audiences, results and export, the
builder for multi-page surveys; XRPC lexicons for the engine's views. Don't
add empty packages ahead of the work.

**A feature is built here first:** in the packages, and as a screen in the
console. Apps then use the same components, so they do the same things the
same way.

## One implementation of each rule

The standard's rules (what a valid answer is, how conditions and branches
work, how votes are counted) live only in `packages/lexicons/src`. The engine
and the components call them; never re-implement one elsewhere, so every app
that uses the packages counts the same way. When a rule in
`site/pages/standard.md` changes, change its code and its test together.

## Components

- Theme only through CSS custom properties. The names follow Zeens'
  tokens (`--c-brand` is a fill behind white text, `--c-brand-text` a link
  colour); each has a neutral fallback so other apps work unstyled.
- UI copy is short and plain, and never blames the person ("We couldn't
  save your vote").
- An input type a component doesn't know shows the prompt and a link to
  answer elsewhere, never a broken form.

## Before you finish

Run `npm run check`, `npm test` and `npm run site`. All must pass.

- Components are tested two ways: `*.test.ts` renders on the server;
  `*.svelte.test.ts` (with `// @vitest-environment happy-dom`) mounts and
  clicks through. Anything interactive gets the second kind. happy-dom
  doesn't match `option:checked`, so a select bound with `bind:value` can't
  be driven there: use `value` and `onchange`.

- A lexicon change needs no doc change for its reference page, but check
  that `site/pages/standard.md` still describes the rules correctly.
- The standard's code samples must run. The response-key test vector in
  `standard.md` must match what its code produces.

## Lexicon rules

- **Once a lexicon is published, changes are additive only.** New fields are
  optional. Never rename, remove or retype a field, and never tighten a
  limit. Until the first publish, anything may change.
- **IDs are stable.** Pages, questions and options carry IDs that answers
  and results refer to. Text can change; IDs never do.
- **Unions stay open.** An app may add its own question types and media.
  Never set `closed: true`.
- **Use `knownValues`, not `enum`,** for string choices, so new values don't
  break old readers.
- **Every new shape gets an example** in `examples/`.
- **Limits:** give strings both `maxGraphemes` and `maxLength` (bytes,
  about ten times the graphemes).
- **Descriptions are written for implementers in other apps:** short, plain
  sentences that say what a field means and how it's used.

## Privacy wording

Spaces control who can read; they don't encrypt. The owner of a private
survey can see who gave each answer. Never call a space-based survey
"anonymous" in docs, descriptions or UI copy. Only `privacy: anonymous`
(answers held by the engine with no link to the respondent) may be called
that, and even then the engine knows who took part.

## Never

- Publish lexicons to the network, change DNS, or create accounts. The
  maintainer does those.
- Commit secrets, keys or server details.
