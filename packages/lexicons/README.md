# @atpoll/lexicons

The [atpoll](https://atpoll.space) standard for polls and surveys on atproto, as code:

- TypeScript types for `space.atpoll.survey`, `space.atpoll.response`, `space.atpoll.results` and the shared defs.
- The one implementation of the standard's rules: `responseKey`, `checkSurvey`, `evalCondition`, `nextPage`, `checkAnswer`, `checkResponse` and `tally`.
- The lexicon schemas themselves (`schemas`, `outsideSchemas`), for validating records.

Use it in clients as well as servers, so an app shows the same rules and counts as the engine that guards a poll.

```ts
import { checkResponse, responseKey, tally } from '@atpoll/lexicons'

const rkey = await responseKey(surveyUri) // where a public response goes
const { valid, answers } = checkResponse(survey, response)
```

The standard: https://atpoll.space/standard/ · Source: https://github.com/hmnty/atpoll
