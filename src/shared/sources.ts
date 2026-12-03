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

/**
 * Width / height of the largest rendition, or of the preview image. Clamped so very tall or
 * very wide videos still fit a grid. `undefined` until Shopify has processed the video.
 */
export function getVideoAspectRatio(
  video:
    | {
        sources?: ShopifyVideoSource[] | null
        previewImage?: {width?: number | null; height?: number | null} | null
      }
    | null
    | undefined,
  {min = 9 / 21, max = 21 / 9}: {min?: number; max?: number} = {}
): number | undefined {
  const sized = [...(video?.sources ?? []), video?.previewImage]
    .filter((item) => item?.width && item.height)
    .sort((a, b) => (b?.height ?? 0) - (a?.height ?? 0))[0]
  if (!sized?.width || !sized.height) return undefined
  return Math.min(max, Math.max(min, sized.width / sized.height))
}

export interface NativeVideoSource {
  src: string
  type: string
}

const isHls = (source: ShopifyVideoSource) =>
  source.format === 'm3u8' || /mpegurl/i.test(source.mimeType ?? '')
const isMp4 = (source: ShopifyVideoSource) =>
  source.format === 'mp4' || source.mimeType === 'video/mp4'

/**
 * `<source>` elements for a native `<video>`: Shopify's adaptive HLS stream first (Safari and
 * Chromium play it natively), then an MP4 for browsers that don't. `mp4: 'smallest'` suits
 * thumbnails; `'largest'` suits a full player.
 */
export function getNativeVideoSources(
  sources: ShopifyVideoSource[] | null | undefined,
  {mp4 = 'largest', hls: useHls = true}: {mp4?: 'smallest' | 'largest'; hls?: boolean} = {}
): NativeVideoSource[] {
  const list = (sources ?? []).filter((source) => Boolean(source.url))
  // Native HLS picks its quality from bandwidth and can't be capped, so small previews skip it.
  const hls = useHls ? list.find(isHls) : undefined
  const mp4s = list.filter(isMp4).sort((a, b) => (a.height ?? 0) - (b.height ?? 0))
  const fallback = mp4 === 'smallest' ? mp4s[0] : mp4s[mp4s.length - 1]
  return [
    ...(hls ? [{src: hls.url, type: 'application/vnd.apple.mpegurl'}] : []),
    ...(fallback ? [{src: fallback.url, type: 'video/mp4'}] : []),
  ]
}

/** A Shopify CDN image resized to `width` (the CDN's `width` parameter). Other URLs unchanged. */
export function resizeShopifyImage(
  url: string | null | undefined,
  width: number
): string | undefined {
  if (!url) return undefined
  try {
    const resized = new URL(url)
    if (!resized.hostname.endsWith('cdn.shopify.com')) return url
    resized.searchParams.set('width', String(Math.round(width)))
    return resized.toString()
  } catch {
    return url
  }
}

/** A Shopify video duration (milliseconds) as `m:ss`, or `h:mm:ss` from an hour. */
export function formatDuration(ms: number | null | undefined): string | undefined {
  if (!ms || ms < 0) return undefined
  const total = Math.round(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, '0')
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`
}

/** A filename split so it can be truncated in the middle: `baggu_123…` + `.mp4`. */
export function splitFilename(name: string): {base: string; extension: string} {
  const dot = name.lastIndexOf('.')
  // No extension, a dotfile, or an "extension" too long to be one.
  if (dot <= 0 || name.length - dot > 6) return {base: name, extension: ''}
  return {base: name.slice(0, dot), extension: name.slice(dot)}
}
