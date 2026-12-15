import type { Viewer } from '$lib/server/oauth.js'

declare global {
  namespace App {
    interface Locals {
      viewer: Viewer | null
    }
  }
}

export {}
