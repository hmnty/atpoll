<script lang="ts">
  import { goto } from '$app/navigation'
  import { PeoplePicker, type Person } from '@atpoll/svelte'
  import { suggest } from '$lib/suggest.js'

  let { data } = $props()
  let name = $derived(data.audience.name)
  let people = $derived<Person[]>(data.people)
  let link = $state('')
  let busy = $state(false)
  let message = $state('')
  let failed = $state(false)

  const say = (text: string, bad = false) => {
    message = text
    failed = bad
  }
  const reason = async (res: Response, fallback: string) => (await res.json().catch(() => ({}))).message ?? fallback

  async function importList() {
    if (!link.trim()) return
    busy = true
    say('')
    const res = await fetch(`/api/bsky-list?url=${encodeURIComponent(link)}`)
    busy = false
    if (!res.ok) return say(await reason(res, 'We couldn’t read that list.'), true)
    const { name: listName, people: found } = (await res.json()) as { name: string; people: Person[] }
    const have = new Set(people.map((p) => p.did))
    const added = found.filter((p) => !have.has(p.did))
    people = [...people, ...added].slice(0, 1000)
    link = ''
    say(`Added ${added.length} from “${listName}”. Save to keep them.`)
  }

  async function save() {
    busy = true
    say('')
    const res = await fetch('/api/audiences', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: data.audience.id, name, members: people.map((p) => p.did) }),
    })
    busy = false
    say(res.ok ? 'Saved.' : await reason(res, 'We couldn’t save it.'), !res.ok)
  }

  async function remove() {
    if (!confirm(`Delete “${data.audience.name}”? Polls using it stop letting its people answer.`)) return
    busy = true
    const res = await fetch('/api/audiences', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: data.audience.id }) })
    busy = false
    if (!res.ok) return say(await reason(res, 'We couldn’t delete it.'), true)
    await goto('/audiences')
  }
</script>

<svelte:head><title>{data.audience.name} · atpoll console</title></svelte:head>

<main>
  <a href="/audiences" class="muted">← Audiences</a>
  <div class="card stack">
    <label class="stack">
      <span class="muted">Name</span>
      <input class="field" bind:value={name} />
    </label>
    <div class="stack">
      <span class="muted">{people.length} {people.length === 1 ? 'person' : 'people'}</span>
      <PeoplePicker bind:people {suggest} />
    </div>
    <form class="row" onsubmit={(e) => (e.preventDefault(), importList())}>
      <input class="field" bind:value={link} placeholder="Paste a Bluesky list link to add its people" aria-label="Bluesky list link" />
      <button class="btn ghost" disabled={busy || !link.trim()}>Add</button>
    </form>
  </div>
  <div class="actions">
    <button class="btn ghost" disabled={busy} onclick={remove}>Delete</button>
    <button class="btn" disabled={busy || !name.trim()} onclick={save}>Save</button>
  </div>
  {#if message}<p class={failed ? 'error' : 'muted'} role="status">{message}</p>{/if}
</main>

<style>
  .stack { display: grid; gap: 0.5rem; }
  .card.stack { gap: 1.25rem; margin-top: 1rem; }
  .row { display: flex; gap: 0.5rem; }
  .actions { display: flex; justify-content: space-between; margin-top: 1rem; }
  p { text-align: right; }
</style>
