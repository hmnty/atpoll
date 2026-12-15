# @atpoll/engine

The [atpoll](https://atpoll.space) engine as a library, for an app to build into itself. Nobody hosts it for others.

- **Indexing:** `engine.ingest(event)` takes the app's firehose events for `space.atpoll.survey` and `space.atpoll.response`, validates them against the lexicons and the standard, and stores them.
- **Counting:** per person, the latest valid complete response seen while the survey was open, from someone allowed to answer.
- **Views:** `engine.getSurveys(uris, viewer)` returns each survey's state, its counts when the viewer may see them, and the viewer's own response.
- **Who can answer:** a group's members (through the app's `Groups`), or chosen people and saved audiences (`setAccess`, `saveAudience`).
- **Private answers:** `checkAccess` answers a managed ballot space's `com.atproto.managedspace.checkAccess`; `syncBallot` reads a ballot space's answers with `createHttpSpaceReader`.

Storage is the app's: implement `Store` over your database. `MemoryStore` is for tests.

```ts
import { Engine, MemoryStore } from '@atpoll/engine'

const engine = new Engine({ store: new MemoryStore(), groups })
await engine.ingest({ action: 'create', did, collection, rkey, cid, record })
const [poll] = await engine.getSurveys([surveyUri], viewerDid)
```

Source: https://github.com/hmnty/atpoll
