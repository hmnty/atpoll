<script lang="ts">
  import { invalidateAll } from '$app/navigation'
  import { page } from '$app/state'
  import { Poll } from '@atpoll/svelte'

  let { data } = $props()
  const question = $derived(data.view.record.pages[0]?.items[0] as { id: string } | undefined)
  let closing = $state(false)
  let copied = $state(false)

  async function onvote(choices: string[]) {
    const res = await fetch('/api/vote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ survey: data.view.uri, question: question?.id, choices }),
    })
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message ?? 'We couldn’t save your vote.')
    await invalidateAll()
  }

  async function close() {
    if (!confirm('End this poll now? Voting stops and the results stay.')) return
    closing = true
    await fetch('/api/close', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ survey: data.view.uri }) })
    closing = false
    await invalidateAll()
  }

  async function copy() {
    await navigator.clipboard.writeText(page.url.href)
    copied = true
    setTimeout(() => (copied = false), 1500)
  }
</script>

<svelte:head><title>{data.view.record.title} · atpoll console</title></svelte:head>

<main>
  <a href="/" class="muted">← Your polls</a>
  <div class="poll">
    <Poll view={data.view} {onvote} signedOut={!data.viewer} href="/" />
  </div>
  <div class="tools">
    <button class="btn ghost" onclick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
    {#if data.mine && data.view.state === 'open'}
      <button class="btn ghost" disabled={closing} onclick={close}>End poll now</button>
    {/if}
  </div>
  <p class="muted uri">{data.view.uri}</p>
</main>

<style>
  .poll { margin: 1rem 0; }
  .tools { display: flex; gap: 0.5rem; }
  .uri { word-break: break-all; margin-top: 1.5rem; }
</style>
