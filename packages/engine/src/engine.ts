import {
  type Answer,
  BALLOT_KEY,
  checkResponse,
  checkSurvey,
  NSID,
  outsideSchemas,
  type QuestionResult,
  type Response,
  responseKey,
  schemas,
  type Survey,
  tally,
} from '@atpoll/lexicons'
import { jsonToLex, Lexicons } from '@atproto/lexicon'
import type { SpaceReader } from './ballot.js'
import type { AccessList, Audience, ResponseRow, ResponseVersion, Store, SurveyRow } from './store.js'

/**
 * A ballot's member list, through the owner's session: the app implements it
 * with `com.atproto.memberspace.listMembers`, `putMembers` and `removeMembers`.
 * `put` and `remove` get at most 100 at a time.
 */
export interface BallotMembers {
  list(space: string): Promise<{ did: string; write: boolean }[]>
  put(space: string, members: { did: string; read: boolean; write: boolean }[]): Promise<void>
  remove(space: string, dids: string[]): Promise<void>
}

/** A record created, updated or deleted, from the app's firehose or a ballot sync. */
export type RecordEvent = {
  action: 'create' | 'update' | 'delete'
  did: string
  collection: string
  rkey: string
  cid?: string
  /** The record in its JSON form, as from Jetstream or getRecord. */
  record?: unknown
  /** The space the record is in, for a ballot response. */
  space?: string
  /**
   * For a ballot response: when the space's authority recorded the write (its
   * `spaceRev`). Opening and closing go by this rather than when the engine read
   * the ballot, which may be later. Never later than now.
   */
  seenAt?: string
}

/** What the engine asks the app about groups. */
export interface Groups {
  isMember(group: string, did: string): Promise<boolean>
  /** Admins may close, remove and read a group's surveys. */
  isAdmin(group: string, did: string): Promise<boolean>
}

export type EngineOptions = {
  store: Store
  groups?: Groups
  /** Resolves an audience's app-defined `source` to DIDs. */
  resolveAudienceSource?: (source: string) => Promise<string[]>
  now?: () => Date
  /** How long counts are reused before counting again. Default 60 s. */
  countTtlMs?: number
}

export type SurveyState = 'scheduled' | 'open' | 'closed'

export type Counted = {
  total: number
  questions: QuestionResult[]
  /** The DIDs whose responses counted. */
  respondents: Set<string>
}

export type SurveyView = {
  uri: string
  cid: string
  did: string
  record: Survey
  state: SurveyState
  /** Present when the viewer may see the counts. */
  results?: { total: number; questions: QuestionResult[] }
  viewer?: {
    isOwner: boolean
    mayAnswer: boolean
    /** The viewer's latest response version, whether or not it counted. */
    response?: { uri: string; record: Response; counted: boolean }
  }
}

export type IngestResult = { indexed: boolean; reason?: string }

/** One person's response, as the owner reads it. */
export type ReportRow = {
  did: string
  uri: string
  status: 'inProgress' | 'complete' | 'disqualified'
  /** In the results: complete, valid, in time, from someone allowed. */
  counted: boolean
  /** Their latest answers. */
  answers: Answer[]
  /** The page a draft stopped on. */
  page?: string
  startedAt: string
  updatedAt: string
  /** When a version first came in complete or disqualified. */
  finishedAt?: string
}

export type Report = {
  /** Newest first. */
  rows: ReportRow[]
  /** Counted in the results. */
  total: number
  complete: number
  disqualified: number
  inProgress: number
  /** Drafts by the page they stopped on, in page order. */
  stoppedOn: { page: string; count: number }[]
  /** From the first draft to finishing, for people who saved a draft first. */
  medianSeconds?: number
}

const lexicons = new Lexicons([...schemas, ...outsideSchemas] as never[])

export class Engine {
  private store: Store
  private groups?: Groups
  private resolveAudienceSource?: (source: string) => Promise<string[]>
  private now: () => Date
  private countTtlMs: number
  private counts = new Map<string, { at: number; counted: Counted }>()

  constructor(opts: EngineOptions) {
    this.store = opts.store
    this.groups = opts.groups
    this.resolveAudienceSource = opts.resolveAudienceSource
    this.now = opts.now ?? (() => new Date())
    this.countTtlMs = opts.countTtlMs ?? 60_000
  }

  // ---------------------------------------------------------------- indexing

  /** Take in one record event. Records that break the standard are not indexed. */
  async ingest(event: RecordEvent): Promise<IngestResult> {
    if (event.collection === NSID.survey && !event.space) return this.ingestSurvey(event)
    if (event.collection === NSID.response) return this.ingestResponse(event)
    return { indexed: false, reason: 'not an atpoll record this engine indexes' }
  }

  private async ingestSurvey(event: RecordEvent): Promise<IngestResult> {
    const uri = `at://${event.did}/${NSID.survey}/${event.rkey}`
    this.counts.delete(uri)
    if (event.action === 'delete') {
      await this.store.deleteSurvey(uri)
      return { indexed: true }
    }
    const record = this.validRecord<Survey>(NSID.survey, event.record)
    if (!record || !event.cid) return { indexed: false, reason: 'invalid survey record' }
    const problems = checkSurvey(record)
    if (problems.length) return { indexed: false, reason: problems.join('; ') }

    const [existing] = await this.store.getSurveys([uri])
    await this.store.putSurveyVersion(uri, event.cid, record)
    await this.store.putSurvey({
      uri,
      cid: event.cid,
      did: event.did,
      record,
      firstSeenAt: existing?.firstSeenAt ?? this.now().toISOString(),
    })
    return { indexed: true }
  }

  private async ingestResponse(event: RecordEvent): Promise<IngestResult> {
    const uri = event.space
      ? `${event.space}/${event.did}/${NSID.response}/${event.rkey}`
      : `at://${event.did}/${NSID.response}/${event.rkey}`

    if (event.action === 'delete') {
      const survey = await this.store.deleteResponse(uri)
      if (survey) this.counts.delete(survey)
      return { indexed: Boolean(survey) }
    }

    const record = this.validRecord<Response>(NSID.response, event.record)
    if (!record || !event.cid) return { indexed: false, reason: 'invalid response record' }
    const survey = record.survey.uri

    if (event.space) {
      const ballot = await this.store.getSurveyByBallot(event.space)
      if (ballot?.uri !== survey) return { indexed: false, reason: 'response is not for this ballot’s survey' }
      if (event.rkey !== BALLOT_KEY) return { indexed: false, reason: `a ballot response’s key is "${BALLOT_KEY}"` }
    } else if (event.rkey !== (await responseKey(survey))) {
      return { indexed: false, reason: 'a public response’s key is fixed by its survey' }
    }

    this.counts.delete(survey)
    await this.store.addResponseVersion(
      { survey, did: event.did, uri, ...(event.space ? { space: event.space } : {}) },
      { cid: event.cid, record, seenAt: this.seenAt(event) },
    )
    return { indexed: true }
  }

  /** When a version counts as seen: now, or for a ballot read, when its authority recorded it. */
  private seenAt(event: RecordEvent): string {
    const now = this.now()
    if (!event.space || !event.seenAt) return now.toISOString()
    const at = Date.parse(event.seenAt)
    return Number.isNaN(at) || at > now.getTime() ? now.toISOString() : new Date(at).toISOString()
  }

  private validRecord<T>(collection: string, record: unknown): T | undefined {
    try {
      lexicons.assertValidRecord(collection, jsonToLex(record as never))
      return record as T
    } catch {
      return undefined
    }
  }

  // ---------------------------------------------------------------- state

  /** Whether a survey is scheduled, open or closed, by its settings and the counts. */
  async stateOf(row: SurveyRow): Promise<SurveyState> {
    const s = row.record.settings ?? {}
    const now = this.now().getTime()
    if (s.opensAt && now < Date.parse(s.opensAt)) return 'scheduled'
    if (s.closesAt && now >= Date.parse(s.closesAt)) return 'closed'
    if (s.maxResponses !== undefined && (await this.count(row)).total >= s.maxResponses) return 'closed'
    return 'open'
  }

  /** The survey's owner: its repo, or an admin of its group. */
  async isOwner(row: SurveyRow, did: string): Promise<boolean> {
    if (did === row.did) return true
    const group = row.record.group
    return Boolean(group && (did === group || (await this.groups?.isAdmin(group, did))))
  }

  /** Whether a person is among those `settings.access` lets answer. */
  async isAllowed(row: SurveyRow, did: string): Promise<boolean> {
    return (await this.allowedCheck(row))(did)
  }

  /**
   * A check of who may answer, with what it needs read once: an `invite`
   * survey's list is read here, not per person, so counting reads it once.
   */
  private async allowedCheck(row: SurveyRow): Promise<(did: string) => Promise<boolean>> {
    const access = row.record.settings?.access ?? 'public'
    if (access === 'public') return async () => true
    if (access === 'group') {
      const group = row.record.group
      return async (did) => Boolean(group && (await this.groups?.isMember(group, did)))
    }
    if (access === 'invite') {
      const invitees = await this.invitees(row.uri)
      return async (did) => invitees.has(did)
    }
    return async () => false
  }

  /** Everyone an `invite` survey lets answer: its people and its audiences' members. */
  async invitees(survey: string): Promise<Set<string>> {
    const list = await this.store.getAccess(survey)
    const out = new Set(list?.dids ?? [])
    for (const audience of await this.store.getAudiences(list?.audiences ?? [])) {
      for (const did of await this.audienceMembers(audience)) out.add(did)
    }
    return out
  }

  private async audienceMembers(audience: Audience): Promise<string[]> {
    if (audience.source) return (await this.resolveAudienceSource?.(audience.source)) ?? []
    return audience.members
  }

  // ---------------------------------------------------------------- counting

  /**
   * Count a survey as the standard says: per person, the latest valid complete
   * response seen while the survey was open (the first one, without `allowEdit`),
   * from someone allowed to answer, up to `maxResponses` in the order first seen.
   */
  async count(row: SurveyRow): Promise<Counted> {
    const cached = this.counts.get(row.uri)
    if (cached && this.now().getTime() - cached.at < this.countTtlMs) return cached.counted

    const settings = row.record.settings ?? {}
    const counted: { did: string; firstSeenAt: string; answers: Map<string, never> }[] = []
    const [responses, versions, allowed] = await Promise.all([
      this.store.listResponses(row.uri),
      this.store.getSurveyVersions(row.uri),
      this.allowedCheck(row),
    ])

    for (const response of responses) {
      if (!this.inPlace(row, response)) continue
      const answers = this.countedVersion(row, versions, response)
      if (!answers) continue
      if (!(await allowed(response.did))) continue
      counted.push({ did: response.did, firstSeenAt: response.firstSeenAt, answers: answers as Map<string, never> })
    }

    counted.sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt))
    const kept = settings.maxResponses !== undefined ? counted.slice(0, settings.maxResponses) : counted
    const result: Counted = {
      total: kept.length,
      questions: tally(row.record, kept.map((c) => c.answers)),
      respondents: new Set(kept.map((c) => c.did)),
    }
    this.counts.set(row.uri, { at: this.now().getTime(), counted: result })
    return result
  }

  /** Public answers come from public repos; private ones only from the survey's ballot. */
  private inPlace(row: SurveyRow, response: ResponseRow): boolean {
    const { privacy = 'public', ballot } = row.record.settings ?? {}
    return privacy === 'private' ? response.space === ballot : response.space === undefined
  }

  /** The answers of the version that counts for this person, if any does. */
  private countedVersion(row: SurveyRow, versions: Record<string, Survey>, response: ResponseRow) {
    const { opensAt, closesAt, allowEdit = true } = row.record.settings ?? {}
    // Times compared as instants: a survey may write them with any offset.
    const opens = opensAt ? Date.parse(opensAt) : -Infinity
    const closes = closesAt ? Date.parse(closesAt) : Infinity
    const inWindow = (v: ResponseVersion) => Date.parse(v.seenAt) >= opens && Date.parse(v.seenAt) < closes
    const seen = response.versions.filter(inWindow).sort((a, b) => a.seenAt.localeCompare(b.seenAt))
    const complete = seen.filter((v) => v.record.status === 'complete')
    const candidates = allowEdit ? complete.reverse() : complete.slice(0, 1)
    for (const version of candidates) {
      const answers = this.validAnswers(row, versions, version.record)
      if (answers) return answers
    }
    return undefined
  }

  /** Check a response against the survey version it answered, or the current one. */
  private validAnswers(row: SurveyRow, versions: Record<string, Survey>, response: Response) {
    const answeredCid = response.survey.cid
    const answered = answeredCid === row.cid ? row.record : versions[answeredCid]
    const checked = checkResponse(answered ?? row.record, response, answered !== undefined)
    return checked.valid ? checked.answers : undefined
  }

  // ---------------------------------------------------------------- views

  /** The surveys, as a viewer sees them, in the order asked. Unknown URIs are left out. */
  async getSurveys(uris: string[], viewer?: string): Promise<SurveyView[]> {
    const rows = await this.store.getSurveys(uris)
    const byUri = new Map(rows.map((r) => [r.uri, r]))
    const views: SurveyView[] = []
    for (const uri of uris) {
      const row = byUri.get(uri)
      if (row) views.push(await this.view(row, viewer))
    }
    return views
  }

  private async view(row: SurveyRow, viewer?: string): Promise<SurveyView> {
    const state = await this.stateOf(row)
    const counted = await this.count(row)
    const view: SurveyView = { uri: row.uri, cid: row.cid, did: row.did, record: row.record, state }

    let isOwner = false
    let answered = false
    if (viewer) {
      isOwner = await this.isOwner(row, viewer)
      answered = counted.respondents.has(viewer)
      const mine = (await this.store.getResponses(row.uri, [viewer])).find((r) => this.inPlace(row, r))
      const latest = mine?.versions.at(-1)
      const allowEdit = row.record.settings?.allowEdit ?? true
      view.viewer = {
        isOwner,
        mayAnswer: state === 'open' && (allowEdit || !answered) && (await this.isAllowed(row, viewer)),
        ...(mine && latest ? { response: { uri: mine.uri, record: latest.record, counted: answered } } : {}),
      }
    }

    if (this.resultsVisible(row, state, isOwner, answered)) {
      view.results = { total: counted.total, questions: counted.questions }
    }
    return view
  }

  /** `settings.resultsShown`, for this viewer. */
  private resultsVisible(row: SurveyRow, state: SurveyState, isOwner: boolean, answered: boolean): boolean {
    if (isOwner) return true
    switch (row.record.settings?.resultsShown ?? 'afterAnswer') {
      case 'always':
        return true
      case 'afterAnswer':
        return answered
      case 'afterClose':
        return state === 'closed'
      default:
        return false
    }
  }

  // ---------------------------------------------------------------- ballots

  /**
   * The answer to `com.atproto.managedspace.checkAccess` for a ballot space: write
   * for people allowed to answer while the survey is open, read only for its owner.
   * The app's route verifies the PDS's service auth before calling this.
   */
  async checkAccess(space: string, repo?: string): Promise<{ read: boolean; write: boolean }> {
    const row = await this.store.getSurveyByBallot(space)
    if (!row || !repo) return { read: false, write: false }
    const read = await this.isOwner(row, repo)
    const write = (await this.stateOf(row)) === 'open' && (await this.isAllowed(row, repo))
    return { read, write }
  }

  /**
   * Bring a private survey's answers up to date from its ballot space: each
   * writer's response is read and taken in, and responses of people no longer
   * writing are withdrawn. Run it on a schedule, or when the space notifies.
   */
  async syncBallot(survey: string, reader: SpaceReader): Promise<{ read: number; withdrawn: number }> {
    const [row] = await this.store.getSurveys([survey])
    const space = row?.record.settings?.ballot
    if (!row || !space) return { read: 0, withdrawn: 0 }

    const writers = await reader.listWriters(space)
    const writtenAt = new Map(writers.map((w) => [w.repo, w.writtenAt]))
    const present = new Set(writers.filter((w) => !w.removed).map((w) => w.repo))
    let read = 0
    let withdrawn = 0
    for (const repo of present) {
      const found = await reader.getResponse(space, repo)
      const at = writtenAt.get(repo)
      const base = { did: repo, collection: NSID.response, rkey: BALLOT_KEY, space, ...(at ? { seenAt: at } : {}) }
      if (found) {
        const result = await this.ingest({ ...base, action: 'update', cid: found.cid, record: found.record })
        if (result.indexed) read++
      } else if ((await this.ingest({ ...base, action: 'delete' })).indexed) {
        withdrawn++
      }
    }
    for (const response of await this.store.listResponses(survey)) {
      if (response.space !== space || present.has(response.did)) continue
      await this.store.deleteResponse(response.uri)
      withdrawn++
    }
    this.counts.delete(survey)
    return { read, withdrawn }
  }

  // ---------------------------------------------------------------- the owner's report

  /**
   * Every response to a survey, for its owner: each person's latest answers
   * and where they got to, whether they count, and how far people get. Drafts
   * and disqualified responses are here; they never count.
   */
  async report(survey: string, by: string): Promise<Report> {
    const [row] = await this.store.getSurveys([survey])
    if (!row || !(await this.isOwner(row, by))) throw new EngineError('NotOwner', 'Only the survey’s owner can read its responses')
    const [responses, counted] = await Promise.all([this.store.listResponses(survey), this.count(row)])
    const rows: ReportRow[] = []
    for (const response of responses) {
      if (!this.inPlace(row, response) || !response.versions.length) continue
      const versions = [...response.versions].sort((a, b) => a.seenAt.localeCompare(b.seenAt))
      const latest = versions.at(-1)!
      const finished = versions.find((v) => v.record.status !== 'inProgress')
      const status = latest.record.status as ReportRow['status']
      rows.push({
        did: response.did,
        uri: response.uri,
        status,
        counted: counted.respondents.has(response.did),
        answers: latest.record.answers,
        ...(status === 'inProgress' && latest.record.page ? { page: latest.record.page } : {}),
        startedAt: response.firstSeenAt,
        updatedAt: latest.seenAt,
        ...(finished ? { finishedAt: finished.seenAt } : {}),
      })
    }
    rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

    const stopped = new Map<string, number>()
    for (const r of rows) if (r.status === 'inProgress') stopped.set(r.page ?? '', (stopped.get(r.page ?? '') ?? 0) + 1)
    // Time to finish only means something when a draft came first.
    const took = rows
      .filter((r) => r.finishedAt && r.finishedAt > r.startedAt)
      .map((r) => (Date.parse(r.finishedAt!) - Date.parse(r.startedAt)) / 1000)
      .sort((a, b) => a - b)
    return {
      rows,
      total: counted.total,
      complete: rows.filter((r) => r.status === 'complete').length,
      disqualified: rows.filter((r) => r.status === 'disqualified').length,
      inProgress: rows.filter((r) => r.status === 'inProgress').length,
      stoppedOn: row.record.pages.filter((p) => stopped.has(p.id)).map((p) => ({ page: p.id, count: stopped.get(p.id)! })),
      ...(took.length ? { medianSeconds: took[Math.floor(took.length / 2)]! } : {}),
    }
  }

  // ---------------------------------------------------------------- who can answer

  /** Set the people and audiences an `invite` survey lets answer. Only its owner may. */
  async setAccess(survey: string, by: string, access: AccessList): Promise<void> {
    const [row] = await this.store.getSurveys([survey])
    if (!row || !(await this.isOwner(row, by))) throw new EngineError('NotOwner', 'Only the survey’s owner can choose who answers')
    const audiences = await this.store.getAudiences(access.audiences)
    if (audiences.length !== new Set(access.audiences).size || audiences.some((a) => a.owner !== by)) {
      throw new EngineError('UnknownAudience', 'Use your own audiences')
    }
    this.counts.delete(survey)
    await this.store.putAccess(survey, { dids: [...new Set(access.dids)], audiences: [...new Set(access.audiences)] })
  }

  /**
   * Bring a ballot's member list in line with who may answer, for a survey whose
   * ballot is a memberspace: everyone chosen may write, nobody else is a member,
   * and nobody may read (the owner is the space's authority and reads anyway).
   * Run it after choosing people. Closing changes nothing here: a late answer is
   * recorded but never counted, and taking people off would withdraw answers
   * they gave in time.
   */
  async syncMembers(survey: string, by: string, members: BallotMembers): Promise<{ added: number; removed: number }> {
    const [row] = await this.store.getSurveys([survey])
    if (!row || !(await this.isOwner(row, by))) throw new EngineError('NotOwner', 'Only the survey’s owner can choose who answers')
    const space = row.record.settings?.ballot
    if (!space || row.record.settings?.access !== 'invite') return { added: 0, removed: 0 }
    const want = await this.invitees(survey)
    const have = await members.list(space)
    const writers = new Set(have.filter((m) => m.write).map((m) => m.did))
    const add = [...want].filter((did) => !writers.has(did))
    const drop = have.map((m) => m.did).filter((did) => !want.has(did))
    for (let i = 0; i < add.length; i += 100) {
      await members.put(space, add.slice(i, i + 100).map((did) => ({ did, read: false, write: true })))
    }
    for (let i = 0; i < drop.length; i += 100) await members.remove(space, drop.slice(i, i + 100))
    return { added: add.length, removed: drop.length }
  }

  async getAccess(survey: string, by: string): Promise<AccessList> {
    const [row] = await this.store.getSurveys([survey])
    if (!row || !(await this.isOwner(row, by))) throw new EngineError('NotOwner', 'Only the survey’s owner can see who answers')
    return (await this.store.getAccess(survey)) ?? { dids: [], audiences: [] }
  }

  // ---------------------------------------------------------------- audiences

  listAudiences(owner: string): Promise<Audience[]> {
    return this.store.listAudiences(owner)
  }

  async saveAudience(
    owner: string,
    input: { id?: string; name: string; members?: string[]; source?: string },
  ): Promise<Audience> {
    const name = input.name.trim()
    if (!name) throw new EngineError('InvalidAudience', 'Give the audience a name')
    const now = this.now().toISOString()
    let existing: Audience | undefined
    if (input.id) {
      ;[existing] = await this.store.getAudiences([input.id])
      if (!existing || existing.owner !== owner) throw new EngineError('UnknownAudience', 'Use your own audiences')
    }
    const audience: Audience = {
      id: existing?.id ?? crypto.randomUUID(),
      owner,
      name,
      members: [...new Set(input.members ?? [])],
      ...(input.source ? { source: input.source } : {}),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    await this.store.putAudience(audience)
    // Any survey using it may count differently now.
    this.counts.clear()
    return audience
  }

  async deleteAudience(owner: string, id: string): Promise<void> {
    const [existing] = await this.store.getAudiences([id])
    if (!existing || existing.owner !== owner) throw new EngineError('UnknownAudience', 'Use your own audiences')
    await this.store.deleteAudience(id)
    this.counts.clear()
  }
}

export class EngineError extends Error {
  constructor(
    readonly code: 'NotOwner' | 'UnknownAudience' | 'InvalidAudience',
    message: string,
  ) {
    super(message)
  }
}
