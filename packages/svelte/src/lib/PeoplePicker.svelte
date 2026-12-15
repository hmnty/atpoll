<!--
  Chosen people, added by handle. The app suggests people as they type (its
  own: a group's members first, a directory's typeahead); a full handle the
  app can resolve is suggested too. Who was chosen is the app's to keep
  private; this only collects them.
-->
<script lang="ts">
  import type { Person } from './types.js'

  type Props = {
    people: Person[]
    /** People matching what was typed, best first. Throwing shows no suggestions. */
    suggest: (query: string) => Promise<Person[]>
    /** Most people the list may hold. */
    max?: number
    placeholder?: string
  }
  let { people = $bindable([]), suggest, max = 1000, placeholder = 'Add people by handle' }: Props = $props()

  const uid = $props.id()
  const listId = `${uid}-found`
  let query = $state('')
  let found = $state<Person[]>([])
  let active = $state(0)
  let open = $state(false)
  const chosen = $derived(new Set(people.map((p) => p.did)))
  const shown = $derived(found.filter((p) => !chosen.has(p.did)).slice(0, 8))
  const full = $derived(people.length >= max)

  // Ask once typing pauses; an older answer never replaces a newer one.
  let asked = 0
  $effect(() => {
    const q = query.trim().replace(/^@/, '')
    if (!q) { found = []; return }
    const n = ++asked
    const t = setTimeout(async () => {
      const got = await suggest(q).catch(() => [])
      if (n === asked) { found = got; active = 0 }
    }, 200)
    return () => clearTimeout(t)
  })

  function add(p: Person) {
    if (full || chosen.has(p.did)) return
    people = [...people, p]
    query = ''
    found = []
  }
  const remove = (did: string) => (people = people.filter((p) => p.did !== did))

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' && shown.length) { e.preventDefault(); active = (active + 1) % shown.length }
    else if (e.key === 'ArrowUp' && shown.length) { e.preventDefault(); active = (active - 1 + shown.length) % shown.length }
    else if (e.key === 'Enter' && shown[active]) { e.preventDefault(); add(shown[active]!) }
    else if (e.key === 'Escape') open = false
    else if (e.key === 'Backspace' && !query && people.length) remove(people.at(-1)!.did)
  }
</script>

<div class="picker">
  {#if people.length}
    <ul class="chosen" aria-label="Chosen people">
      {#each people as p (p.did)}
        <li class="chip">
          {#if p.avatar}<img src={p.avatar} alt="" width="20" height="20" />{/if}
          <span>{p.displayName || `@${p.handle}`}</span>
          <button type="button" aria-label="Remove {p.displayName || p.handle}" onclick={() => remove(p.did)}>×</button>
        </li>
      {/each}
    </ul>
  {/if}
  <div class="field">
    <input
      type="text"
      role="combobox"
      aria-expanded={open && shown.length > 0}
      aria-controls={listId}
      aria-autocomplete="list"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      disabled={full}
      placeholder={full ? `${max} people at most` : placeholder}
      bind:value={query}
      onfocus={() => (open = true)}
      onblur={() => setTimeout(() => (open = false), 150)}
      {onkeydown}
    />
    {#if open && shown.length}
      <ul class="found" id={listId} role="listbox">
        {#each shown as p, i (p.did)}
          <li role="option" aria-selected={i === active}>
            <button type="button" class:active={i === active} onmousedown={(e) => e.preventDefault()} onclick={() => add(p)}>
              {#if p.avatar}<img src={p.avatar} alt="" width="28" height="28" />{:else}<span class="blank"></span>{/if}
              <span class="who">
                {#if p.displayName}<span class="name">{p.displayName}</span>{/if}
                <span class="handle">@{p.handle}</span>
              </span>
              {#if p.note}<span class="note">{p.note}</span>{/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>

<style>
  .picker {
    display: grid;
    gap: 0.5rem;
  }
  .chosen {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.25rem 0.375rem 0.25rem 0.5rem;
    border: 1px solid var(--c-surface-border, #ddd);
    border-radius: 9999px;
    color: var(--c-text-primary, #111);
    font-size: 0.875rem;
  }
  .chip img,
  .found img,
  .blank {
    border-radius: 9999px;
    object-fit: cover;
    flex-shrink: 0;
  }
  .chip button {
    border: 0;
    background: none;
    color: var(--c-text-muted, #6b6b73);
    font-size: 1rem;
    line-height: 1;
    padding: 0 0.25rem;
    cursor: pointer;
  }
  .field {
    position: relative;
  }
  input {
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
  input:focus {
    outline: none;
    border-color: var(--c-brand-text, #2563eb);
  }
  input::placeholder {
    color: var(--c-field-placeholder, #8a8a93);
  }
  .found {
    position: absolute;
    z-index: 20;
    left: 0;
    right: 0;
    top: calc(100% + 0.25rem);
    margin: 0;
    padding: 0.375rem 0;
    list-style: none;
    border: 1px solid var(--c-surface-border, #ddd);
    border-radius: 0.75rem;
    background: var(--c-surface-elevated, #fff);
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.15);
  }
  .found button {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    width: 100%;
    padding: 0.5rem 0.875rem;
    border: 0;
    background: none;
    color: var(--c-text-primary, #111);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .found button.active,
  .found button:hover {
    background: var(--c-surface-hover, #f3f3f5);
  }
  .blank {
    display: inline-block;
    width: 28px;
    height: 28px;
    background: var(--c-surface-border, #ddd);
  }
  .who {
    display: grid;
    min-width: 0;
  }
  .name {
    font-weight: 500;
    font-size: 0.9375rem;
  }
  .handle,
  .note {
    color: var(--c-text-muted, #6b6b73);
    font-size: 0.8125rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .note {
    margin-left: auto;
    flex-shrink: 0;
  }
</style>
