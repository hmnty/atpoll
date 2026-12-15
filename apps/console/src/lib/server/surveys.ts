/**
 * Posting a poll or survey from the console. One for chosen people gets its
 * own private ballot first; then the record; then who's chosen, and the
 * ballot's member list to match.
 */
import type { AccessList } from '@atpoll/engine'
import { NSID, type Survey } from '@atpoll/lexicons'
import { BallotError, createBallot, membersOf } from './ballot.js'
import { engine } from './db.js'
import { write } from './repo.js'

export async function postSurvey(did: string, record: Survey, chosen?: AccessList): Promise<string> {
  let survey = record
  if (record.settings?.access === 'invite') {
    const ballot = await createBallot(did).catch((e) => {
      if (e instanceof BallotError && e.unsupported) throw new Error('Your account’s host doesn’t do private ballots yet.')
      throw e
    })
    survey = { ...record, settings: { ...record.settings, privacy: 'private', ballot } }
  }
  const { uri } = await write(did, NSID.survey, survey as unknown as Record<string, unknown>)
  if (survey.settings?.ballot) await choose(uri, did, chosen ?? { dids: [], audiences: [] })
  return uri
}

/** Who may answer a poll for chosen people, and its ballot's members to match. */
export async function choose(survey: string, owner: string, chosen: AccessList): Promise<void> {
  await engine.setAccess(survey, owner, chosen)
  await engine.syncMembers(survey, owner, membersOf(owner))
}

/** Where a survey lives in the console. */
export const pathOf = (uri: string) => {
  const [, , did, , rkey] = uri.split('/')
  return `/p/${did}/${rkey}`
}
