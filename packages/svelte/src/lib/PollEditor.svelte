<!--
  Making a simple poll: the question, its answers, and pills for who can vote,
  when the results show and when it ends. The app binds `input` (what
  `simplePoll` makes the record from), `people` and `chosenAudiences` (for
  chosen people) and `problem` (a short line while it isn't ready, else
  null), and posts it when it chooses.
-->
<script lang="ts">
  import { type SimplePollInput, type SimplePollLimits, simplePollProblem } from '@atpoll/lexicons'
  import AudiencePicker from './AudiencePicker.svelte'
  import PeoplePicker from './PeoplePicker.svelte'
  import Pills from './Pills.svelte'
  import type { AudienceChoice, Person } from './types.js'

  type Access = NonNullable<SimplePollInput['access']>
  type Results = NonNullable<SimplePollInput['results']>

  type Props = {
    input?: SimplePollInput
    people?: Person[]
    /** IDs of the saved audiences chosen, beside the people. */
    chosenAudiences?: string[]
    /** The maker's saved audiences, offered for chosen people. */
    audiences?: AudienceChoice[]
    problem?: string | null
    /** Who can vote, as offered here. An app with groups adds `group` ("Members"). Chosen people needs `suggest`. */
    who?: { value: Access; label: string }[]
    /** The group's DID, for a group's poll. */
    group?: string
    /** Suggestions for chosen people. */
    suggest?: (query: string) => Promise<Person[]>
    /** The app's limits. By default six answers of up to 100 characters, and 90 days. */
    limits?: SimplePollLimits
    /** One line under "Who can vote", per choice: what voting there shows. */
    notes?: Partial<Record<Access, string>>
  }
  let {
    input = $bindable(),
    people = $bindable([]),
    chosenAudiences = $bindable([]),
    audiences = [],
    problem = $bindable(null),
    who = [
      { value: 'public', label: 'Everyone' },
      { value: 'invite', label: 'Chosen people' },
    ],
    group,
    suggest,
    limits = { options: 6, option: 100, days: 90 },
    notes = {
      public: 'Votes are public, like likes.',
      group: 'Votes are public, like likes.',
      invite: 'Only the people you choose can vote. You see their votes; they don’t see each other’s.',
    },
  }: Props = $props()

  const offered = $derived(who.filter((w) => w.value !== 'invite' || suggest))
  const ENDS = [
    { value: '1', label: '1 day' },
    { value: '3', label: '3 days' },
    { value: '7', label: '1 week' },
    { value: 'none', label: 'No end' },
  ]
  const RESULTS: { value: Results; label: string }[] = [
    { value: 'afterAnswer', label: 'After voting' },
    { value: 'always', label: 'Always' },
    { value: 'afterClose', label: 'When it ends' },
  ]

  let question = $state(input?.question ?? '')
  let options = $state(input?.options?.length ? [...input.options] : ['', ''])
  let multi = $state(input?.multi ?? false)
  let access = $state<Access>(input?.access ?? 'public')
  let results = $state<Results>(input?.results ?? 'afterAnswer')
  let ends = $state('7')
  const mostOptions = $derived(limits.options ?? 6)

  // A choice the app stopped offering falls back to its first.
  $effect(() => {
    if (!offered.some((w) => w.value === access)) access = offered[0]?.value ?? 'public'
  })

  $effect(() => {
    const days = Number(ends)
    const next: SimplePollInput = {
      question,
      options: [...options],
      multi,
      access,
      results,
      ...(group ? { group } : {}),
      ...(days ? { closesAt: new Date(Date.now() + days * 86_400_000).toISOString() } : {}),
    }
    input = next
    problem = simplePollProblem(next, limits) ?? (access === 'invite' && !people.length && !chosenAudiences.length ? 'Add the people who can vote.' : null)
  })

  function addOption() {
    if (options.length < mostOptions) options = [...options, '']
  }
  function removeOption(i: number) {
    if (options.length > 2) options = options.filter((_, n) => n !== i)
  }
</script>

<div class="editor">
  <input class="question" placeholder="Ask a question" maxlength={limits.question ?? 300} bind:value={question} aria-label="Question" />

  <div class="answers">
    {#each options as _, i (i)}
      <div class="answer">
        <input placeholder="Answer {i + 1}" maxlength={limits.option ?? 300} bind:value={options[i]} aria-label="Answer {i + 1}" />
        {#if options.length > 2}
          <button type="button" class="remove" aria-label="Remove answer {i + 1}" onclick={() => removeOption(i)}>×</button>
        {/if}
      </div>
    {/each}
    {#if options.length < mostOptions}
      <button type="button" class="add" onclick={addOption}>Add an answer</button>
    {/if}
  </div>

  <label class="switch">
    <input type="checkbox" role="switch" bind:checked={multi} />
    <span class="track" aria-hidden="true"><span class="knob"></span></span>
    People can pick more than one
  </label>

  {#if offered.length > 1}
    <section>
      <h3>Who can vote</h3>
      <Pills options={offered} bind:value={access} label="Who can vote" />
      {#if notes[access]}<p class="note">{notes[access]}</p>{/if}
      {#if access === 'invite' && suggest}
        <AudiencePicker {audiences} bind:chosen={chosenAudiences} />
        <PeoplePicker bind:people {suggest} />
      {/if}
    </section>
  {/if}

  <section>
    <h3>Results</h3>
    <Pills options={RESULTS} bind:value={results} label="When results show" />
    {#if results === 'afterClose' && ends === 'none'}<p class="note">Pick when it ends, so the results can show.</p>{/if}
  </section>

  <section>
    <h3>Ends</h3>
    <Pills options={ENDS} bind:value={ends} label="When it ends" />
  </section>
</div>

<style>
  .editor {
    display: grid;
    gap: 1.25rem;
  }
  input:not([type='checkbox']) {
    box-sizing: border-box;
    width: 100%;
    padding: 0.625rem 0.75rem;
    border: 1px solid var(--c-input-border, #ccc);
    border-radius: 0.5rem;
    background: var(--c-field-bg, #fff);
    color: var(--c-text-primary, #111);
    font: inherit;
    font-size: 1rem;
  }
  input:not([type='checkbox']):focus {
    outline: none;
    border-color: var(--c-brand-text, #2563eb);
  }
  input::placeholder {
    color: var(--c-field-placeholder, #8a8a93);
  }
  .question {
    font-weight: 500;
  }
  .answers {
    display: grid;
    gap: 0.5rem;
  }
  .answer {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .remove {
    flex-shrink: 0;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: 9999px;
    background: none;
    color: var(--c-text-muted, #6b6b73);
    font-size: 1.25rem;
    line-height: 1;
    cursor: pointer;
  }
  .remove:hover {
    background: var(--c-surface-hover, #f3f3f5);
    color: var(--c-text-primary, #111);
  }
  .add {
    justify-self: start;
    padding: 0.25rem 0;
    border: 0;
    background: none;
    color: var(--c-brand-text, #2563eb);
    font: inherit;
    font-size: 0.9375rem;
    font-weight: 500;
    cursor: pointer;
  }
  .switch {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    color: var(--c-text-primary, #111);
    font-size: 0.9375rem;
    cursor: pointer;
  }
  .switch input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }
  .track {
    position: relative;
    flex-shrink: 0;
    width: 2.75rem;
    height: 1.5rem;
    border-radius: 9999px;
    background: var(--c-surface-border, #d4d4d8);
    transition: background-color 0.15s;
  }
  .knob {
    position: absolute;
    top: 0.125rem;
    left: 0.125rem;
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 9999px;
    background: var(--c-toggle-on-contrast, #fff);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
    transition: transform 0.15s;
  }
  .switch input:checked + .track {
    background: var(--c-toggle-on, #22c55e);
  }
  .switch input:checked + .track .knob {
    transform: translateX(1.25rem);
  }
  .switch input:focus-visible + .track {
    outline: 2px solid var(--c-brand-text, #2563eb);
    outline-offset: 2px;
  }
  section {
    display: grid;
    gap: 0.5rem;
  }
  h3 {
    margin: 0;
    color: var(--c-text-secondary, #3f3f46);
    font-size: 0.8125rem;
    font-weight: 500;
  }
  .note {
    margin: 0;
    color: var(--c-text-muted, #6b6b73);
    font-size: 0.8125rem;
  }
</style>
