import { readFileSync } from 'node:fs'
import { checkSurvey, defs, type Question, type Survey } from '@atpoll/lexicons'
import { Engine, MemoryStore } from '@atpoll/engine'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { builderProblem, freshId, KINDS, move, newQuestion, pruneLogic, usedIds } from '../src/lib/builder.js'
import SurveyBuilder from '../src/lib/SurveyBuilder.svelte'

const example: Survey = JSON.parse(readFileSync(new URL('../../../examples/survey.json', import.meta.url), 'utf8'))

const blank = (): Survey => ({ $type: 'space.atpoll.survey', kind: 'survey', title: '', pages: [{ id: 'p1', items: [] }], createdAt: '' })

describe('builder helpers', () => {
  it('never reuses an ID, even one deleted since', () => {
    const used = usedIds(example)
    expect(used.has('role')).toBe(true)
    expect(used.has('hobby')).toBe(true)
    const taken = new Set(['q1', 'q2'])
    expect(freshId(taken, 'q')).toBe('q3')
    expect(freshId(taken, 'q')).toBe('q4')
  })

  it('makes a valid question of every type', () => {
    for (const k of KINDS) {
      const used = new Set<string>()
      const q = newQuestion(k.type, used)
      const labelled = JSON.parse(JSON.stringify(q).replace(/"label":""/g, '"label":"x"').replace(/"prompt":""/, '"prompt":"Q"').replace(/"statement":""/, '"statement":"ok"'))
      // Distinct labels, so the problem check passes on lists.
      let n = 0
      for (const key of ['options', 'rows', 'columns']) for (const o of labelled.input[key] ?? []) o.label = `x${n++}`
      const survey = { ...blank(), title: 'T', pages: [{ id: 'p1', items: [labelled] }] }
      expect(builderProblem(survey), k.type).toBeNull()
    }
  })

  it('makes records the engine takes in, with one question of every type', async () => {
    const used = new Set<string>()
    let n = 0
    const items = KINDS.map((k) => {
      const q = newQuestion(k.type, used)
      q.prompt = k.label
      const input = q.input as Record<string, unknown>
      for (const key of ['options', 'rows', 'columns']) for (const o of (input[key] as { label: string }[] | undefined) ?? []) o.label = `x${n++}`
      if (k.type === 'consent') input.statement = 'I agree'
      return q
    })
    const record = { ...blank(), title: 'Every kind', pages: [{ id: 'p1', items }], createdAt: new Date().toISOString() }
    expect(builderProblem(record)).toBeNull()
    const engine = new Engine({ store: new MemoryStore() })
    const taken = await engine.ingest({ action: 'create', did: 'did:plc:me', collection: 'space.atpoll.survey', rkey: 'a', cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm', record })
    expect(taken).toEqual({ indexed: true })
  })

  it('moves within bounds', () => {
    expect(move([1, 2, 3], 0, 1)).toEqual([2, 1, 3])
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
  })

  it('says what stops a survey being posted, in plain words', () => {
    expect(builderProblem(blank())).toBe('Give it a title.')
    expect(builderProblem({ ...blank(), title: 'T' })).toBe('Add a question.')
    const q = newQuestion('choice', new Set()) as Question
    q.prompt = 'Pick'
    const s = { ...blank(), title: 'T', pages: [{ id: 'p1', items: [q] }] }
    expect(builderProblem(s)).toBe('Question 1 needs at least two answers.')
  })

  it('drops logic that no longer fits after a move', () => {
    // Put the page with the branch's target before it: the branch would go back.
    const swapped = { ...example, pages: [example.pages[2]!, example.pages[0]!, example.pages[1]!] }
    expect(checkSurvey(swapped).length).toBeGreaterThan(0)
    expect(checkSurvey(pruneLogic(swapped))).toEqual([])
    expect(pruneLogic(example)).toEqual(example)
  })
})

describe('SurveyBuilder', () => {
  it('edits a survey: its pages, items, logic and settings', () => {
    const out = render(SurveyBuilder, { props: { survey: structuredClone(example) } }).body
    expect(out).toContain('Page 1')
    expect(out).toContain('Page 3')
    expect(out).toContain('After this page')
    expect(out).toContain('Which describes you best?')
    expect(out).toContain('+ Choice')
    expect(out).toContain('Results show')
    expect(out).toContain('People can save and finish later')
    expect(out).not.toContain('+ Image') // no way to store images given
  })
  it('offers images when the app can store them', () => {
    expect(render(SurveyBuilder, { props: { survey: blank(), onupload: async () => ({}) as never } }).body).toContain('+ Image')
  })
})
