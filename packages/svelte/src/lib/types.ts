import type { QuestionResult, Response, Survey } from '@atpoll/lexicons'

/** What a poll card shows: the engine's survey view, or anything shaped like it. */
export type PollView = {
  uri: string
  record: Survey
  state: 'scheduled' | 'open' | 'closed'
  results?: { total: number; questions: QuestionResult[] }
  viewer?: {
    isOwner: boolean
    mayAnswer: boolean
    response?: { record: Response; counted: boolean }
  }
}

/** Someone who can be chosen to vote. The app fills this from its own directory. */
export type Person = {
  did: string
  handle: string
  displayName?: string
  /** An image URL the app serves (through its own image proxy, if it has one). */
  avatar?: string
  /** A short word beside them in suggestions, e.g. "Member". */
  note?: string
}

/** A saved audience the poll's maker can choose. `size` is how many people it holds, if known. */
export type AudienceChoice = { id: string; name: string; size?: number }
