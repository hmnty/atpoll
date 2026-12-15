// @vitest-environment happy-dom
import type { Answer, Survey as SurveyRecord } from '@atpoll/lexicons'
import { flushSync, mount, tick, unmount } from 'svelte'
import { afterEach, describe, expect, it } from 'vitest'
import example from '../../../examples/survey.json'
import Survey from '../src/lib/Survey.svelte'

const record = example as SurveyRecord
const view = { uri: 'at://x', record, state: 'open' as const, viewer: { isOwner: false, mayAnswer: true } }

let app: Record<string, unknown> | undefined
afterEach(() => {
  if (app) unmount(app)
  app = undefined
  document.body.innerHTML = ''
})

const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text) as HTMLButtonElement
const press = async (text: string) => {
  button(text).click()
  flushSync()
  await tick()
  flushSync()
}

describe('Survey in a browser', () => {
  it('checks each page, follows a branch, and saves the answers on the path', async () => {
    const saved: { answers: Answer[]; status: string }[] = []
    app = mount(Survey, { target: document.body, props: { view, onsave: async (answers: Answer[], status: string) => void saved.push({ answers, status }) } })
    flushSync()

    await press('Next')
    expect(document.body.textContent).toContain('Answer this to go on.')

    await press('I shoot for fun')
    await press('Next')
    // The hobby branch skips the tools page.
    expect(document.body.textContent).toContain('Two edits of the same photo follow.')
    expect(document.body.textContent).not.toContain('Lightroom')

    await press('Back')
    expect(document.body.textContent).toContain('Which describes you best?')
    await press('Next')

    await press('Warm')
    await press('4')
    await press('Submit')
    expect(saved).toHaveLength(1)
    expect(saved[0]!.status).toBe('complete')
    expect(saved[0]!.answers.map((a) => a.question)).toEqual(['role', 'edit', 'ease'])
    expect(document.body.textContent).toContain('Thanks, your answers are in.')
  })

  it('keeps the page and says so when saving fails', async () => {
    const one = { ...record, pages: [record.pages[0]!].map((p) => ({ ...p, next: undefined })) }
    app = mount(Survey, {
      target: document.body,
      props: { view: { ...view, record: one }, onsave: async () => Promise.reject(new Error('The network is down.')) },
    })
    flushSync()
    await press('I shoot for fun')
    await press('Submit')
    expect(document.body.textContent).toContain('The network is down.')
    expect(document.body.textContent).toContain('Which describes you best?')
  })
})
