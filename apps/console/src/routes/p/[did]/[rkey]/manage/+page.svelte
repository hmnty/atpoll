<script lang="ts">
  import { goto, invalidateAll } from '$app/navigation'
  import { page } from '$app/state'
  import { AudiencePicker, PeoplePicker, type Person, Pills, Results } from '@atpoll/svelte'
  import { suggest } from '$lib/suggest.js'

  let { data } = $props()
  const back = $derived(page.url.pathname.replace(/\/manage$/, ''))
  let tab = $state<'results' | 'responses'>('results')
  let filter = $state<'all' | 'counted' | 'inProgress' | 'disqualified' | 'notCounted'>('all')
  let open = $state<string | null>(null)
  let busy = $state(false)
  let message = $state('')

  const STATUS = { complete: 'Complete', inProgress: 'Draft', disqualified: 'Screened out' } as const
  const shownRows = $derived(
    data.responses.filter((r) =>
      filter === 'all'
        ? true
        : filter === 'counted'
          ? r.counted
          : filter === 'notCounted'
            ? !r.counted && r.status === 'complete'
            : r.status === filter,
    ),
  )
  const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  const duration = (s: number) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`)
  let people = $derived<Person[]>(data.access?.people ?? [])
  let audiences = $derived<string[]>(data.access?.audiences ?? [])
  let accessNote = $state('')

  async function saveAccess() {
    busy = true
    accessNote = ''
    const res = await fetch('/api/access', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ survey: data.view.uri, dids: people.map((p) => p.did), audiences }),
    })
    busy = false
    accessNote = res.ok ? 'Saved.' : ((await res.json().catch(() => ({}))).message ?? 'We couldn’t save that.')
  }

  const kind = $derived(data.view.record.kind === 'poll' ? 'poll' : 'survey')

  async function act(action: 'close' | 'reopen' | 'duplicate' | 'publish', ask?: string) {
    if (ask && !confirm(ask)) return
    busy = true
    message = ''
    const res = await fetch('/api/manage', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ survey: data.view.uri, action }),
    })
    busy = false
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      message = body.message ?? 'That didn’t work. Try again.'
      return
    }
    if (action === 'duplicate') return goto(`${body.href}/manage`)
    if (action === 'publish') message = 'Results published. Any app can show them now.'
    await invalidateAll()
  }
</script>

<svelte:head><title>{data.view.record.title} · responses · atpoll console</title></svelte:head>

<main>
  <a href={back} class="muted">← Back to the {kind}</a>
  <h1>{data.view.record.title}</h1>
  <p class="muted">{data.view.state === 'closed' ? 'Ended' : data.view.state === 'scheduled' ? 'Not open yet' : 'Open'}</p>

  <dl class="stats">
    <div><dt>Counted</dt><dd>{data.stats.total}</dd></div>
    <div><dt>Complete</dt><dd>{data.stats.complete}</dd></div>
    <div><dt>Drafts</dt><dd>{data.stats.inProgress}</dd></div>
    <div><dt>Screened out</dt><dd>{data.stats.disqualified}</dd></div>
    {#if data.stats.medianSeconds !== undefined}<div><dt>Typical time</dt><dd>{duration(data.stats.medianSeconds)}</dd></div>{/if}
  </dl>
  {#if data.stats.stoppedOn.length}
    <p class="muted">Drafts stopped on: {data.stats.stoppedOn.map((s) => `${s.page} (${s.count})`).join(', ')}</p>
  {/if}

  <div class="tools">
    {#if data.view.state === 'closed'}
      <button class="btn ghost" disabled={busy} onclick={() => act('reopen')}>Reopen</button>
    {:else}
      <button class="btn ghost" disabled={busy} onclick={() => act('close', `End this ${kind} now? Answers stop and the results stay.`)}>End now</button>
    {/if}
    <button class="btn ghost" disabled={busy} onclick={() => act('duplicate')}>Duplicate</button>
    {#if data.publishable}
      <button class="btn ghost" disabled={busy} onclick={() => act('publish')}>Publish results</button>
    {/if}
    <a class="btn ghost" href="{back}/export?format=csv" download>Export CSV</a>
    <a class="btn ghost" href="{back}/export?format=json" download>Export JSON</a>
  </div>
  {#if message}<p class="muted" role="status">{message}</p>{/if}

  {#if data.access}
    <section class="card access">
      <h2>Who can answer</h2>
      <AudiencePicker audiences={data.access.choices} bind:chosen={audiences} />
      <PeoplePicker bind:people {suggest} />
      <div class="save">
        {#if accessNote}<span class="muted" role="status">{accessNote}</span>{/if}
        <button class="btn" disabled={busy} onclick={saveAccess}>Save</button>
      </div>
    </section>
  {/if}

  <Pills
    label="Show"
    options={[{ value: 'results', label: 'Results' }, { value: 'responses', label: `Responses (${data.responses.length})` }]}
    bind:value={tab}
  />

  {#if tab === 'results'}
    <div class="panel">
      {#if data.view.results}
        <Results survey={data.view.record} results={data.view.results} written={data.written} />
      {/if}
    </div>
  {:else}
    <div class="panel">
      <Pills
        label="Which responses"
        options={[
          { value: 'all', label: 'All' },
          { value: 'counted', label: 'Counted' },
          { value: 'inProgress', label: 'Drafts' },
          { value: 'disqualified', label: 'Screened out' },
          { value: 'notCounted', label: 'Not counted' },
        ]}
        bind:value={filter}
      />
      {#if shownRows.length}
        <ul class="rows">
          {#each shownRows as r (r.did)}
            <li class="card">
              <button class="row" aria-expanded={open === r.did} onclick={() => (open = open === r.did ? null : r.did)}>
                <span class="who">{r.handle ? `@${r.handle}` : r.did}</span>
                <span class="muted">
                  {STATUS[r.status]}{r.page ? ` · ${r.page}` : ''}{r.status === 'complete' && !r.counted ? ' · not counted' : ''} · {when(r.updatedAt)}
                </span>
              </button>
              {#if open === r.did}
                <dl class="answers">
                  {#each r.answers as a, i (i)}<div><dt>{a.prompt}</dt><dd>{a.text}</dd></div>{/each}
                </dl>
                {#if !r.answers.length}<p class="muted">No answers yet.</p>{/if}
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted">None here.</p>
      {/if}
    </div>
  {/if}
</main>

<style>
  h1 { margin-bottom: 0.25rem; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr)); gap: 0.5rem; margin: 1rem 0 0.5rem; }
  .stats div { padding: 0.625rem 0.75rem; border: 1px solid var(--c-surface-border); border-radius: 0.75rem; }
  .stats dt { font-size: 0.75rem; color: var(--c-text-muted); }
  .stats dd { margin: 0; font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .tools { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 1rem 0; }
  .access { display: grid; gap: 0.75rem; margin-bottom: 1rem; }
  .access h2 { margin: 0; font-size: 1rem; }
  .save { display: flex; justify-content: flex-end; align-items: center; gap: 0.75rem; }
  .panel { margin-top: 1rem; display: grid; gap: 1rem; }
  .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .rows .card { padding: 0; }
  .row { width: 100%; display: grid; gap: 0.125rem; padding: 0.75rem 1rem; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .who { font-weight: 500; }
  .answers { margin: 0; padding: 0 1rem 1rem; display: grid; gap: 0.625rem; }
  .answers dt { font-size: 0.875rem; color: var(--c-text-muted); }
  .answers dd { margin: 0; white-space: pre-wrap; }
</style>
