<!--
  Editing one question in the builder: what it asks, its help and image,
  whether it must be answered, what its type needs (answers, a scale's ends,
  a grid's rows and columns, …) and when it shows.
-->
<script lang="ts">
  import { type Blob, type Condition, defs, type Image, type Media, type Option, type Question, type Survey } from '@atpoll/lexicons'
  import { kindOf, KINDS, move } from './builder.js'
  import ConditionEditor from './ConditionEditor.svelte'
  import ImagePicker from './ImagePicker.svelte'
  import Pills from './Pills.svelte'
  import Switch from './Switch.svelte'

  type Props = {
    question: Question
    survey: Survey
    /** Questions before this one, which its condition may name. */
    before: Question[]
    /** A new ID that the survey has never used, with this prefix. */
    fresh: (prefix: string) => string
    onupload?: (file: File) => Promise<Blob>
    mediaSrc?: (media: Media) => string | undefined
  }
  let { question = $bindable(), survey, before, fresh, onupload, mediaSrc }: Props = $props()

  // Each type's fields, edited in place; the type itself never changes here.
  const input = $derived(question.input as Record<string, any>)
  const kind = $derived(kindOf(question))
  const kindLabel = $derived(KINDS.find((k) => k.type === kind)?.label ?? 'Question')

  let showHelp = $state(question.help !== undefined)
  let showLogic = $state(question.visibleIf !== undefined)

  // ── Lists of answers, rows or columns ──
  function addTo(key: 'options' | 'rows' | 'columns') {
    input[key] = [...(input[key] as Option[]), { id: fresh('o'), label: '' }]
  }
  function removeFrom(key: 'options' | 'rows' | 'columns', i: number) {
    const list = input[key] as Option[]
    if (list.length <= (key === 'options' ? 2 : 1)) return
    input[key] = list.filter((_, n) => n !== i)
    // A multi-choice limit can't be above the answers left.
    if (key === 'options' && input.max > input.options.length) input.max = input.options.length
  }
  const moveIn = (key: 'options' | 'rows' | 'columns', i: number, by: -1 | 1) => (input[key] = move(input[key] as Option[], i, by))

  // ── Choice ──
  const multi = $derived((input.max ?? 1) > 1)
  function setMulti(on: boolean) {
    if (on) {
      input.min = 1
      input.max = input.options.length
    } else {
      delete input.min
      delete input.max
    }
  }
  const DISPLAY = [
    { value: 'list', label: 'List' },
    { value: 'grid', label: 'Grid' },
    { value: 'dropdown', label: 'Dropdown' },
  ]

  // ── Ranking ──
  const TALLY = [
    { value: 'average', label: 'Average rank' },
    { value: 'irv', label: 'Instant runoff' },
    { value: 'borda', label: 'Borda count' },
  ]

  // ── Text ──
  const LENGTH = [
    { value: 'short', label: 'Short' },
    { value: 'long', label: 'Long' },
  ]
  const FORMAT = [
    { value: 'any', label: 'Anything' },
    { value: 'email', label: 'Email' },
    { value: 'url', label: 'Link' },
  ]

  // ── Date ──
  const MODES = [
    { value: 'date', label: 'Date' },
    { value: 'time', label: 'Time' },
    { value: 'datetime', label: 'Date and time' },
  ]

  // ── Upload ──
  const ACCEPT = [
    { value: 'image/*', label: 'Images' },
    { value: 'application/pdf', label: 'PDFs' },
    { value: 'any', label: 'Any file' },
  ]

  /** Sets or clears an optional field from a text box: blank removes it. */
  function optional(key: string, value: string, asNumber = false) {
    const v = value.trim()
    if (!v) delete input[key]
    else input[key] = asNumber ? Number(v) : v
  }

  // ── Image ──
  let image = $state<Image | undefined>(question.media?.find((m) => m.$type === defs('image')) as Image | undefined)
  $effect(() => {
    if (image) question.media = [image]
    else delete question.media
  })

  // ── When it shows ──
  function setLogic(on: boolean) {
    showLogic = on
    if (!on) delete question.visibleIf
  }
  const blank: Condition = {}
</script>

<div class="editor">
  <p class="kind">{kindLabel}</p>
  <input class="field prompt" placeholder="Ask a question" aria-label="Question" maxlength="1000" bind:value={question.prompt} />

  {#if showHelp}
    <input class="field" placeholder="Help text, shown under the question" aria-label="Help text" bind:value={question.help} />
  {:else}
    <button type="button" class="link" onclick={() => ((showHelp = true), (question.help = ''))}>Add help text</button>
  {/if}

  {#if onupload}<ImagePicker bind:image {onupload} {mediaSrc} />{/if}

  {#snippet list(key: 'options' | 'rows' | 'columns', name: string)}
    <ol class="list">
      {#each input[key] as o, i (o.id)}
        <li>
          <input class="field" placeholder="{name} {i + 1}" aria-label="{name} {i + 1}" maxlength="300" bind:value={o.label} />
          <button type="button" class="icon" aria-label="Move up" disabled={i === 0} onclick={() => moveIn(key, i, -1)}>↑</button>
          <button type="button" class="icon" aria-label="Move down" disabled={i === input[key].length - 1} onclick={() => moveIn(key, i, 1)}>↓</button>
          <button type="button" class="icon" aria-label="Remove {name.toLowerCase()} {i + 1}" onclick={() => removeFrom(key, i)}>×</button>
        </li>
      {/each}
    </ol>
    <button type="button" class="link" onclick={() => addTo(key)}>Add {name === 'Answer' ? 'an answer' : `a ${name.toLowerCase()}`}</button>
  {/snippet}

  {#if kind === 'choice'}
    {@render list('options', 'Answer')}
    <Switch checked={multi} label="People can pick more than one" onchange={setMulti} />
    <Switch bind:checked={() => input.other ?? false, (v) => (v ? (input.other = true) : delete input.other)} label="Add an “Other” answer people write in" />
    <Switch bind:checked={() => input.shuffle ?? false, (v) => (v ? (input.shuffle = true) : delete input.shuffle)} label="Shuffle the answers for each person" />
    <div class="row"><span class="muted">Show as</span><Pills options={DISPLAY} label="Show as" bind:value={() => input.display ?? 'list', (v) => (v === 'list' ? delete input.display : (input.display = v))} /></div>
  {:else if kind === 'ranking'}
    {@render list('options', 'Answer')}
    <Switch bind:checked={() => input.rankAll ?? false, (v) => (v ? (input.rankAll = true) : delete input.rankAll)} label="People must rank every answer" />
    <div class="row"><span class="muted">Winner by</span><Pills options={TALLY} label="Winner by" bind:value={() => input.tally ?? 'average', (v) => (input.tally = v)} /></div>
  {:else if kind === 'scale'}
    <div class="pair">
      <label>From <input class="field num" type="number" bind:value={input.min} /></label>
      <label>To <input class="field num" type="number" bind:value={input.max} /></label>
    </div>
    <div class="pair">
      <input class="field" placeholder="Label for {input.min}" aria-label="Label for the bottom" value={input.minLabel ?? ''} oninput={(e) => optional('minLabel', e.currentTarget.value)} />
      <input class="field" placeholder="Label for {input.max}" aria-label="Label for the top" value={input.maxLabel ?? ''} oninput={(e) => optional('maxLabel', e.currentTarget.value)} />
    </div>
  {:else if kind === 'matrix'}
    <p class="muted">Rows</p>
    {@render list('rows', 'Row')}
    <p class="muted">Columns</p>
    {@render list('columns', 'Column')}
    <Switch bind:checked={() => input.multi ?? false, (v) => (v ? (input.multi = true) : delete input.multi)} label="More than one column per row" />
  {:else if kind === 'text'}
    <div class="row"><span class="muted">Answer</span><Pills options={LENGTH} label="Answer length" bind:value={() => (input.long ? 'long' : 'short'), (v) => (v === 'long' ? (input.long = true) : delete input.long)} /></div>
    <div class="row"><span class="muted">Accepts</span><Pills options={FORMAT} label="Accepts" bind:value={() => input.format ?? 'any', (v) => (v === 'any' ? delete input.format : (input.format = v))} /></div>
    <input class="field" placeholder="Placeholder, shown in the empty box" aria-label="Placeholder" value={input.placeholder ?? ''} oninput={(e) => optional('placeholder', e.currentTarget.value)} />
  {:else if kind === 'number'}
    <div class="pair">
      <input class="field" inputmode="decimal" placeholder="Lowest" aria-label="Lowest" value={input.minValue ?? ''} oninput={(e) => optional('minValue', e.currentTarget.value)} />
      <input class="field" inputmode="decimal" placeholder="Highest" aria-label="Highest" value={input.maxValue ?? ''} oninput={(e) => optional('maxValue', e.currentTarget.value)} />
      <input class="field" placeholder="Unit, like km" aria-label="Unit" value={input.unit ?? ''} oninput={(e) => optional('unit', e.currentTarget.value)} />
    </div>
  {:else if kind === 'date'}
    <div class="row"><span class="muted">Asks for</span><Pills options={MODES} label="Asks for" bind:value={() => input.mode ?? 'date', (v) => (input.mode = v)} /></div>
    <Switch bind:checked={() => input.range ?? false, (v) => (v ? (input.range = true) : delete input.range)} label="A range, from and to" />
  {:else if kind === 'upload'}
    <div class="row"><span class="muted">Takes</span><Pills options={ACCEPT} label="Takes" bind:value={() => input.accept?.[0] ?? 'any', (v) => (v === 'any' ? delete input.accept : (input.accept = [v]))} /></div>
    <label class="row">Up to <input class="field num" type="number" min="1" max="10" bind:value={input.maxFiles} /> files</label>
  {:else if kind === 'consent'}
    <textarea class="field" rows="3" placeholder="What people agree to" aria-label="Statement" bind:value={input.statement}></textarea>
    <Switch bind:checked={() => input.mustAgree ?? false, (v) => (input.mustAgree = v)} label="People must agree to go on" />
  {/if}

  <Switch bind:checked={() => question.required ?? false, (v) => (question.required = v)} label="Must be answered" />

  <Switch checked={showLogic} label="Show only if an earlier answer says so" onchange={setLogic} />
  {#if showLogic}
    <ConditionEditor {survey} {before} condition={question.visibleIf ?? blank} onchange={(c) => (question.visibleIf = c)} />
  {/if}
</div>

<style>
  .editor { display: grid; gap: 0.75rem; }
  .kind { margin: 0; font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--c-text-muted, #777); }
  .prompt { font-weight: 500; }
  .list { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.375rem; }
  .list li { display: flex; gap: 0.25rem; align-items: center; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; font-size: 14px; }
  .pair { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .pair > * { flex: 1 1 8rem; }
  .pair label { display: flex; align-items: center; gap: 0.5rem; font-size: 14px; }
  .num { width: 5rem; flex: none; }
  .muted { margin: 0; font-size: 14px; color: var(--c-text-muted, #777); }
  .icon {
    flex: none;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: 9999px;
    background: none;
    color: var(--c-text-muted, #777);
    font: inherit;
    cursor: pointer;
  }
  .icon:hover:not(:disabled) { background: var(--c-surface-hover, #f3f3f3); color: var(--c-text-primary, #111); }
  .icon:disabled { opacity: 0.3; cursor: default; }
  .link { justify-self: start; padding: 0; border: 0; background: none; color: var(--c-brand-text, #2563eb); font: inherit; font-size: 14px; cursor: pointer; }
  .field {
    box-sizing: border-box;
    width: 100%;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--c-input-border, #ccc);
    border-radius: 0.5rem;
    background: var(--c-field-bg, #fff);
    color: var(--c-text-primary, #111);
    font: inherit;
    font-size: 15px;
  }
  .field::placeholder { color: var(--c-field-placeholder, #a1a1aa); }
  .field:focus { outline: none; border-color: var(--c-brand-text, #2563eb); }
  textarea.field { resize: vertical; }
</style>
