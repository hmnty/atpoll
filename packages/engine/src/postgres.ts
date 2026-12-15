/**
 * The engine's `Store` on Postgres. Works with any pool that has
 * `query(text, params)` answering `{ rows }`: node-postgres (`pg.Pool`), and
 * PGlite for tests and local use. Call `ensureTables` once at start.
 *
 * Records are kept as the engine checked them. Nothing here decides who may
 * see what; the engine does.
 */
import type { Survey } from '@atpoll/lexicons'
import type { AccessList, Audience, ResponseRow, Store, SurveyRow } from './store.js'

export type Queryable = {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>
}

/** Creates the tables and indexes, if they aren't there yet. Their names start `atpoll_`. */
export async function ensureTables(db: Queryable): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS atpoll_surveys (
      uri           text PRIMARY KEY,
      cid           text NOT NULL,
      did           text NOT NULL,
      record        jsonb NOT NULL,
      ballot        text NOT NULL DEFAULT '',
      first_seen_at timestamptz NOT NULL
    )`)
  await db.query("CREATE INDEX IF NOT EXISTS atpoll_surveys_ballot ON atpoll_surveys (ballot) WHERE ballot <> ''")
  await db.query('CREATE INDEX IF NOT EXISTS atpoll_surveys_did ON atpoll_surveys (did)')
  await db.query(`
    CREATE TABLE IF NOT EXISTS atpoll_survey_versions (
      uri    text NOT NULL,
      cid    text NOT NULL,
      record jsonb NOT NULL,
      PRIMARY KEY (uri, cid)
    )`)
  // One row per response record: a person has one per survey in each place
  // (their public repo, the survey's ballot space).
  await db.query(`
    CREATE TABLE IF NOT EXISTS atpoll_responses (
      uri           text PRIMARY KEY,
      survey        text NOT NULL,
      did           text NOT NULL,
      space         text NOT NULL DEFAULT '',
      first_seen_at timestamptz NOT NULL
    )`)
  await db.query('CREATE INDEX IF NOT EXISTS atpoll_responses_survey ON atpoll_responses (survey, did)')
  await db.query(`
    CREATE TABLE IF NOT EXISTS atpoll_response_versions (
      uri     text NOT NULL REFERENCES atpoll_responses (uri) ON DELETE CASCADE,
      cid     text NOT NULL,
      record  jsonb NOT NULL,
      seen_at timestamptz NOT NULL,
      PRIMARY KEY (uri, cid)
    )`)
  // Who may answer an invite-only survey. Never published.
  await db.query(`
    CREATE TABLE IF NOT EXISTS atpoll_access (
      survey    text PRIMARY KEY,
      dids      jsonb NOT NULL DEFAULT '[]',
      audiences jsonb NOT NULL DEFAULT '[]'
    )`)
  await db.query(`
    CREATE TABLE IF NOT EXISTS atpoll_audiences (
      id         text PRIMARY KEY,
      owner      text NOT NULL,
      name       text NOT NULL,
      members    jsonb NOT NULL DEFAULT '[]',
      source     text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL,
      updated_at timestamptz NOT NULL
    )`)
  await db.query('CREATE INDEX IF NOT EXISTS atpoll_audiences_owner ON atpoll_audiences (owner)')
}

const iso = (t: unknown) => (t instanceof Date ? t.toISOString() : new Date(String(t)).toISOString())

const surveyRow = (r: any): SurveyRow => ({ uri: r.uri, cid: r.cid, did: r.did, record: r.record as Survey, firstSeenAt: iso(r.first_seen_at) })

const audienceRow = (r: any): Audience => ({
  id: r.id,
  owner: r.owner,
  name: r.name,
  members: r.members,
  ...(r.source ? { source: r.source } : {}),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
})

const RESPONSES = `
  SELECT r.uri, r.survey, r.did, r.space, r.first_seen_at,
         coalesce(json_agg(json_build_object('cid', v.cid, 'record', v.record, 'seenAt', v.seen_at) ORDER BY v.seen_at)
                  FILTER (WHERE v.cid IS NOT NULL), '[]') AS versions
    FROM atpoll_responses r
    LEFT JOIN atpoll_response_versions v ON v.uri = r.uri`

const responseRow = (r: any): ResponseRow => ({
  survey: r.survey,
  did: r.did,
  uri: r.uri,
  ...(r.space ? { space: r.space } : {}),
  firstSeenAt: iso(r.first_seen_at),
  versions: (typeof r.versions === 'string' ? JSON.parse(r.versions) : r.versions).map((v: any) => ({ ...v, seenAt: iso(v.seenAt) })),
})

/** The engine's `Store` on Postgres. */
export function postgresStore(db: Queryable): Store & { listSurveysBy(did: string): Promise<SurveyRow[]> } {
  return {
    async getSurveys(uris) {
      if (!uris.length) return []
      const { rows } = await db.query('SELECT * FROM atpoll_surveys WHERE uri = ANY($1)', [uris])
      return rows.map(surveyRow)
    },
    /** Someone's surveys, newest first. Not part of `Store`: for an app's "my polls". */
    async listSurveysBy(did) {
      const { rows } = await db.query('SELECT * FROM atpoll_surveys WHERE did = $1 ORDER BY first_seen_at DESC', [did])
      return rows.map(surveyRow)
    },
    async getSurveyByBallot(space) {
      const { rows } = await db.query('SELECT * FROM atpoll_surveys WHERE ballot = $1 LIMIT 1', [space])
      return rows[0] ? surveyRow(rows[0]) : undefined
    },
    async putSurvey(row) {
      await db.query(
        `INSERT INTO atpoll_surveys (uri, cid, did, record, ballot, first_seen_at) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (uri) DO UPDATE SET cid = $2, did = $3, record = $4, ballot = $5`,
        [row.uri, row.cid, row.did, row.record, row.record.settings?.ballot ?? '', row.firstSeenAt],
      )
    },
    async deleteSurvey(uri) {
      await db.query('DELETE FROM atpoll_surveys WHERE uri = $1', [uri])
    },
    async putSurveyVersion(uri, cid, record) {
      await db.query('INSERT INTO atpoll_survey_versions (uri, cid, record) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [uri, cid, record])
    },
    async getSurveyVersions(uri) {
      const { rows } = await db.query('SELECT cid, record FROM atpoll_survey_versions WHERE uri = $1', [uri])
      return Object.fromEntries(rows.map((r) => [r.cid, r.record as Survey]))
    },

    async addResponseVersion(row, version) {
      await db.query(
        `INSERT INTO atpoll_responses (uri, survey, did, space, first_seen_at) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (uri) DO NOTHING`,
        [row.uri, row.survey, row.did, row.space ?? '', version.seenAt],
      )
      await db.query(
        'INSERT INTO atpoll_response_versions (uri, cid, record, seen_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [row.uri, version.cid, version.record, version.seenAt],
      )
    },
    async deleteResponse(uri) {
      const { rows } = await db.query('DELETE FROM atpoll_responses WHERE uri = $1 RETURNING survey', [uri])
      return rows[0]?.survey
    },
    async listResponses(survey) {
      const { rows } = await db.query(`${RESPONSES} WHERE r.survey = $1 GROUP BY r.uri`, [survey])
      return rows.map(responseRow)
    },
    async getResponses(survey, dids) {
      if (!dids.length) return []
      const { rows } = await db.query(`${RESPONSES} WHERE r.survey = $1 AND r.did = ANY($2) GROUP BY r.uri`, [survey, dids])
      return rows.map(responseRow)
    },

    async getAccess(survey) {
      const { rows } = await db.query('SELECT dids, audiences FROM atpoll_access WHERE survey = $1', [survey])
      return rows[0] ? ({ dids: rows[0].dids, audiences: rows[0].audiences } as AccessList) : undefined
    },
    async putAccess(survey, access) {
      await db.query(
        `INSERT INTO atpoll_access (survey, dids, audiences) VALUES ($1, $2, $3)
         ON CONFLICT (survey) DO UPDATE SET dids = $2, audiences = $3`,
        [survey, JSON.stringify(access.dids), JSON.stringify(access.audiences)],
      )
    },

    async listAudiences(owner) {
      const { rows } = await db.query('SELECT * FROM atpoll_audiences WHERE owner = $1 ORDER BY name', [owner])
      return rows.map(audienceRow)
    },
    async getAudiences(ids) {
      if (!ids.length) return []
      const { rows } = await db.query('SELECT * FROM atpoll_audiences WHERE id = ANY($1)', [ids])
      return rows.map(audienceRow)
    },
    async putAudience(a) {
      await db.query(
        `INSERT INTO atpoll_audiences (id, owner, name, members, source, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET name = $3, members = $4, source = $5, updated_at = $7`,
        [a.id, a.owner, a.name, JSON.stringify(a.members), a.source ?? '', a.createdAt, a.updatedAt],
      )
    },
    async deleteAudience(id) {
      await db.query('DELETE FROM atpoll_audiences WHERE id = $1', [id])
    },
  }
}
