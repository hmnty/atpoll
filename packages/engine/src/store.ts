import type { Response, Survey } from '@atpoll/lexicons'

export type SurveyRow = {
  uri: string
  cid: string
  /** The repo the survey lives in. */
  did: string
  record: Survey
  firstSeenAt: string
}

export type ResponseVersion = {
  cid: string
  record: Response
  /** When this app first saw this version. Opening and closing go by this, never `createdAt`. */
  seenAt: string
}

/**
 * One response record, by its URI: every version seen, oldest first. A person has
 * one per survey in each place (their public repo, the ballot); the engine counts
 * the one in the place the survey's privacy names.
 */
export type ResponseRow = {
  survey: string
  did: string
  uri: string
  /** The ballot space it was read from, for a private survey. */
  space?: string
  firstSeenAt: string
  versions: ResponseVersion[]
}

/** Who may answer an `invite` survey. Kept by the engine, never published. */
export type AccessList = {
  dids: string[]
  audiences: string[]
}

/**
 * A saved set of people. `members` are DIDs. `source`, if set, is an app-defined
 * reference the app resolves to DIDs at the time of the check (in Zeens, a group's
 * members or one of its roles), and `members` is ignored.
 */
export type Audience = {
  id: string
  owner: string
  name: string
  members: string[]
  source?: string
  createdAt: string
  updatedAt: string
}

/**
 * Where the engine keeps what it indexes. An app implements this over its own
 * database. Every method may be called concurrently; none needs a transaction
 * across calls.
 */
export interface Store {
  getSurveys(uris: string[]): Promise<SurveyRow[]>
  getSurveyByBallot(space: string): Promise<SurveyRow | undefined>
  putSurvey(row: SurveyRow): Promise<void>
  deleteSurvey(uri: string): Promise<void>
  /** Every version of a survey seen, which responses name by CID. */
  putSurveyVersion(uri: string, cid: string, record: Survey): Promise<void>
  /** All of a survey's versions, by CID. */
  getSurveyVersions(uri: string): Promise<Record<string, Survey>>

  /**
   * Add a version to the response at `row.uri`, creating the row on its first
   * version. A version with a CID already recorded is ignored. A store may prune
   * versions, keeping at least the first complete one and the latest.
   */
  addResponseVersion(row: Omit<ResponseRow, 'versions' | 'firstSeenAt'>, version: ResponseVersion): Promise<void>
  /**
   * A withdrawn response, by its record's URI: the person deleted it, or left the
   * ballot's writers. Returns the survey it answered, if it was indexed.
   */
  deleteResponse(uri: string): Promise<string | undefined>
  listResponses(survey: string): Promise<ResponseRow[]>
  getResponses(survey: string, dids: string[]): Promise<ResponseRow[]>

  getAccess(survey: string): Promise<AccessList | undefined>
  putAccess(survey: string, access: AccessList): Promise<void>

  listAudiences(owner: string): Promise<Audience[]>
  getAudiences(ids: string[]): Promise<Audience[]>
  putAudience(audience: Audience): Promise<void>
  deleteAudience(id: string): Promise<void>
}

/** A Store in memory, for tests and trying the engine out. */
export class MemoryStore implements Store {
  private surveys = new Map<string, SurveyRow>()
  private surveyVersions = new Map<string, Record<string, Survey>>()
  private responses = new Map<string, ResponseRow>()
  private access = new Map<string, AccessList>()
  private audiences = new Map<string, Audience>()

  async getSurveys(uris: string[]) {
    return uris.flatMap((uri) => this.surveys.get(uri) ?? [])
  }
  async getSurveyByBallot(space: string) {
    return [...this.surveys.values()].find((s) => s.record.settings?.ballot === space)
  }
  async putSurvey(row: SurveyRow) {
    this.surveys.set(row.uri, row)
  }
  async deleteSurvey(uri: string) {
    this.surveys.delete(uri)
  }
  async putSurveyVersion(uri: string, cid: string, record: Survey) {
    this.surveyVersions.set(uri, { ...this.surveyVersions.get(uri), [cid]: record })
  }
  async getSurveyVersions(uri: string) {
    return this.surveyVersions.get(uri) ?? {}
  }

  async addResponseVersion(row: Omit<ResponseRow, 'versions' | 'firstSeenAt'>, version: ResponseVersion) {
    const existing = this.responses.get(row.uri)
    if (!existing) {
      this.responses.set(row.uri, { ...row, firstSeenAt: version.seenAt, versions: [version] })
    } else if (!existing.versions.some((v) => v.cid === version.cid)) {
      existing.versions.push(version)
    }
  }
  async deleteResponse(uri: string) {
    const row = this.responses.get(uri)
    this.responses.delete(uri)
    return row?.survey
  }
  async listResponses(survey: string) {
    return [...this.responses.values()].filter((r) => r.survey === survey)
  }
  async getResponses(survey: string, dids: string[]) {
    const wanted = new Set(dids)
    return [...this.responses.values()].filter((r) => r.survey === survey && wanted.has(r.did))
  }

  async getAccess(survey: string) {
    return this.access.get(survey)
  }
  async putAccess(survey: string, access: AccessList) {
    this.access.set(survey, access)
  }

  async listAudiences(owner: string) {
    return [...this.audiences.values()].filter((a) => a.owner === owner)
  }
  async getAudiences(ids: string[]) {
    return ids.flatMap((id) => this.audiences.get(id) ?? [])
  }
  async putAudience(audience: Audience) {
    this.audiences.set(audience.id, audience)
  }
  async deleteAudience(id: string) {
    this.audiences.delete(id)
  }
}
