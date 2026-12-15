/**
 * Posting a poll or survey from the console. One for chosen people gets its
 * own private ballot first, then the record, then who's chosen.
 */
import { error } from '@sveltejs/kit'
import type { AccessList } from '@atpoll/engine'
import { NSID, type Survey } from '@atpoll/lexicons'
import { BallotError, createBallot } from './ballot.js'
import { engine } from './db.js'
import { keepsBallots } from './oauth.js'
import { write } from './repo.js'

export async function postSurvey(did: string, record: Survey, chosen?: AccessList): Promise<string> {
  let survey = record
  if (record.settings?.access === 'invite') {
    if (!(await keepsBallots(did))) error(403, 'Allow private ballots first.')
    const ballot = await createBallot(did).catch((e) => {
      if (e instanceof BallotError && e.unsupported) error(400, 'Your account’s host doesn’t do private ballots yet.')
      throw e
    })
    survey = { ...record, settings: { ...record.settings, privacy: 'private', ballot } }
  }
  const { uri } = await write(did, NSID.survey, survey as unknown as Record<string, unknown>)
  if (survey.settings?.ballot) await engine.setAccess(uri, did, chosen ?? { dids: [], audiences: [] })
  return uri
}

/** Where a survey lives in the console. */
export const pathOf = (uri: string) => {
  const [, , did, , rkey] = uri.split('/')
  return `/p/${did}/${rkey}`
}
