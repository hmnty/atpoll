<script lang="ts">
  import { invalidateAll } from '$app/navigation'
  import { page } from '$app/state'
  import { type Answer, type Blob, defs, isSimplePoll, type Media } from '@atpoll/lexicons'
  import { Poll, Survey } from '@atpoll/svelte'

  let { data } = $props()
  const simple = $derived(isSimplePoll(data.view.record))
  const question = $derived(data.view.record.pages[0]?.items[0] as { id: string } | undefined)
  let closing = $state(false)
  let copied = $state(false)

  const reason = async (res: Response, fallback: string) => (await res.json().catch(() => ({}))).message ?? fallback

  async function respond(answers: Answer[], status: 'inProgress' | 'complete' | 'disqualified', page?: string) {
    const res = await fetch('/api/respond', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ survey: data.view.uri, answers, status, page }),
    })
    if (!res.ok) throw new Error(await reason(res, 'We couldn’t save your answers.'))
    await invalidateAll()
  }

  const onvote = (choices: string[]) =>
    respond([{ question: question?.id ?? '', value: { $type: defs('choiceAnswer'), choices } }], 'complete')

  async function onupload(file: File): Promise<Blob> {
    const res = await fetch('/api/upload', { method: 'POST', headers: { 'content-type': file.type || 'application/octet-stream' }, body: file })
    if (!res.ok) throw new Error(await reason(res, 'We couldn’t store that file.'))
    return res.json()
  }

  /** A survey's image, from its maker's repo. */
  function mediaSrc(media: Media): string | undefined {
    const ref = (media as { image?: { ref?: { $link?: string } } }).image?.ref?.$link
    return ref ? `/blob/${data.view.did}/${ref}` : undefined
  }

  async function close() {
    if (!confirm(simple ? 'End this poll now? Voting stops and the results stay.' : 'End this survey now? Answers stop and the results stay.')) return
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
    {#if simple}
      <Poll view={data.view} {onvote} signedOut={!data.viewer} href="/" />
    {:else}
      <Survey view={data.view} onsave={respond} {onupload} {mediaSrc} signedOut={!data.viewer} href="/" />
    {/if}
  </div>
  <div class="tools">
    <button class="btn ghost" onclick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
    {#if data.mine && data.view.state === 'open'}
      <button class="btn ghost" disabled={closing} onclick={close}>End {simple ? 'poll' : 'survey'} now</button>
    {/if}
  </div>
  <p class="muted uri">{data.view.uri}</p>
</main>

<style>
  .poll { margin: 1rem 0; }
  .tools { display: flex; gap: 0.5rem; }
  .uri { word-break: break-all; margin-top: 1.5rem; }
</style>
