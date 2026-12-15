import { type AnswerValue, type Condition, defs, END, type Page, type Survey } from './types.js'

export type Answers = ReadonlyMap<string, AnswerValue>

const DECIMAL = /^-?\d+(\.\d+)?$/

/** A scale or number answer as a number, or undefined for any other answer. */
function numeric(value: AnswerValue): number | undefined {
  if (value.$type === defs('scaleAnswer')) return (value as { value: number }).value
  if (value.$type === defs('numberAnswer')) {
    const n = (value as { number: string }).number
    return DECIMAL.test(n) ? Number(n) : undefined
  }
  return undefined
}

function parseValue(v: string | undefined): number | undefined {
  return v !== undefined && DECIMAL.test(v) ? Number(v) : undefined
}

/** Whether a condition holds, given the answers so far. */
export function evalCondition(condition: Condition, answers: Answers): boolean {
  if (condition.all) return condition.all.every((c) => evalCondition(c, answers))
  if (condition.any) return condition.any.some((c) => evalCondition(c, answers))
  if (condition.not) return !evalCondition(condition.not, answers)
  if (condition.question === undefined) return false

  const value = answers.get(condition.question)
  if (condition.op === 'answered') return value !== undefined
  if (value === undefined) return false
  const values = condition.values ?? []

  switch (condition.op) {
    case 'equals': {
      if (value.$type === defs('choiceAnswer')) {
        const chosen = new Set((value as { choices?: string[] }).choices ?? [])
        return chosen.size === new Set(values).size && values.every((v) => chosen.has(v))
      }
      if (value.$type === defs('textAnswer')) return (value as { text: string }).text === values[0]
      const n = numeric(value)
      const target = parseValue(values[0])
      return n !== undefined && target !== undefined && n === target
    }
    case 'includes': {
      if (value.$type !== defs('choiceAnswer')) return false
      const chosen = new Set((value as { choices?: string[] }).choices ?? [])
      return values.every((v) => chosen.has(v))
    }
    case 'lt':
    case 'gt': {
      const n = numeric(value)
      const target = parseValue(values[0])
      if (n === undefined || target === undefined) return false
      return condition.op === 'lt' ? n < target : n > target
    }
    case 'between': {
      const n = numeric(value)
      const lo = parseValue(values[0])
      const hi = parseValue(values[1])
      return n !== undefined && lo !== undefined && hi !== undefined && n >= lo && n <= hi
    }
    default:
      // An op this app doesn't know never holds.
      return false
  }
}

/**
 * Where someone goes on leaving a page: the first branch that holds, or the next
 * page in order. Returns a page ID, `end` or `disqualify`.
 */
export function nextPage(survey: Survey, page: Page, answers: Answers): string {
  for (const branch of page.next ?? []) {
    if (evalCondition(branch.when, answers)) return branch.goto
  }
  const index = survey.pages.indexOf(page)
  return survey.pages[index + 1]?.id ?? END
}

