import { readFileSync } from 'node:fs'
import { defs, type Survey } from '@atpoll/lexicons'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import LockedPoll from '../src/lib/LockedPoll.svelte'
import Poll from '../src/lib/Poll.svelte'
import type { PollView } from '../src/lib/types.js'

const record: Survey = JSON.parse(readFileSync(new URL('../../../examples/poll.json', import.meta.url), 'utf8'))
const onvote = async () => {}
const results = {
  total: 4,
  questions: [{ question: 'theme', answered: 4, options: [{ key: 'a', count: 3 }, { key: 'b', count: 1 }, { key: 'c', count: 0 }] }],
}
const myVote = { record: { survey: { uri: 'at://x', cid: 'y' }, status: 'complete', createdAt: '', answers: [{ question: 'theme', value: { $type: defs('choiceAnswer'), choices: ['b'] } }] }, counted: true }
const html = (view: PollView, props = {}) => render(Poll, { props: { view, onvote, ...props } }).body

describe('Poll', () => {
  it('asks for a vote, with results hidden until then', () => {
    const out = html({ uri: 'at://x', record, state: 'open', viewer: { isOwner: false, mayAnswer: true } })
    expect(out).toContain('What should we shoot next month?')
    expect(out).toContain('role="radiogroup"')
    expect(out).toContain('Results show after you vote')
    expect(out).toMatch(/class="vote[^"]*"[^>]*disabled/)
  })

  it('shows counts and the viewer’s vote after voting', () => {
    const out = html({ uri: 'at://x', record, state: 'open', results, viewer: { isOwner: false, mayAnswer: true, response: myVote } })
    expect(out).toContain('75%')
    expect(out).toContain('4 votes')
    expect(out).toContain('Change vote')
    const selected = out.match(/<button[^>]*class="option[^"]*\bselected\b[^"]*"[^>]*>\s*<span[^>]*>([^<]*)/)
    expect(selected?.[1]).toBe('Night streets')
  })

  it('shows a closed poll’s counts with no way to vote', () => {
    const out = html({ uri: 'at://x', record, state: 'closed', results, viewer: { isOwner: false, mayAnswer: false } })
    expect(out).toContain('Closed')
    expect(out).not.toMatch(/class="vote/)
  })

  it('shows the host’s note in place of the results note', () => {
    const out = html({ uri: 'at://x', record, state: 'open', viewer: { isOwner: false, mayAnswer: false } }, { note: 'Only members can vote' })
    expect(out).toContain('Only members can vote')
    expect(out).not.toContain('Results show after you vote')
  })

  it('asks someone signed out to sign in', () => {
    const out = html({ uri: 'at://x', record, state: 'open' }, { signedOut: true, href: '/login' })
    expect(out).toContain('Sign in to vote')
  })

  it('links out for a survey it can’t show inline', () => {
    const survey = { ...record, kind: 'survey', pages: [...record.pages, { id: 'p2', items: [] }] }
    const text = { ...survey, pages: [{ id: 'p1', items: [{ $type: defs('question'), id: 'q', prompt: 'Why?', input: { $type: defs('text') } }] }] }
    const out = html({ uri: 'at://x', record: text as Survey, state: 'open' }, { href: '/s/1' })
    expect(out).toContain('Open to answer')
    expect(out).not.toMatch(/class="options/)
  })
})

describe('LockedPoll', () => {
  it('shows a lock and the host’s line', () => {
    const out = render(LockedPoll, { props: { message: 'This poll is for the group’s members' } }).body
    expect(out).toContain('<svg')
    expect(out).toContain('This poll is for the group’s members')
  })
})
