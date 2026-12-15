# @atpoll/svelte

Svelte 5 components for [atpoll](https://atpoll.space) polls:

- `Poll`: a one-question poll with voting, the viewer's vote and the counts. Anything it can't show inline gets a link to answer elsewhere.
- `LockedPoll`: a lock and one line, in place of a poll the viewer can't see.

Themed only through CSS custom properties (`--c-brand`, `--c-brand-text`, `--c-surface-border`, `--c-text-primary`, …), with neutral fallbacks.

```svelte
<script>
  import { Poll } from '@atpoll/svelte'
</script>

<Poll view={poll} onvote={(choices) => save(choices)} />
```

`view` is `@atpoll/engine`'s survey view, or anything shaped like it.

Source: https://github.com/hmnty/atpoll
