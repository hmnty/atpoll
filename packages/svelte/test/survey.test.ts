import { readFileSync } from 'node:fs'
import { type AnswerValue, defs, type Input, type Question, type Response, type Survey as SurveyRecord } from '@atpoll/lexicons'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import QuestionField from '../src/lib/QuestionField.svelte'
import Survey from '../src/lib/Survey.svelte'
import type { PollView } from '../src/lib/types.js'

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../../examples/${name}`, import.meta.url), 'utf8'))
const record: SurveyRecord = read('survey.json')
const draft: Response = read('response.json')

const view = (over: Partial<PollView> = {}): PollView => ({
  uri: 'at://x',
  record,
  state: 'open',
  viewer: { isOwner: false, mayAnswer: true },
  ...over,
})
const html = (v: PollView, props = {}) => render(Survey, { props: { view: v, onsave: async () => {}, ...props } }).body

describe('Survey', () => {
  it('starts on the first page', () => {
    const out = html(view())
    expect(out).toContain('How you edit your photos')
    expect(out).toContain('About you')
    expect(out).toContain('Which describes you best?')
    expect(out).toContain('Page 1')
    expect(out).not.toContain('Back')
  })

  it('resumes a draft on its page, with the path that led there', () => {
    const out = html(view({ viewer: { isOwner: false, mayAnswer: true, response: { record: draft, counted: false } } }))
    expect(out).toContain('Two edits of the same photo follow.')
    // about → taste: the hobby branch skips the work page.
    expect(out).toContain('Page 2')
    expect(out).toContain('Back')
  })

  it('thanks someone who has finished', () => {
    const done = { ...draft, status: 'complete' as const, page: undefined }
    const out = html(view({ viewer: { isOwner: false, mayAnswer: false, response: { record: done, counted: true } } }))
    expect(out).toContain('Thanks, your answers are in.')
    expect(out).not.toContain('Which describes you best?')
  })

  it('says why it can’t be answered', () => {
    expect(html(view({ state: 'closed', viewer: { isOwner: false, mayAnswer: false } }))).toContain('This survey has ended.')
    const out = html(view({ viewer: { isOwner: false, mayAnswer: false } }), { signedOut: true, href: '/signin' })
    expect(out).toContain('href="/signin"')
    expect(out).not.toContain('Which describes you best?')
  })
})

const q = (input: Input, extra: Partial<Question> = {}): Question => ({
  $type: defs('question'),
  id: 'q',
  prompt: 'The prompt',
  input,
  ...extra,
})
const field = (question: Question, value?: AnswerValue, props = {}) => render(QuestionField, { props: { question, value, ...props } }).body
const opts = [{ id: 'a', label: 'Apple' }, { id: 'b', label: 'Pear' }, { id: 'c', label: 'Plum' }]

describe('QuestionField', () => {
  it('draws each kind of question with its own input', () => {
    const cases: [Input, RegExp][] = [
      [{ $type: defs('choice'), options: opts }, /role="radiogroup"[\s\S]*role="radio"/],
      [{ $type: defs('choice'), options: opts, max: 2 }, /role="checkbox"/],
      [{ $type: defs('choice'), options: opts, display: 'dropdown' }, /<select/],
      [{ $type: defs('ranking'), options: opts }, /Move up|Keep this order/],
      [{ $type: defs('scale'), min: 1, max: 5, minLabel: 'Never', maxLabel: 'Always' }, /Never[\s\S]*Always/],
      [{ $type: defs('scale'), min: 0, max: 100 }, /type="range"/],
      [{ $type: defs('matrix'), rows: opts, columns: [{ id: 'y', label: 'Yes' }, { id: 'n', label: 'No' }] }, /<table/],
      [{ $type: defs('text'), long: true }, /<textarea/],
      [{ $type: defs('text'), format: 'email' }, /type="email"/],
      [{ $type: defs('number'), unit: 'km' }, /km/],
      [{ $type: defs('date'), mode: 'time' }, /type="time"/],
      [{ $type: defs('consent'), statement: 'I agree to the terms' }, /I agree to the terms/],
    ]
    for (const [input, expected] of cases) {
      const out = field(q(input))
      expect(out, input.$type).toContain('The prompt')
      expect(out, JSON.stringify(input)).toMatch(expected)
    }
  })

  it('offers a file picker only when the app can store files', () => {
    const input = { $type: defs('upload'), maxFiles: 2 }
    expect(field(q(input), undefined, { onupload: async () => ({}) })).toContain('type="file"')
    expect(field(q(input))).not.toContain('type="file"')
  })

  it('shows the chosen answer and the problem with it', () => {
    const out = field(q({ $type: defs('choice'), options: opts }), { $type: defs('choiceAnswer'), choices: ['b'] }, { error: 'Pick 1.' })
    expect(out).toMatch(/aria-checked="true"><!--\[-1--><!--\]--> <span[^>]*><\/span> <span>Pear/)
    expect(out).toContain('Pick 1.')
  })

  it('says a question type it doesn’t know can be answered elsewhere', () => {
    const out = field(q({ $type: 'com.example.colorPicker' }))
    expect(out).toContain('The prompt')
    expect(out).toMatch(/can’t be answered here|can't be answered here/)
  })
})
