import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import AudiencePicker from '../src/lib/AudiencePicker.svelte'
import PeoplePicker from '../src/lib/PeoplePicker.svelte'
import Pills from '../src/lib/Pills.svelte'
import PollEditor from '../src/lib/PollEditor.svelte'

const suggest = async () => []

describe('Pills', () => {
  it('is a radio group with the chosen pill checked', () => {
    const out = render(Pills, { props: { options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], value: 'b', label: 'Pick' } }).body
    expect(out).toContain('role="radiogroup"')
    expect(out).toContain('aria-label="Pick"')
    expect(out).toMatch(/aria-checked="true"[^>]*data-value="b"/)
    expect(out).toMatch(/aria-checked="false"[^>]*data-value="a"/)
  })
})

describe('PollEditor', () => {
  it('starts with a question, two answers, and pills for each setting', () => {
    const out = render(PollEditor, { props: { suggest } }).body
    expect(out).toContain('Ask a question')
    expect(out.match(/aria-label="Answer \d"/g)).toHaveLength(2)
    expect(out).toContain('Add an answer')
    expect(out).toContain('People can pick more than one')
    for (const label of ['Everyone', 'Chosen people', 'After voting', 'Always', 'When it ends', '1 day', '3 days', '1 week', 'No end']) {
      expect(out).toContain(`>${label}`)
    }
    expect(out).not.toContain('<select')
  })

  it('offers chosen people only when the app can suggest them', () => {
    const out = render(PollEditor, { props: {} }).body
    expect(out).not.toContain('Chosen people')
    // With one way to vote left, there's nothing to choose.
    expect(out).not.toContain('Who can vote')
  })

  it('takes an app’s own choices, such as a group’s members', () => {
    const out = render(PollEditor, {
      props: { suggest, group: 'did:plc:group', who: [{ value: 'public', label: 'Everyone' }, { value: 'group', label: 'Members' }, { value: 'invite', label: 'Chosen people' }] },
    }).body
    expect(out).toContain('>Members')
  })

  it('holds no more answers than the app allows', () => {
    const out = render(PollEditor, { props: { input: { question: 'Q', options: ['a', 'b', 'c'] }, limits: { options: 3 } } }).body
    expect(out.match(/aria-label="Answer \d"/g)).toHaveLength(3)
    expect(out).not.toContain('Add an answer')
  })
})

describe('PeoplePicker', () => {
  it('shows who was chosen, each removable', () => {
    const out = render(PeoplePicker, { props: { suggest, people: [{ did: 'did:plc:a', handle: 'a.test', displayName: 'Ada' }] } }).body
    expect(out).toContain('Ada')
    expect(out).toContain('aria-label="Remove Ada"')
    expect(out).toContain('role="combobox"')
  })
})

describe('AudiencePicker', () => {
  it('toggles saved audiences, with how many each holds', () => {
    const out = render(AudiencePicker, {
      props: { audiences: [{ id: 'x', name: 'Club', size: 12 }, { id: 'y', name: 'Judges' }], chosen: ['x'] },
    }).body
    expect(out).toMatch(/aria-pressed="true"[^>]*>Club<!--[^>]*--><span class="size[^"]*">12</)
    expect(out).toMatch(/aria-pressed="false"[^>]*>Judges/)
  })

  it('shows in the editor beside chosen people', () => {
    const input = { question: 'Q', options: ['a', 'b'], access: 'invite' as const }
    const out = render(PollEditor, { props: { input, suggest, audiences: [{ id: 'x', name: 'Club' }] } }).body
    expect(out).toContain('>Club')
    expect(out).toContain('Add people by handle')
  })
})
