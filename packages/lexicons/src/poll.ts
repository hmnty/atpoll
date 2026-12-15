/**
 * A simple poll: one question and its answers, with who can vote, when the
 * results show and when it ends. What most apps offer first, and what the
 * poll editor makes. Any survey the standard allows is still valid; this is
 * only the common shape, made the same way everywhere.
 */
import { defs, isQuestion, NSID, type Settings, type Survey } from './types.js'

export type SimplePollInput = {
  question: string
  /** The answers, in order. Blank ones are left out. */
  options: string[]
  /** Let people pick more than one. */
  multi?: boolean
  /** Who can vote. `group` needs `group`; `invite` keeps the list in the app's engine. Default `public`. */
  access?: 'public' | 'group' | 'invite'
  /** The group's DID, for a group's poll. */
  group?: string
  /** Default `afterAnswer`. `afterClose` needs `closesAt`. */
  results?: 'always' | 'afterAnswer' | 'afterClose'
  /** Who sees each answer. Default `public`. `private` needs `ballot`. */
  privacy?: 'public' | 'private'
  /** The ballot space a private poll's answers go to. */
  ballot?: string
  /** When votes stop counting. Any date string `Date.parse` reads. */
  closesAt?: string
}

/** Tighter limits an app may set. The standard's own always apply. */
export type SimplePollLimits = {
  /** Most answers. The standard allows 100. */
  options?: number
  /** Most graphemes in the question. The standard allows 300. */
  question?: number
  /** Most graphemes in an answer. The standard allows 300. */
  option?: number
  /** Longest run, in days, from now. No limit by default. */
  days?: number
}

/** The standard's limits, from the lexicons. */
export const SIMPLE_POLL_LIMITS = { options: 100, question: 300, option: 300 } as const

const graphemes = (s: string) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length
const answersOf = (input: SimplePollInput) => (input.options ?? []).map((o) => o.trim()).filter(Boolean)

/** Why `input` can't be a poll, in a short line for the person making it; null when it can. */
export function simplePollProblem(input: SimplePollInput, limits: SimplePollLimits = {}, now = new Date()): string | null {
  const most = {
    options: Math.min(limits.options ?? Infinity, SIMPLE_POLL_LIMITS.options),
    question: Math.min(limits.question ?? Infinity, SIMPLE_POLL_LIMITS.question),
    option: Math.min(limits.option ?? Infinity, SIMPLE_POLL_LIMITS.option),
  }
  const question = input.question?.trim() ?? ''
  if (!question) return 'Ask a question.'
  if (graphemes(question) > most.question) return 'That question is too long.'
  const options = answersOf(input)
  if (options.length < 2) return 'Give at least two answers.'
  if (options.length > most.options) return `${most.options} answers at most.`
  if (options.some((o) => graphemes(o) > most.option)) return 'One of the answers is too long.'
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return 'Two answers are the same.'
  if (input.access === 'group' && !input.group) return 'Pick the group.'
  if (input.privacy === 'private' && !input.ballot) return 'A private poll needs its ballot space.'
  if (input.results === 'afterClose' && !input.closesAt) return 'Pick when it ends, so the results can show.'
  if (input.closesAt) {
    const at = Date.parse(input.closesAt)
    if (Number.isNaN(at) || at <= now.getTime()) return 'Pick an end time in the future.'
    if (limits.days !== undefined && at > now.getTime() + limits.days * 86_400_000) {
      return `A poll can run for ${limits.days} days at most.`
    }
  }
  return null
}

/**
 * The survey record for `input`, which `simplePollProblem` has passed. Its
 * question is `q1` and its answers `o1`, `o2`, …, fixed from here on: an
 * edit keeps them and adds new IDs, never reuses one.
 */
export function simplePoll(input: SimplePollInput, now = new Date()): Survey {
  const question = input.question.trim()
  const options = answersOf(input)
  const settings: Settings = {
    access: input.access ?? 'public',
    privacy: input.privacy ?? 'public',
    resultsShown: input.results ?? 'afterAnswer',
    allowEdit: true,
    ...(input.closesAt ? { closesAt: new Date(input.closesAt).toISOString() } : {}),
    ...(input.ballot ? { ballot: input.ballot } : {}),
  }
  return {
    $type: NSID.survey,
    kind: 'poll',
    title: question,
    pages: [
      {
        id: 'p1',
        items: [
          {
            $type: defs('question'),
            id: 'q1',
            prompt: question,
            required: true,
            input: {
              $type: defs('choice'),
              options: options.map((label, i) => ({ id: `o${i + 1}`, label })),
              ...(input.multi ? { min: 1, max: options.length } : {}),
            },
          },
        ],
      },
    ],
    settings,
    ...(input.group ? { group: input.group } : {}),
    createdAt: now.toISOString(),
  }
}

/**
 * Whether `survey` is one choice question on one page, which a poll card can
 * show. Anything more needs a survey form. Not the same as `kind: 'poll'`,
 * which only says how its maker thinks of it.
 */
export function isSimplePoll(survey: Survey): boolean {
  const [page, ...more] = survey.pages
  const [item, ...rest] = page?.items ?? []
  return !more.length && !rest.length && !!item && isQuestion(item) && item.input.$type === defs('choice') && !item.visibleIf
}
