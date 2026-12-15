const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567'

/** The record key of a response in a public repo is fixed by the survey's at-uri. */
export async function responseKey(surveyUri: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(surveyUri))
  let bits = 0
  let value = 0
  let key = ''
  for (const byte of new Uint8Array(hash).subarray(0, 16)) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      key += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) key += ALPHABET[(value << (5 - bits)) & 31]
  return key
}

/** The record key of a response in a survey's ballot space. */
export const BALLOT_KEY = 'self'
