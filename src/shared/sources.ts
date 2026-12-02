import type {ShopifyVideoSource} from './types'

/**
 * Picks the best source for a plain `<video>` element: an MP4 rendition when available,
 * otherwise the first source. Shopify also returns HLS (`m3u8`) sources, which need a player
 * library outside Safari.
 */
export function pickVideoSource(
  sources: ShopifyVideoSource[] | null | undefined
): ShopifyVideoSource | undefined {
  if (!sources?.length) return undefined
  const mp4 = sources
    .filter((source) => source.mimeType === 'video/mp4' || source.format === 'mp4')
    .sort((a, b) => (b.height || 0) - (a.height || 0))
  return mp4[0] || sources[0]
}
