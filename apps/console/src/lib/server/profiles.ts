/** Handles for DIDs, from the public Bluesky AppView, 25 to a request. Unknown ones are left out. */
export async function handles(dids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(dids)]
  const chunks = Array.from({ length: Math.ceil(unique.length / 25) }, (_, i) => unique.slice(i * 25, i * 25 + 25))
  const found = await Promise.all(
    chunks.map(async (chunk) => {
      const q = new URLSearchParams()
      for (const did of chunk) q.append('actors', did)
      const res = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles?${q}`).catch(() => undefined)
      if (!res?.ok) return []
      return ((await res.json()) as { profiles: { did: string; handle: string }[] }).profiles
    }),
  )
  return new Map(found.flat().map((p) => [p.did, p.handle]))
}
