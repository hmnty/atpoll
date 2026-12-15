<script lang="ts">
  import { goto } from '$app/navigation'
  import type { SimplePollInput } from '@atpoll/lexicons'
  import { type Person, PollEditor } from '@atpoll/svelte'

  let input = $state<SimplePollInput>()
  let people = $state<Person[]>([])
  let problem = $state<string | null>(null)
  let busy = $state(false)
  let error = $state('')

  // Bluesky's public typeahead: anyone on the network, by handle or name.
  async function suggest(q: string): Promise<Person[]> {
    const res = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.actor.searchActorsTypeahead?q=${encodeURIComponent(q)}&limit=8`)
    if (!res.ok) return []
    const { actors } = (await res.json()) as { actors: { did: string; handle: string; displayName?: string; avatar?: string }[] }
    return actors.map((a) => ({ did: a.did, handle: a.handle, ...(a.displayName ? { displayName: a.displayName } : {}), ...(a.avatar ? { avatar: a.avatar } : {}) }))
  }

  async function post() {
    if (problem || !input || busy) return
    busy = true
    error = ''
    try {
      const res = await fetch('/api/polls', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input }) })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.message ?? 'We couldn’t post the poll.')
      await goto(body.path)
    } catch (e) {
      error = (e as Error).message
    } finally {
      busy = false
    }
  }
</script>

<svelte:head><title>New poll · atpoll console</title></svelte:head>

<main>
  <h1>New poll</h1>
  <div class="card">
    <PollEditor bind:input bind:people bind:problem {suggest} />
  </div>
  <div class="actions">
    <a class="btn ghost" href="/">Cancel</a>
    <button class="btn" disabled={!!problem || busy} onclick={post}>{busy ? 'Posting…' : 'Post poll'}</button>
  </div>
  {#if error}<p class="error">{error}</p>{:else if problem && input?.question}<p class="muted">{problem}</p>{/if}
</main>

<style>
  .actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
  p { text-align: right; }
</style>
