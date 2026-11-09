import { onRequestOptions, onRequestPost } from '../functions/api/generate'
import { assets } from '../dist/site-assets.mjs'

type Asset = { contentType: string; body: string }
type Env = { DASHSCOPE_API_KEY?: string; DASHSCOPE_WORKSPACE_ID?: string }

const staticAssets = assets as Record<string, Asset>

function serveAsset(pathname: string) {
  const asset = staticAssets[pathname] ?? staticAssets['/index.html']
  const bytes = Uint8Array.from(atob(asset.body), (character) => character.charCodeAt(0))
  return new Response(bytes, {
    headers: {
      'Content-Type': asset.contentType,
      'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    },
  })
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/generate') {
      if (request.method === 'OPTIONS') return onRequestOptions({} as Parameters<typeof onRequestOptions>[0])
      if (request.method === 'POST') return onRequestPost({ request, env } as Parameters<typeof onRequestPost>[0])
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST, OPTIONS' } })
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
    }
    const response = serveAsset(url.pathname)
    return request.method === 'HEAD' ? new Response(null, response) : response
  },
}
