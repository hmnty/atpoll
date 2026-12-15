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
