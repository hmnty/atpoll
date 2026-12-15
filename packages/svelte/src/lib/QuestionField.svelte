<!--
  One question, answered: its prompt, help and media, and the input its type
  asks for. `value` is the answer as the record holds it, or undefined while
  unanswered. A type this component doesn't know shows its prompt and says
  it can be answered elsewhere, never a broken input.
-->
<script lang="ts">
  import {
    type AnswerValue,
    type ChoiceInput,
    type ConsentInput,
    type DateInput,
    defs,
    isKnownInput,
    type MatrixInput,
    type Media,
    type NumberInput,
    type Option,
    type Question,
    type RankingInput,
    type ScaleInput,
    type TextInput,
    type UploadInput,
    type Blob,
  } from '@atpoll/lexicons'

  type Props = {
    question: Question
    value?: AnswerValue
    /** A short line under the question: why it can't be left like this. */
    error?: string
    /** An image's URL, for media the app serves. Without it, media shows as its alt text. */
    mediaSrc?: (media: Media) => string | undefined
    /** Stores a file (in the respondent's repo) and gives back its blob. Without it, upload questions can't be answered here. */
    onupload?: (file: File) => Promise<Blob>
    disabled?: boolean
  }
  let { question, value = $bindable(), error = '', mediaSrc, onupload, disabled = false }: Props = $props()

  const uid = $props.id()
  const input = $derived(question.input)
  const t = $derived(input.$type)
  const v = $derived((value ?? {}) as Record<string, any>)

  // Options in the order this person sees them: shuffled once, if the survey asks.
  function ordered(options: Option[], shuffle?: boolean) {
    if (!shuffle) return options
    const out = [...options]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[out[i], out[j]] = [out[j]!, out[i]!]
    }
    return out
  }

  // ── Choice ──
  const choice = $derived(t === defs('choice') ? (input as ChoiceInput) : undefined)
  const choiceOptions = $derived(choice ? ordered(choice.options, choice.shuffle) : [])
  const multi = $derived((choice?.max ?? 1) > 1)
  const chosen = $derived(new Set<string>(v.choices ?? []))
  let otherOn = $state(false)
  let otherText = $state('')
  $effect.pre(() => {
    if (typeof v.other === 'string') {
      otherOn = true
      otherText = v.other
    }
  })
  function setChoice(choices: string[], other = otherOn ? otherText : undefined) {
    value = choices.length || other !== undefined ? { $type: defs('choiceAnswer'), choices, ...(other !== undefined ? { other } : {}) } : undefined
  }
  function pick(id: string) {
    if (!multi) {
      otherOn = false
      return setChoice([id], undefined)
    }
    const next = chosen.has(id) ? [...chosen].filter((c) => c !== id) : [...chosen, id]
    setChoice(next)
  }
  function toggleOther() {
    otherOn = multi ? !otherOn : true
    setChoice(multi ? [...chosen] : [], otherOn ? otherText : undefined)
  }

  // ── Ranking ──
  const ranking = $derived(t === defs('ranking') ? (input as RankingInput) : undefined)
  let rankStart = $state<string[]>([])
  $effect.pre(() => {
    if (ranking && !rankStart.length) rankStart = ordered(ranking.options, ranking.shuffle).map((o) => o.id)
  })
  const order = $derived<string[]>(v.order ?? rankStart)
  const optionById = $derived(new Map((ranking?.options ?? []).map((o) => [o.id, o])))
  function move(i: number, by: number) {
    const next = [...order]
    const j = i + by
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j]!, next[i]!]
    value = { $type: defs('rankingAnswer'), order: next }
  }

  // ── Scale ──
  const scale = $derived(t === defs('scale') ? (input as ScaleInput) : undefined)
  const steps = $derived.by(() => {
    if (!scale) return []
    const out: number[] = []
    for (let n = scale.min; n <= scale.max; n += scale.step ?? 1) out.push(n)
    return out
  })

  // ── Matrix ──
  const matrix = $derived(t === defs('matrix') ? (input as MatrixInput) : undefined)
  const cells = $derived(new Map<string, string[]>((v.cells ?? []).map((c: { row: string; columns: string[] }) => [c.row, c.columns])))
  function setCell(row: string, column: string) {
    const next = new Map(cells)
    const now = next.get(row) ?? []
    const cols = matrix?.multi ? (now.includes(column) ? now.filter((c) => c !== column) : [...now, column]) : [column]
    if (cols.length) next.set(row, cols)
    else next.delete(row)
    value = next.size ? { $type: defs('matrixAnswer'), cells: [...next].map(([r, c]) => ({ row: r, columns: c })) } : undefined
  }

  // ── Text, number, date, consent ──
  const text = $derived(t === defs('text') ? (input as TextInput) : undefined)
  const number = $derived(t === defs('number') ? (input as NumberInput) : undefined)
  const date = $derived(t === defs('date') ? (input as DateInput) : undefined)
  const consent = $derived(t === defs('consent') ? (input as ConsentInput) : undefined)
  const dateType = $derived(date?.mode === 'time' ? 'time' : date?.mode === 'datetime' ? 'datetime-local' : 'date')
  const setText = (s: string) => (value = s.trim() ? { $type: defs('textAnswer'), text: s } : undefined)
  const setNumber = (s: string) => (value = s.trim() ? { $type: defs('numberAnswer'), number: s.trim() } : undefined)
  function setDate(start: string, end?: string) {
    value = start ? { $type: defs('dateAnswer'), start, ...(end ? { end } : {}) } : undefined
  }

  // ── Upload ──
  const upload = $derived(t === defs('upload') ? (input as UploadInput) : undefined)
  const files = $derived<Blob[]>(v.files ?? [])
  let uploading = $state(0)
  let uploadError = $state('')
  async function addFiles(e: Event) {
    const el = e.currentTarget as HTMLInputElement
    const picked = Array.from(el.files ?? []).slice(0, Math.max(0, (upload?.maxFiles ?? 1) - files.length))
    el.value = ''
    if (!onupload) return
    uploadError = ''
    const added: Blob[] = []
    for (const f of picked) {
      if (upload?.maxSize && f.size > upload.maxSize) {
        uploadError = `${f.name} is too big.`
        continue
      }
      uploading++
      try {
        added.push(await onupload(f))
      } catch {
        uploadError = `We couldn’t upload ${f.name}.`
      } finally {
        uploading--
      }
    }
    const all = [...files, ...added]
    value = all.length ? { $type: defs('uploadAnswer'), files: all } : undefined
  }
  function removeFile(i: number) {
    const all = files.filter((_, n) => n !== i)
    value = all.length ? { $type: defs('uploadAnswer'), files: all } : undefined
  }

  const images = (media: Media[] | undefined) =>
    (media ?? []).filter((m) => m.$type === defs('image')).map((m) => ({ src: mediaSrc?.(m), alt: (m as { alt: string }).alt }))
</script>

<fieldset class="q" aria-describedby={error ? `${uid}-error` : undefined} {disabled}>
  <legend>
    {question.prompt}
    {#if question.required}<span class="req" aria-label="required">*</span>{/if}
  </legend>
  {#if question.help}<p class="help">{question.help}</p>{/if}
  {#each images(question.media) as img, i (i)}
    {#if img.src}<img class="media" src={img.src} alt={img.alt} />{:else if img.alt}<p class="help">[{img.alt}]</p>{/if}
  {/each}

  {#if !isKnownInput(input)}
    <p class="help">This question can’t be answered here. Open the survey in the app it was made with.</p>
  {:else if choice}
    {#if choice.display === 'dropdown' && !multi}
      <select class="field" value={[...chosen][0] ?? ''} onchange={(e) => pick((e.currentTarget as HTMLSelectElement).value)}>
        <option value="" disabled>Choose…</option>
        {#each choiceOptions as o (o.id)}<option value={o.id}>{o.label}</option>{/each}
      </select>
    {:else}
      <div class="options" class:grid={choice.display === 'grid'} role={multi ? 'group' : 'radiogroup'}>
        {#each choiceOptions as o (o.id)}
          {@const img = o.media ? images([o.media])[0] : undefined}
          <button type="button" class="option" class:on={chosen.has(o.id)} role={multi ? 'checkbox' : 'radio'} aria-checked={chosen.has(o.id)} onclick={() => pick(o.id)}>
            {#if img?.src}<img src={img.src} alt={img.alt} />{/if}
            <span class="mark" class:box={multi} aria-hidden="true"></span>
            <span>{o.label}</span>
          </button>
        {/each}
        {#if choice.other}
          <button type="button" class="option" class:on={otherOn} role={multi ? 'checkbox' : 'radio'} aria-checked={otherOn} onclick={toggleOther}>
            <span class="mark" class:box={multi} aria-hidden="true"></span>
            <span>Other</span>
          </button>
          {#if otherOn}
            <input class="field" placeholder="Your answer" aria-label="Other" bind:value={otherText} oninput={() => setChoice(multi ? [...chosen] : [], otherText)} />
          {/if}
        {/if}
      </div>
    {/if}
    {#if multi}<p class="help">Pick {choice.min && choice.min > 1 ? `${choice.min} to ${choice.max}` : `up to ${choice.max}`}.</p>{/if}
  {:else if ranking}
    <ol class="rank">
      {#each order as id, i (id)}
        <li>
          <span class="pos">{i + 1}</span>
          <span class="label">{optionById.get(id)?.label}</span>
          <button type="button" aria-label="Move {optionById.get(id)?.label} up" disabled={i === 0} onclick={() => move(i, -1)}>↑</button>
          <button type="button" aria-label="Move {optionById.get(id)?.label} down" disabled={i === order.length - 1} onclick={() => move(i, 1)}>↓</button>
        </li>
      {/each}
    </ol>
    {#if !value}
      <button type="button" class="link" onclick={() => (value = { $type: defs('rankingAnswer'), order: [...order] })}>Keep this order</button>
    {/if}
  {:else if scale}
    {#if steps.length <= 11}
      <div class="scale" role="radiogroup">
        {#each steps as n (n)}
          <button type="button" role="radio" aria-checked={v.value === n} class:on={v.value === n} onclick={() => (value = { $type: defs('scaleAnswer'), value: n })}>{n}</button>
        {/each}
      </div>
    {:else}
      <input type="range" min={scale.min} max={scale.max} step={scale.step ?? 1} value={v.value ?? scale.min} aria-label={question.prompt}
        oninput={(e) => (value = { $type: defs('scaleAnswer'), value: Number((e.currentTarget as HTMLInputElement).value) })} />
      <p class="help">{v.value ?? '—'}</p>
    {/if}
    {#if scale.minLabel || scale.maxLabel}
      <div class="ends"><span>{scale.minLabel ?? ''}</span><span>{scale.maxLabel ?? ''}</span></div>
    {/if}
  {:else if matrix}
    <div class="matrix-wrap">
      <table class="matrix">
        <thead><tr><th></th>{#each matrix.columns as c (c.id)}<th scope="col">{c.label}</th>{/each}</tr></thead>
        <tbody>
          {#each matrix.rows as r (r.id)}
            <tr>
              <th scope="row">{r.label}</th>
              {#each matrix.columns as c (c.id)}
                {@const on = cells.get(r.id)?.includes(c.id) ?? false}
                <td>
                  <button type="button" class="cell" class:on role={matrix.multi ? 'checkbox' : 'radio'} aria-checked={on} aria-label="{r.label}: {c.label}" onclick={() => setCell(r.id, c.id)}>
                    <span class="mark" class:box={matrix.multi} aria-hidden="true"></span>
                  </button>
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else if text}
    {#if text.long}
      <textarea class="field" rows="4" placeholder={text.placeholder ?? ''} maxlength={(text.maxGraphemes ?? 500) * 4} value={v.text ?? ''} oninput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)}></textarea>
    {:else}
      <input class="field" type={text.format === 'email' ? 'email' : text.format === 'url' ? 'url' : 'text'} placeholder={text.placeholder ?? ''} value={v.text ?? ''}
        oninput={(e) => setText((e.currentTarget as HTMLInputElement).value)} />
    {/if}
  {:else if number}
    <div class="unit">
      <input class="field" inputmode="decimal" value={v.number ?? ''} oninput={(e) => setNumber((e.currentTarget as HTMLInputElement).value)} aria-label={question.prompt} />
      {#if number.unit}<span>{number.unit}</span>{/if}
    </div>
  {:else if date}
    <div class="dates">
      <input class="field" type={dateType} value={v.start ?? ''} aria-label={date.range ? 'From' : question.prompt} onchange={(e) => setDate((e.currentTarget as HTMLInputElement).value, v.end)} />
      {#if date.range}
        <span>to</span>
        <input class="field" type={dateType} value={v.end ?? ''} aria-label="To" onchange={(e) => setDate(v.start ?? '', (e.currentTarget as HTMLInputElement).value)} />
      {/if}
    </div>
  {:else if upload}
    {#if onupload}
      {#if files.length}
        <ul class="files">
          {#each files as f, i (i)}<li>{f.mimeType} · {Math.ceil(f.size / 1024)} KB <button type="button" class="link" onclick={() => removeFile(i)}>Remove</button></li>{/each}
        </ul>
      {/if}
      {#if files.length < (upload.maxFiles ?? 1)}
        <input type="file" accept={upload.accept?.join(',')} multiple={(upload.maxFiles ?? 1) > 1} onchange={addFiles} />
      {/if}
      {#if uploading}<p class="help">Uploading…</p>{/if}
      {#if uploadError}<p class="error">{uploadError}</p>{/if}
    {:else}
      <p class="help">Files can’t be added here. Open the survey in the app it was made with.</p>
    {/if}
  {:else if consent}
    <label class="consent">
      <input type="checkbox" checked={v.agreed === true} onchange={(e) => (value = (e.currentTarget as HTMLInputElement).checked ? { $type: defs('consentAnswer'), agreed: true } : undefined)} />
      <span>{consent.statement}</span>
    </label>
  {/if}

  {#if error}<p class="error" id="{uid}-error">{error}</p>{/if}
</fieldset>

<style>
  .q { border: 0; margin: 0; padding: 0; min-width: 0; display: grid; gap: 0.625rem; }
  legend { padding: 0; color: var(--c-text-primary, #111); font-weight: 600; font-size: 1.0625rem; }
  .req { color: var(--c-text-muted, #6b6b73); margin-left: 0.25rem; }
  .help { margin: 0; color: var(--c-text-muted, #6b6b73); font-size: 0.875rem; }
  .error { margin: 0; color: var(--c-danger, #c62828); font-size: 0.875rem; }
  .media { max-width: 100%; border-radius: 0.75rem; }
  .field {
    box-sizing: border-box; width: 100%; padding: 0.625rem 0.75rem; font: inherit; font-size: 1rem;
    border: 1px solid var(--c-input-border, #ccc); border-radius: 0.5rem;
    background: var(--c-field-bg, #fff); color: var(--c-text-primary, #111);
  }
  .field:focus { outline: none; border-color: var(--c-brand-text, #2563eb); }
  .options { display: grid; gap: 0.5rem; }
  .options.grid { grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); }
  .option {
    display: flex; align-items: center; gap: 0.625rem; padding: 0.75rem 0.875rem; text-align: left;
    border: 1px solid var(--c-surface-border, #ddd); border-radius: 0.75rem; background: transparent;
    color: var(--c-text-primary, #111); font: inherit; cursor: pointer;
  }
  .grid .option { flex-direction: column; align-items: stretch; }
  .option img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 0.5rem; }
  .option:hover { background: var(--c-surface-hover, #f3f3f5); }
  .option.on { border-color: var(--c-brand-text, #2563eb); }
  .mark {
    flex-shrink: 0; width: 1.125rem; height: 1.125rem; border-radius: 9999px;
    border: 2px solid var(--c-text-muted, #8a8a93); box-sizing: border-box;
  }
  .mark.box { border-radius: 0.25rem; }
  .on .mark { border-color: var(--c-brand, #4d4bd1); background: var(--c-brand, #4d4bd1); box-shadow: inset 0 0 0 2px var(--c-surface-elevated, #fff); }
  .rank { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.375rem; }
  .rank li {
    display: flex; align-items: center; gap: 0.625rem; padding: 0.5rem 0.625rem;
    border: 1px solid var(--c-surface-border, #ddd); border-radius: 0.75rem; color: var(--c-text-primary, #111);
  }
  .pos { width: 1.5rem; text-align: center; font-weight: 600; color: var(--c-text-muted, #6b6b73); }
  .label { flex: 1; }
  .rank button, .scale button {
    min-width: 2.25rem; height: 2.25rem; border: 1px solid var(--c-surface-border, #ddd); border-radius: 0.5rem;
    background: transparent; color: var(--c-text-primary, #111); font: inherit; cursor: pointer;
  }
  .rank button:disabled { opacity: 0.35; cursor: default; }
  .scale { display: flex; flex-wrap: wrap; gap: 0.375rem; }
  .scale button.on { background: var(--c-text-primary, #111); color: var(--c-surface, #fff); border-color: transparent; }
  .ends { display: flex; justify-content: space-between; color: var(--c-text-muted, #6b6b73); font-size: 0.8125rem; }
  .matrix-wrap { overflow-x: auto; }
  .matrix { border-collapse: collapse; width: 100%; color: var(--c-text-primary, #111); font-size: 0.9375rem; }
  .matrix th { font-weight: 500; padding: 0.375rem 0.5rem; }
  .matrix thead th { color: var(--c-text-muted, #6b6b73); font-size: 0.8125rem; }
  .matrix tbody th { text-align: left; }
  .matrix td { text-align: center; }
  .cell { border: 0; background: none; padding: 0.5rem; cursor: pointer; }
  .unit, .dates { display: flex; align-items: center; gap: 0.5rem; color: var(--c-text-secondary, #3f3f46); }
  .files { margin: 0; padding-left: 1.25rem; color: var(--c-text-secondary, #3f3f46); font-size: 0.875rem; }
  .consent { display: flex; gap: 0.625rem; align-items: flex-start; color: var(--c-text-primary, #111); }
  .consent input { margin-top: 0.3rem; }
  .link { justify-self: start; border: 0; background: none; padding: 0; color: var(--c-brand-text, #2563eb); font: inherit; font-size: 0.875rem; cursor: pointer; }
</style>
