/** Answers and logic in words, as the survey's labels give them. */
import type {
  AnswerValue,
  ChoiceAnswer,
  Condition,
  ConsentAnswer,
  DateAnswer,
  MatrixAnswer,
  NumberAnswer,
  Option,
  Question,
  RankingAnswer,
  ScaleAnswer,
  Survey,
  TextAnswer,
  UploadAnswer,
} from './types.js'
import { defs, questionsOf } from './types.js'

/**
 * An answer in words, as its question's labels give it: for a person reading
 * one response, and for a spreadsheet. Undefined for a type this package
 * doesn't know.
 */
export function answerText(question: Question, value: AnswerValue): string | undefined {
  const input = question.input as { options?: Option[]; rows?: Option[]; columns?: Option[]; unit?: string }
  const label = (list: Option[] | undefined, id: string) => list?.find((o) => o.id === id)?.label ?? id
  switch (value.$type) {
    case defs('choiceAnswer'): {
      const v = value as ChoiceAnswer
      return [...(v.choices ?? []).map((c) => label(input.options, c)), ...(v.other ? [v.other] : [])].join('; ')
    }
    case defs('rankingAnswer'):
      return (value as RankingAnswer).order.map((id) => label(input.options, id)).join(' > ')
    case defs('scaleAnswer'):
      return String((value as ScaleAnswer).value)
    case defs('matrixAnswer'):
      return (value as MatrixAnswer).cells
        .map((c) => `${label(input.rows, c.row)}: ${c.columns.map((id) => label(input.columns, id)).join(', ')}`)
        .join('; ')
    case defs('textAnswer'):
      return (value as TextAnswer).text
    case defs('numberAnswer'):
      return `${(value as NumberAnswer).number}${input.unit ? ` ${input.unit}` : ''}`
    case defs('dateAnswer'): {
      const v = value as DateAnswer
      return v.end ? `${v.start} to ${v.end}` : v.start
    }
    case defs('uploadAnswer'): {
      const n = (value as UploadAnswer).files.length
      return `${n} ${n === 1 ? 'file' : 'files'}`
    }
    case defs('consentAnswer'):
      return (value as ConsentAnswer).agreed ? 'Agreed' : 'Didn’t agree'
    default:
      return undefined
  }
}

const OPS: Record<string, string> = {
  answered: 'is answered',
  equals: 'is',
  includes: 'includes',
  lt: 'is less than',
  gt: 'is more than',
  between: 'is between',
}

/**
 * A condition as a sentence, in the survey's own words: “Which describes you
 * best?” is “I shoot for fun”. For builders and for anyone reading the logic.
 */
export function describeCondition(survey: Survey, condition: Condition): string {
  if (condition.all) return condition.all.map((c) => describeCondition(survey, c)).join(' and ')
  if (condition.any) return condition.any.map((c) => describeCondition(survey, c)).join(' or ')
  if (condition.not) return `not (${describeCondition(survey, condition.not)})`
  const q = questionsOf(survey).find((x) => x.id === condition.question)
  const subject = q ? `“${q.prompt}”` : 'a missing question'
  const op = OPS[condition.op ?? ''] ?? condition.op ?? ''
  if (condition.op === 'answered') return `${subject} ${op}`
  const input = q?.input as { options?: Option[] } | undefined
  const word = (v: string) => (input?.options ? `“${input.options.find((o) => o.id === v)?.label ?? v}”` : v)
  const values = condition.values ?? []
  const said = condition.op === 'between' ? `${values[0] ?? '?'} and ${values[1] ?? '?'}` : values.map(word).join(condition.op === 'equals' ? ' and ' : ', ')
  return `${subject} ${op} ${said}`
}
