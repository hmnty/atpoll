# atpoll

An open standard for polls and surveys on [atproto](https://atproto.com),
from a one-question poll to a multi-page survey with branching, photos and
video.

Docs: [atpoll.space](https://atpoll.space).

**Status: draft.** The lexicons aren't published yet and may still change.

## How it works

Every answer belongs to the person who gave it, in their own repo.

| Record | Lives in | What |
|---|---|---|
| `space.atpoll.survey` | the owner's repo | The poll or survey: pages, questions, media, logic, settings. A poll is a survey with one question. |
| `space.atpoll.response` | the respondent's repo | Their answers, one record per survey. Saved as they go, so they can finish later or on another device. Deleting it withdraws them. |
| `space.atpoll.results` | the owner's repo | The counts, so any app can show the outcome. No written answers, no names. |
| `space.atpoll.ballot` | a space | Where private answers go (below). |
| `space.atpoll.defs` | | Shared shapes: question types, media, answers, branching. |

**Who can answer:** anyone, a group's members, or people the owner chooses.

**Who can see the answers:**
- **Public:** answers are public records. Anyone can count them.
- **Private:** answers go in an [atproto space](https://atproto.com/guides/spaces)
  that respondents can write to but not read. Only the survey's owner (or
  the group it belongs to) sees them all. Spaces control access but don't
  encrypt: the owner sees who gave each answer.
- **Anonymous:** the engine holds the answers with no link to who gave them.

**Question types:** choice (single, multiple, image choice, approval),
ranking (with instant-runoff or Borda tallies), scale (rating, Likert,
NPS), matrix, text, number, date, upload, consent. Unions are open, so
apps can add their own.

## Using it

Apps build the engine into themselves; there's no hosted service.
[Zeens](https://zeens.app) is the first app to implement it.

| Package | What |
|---|---|
| `@atpoll/lexicons` | Record types, and the one implementation of the standard's rules: response keys, survey checks, logic, answer validity, counting. Use it in clients too, so they agree with the engine. |
| `@atpoll/engine` | The engine as a library: indexing, counting, who may answer, audiences, `checkAccess` for ballot spaces, and reading ballots. Storage and the record feed are the app's: implement `Store` over your database and pass firehose events to `ingest`. |
| `@atpoll/svelte` | Svelte 5 components: the poll card and the locked-poll notice, themed through CSS custom properties. |

The packages aren't published to npm yet.

## Working on it

```sh
npm install
npm run check   # validates the lexicons and examples, type-checks every package
npm test        # the rules, the engine and the components
npm run build   # builds the packages into packages/*/dist
npm run site    # builds atpoll.space into site/dist
```

See [AGENTS.md](AGENTS.md) for the rules on changing lexicons.

## License

MIT
