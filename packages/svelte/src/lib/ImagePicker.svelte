<!--
  One image for a survey: pick a file, which the app stores, then describe
  it. Keeps its shape, so the page doesn't jump when it loads.
-->
<script lang="ts">
  import { type Blob, defs, type Image, type Media } from '@atpoll/lexicons'

  type Props = {
    image?: Image
    onupload: (file: File) => Promise<Blob>
    mediaSrc?: (media: Media) => string | undefined
    label?: string
  }
  let { image = $bindable(), onupload, mediaSrc, label = 'Add an image' }: Props = $props()

  let busy = $state(false)
  let failed = $state('')
  const src = $derived(image ? mediaSrc?.(image) : undefined)

  async function pick(e: Event) {
    const el = e.currentTarget as HTMLInputElement
    const file = el.files?.[0]
    el.value = ''
    if (!file) return
    busy = true
    failed = ''
    try {
      const size = await createImageBitmap(file).then((b) => ({ width: b.width, height: b.height })).catch(() => undefined)
      const blob = await onupload(file)
      image = { $type: defs('image'), image: blob, alt: image?.alt ?? '', ...(size ? { aspectRatio: size } : {}) }
    } catch (err) {
      failed = (err as Error).message || 'We couldn’t add that image.'
    } finally {
      busy = false
    }
  }
</script>

{#if image}
  <div class="picked">
    {#if src}
      <img {src} alt={image.alt} style:aspect-ratio={image.aspectRatio ? `${image.aspectRatio.width} / ${image.aspectRatio.height}` : undefined} />
    {/if}
    <input class="field" placeholder="Describe the image for people who can’t see it" aria-label="Image description" bind:value={image.alt} />
    <button type="button" class="link" onclick={() => (image = undefined)}>Remove image</button>
  </div>
{:else}
  <label class="add" class:busy>
    <input type="file" accept="image/*" onchange={pick} disabled={busy} />
    {busy ? 'Adding…' : label}
  </label>
{/if}
{#if failed}<p class="error">{failed}</p>{/if}

<style>
  .picked { display: grid; gap: 0.5rem; }
  img { width: 100%; max-height: 16rem; object-fit: contain; border-radius: 0.5rem; background: var(--c-surface-muted, #f4f4f5); }
  .add {
    justify-self: start;
    display: inline-block;
    font-size: 14px;
    color: var(--c-brand-text, #2563eb);
    cursor: pointer;
  }
  .add input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .add:focus-within { outline: 2px solid var(--c-brand-text, #2563eb); outline-offset: 2px; border-radius: 4px; }
  .add.busy { color: var(--c-text-muted, #777); cursor: default; }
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
    font-size: 14px;
  }
  .field:focus { outline: none; border-color: var(--c-brand-text, #2563eb); }
  .error { margin: 0; color: var(--c-danger, #c62828); font-size: 0.875rem; }
</style>
