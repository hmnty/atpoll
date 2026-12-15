<script lang="ts">
  import { goto } from '$app/navigation'
  import type { Survey } from '@atpoll/lexicons'
  import { SurveyBuilder } from '@atpoll/svelte'
  import { mediaFrom, post, upload } from '$lib/api.js'

  let { data } = $props()
  // A copy to edit: the saved one stays as it was until Save.
  const copy = () => structuredClone(data.record)
  let survey = $state<Survey>(copy())
  let problem = $state<string | null>(null)
  let busy = $state(false)
  let error = $state('')
  const back = $derived(`/p/${data.uri.split('/')[2]}/${data.uri.split('/').at(-1)}`)
  const mediaSrc = $derived(mediaFrom(data.uri.split('/')[2] ?? ''))

  async function save() {
    if (problem || busy) return
    busy = true
    error = ''
    try {
      const { path } = await post<{ path: string }>('/api/surveys', { survey: $state.snapshot(survey), uri: data.uri }, 'We couldn’t save it.')
      await goto(path)
    } catch (e) {
      error = (e as Error).message
    } finally {
      busy = false
    }
  }
</script>

<svelte:head><title>Edit {data.record.title} · atpoll console</title></svelte:head>

<main>
  <a href={back} class="muted">← Back</a>
  <h1>Edit</h1>
  {#if data.answered}
    <p class="muted warn">
      {data.answered} {data.answered === 1 ? 'person has' : 'people have'} answered. Their answers stay; an answer you remove stops counting.
    </p>
  {/if}
  <SurveyBuilder bind:survey bind:problem onupload={upload} {mediaSrc} who={[{ value: 'public', label: 'Everyone' }]} />
  <div class="actions">
    <a class="btn ghost" href={back}>Cancel</a>
    <button class="btn" disabled={!!problem || busy} onclick={save}>{busy ? 'Saving…' : 'Save'}</button>
  </div>
  {#if error}<p class="error">{error}</p>{:else if problem}<p class="muted">{problem}</p>{/if}
</main>

<style>
  .warn { margin-bottom: 1rem; }
  .actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
  .actions + p { text-align: right; }
</style>
