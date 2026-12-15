import { readFileSync } from 'node:fs'
import { defs, responseKey, simplePoll, type Survey } from '@atpoll/lexicons'
import { beforeEach, describe, expect, it } from 'vitest'
import { Engine, MemoryStore, reportCsv, type SpaceReader, tidTime } from '../src/index.js'

const poll: Survey = JSON.parse(readFileSync(new URL('../../../examples/poll.json', import.meta.url), 'utf8'))

const OWNER = 'did:plc:owner'
const GROUP = 'did:plc:group'
const SURVEY = `at://${OWNER}/space.atpoll.survey/3lpoll`
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const CID2 = 'bafyreihffx5a2e7k5uwrmmgofbvzujc5cmw5h4espouwuxt3liqoflx3ee'
const BALLOT = `at:space/${OWNER}/space.atpoll.ballot/3lballot`

let clock: Date
let store: MemoryStore
let engine: Engine
const members = new Set<string>()
const admins = new Set<string>()

beforeEach(() => {
  clock = new Date('2026-12-15T10:00:00Z')
  store = new MemoryStore()
  members.clear()
  admins.clear()
  engine = new Engine({
    store,
    now: () => clock,
    countTtlMs: 0,
    groups: {
      isMember: async (_g, did) => members.has(did),
      isAdmin: async (_g, did) => admins.has(did),
    },
    resolveAudienceSource: async (source) => (source === 'group:members' ? [...members] : []),
  })
})

const later = (minutes: number) => {
  clock = new Date(clock.getTime() + minutes * 60_000)
}

// The example is a group's poll; the tests start from a public one.
const { group: _group, ...publicPoll } = poll

async function addSurvey(settings: Survey['settings'] = {}, extra: Partial<Survey> = {}, cid = CID) {
  const record = { ...publicPoll, ...extra, settings: { resultsShown: 'afterAnswer', closesAt: poll.settings?.closesAt, ...settings } }
  return engine.ingest({ action: 'create', did: OWNER, collection: 'space.atpoll.survey', rkey: '3lpoll', cid, record })
}

const responseRecord = (choices: string[], status = 'complete', cid = CID) => ({
  $type: 'space.atpoll.response',
  survey: { uri: SURVEY, cid },
  answers: [{ question: 'theme', value: { $type: defs('choiceAnswer'), choices } }],
  status,
  createdAt: clock.toISOString(),
})

let n = 0
async function vote(did: string, choices: string[], opts: { status?: string; rkey?: string; space?: string; cid?: string } = {}) {
  return engine.ingest({
    action: 'create',
    did,
    collection: 'space.atpoll.response',
    rkey: opts.rkey ?? (opts.space ? 'self' : await responseKey(SURVEY)),
    cid: `bafyreicid${n++}`,
    record: responseRecord(choices, opts.status, opts.cid),
    ...(opts.space ? { space: opts.space } : {}),
  })
}

const counts = async (viewer = OWNER) => {
  const [view] = await engine.getSurveys([SURVEY], viewer)
  return view?.results?.questions[0]?.options?.map((o) => `${o.key}:${o.count}`).join(' ')
}

describe('indexing', () => {
  it('indexes a valid survey and refuses one that breaks the standard', async () => {
    expect((await addSurvey()).indexed).toBe(true)
    const broken = await engine.ingest({
      action: 'create',
      did: OWNER,
      collection: 'space.atpoll.survey',
      rkey: 'bad',
      cid: CID,
      record: { ...poll, pages: [...poll.pages, ...poll.pages] },
    })
    expect(broken).toMatchObject({ indexed: false, reason: expect.stringMatching(/used twice/) })
    const malformed = await engine.ingest({ action: 'create', did: OWNER, collection: 'space.atpoll.survey', rkey: 'x', cid: CID, record: { title: 1 } })
    expect(malformed.indexed).toBe(false)
  })

  it('takes a public response only under the key its survey fixes', async () => {
    await addSurvey()
    expect((await vote('did:plc:a', ['a'], { rkey: '3lsomethingelse' })).indexed).toBe(false)
    expect((await vote('did:plc:a', ['a'])).indexed).toBe(true)
  })

  it('withdraws a deleted response', async () => {
    await addSurvey()
    await vote('did:plc:a', ['a'])
    expect(await counts()).toBe('a:1 b:0 c:0')
    await engine.ingest({ action: 'delete', did: 'did:plc:a', collection: 'space.atpoll.response', rkey: await responseKey(SURVEY) })
    expect(await counts()).toBe('a:0 b:0 c:0')
  })
})

describe('counting', () => {
  it('counts the latest valid complete version with allowEdit, the first without', async () => {
    await addSurvey()
    await vote('did:plc:a', ['a'])
    later(1)
    await vote('did:plc:a', ['b'])
    later(1)
    await vote('did:plc:a', ['c'], { status: 'inProgress' })
    expect(await counts()).toBe('a:0 b:1 c:0')

    await addSurvey({ allowEdit: false })
    expect(await counts()).toBe('a:1 b:0 c:0')
  })

  it('counts only responses first seen while open, by the engine’s clock', async () => {
    // 11:00 UTC written with an offset, as a survey may.
    await addSurvey({ opensAt: '2026-12-15T10:30:00Z', closesAt: '2026-12-15T13:00:00+02:00' })
    await vote('did:plc:early', ['a'])
    expect((await engine.getSurveys([SURVEY]))[0]?.state).toBe('scheduled')
    later(40)
    await vote('did:plc:ontime', ['b'])
    later(40)
    await vote('did:plc:late', ['c'])
    expect((await engine.getSurveys([SURVEY]))[0]?.state).toBe('closed')
    expect(await counts()).toBe('a:0 b:1 c:0')
  })

  it('closes at maxResponses, keeping the first ones seen', async () => {
    await addSurvey({ maxResponses: 2 })
    for (const [who, pick] of [['did:plc:1', 'a'], ['did:plc:2', 'b'], ['did:plc:3', 'c']] as const) {
      await vote(who, [pick])
      later(1)
    }
    const [view] = await engine.getSurveys([SURVEY], 'did:plc:4')
    expect(view?.state).toBe('closed')
    expect(view?.viewer?.mayAnswer).toBe(false)
    expect(await counts()).toBe('a:1 b:1 c:0')
  })

  it('validates against the version answered, and drops options removed since', async () => {
    await addSurvey()
    await vote('did:plc:a', ['c'])
    const fewer = { ...poll.pages[0]!, items: [{ ...(poll.pages[0]!.items[0] as object), input: { $type: defs('choice'), options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] } }] }
    await addSurvey({}, { pages: [fewer] as Survey['pages'] }, CID2)
    const [view] = await engine.getSurveys([SURVEY], OWNER)
    expect(view?.results?.total).toBe(1)
    expect(await counts()).toBe('a:0 b:0')
  })
})

describe('who can answer', () => {
  it('group surveys count members only', async () => {
    await addSurvey({ access: 'group' }, { group: GROUP })
    members.add('did:plc:member')
    await vote('did:plc:member', ['a'])
    await vote('did:plc:stranger', ['b'])
    expect(await counts()).toBe('a:1 b:0 c:0')
    expect((await engine.getSurveys([SURVEY], 'did:plc:stranger'))[0]?.viewer?.mayAnswer).toBe(false)
  })

  it('invite surveys count chosen people and audiences, set only by the owner', async () => {
    await addSurvey({ access: 'invite' })
    const friends = await engine.saveAudience(OWNER, { name: 'Friends', members: ['did:plc:friend'] })
    const group = await engine.saveAudience(OWNER, { name: 'Group members', source: 'group:members' })
    const theirs = await engine.saveAudience('did:plc:other', { name: 'Theirs', members: ['did:plc:x'] })
    members.add('did:plc:member')

    await expect(engine.setAccess(SURVEY, 'did:plc:other', { dids: [], audiences: [] })).rejects.toThrow(/owner/)
    await expect(engine.setAccess(SURVEY, OWNER, { dids: [], audiences: [theirs.id] })).rejects.toThrow(/your own/)
    await engine.setAccess(SURVEY, OWNER, { dids: ['did:plc:chosen'], audiences: [friends.id, group.id] })

    for (const who of ['did:plc:friend', 'did:plc:member', 'did:plc:chosen', 'did:plc:x']) await vote(who, ['a'])
    expect(await counts()).toBe('a:3 b:0 c:0')
  })
})

describe('results shown', () => {
  it('afterAnswer shows counts to people who answered and the owner only', async () => {
    await addSurvey({ resultsShown: 'afterAnswer' })
    await vote('did:plc:a', ['a'])
    expect((await engine.getSurveys([SURVEY], 'did:plc:b'))[0]?.results).toBeUndefined()
    expect((await engine.getSurveys([SURVEY], 'did:plc:a'))[0]?.results?.total).toBe(1)
    expect((await engine.getSurveys([SURVEY], OWNER))[0]?.viewer?.isOwner).toBe(true)
  })

  it('ownerOnly lets a group’s admins see them', async () => {
    await addSurvey({ resultsShown: 'ownerOnly' }, { group: GROUP })
    admins.add('did:plc:admin')
    expect((await engine.getSurveys([SURVEY], 'did:plc:admin'))[0]?.results).toBeDefined()
    expect((await engine.getSurveys([SURVEY], 'did:plc:member'))[0]?.results).toBeUndefined()
  })
})

describe('private surveys', () => {
  beforeEach(async () => {
    await addSurvey({ privacy: 'private', ballot: BALLOT, access: 'invite' })
    await engine.setAccess(SURVEY, OWNER, { dids: ['did:plc:voter'], audiences: [] })
  })

  it('count only answers from the ballot, under the key self', async () => {
    await vote('did:plc:voter', ['a'])
    expect(await counts()).toBe('a:0 b:0 c:0')
    expect((await vote('did:plc:voter', ['a'], { space: BALLOT, rkey: 'other' })).indexed).toBe(false)
    expect((await vote('did:plc:voter', ['a'], { space: 'at:space/did:plc:x/space.atpoll.ballot/y' })).indexed).toBe(false)
    expect((await vote('did:plc:voter', ['b'], { space: BALLOT })).indexed).toBe(true)
    expect(await counts()).toBe('a:0 b:1 c:0')
  })

  it('answer checkAccess: write for chosen people while open, read for the owner', async () => {
    expect(await engine.checkAccess(BALLOT, 'did:plc:voter')).toEqual({ read: false, write: true })
    expect(await engine.checkAccess(BALLOT, 'did:plc:stranger')).toEqual({ read: false, write: false })
    expect(await engine.checkAccess(BALLOT, OWNER)).toEqual({ read: true, write: false })
    expect(await engine.checkAccess(BALLOT)).toEqual({ read: false, write: false })
    expect(await engine.checkAccess('at:space/did:plc:x/space.atpoll.ballot/unknown', OWNER)).toEqual({ read: false, write: false })
  })

  it('sync from the ballot, withdrawing people who left it', async () => {
    const writers = new Map<string, string[]>([['did:plc:voter', ['c']]])
    let i = 0
    const reader: SpaceReader = {
      listWriters: async () => [...writers.keys()].map((repo) => ({ repo, removed: false })),
      getResponse: async (_space, repo) => {
        const choices = writers.get(repo)
        return choices ? { cid: `bafyreisync${i++}`, record: responseRecord(choices) } : undefined
      },
    }
    expect(await engine.syncBallot(SURVEY, reader)).toEqual({ read: 1, withdrawn: 0 })
    expect(await counts()).toBe('a:0 b:0 c:1')
    writers.clear()
    expect(await engine.syncBallot(SURVEY, reader)).toEqual({ read: 0, withdrawn: 1 })
    expect(await counts()).toBe('a:0 b:0 c:0')
  })

  it('counts a ballot answer by when the owner’s PDS recorded it, not when the engine read it', async () => {
    const reader = (writtenAt: string): SpaceReader => ({
      listWriters: async () => [{ repo: 'did:plc:voter', removed: false, writtenAt }],
      getResponse: async () => ({ cid: 'bafyreiontime', record: responseRecord(['a']) }),
    })
    // Read an hour after the poll closed, but written while it was open: it counts.
    const closes = Date.parse(poll.settings!.closesAt!)
    clock = new Date(closes + 3_600_000)
    await engine.syncBallot(SURVEY, reader(new Date(closes - 60_000).toISOString()))
    expect(await counts()).toBe('a:1 b:0 c:0')
  })

  it('a late ballot answer is recorded but not counted', async () => {
    const closes = Date.parse(poll.settings!.closesAt!)
    clock = new Date(closes + 3_600_000)
    const reader: SpaceReader = {
      listWriters: async () => [{ repo: 'did:plc:voter', removed: false, writtenAt: new Date(closes + 60_000).toISOString() }],
      getResponse: async () => ({ cid: 'bafyreilate', record: responseRecord(['b']) }),
    }
    expect((await engine.syncBallot(SURVEY, reader)).read).toBe(1)
    expect(await counts()).toBe('a:0 b:0 c:0')
  })

  it('counts an answer the ballot’s owner recorded for someone, as theirs', async () => {
    const recorded = (by: string, rkey: string, respondent = 'did:plc:voter', space = BALLOT) =>
      engine.ingest({
        action: 'create',
        did: by,
        collection: 'space.atpoll.response',
        rkey,
        cid: `bafyreirec${n++}`,
        record: { ...responseRecord(['c']), respondent },
        space,
      })
    // Only the authority records for others, under the respondent's DID, and only in a ballot.
    expect((await recorded('did:plc:stranger', 'did:plc:voter')).indexed).toBe(false)
    expect((await recorded(OWNER, 'self')).indexed).toBe(false)
    expect(
      (await engine.ingest({ action: 'create', did: OWNER, collection: 'space.atpoll.response', rkey: await responseKey(SURVEY), cid: 'bafyreipub', record: { ...responseRecord(['c']), respondent: 'did:plc:voter' } })).indexed,
    ).toBe(false)
    expect((await recorded(OWNER, 'did:plc:voter')).indexed).toBe(true)
    expect(await counts()).toBe('a:0 b:0 c:1')
    const [view] = await engine.getSurveys([SURVEY], 'did:plc:voter')
    expect(view?.viewer?.response?.record.answers).toBeDefined()
    // Someone who wasn't chosen doesn't count, even when recorded.
    expect((await recorded(OWNER, 'did:plc:stranger', 'did:plc:stranger')).indexed).toBe(true)
    expect(await counts()).toBe('a:0 b:0 c:1')
    // A ballot sync leaves recorded answers alone.
    await engine.syncBallot(SURVEY, { listWriters: async () => [], getResponse: async () => undefined })
    expect(await counts()).toBe('a:0 b:0 c:1')
  })

  it('reads the time in a revision', () => {
    expect(tidTime('3n4pivsiqyx27')?.slice(0, 13)).toBe('2026-12-15T12')
    expect(tidTime('not-a-tid')).toBeUndefined()
  })
})

describe('a simple poll', () => {
  it('is a survey the engine takes in and counts', async () => {
    const record = simplePoll({ question: 'Where next?', options: ['Coast', 'Hills'], access: 'group', group: GROUP }, clock)
    expect(await engine.ingest({ action: 'create', did: OWNER, collection: 'space.atpoll.survey', rkey: '3lpoll', cid: CID, record })).toMatchObject({ indexed: true })
    members.add('did:plc:voter')
    const key = await responseKey(SURVEY)
    const answer = { $type: 'space.atpoll.response', survey: { uri: SURVEY, cid: CID }, answers: [{ question: 'q1', value: { $type: defs('choiceAnswer'), choices: ['o2'] } }], status: 'complete', createdAt: clock.toISOString() }
    expect(await engine.ingest({ action: 'create', did: 'did:plc:voter', collection: 'space.atpoll.response', rkey: key, cid: CID2, record: answer })).toMatchObject({ indexed: true })
    const [view] = await engine.getSurveys([SURVEY], OWNER)
    expect(view.results?.total).toBe(1)
  })
})

describe('the owner’s report', () => {
  it('lists each response, counted or not, with drafts by the page they stopped on', async () => {
    await addSurvey({ allowResume: true })
    await vote('did:plc:a', ['a'], { status: 'inProgress' })
    later(4)
    await vote('did:plc:a', ['a'])
    await vote('did:plc:b', [], { status: 'inProgress' })
    await vote('did:plc:c', ['nope'])
    const report = await engine.report(SURVEY, OWNER)
    expect(report.total).toBe(1)
    expect(report.complete).toBe(2)
    expect(report.inProgress).toBe(1)
    expect(report.rows.map((r) => `${r.did.slice(8)}:${r.status}:${r.counted}`).sort()).toEqual(['a:complete:true', 'b:inProgress:false', 'c:complete:false'])
    expect(report.medianSeconds).toBe(240)
    await expect(engine.report(SURVEY, 'did:plc:a')).rejects.toThrow('owner')
  })

  it('writes a spreadsheet in the question’s words, with formulas kept as text', async () => {
    await addSurvey()
    await vote('did:plc:a', ['a'])
    const { rows } = await engine.report(SURVEY, OWNER)
    const csv = reportCsv(poll, rows, new Map([['did:plc:a', '=cmd()']]))
    const [head, line] = csv.trim().split('\r\n')
    expect(head).toBe('handle,did,status,counted,started,updated,What should we shoot next month?')
    expect(line).toMatch(/^"'=cmd\(\)",did:plc:a,complete,yes,.*,Reflections$/)
  })
})
