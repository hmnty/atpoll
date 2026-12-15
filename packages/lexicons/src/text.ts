/**
 * An answer in words, as its question's labels give it: for a person reading
 * one response, and for a spreadsheet. Undefined for a type this package
 * doesn't know.
 */
import type {
  AnswerValue,
  ChoiceAnswer,
  ConsentAnswer,
  DateAnswer,
  MatrixAnswer,
  NumberAnswer,
  Option,
  Question,
  RankingAnswer,
  ScaleAnswer,
  TextAnswer,
  UploadAnswer,
} from './types.js'
import { defs } from './types.js'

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
