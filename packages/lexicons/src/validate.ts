import { type Answers, evalCondition, nextPage } from './logic.js'
import {
  type AnswerValue,
  defs,
  DISQUALIFY,
  END,
  isQuestion,
  type KnownInput,
  type Question,
  type Response,
  type Survey,
} from './types.js'

const DECIMAL = /^-?\d+(\.\d+)?$/
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const graphemes = (s: string) => [...segmenter.segment(s)].length

/** The answer type each known input takes. */
const ANSWER_FOR: Record<string, string> = {
  [defs('choice')]: defs('choiceAnswer'),
  [defs('ranking')]: defs('rankingAnswer'),
  [defs('scale')]: defs('scaleAnswer'),
  [defs('matrix')]: defs('matrixAnswer'),
  [defs('text')]: defs('textAnswer'),
  [defs('number')]: defs('numberAnswer'),
  [defs('date')]: defs('dateAnswer'),
  [defs('upload')]: defs('uploadAnswer'),
  [defs('consent')]: defs('consentAnswer'),
}

export function isKnownInput(input: { $type: string }): input is KnownInput {
  return input.$type in ANSWER_FOR
}

const unique = (ids: string[]) => new Set(ids).size === ids.length

/**
 * Why an answer doesn't fit its question, or null when it does. An input type
 * this app doesn't know accepts any answer: it can't be checked, and it isn't
 * counted either.
 */
export function checkAnswer(question: Question, value: AnswerValue): string | null {
  const input = question.input
  if (!isKnownInput(input)) return null
  if (value.$type !== ANSWER_FOR[input.$type]) return `"${question.id}" takes ${ANSWER_FOR[input.$type]}`
  const v = value as never as Record<string, unknown>

  switch (input.$type) {
    case defs('choice'): {
      const choices = (v.choices as string[] | undefined) ?? []
      const ids = new Set(input.options.map((o) => o.id))
      if (!unique(choices)) return `"${question.id}" has an option chosen twice`
      if (choices.some((c) => !ids.has(c))) return `"${question.id}" has an unknown option`
      if (v.other !== undefined && !input.other) return `"${question.id}" doesn't offer "other"`
      const picked = choices.length + (v.other !== undefined ? 1 : 0)
      const min = input.min ?? 1
      const max = input.max ?? 1
      if (picked < min || picked > max) return `"${question.id}" takes ${min}–${max} choices`
      return null
    }
    case defs('ranking'): {
      const order = v.order as string[]
      const ids = new Set(input.options.map((o) => o.id))
      if (!unique(order)) return `"${question.id}" ranks an option twice`
      if (order.some((c) => !ids.has(c))) return `"${question.id}" ranks an unknown option`
      if (input.rankAll && order.length !== ids.size) return `"${question.id}" must rank every option`
      if (order.length === 0) return `"${question.id}" ranks nothing`
      return null
    }
    case defs('scale'): {
      const n = v.value as number
      const step = input.step ?? 1
      if (!Number.isInteger(n) || n < input.min || n > input.max || (n - input.min) % step !== 0) {
        return `"${question.id}" takes ${input.min}–${input.max} in steps of ${step}`
      }
      return null
    }
    case defs('matrix'): {
      const cells = v.cells as { row: string; columns: string[] }[]
      const rows = new Set(input.rows.map((o) => o.id))
      const columns = new Set(input.columns.map((o) => o.id))
      if (!unique(cells.map((c) => c.row))) return `"${question.id}" answers a row twice`
      for (const cell of cells) {
        if (!rows.has(cell.row)) return `"${question.id}" has an unknown row`
        if (cell.columns.length === 0 || !unique(cell.columns)) return `"${question.id}" has an empty or repeated cell`
        if (cell.columns.length > 1 && !input.multi) return `"${question.id}" takes one column per row`
        if (cell.columns.some((c) => !columns.has(c))) return `"${question.id}" has an unknown column`
      }
      return cells.length === 0 ? `"${question.id}" answers no rows` : null
    }
    case defs('text'): {
      const text = v.text as string
      if (graphemes(text) > (input.maxGraphemes ?? 500)) return `"${question.id}" is too long`
      return text.trim() === '' ? `"${question.id}" is empty` : null
    }
    case defs('number'): {
      const n = v.number as string
      if (!DECIMAL.test(n)) return `"${question.id}" takes a number`
      if (input.minValue !== undefined && DECIMAL.test(input.minValue) && Number(n) < Number(input.minValue)) {
        return `"${question.id}" is below ${input.minValue}`
      }
      if (input.maxValue !== undefined && DECIMAL.test(input.maxValue) && Number(n) > Number(input.maxValue)) {
        return `"${question.id}" is above ${input.maxValue}`
      }
      return null
    }
    case defs('date'): {
      if (typeof v.start !== 'string' || v.start === '') return `"${question.id}" takes a date`
      if (v.end !== undefined && !input.range) return `"${question.id}" takes one date, not a range`
      return null
    }
    case defs('upload'): {
      const files = v.files as unknown[]
      if (files.length === 0 || files.length > (input.maxFiles ?? 1)) return `"${question.id}" takes 1–${input.maxFiles ?? 1} files`
      return null
    }
    case defs('consent'): {
      if ((input.mustAgree ?? true) && v.agreed !== true) return `"${question.id}" must be agreed to`
      return null
    }
  }
  return null
}

export type Checked = {
  /** True when the response may be counted, if it is also complete. */
  valid: boolean
  problems: string[]
  /** The answers that count: those on the path taken, to questions shown, in known types. */
  answers: Map<string, AnswerValue>
  /** Where the path ended: `end` or `disqualify`. */
  ended: string
}

/**
 * Walk a response through the survey the way the respondent went: page by page,
 * showing questions whose `visibleIf` holds and following each page's branches.
 * Answers to hidden questions, or to pages not on the path, don't count.
 *
 * `checkRequired` is off when the response answered an earlier version of the
 * survey: a question added since can't have been required of it.
 */
export function checkResponse(survey: Survey, response: Pick<Response, 'answers'>, checkRequired = true): Checked {
  const given = new Map<string, AnswerValue>()
  for (const answer of response.answers) given.set(answer.question, answer.value)

  const answers = new Map<string, AnswerValue>()
  const problems: string[] = []
  let page = survey.pages[0]
  let ended = END
  // Branches only go forward, so a path visits each page at most once.
  for (let steps = 0; page && steps <= survey.pages.length; steps++) {
    for (const item of page.items) {
      if (!isQuestion(item)) continue
      if (item.visibleIf && !evalCondition(item.visibleIf, answers as Answers)) continue
      const value = given.get(item.id)
      if (value === undefined) {
        if (checkRequired && item.required) problems.push(`"${item.id}" is required`)
        continue
      }
      const problem = checkAnswer(item, value)
      if (problem) problems.push(problem)
      else if (isKnownInput(item.input)) answers.set(item.id, value)
    }
    const goto = nextPage(survey, page, answers)
    if (goto === END || goto === DISQUALIFY) {
      ended = goto
      break
    }
    page = survey.pages.find((p) => p.id === goto)
  }
  return { valid: problems.length === 0 && ended !== DISQUALIFY, problems, answers, ended }
}
