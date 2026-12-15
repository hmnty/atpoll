/**
 * The engine's storage across a network: for an app whose database is on
 * another machine than its engine (Zeens takes records in on its AppView and
 * counts on its web servers). Each `Store` method is one op, `{ op, ...args }`,
 * answered with its result. How the op travels (HTTP, a queue) and who may send
 * it are the app's: guard it, since it writes.
 */
import type { Store } from './store.js'

type Args = Record<string, any>

const OPS = {
  getSurveys: (s, a) => s.getSurveys(a.uris),
  getSurveyByBallot: (s, a) => s.getSurveyByBallot(a.space),
  putSurvey: (s, a) => s.putSurvey(a.row),
  deleteSurvey: (s, a) => s.deleteSurvey(a.uri),
  putSurveyVersion: (s, a) => s.putSurveyVersion(a.uri, a.cid, a.record),
  getSurveyVersions: (s, a) => s.getSurveyVersions(a.uri),
  addResponseVersion: (s, a) => s.addResponseVersion(a.row, a.version),
  deleteResponse: (s, a) => s.deleteResponse(a.uri),
  listResponses: (s, a) => s.listResponses(a.survey),
  getResponses: (s, a) => s.getResponses(a.survey, a.dids),
  getAccess: (s, a) => s.getAccess(a.survey),
  putAccess: (s, a) => s.putAccess(a.survey, a.access),
  listAudiences: (s, a) => s.listAudiences(a.owner),
  getAudiences: (s, a) => s.getAudiences(a.ids),
  putAudience: (s, a) => s.putAudience(a.audience),
  deleteAudience: (s, a) => s.deleteAudience(a.id),
} satisfies Record<keyof Store, (s: Store, a: Args) => Promise<unknown>>

export type StoreOp = keyof typeof OPS

/** Whether `op` names a `Store` method. */
export const isStoreOp = (op: unknown): op is StoreOp => typeof op === 'string' && Object.hasOwn(OPS, op)

/**
 * Runs one op against `store`, on the side that holds the database. The
 * result is `null` for "none", since `undefined` has no JSON form.
 */
export async function runStoreOp(store: Store, op: StoreOp, args: Args): Promise<unknown> {
  return (await OPS[op](store, args)) ?? null
}

/** A `Store` whose every method is an op sent with `send`, on the engine's side. */
export function remoteStore(send: (op: StoreOp, args: Args) => Promise<unknown>): Store {
  const call = <T>(op: StoreOp, args: Args) => send(op, args).then((r) => (r ?? undefined) as T)
  return {
    getSurveys: (uris) => (uris.length ? call('getSurveys', { uris }) : Promise.resolve([])),
    getSurveyByBallot: (space) => call('getSurveyByBallot', { space }),
    putSurvey: (row) => call('putSurvey', { row }),
    deleteSurvey: (uri) => call('deleteSurvey', { uri }),
    putSurveyVersion: (uri, cid, record) => call('putSurveyVersion', { uri, cid, record }),
    getSurveyVersions: (uri) => call('getSurveyVersions', { uri }),
    addResponseVersion: (row, version) => call('addResponseVersion', { row, version }),
    deleteResponse: (uri) => call('deleteResponse', { uri }),
    listResponses: (survey) => call('listResponses', { survey }),
    getResponses: (survey, dids) => (dids.length ? call('getResponses', { survey, dids }) : Promise.resolve([])),
    getAccess: (survey) => call('getAccess', { survey }),
    putAccess: (survey, access) => call('putAccess', { survey, access }),
    listAudiences: (owner) => call('listAudiences', { owner }),
    getAudiences: (ids) => (ids.length ? call('getAudiences', { ids }) : Promise.resolve([])),
    putAudience: (audience) => call('putAudience', { audience }),
    deleteAudience: (id) => call('deleteAudience', { id }),
  }
}
