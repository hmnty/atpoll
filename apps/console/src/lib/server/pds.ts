/** Where a DID's repo lives: its PDS, from its DID document. Remembered for an hour. */
const known = new Map<string, { at: number; url: string }>()

export async function pdsOf(did: string): Promise<string | undefined> {
  const hit = known.get(did)
  if (hit && Date.now() - hit.at < 3_600_000) return hit.url
  const docUrl = did.startsWith('did:plc:')
    ? `https://plc.directory/${did}`
    : did.startsWith('did:web:')
      ? `https://${decodeURIComponent(did.slice(8))}/.well-known/did.json`
      : undefined
  if (!docUrl) return undefined
  const res = await fetch(docUrl).catch(() => undefined)
  if (!res?.ok) return undefined
  const doc = (await res.json()) as { service?: { id: string; type: string; serviceEndpoint: string }[] }
  const url = doc.service?.find((s) => s.id.endsWith('#atproto_pds') && s.type === 'AtprotoPersonalDataServer')?.serviceEndpoint
  if (url) known.set(did, { at: Date.now(), url })
  return url
}
