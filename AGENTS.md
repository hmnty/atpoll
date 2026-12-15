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

Planned: `engine` (the library: indexing, tallies, access checks, XRPC),
`svelte` (respondent flow, builder and management screens as Svelte 5
components), `site` (the static atpoll.space docs, generated from the
lexicons). Don't add empty packages ahead of the work.

## Before you finish

Run `npm run check`. It must pass.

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
