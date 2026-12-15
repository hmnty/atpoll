import { PGlite } from '@electric-sql/pglite'
import { defs, responseKey, simplePoll } from '@atpoll/lexicons'
import { describe, expect, it } from 'vitest'
import { Engine, ensureTables, isStoreOp, MemoryStore, postgresStore, remoteStore, runStoreOp, type Store } from '../src/index.js'

const OWNER = 'did:plc:owner'
const SURVEY = `at://${OWNER}/space.atpoll.survey/3lpoll`
const CIDS = [
  'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
  'bafyreihffx5a2e7k5uwrmmgofbvzujc5cmw5h4espouwuxt3liqoflx3ee',
  'bafyreigx2ubzqqtfnxkhsh5bo4dl3eoqmbc5cffvz6roe7c3kb3dxu7yse',
  'bafyreib3h3axqmv5lvq3xhfb3ln3bqldbfmsxnaj4b4xtnxpmhmzhhqlb4',
]

/** One run of the engine over `store`: what every Store must get right. */
async function exercise(store: Store) {
  let clock = new Date('2026-12-15T10:00:00Z')
  const engine = new Engine({ store, now: () => clock, countTtlMs: 0 })
  const record = simplePoll({ question: 'Where next?', options: ['Coast', 'Hills'], results: 'always' }, clock)
  await engine.ingest({ action: 'create', did: OWNER, collection: 'space.atpoll.survey', rkey: '3lpoll', cid: CIDS[0], record })
  const key = await responseKey(SURVEY)
  const vote = (did: string, choice: string, cid: string) =>
    engine.ingest({
      action: 'update', did, collection: 'space.atpoll.response', rkey: key, cid,
      record: { $type: 'space.atpoll.response', survey: { uri: SURVEY, cid: CIDS[0] }, answers: [{ question: 'q1', value: { $type: defs('choiceAnswer'), choices: [choice] } }], status: 'complete', createdAt: clock.toISOString() },
    })
  await vote('did:plc:a', 'o1', CIDS[1])
  await vote('did:plc:b', 'o1', CIDS[2])
  clock = new Date(clock.getTime() + 60_000)
  await vote('did:plc:b', 'o2', CIDS[3]) // b changes their vote
  await vote('did:plc:b', 'o2', CIDS[3]) // the same version twice counts once
  const counts = async () => {
    const [view] = await engine.getSurveys([SURVEY], 'did:plc:b')
    return { total: view.results?.total, options: view.results?.questions[0].options?.map((o) => [o.key, o.count]), mine: view.viewer?.response?.counted }
  }
  expect(await counts()).toEqual({ total: 2, options: [['o1', 1], ['o2', 1]], mine: true })
  await engine.ingest({ action: 'delete', did: 'did:plc:a', collection: 'space.atpoll.response', rkey: key })
  expect((await counts()).total).toBe(1)

  expect(await store.getAccess(SURVEY)).toBeUndefined()
  await store.putAccess(SURVEY, { dids: ['did:plc:c'], audiences: ['aud1'] })
  expect(await store.getAccess(SURVEY)).toEqual({ dids: ['did:plc:c'], audiences: ['aud1'] })
  const audience = { id: 'aud1', owner: OWNER, name: 'Friends', members: ['did:plc:c'], createdAt: clock.toISOString(), updatedAt: clock.toISOString() }
  await store.putAudience(audience)
  expect(await store.listAudiences(OWNER)).toEqual([audience])
  await store.deleteAudience('aud1')
  expect(await store.getAudiences(['aud1'])).toEqual([])
  expect(Object.keys(await store.getSurveyVersions(SURVEY))).toEqual([CIDS[0]])
}

describe('postgresStore', () => {
  it('stores what the engine needs, on PGlite', async () => {
    const db = new PGlite()
    await ensureTables(db)
    await ensureTables(db) // again, at the next start
    const store = postgresStore(db)
    await exercise(store)
    expect((await store.listSurveysBy(OWNER)).map((s) => s.uri)).toEqual([SURVEY])
  })
})

describe('remoteStore and runStoreOp', () => {
  it('carry every op across JSON', async () => {
    const memory = new MemoryStore()
    const sent: string[] = []
    const store = remoteStore(async (op, args) => {
      sent.push(op)
      const back = await runStoreOp(memory, op, JSON.parse(JSON.stringify(args)))
      return JSON.parse(JSON.stringify(back))
    })
    await exercise(store)
    expect(sent).toContain('addResponseVersion')
  })
  it('knows the ops, and nothing else', () => {
    expect(isStoreOp('getSurveys')).toBe(true)
    expect(isStoreOp('constructor')).toBe(false)
    expect(isStoreOp('dropTables')).toBe(false)
  })
})
