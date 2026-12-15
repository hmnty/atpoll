/**
 * Every poll and vote on the network, as they happen, from Jetstream: so a
 * vote cast in another app (Zeens, say) counts here too. Resumes where it
 * left off after a restart, and reconnects when dropped.
 */
import { engine, kv } from './db.js'

const URL_BASE = 'wss://jetstream2.us-east.bsky.network/subscribe?wantedCollections=space.atpoll.survey&wantedCollections=space.atpoll.response'
const cursor = kv<number>('jetstream')

type Commit = { operation: 'create' | 'update' | 'delete'; collection: string; rkey: string; cid?: string; record?: unknown }

export function followNetwork() {
  const g = globalThis as { __atpollJetstream?: boolean }
  if (g.__atpollJetstream) return // once, even across dev reloads
  g.__atpollJetstream = true
  let wait = 1_000
  const connect = async () => {
    const from = await cursor.get('cursor')
    const ws = new WebSocket(from ? `${URL_BASE}&cursor=${from}` : URL_BASE)
    let last = 0
    ws.onopen = () => (wait = 1_000)
    ws.onmessage = async (msg) => {
      const evt = JSON.parse(String(msg.data)) as { did: string; time_us: number; kind: string; commit?: Commit }
      if (evt.kind !== 'commit' || !evt.commit) return
      const c = evt.commit
      await engine
        .ingest({ action: c.operation, did: evt.did, collection: c.collection, rkey: c.rkey, ...(c.cid ? { cid: c.cid } : {}), ...(c.record ? { record: c.record } : {}) })
        .catch((e) => console.error('[jetstream]', (e as Error).message))
      // Save the cursor now and then, not on every event.
      if (evt.time_us - last > 5_000_000) {
        last = evt.time_us
        await cursor.set('cursor', evt.time_us)
      }
    }
    ws.onclose = () => {
      setTimeout(connect, wait)
      wait = Math.min(wait * 2, 60_000)
    }
  }
  void connect()
}
