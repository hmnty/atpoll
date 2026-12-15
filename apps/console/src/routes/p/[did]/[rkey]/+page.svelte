<script lang="ts">
  import { invalidateAll } from '$app/navigation'
  import { page } from '$app/state'
  import { type Answer, defs, isSimplePoll } from '@atpoll/lexicons'
  import { LockedPoll, Poll, Results, Survey } from '@atpoll/svelte'
  import { mediaFrom, post, upload } from '$lib/api.js'

  let { data } = $props()
  const simple = $derived(isSimplePoll(data.view.record))
  const question = $derived(data.view.record.pages[0]?.items[0] as { id: string } | undefined)
  let copied = $state(false)

  async function respond(answers: Answer[], status: 'inProgress' | 'complete' | 'disqualified', page?: string) {
    await post('/api/respond', { survey: data.view.uri, answers, status, page }, 'We couldn’t save your answers.')
    await invalidateAll()
  }

  const onvote = (choices: string[]) =>
    respond([{ question: question?.id ?? '', value: { $type: defs('choiceAnswer'), choices } }], 'complete')

  const mediaSrc = $derived(mediaFrom(data.view.did))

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
    {#if data.locked}
      <LockedPoll message={data.viewer ? 'This poll is for chosen people.' : 'This poll is for chosen people. Sign in if you’re one of them.'} />
    {:else if simple}
      <Poll view={data.view} {onvote} signedOut={!data.viewer} href="/" />
    {:else}
      <Survey view={data.view} onsave={respond} onupload={upload} {mediaSrc} signedOut={!data.viewer} href="/" />
    {/if}
  </div>
  {#if !simple && !data.locked && data.view.results}
    <div class="results card"><Results survey={data.view.record} results={data.view.results} /></div>
  {/if}
  <div class="tools">
    <button class="btn ghost" onclick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
    {#if data.view.viewer?.isOwner}<a class="btn ghost" href="{page.url.pathname}/manage">Responses</a>{/if}
    {#if data.viewer?.did === data.view.did}<a class="btn ghost" href="{page.url.pathname}/edit">Edit</a>{/if}
  </div>
  <p class="muted uri">{data.view.uri}</p>
</main>

<style>
  .poll { margin: 1rem 0; }
  .tools { display: flex; gap: 0.5rem; }
  .results { margin-bottom: 1rem; }
  .uri { word-break: break-all; margin-top: 1.5rem; }
</style>
