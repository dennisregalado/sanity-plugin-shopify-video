/**
 * Playback for the video grid's previews. One shared IntersectionObserver tracks which previews
 * are on screen, and only the `MAX_PLAYING` closest to the middle of the viewport play; the rest
 * pause on their poster. Re-ranked on scroll (once per frame at most) and paused entirely while
 * the tab is hidden, so a long grid never decodes more than a handful of videos.
 */
export const MAX_PLAYING = 6

/** Each kind of preview plays up to `MAX_PLAYING` on its own: grid cards behind the search
 * popover never take the slots of the small previews in its results, and the other way round. */
export type PreviewPool = 'grid' | 'media'

const visible = new Set<HTMLVideoElement>()
const pools = new WeakMap<HTMLVideoElement, PreviewPool>()
let observer: IntersectionObserver | undefined
let frame = 0
let listening = false

function distanceFromCenter(video: HTMLVideoElement) {
  const rect = video.getBoundingClientRect()
  return Math.abs(rect.top + rect.height / 2 - window.innerHeight / 2)
}

/** Which previews should play, given their distances from the middle of the viewport. */
export function pickPlaying<T>(items: {item: T; distance: number}[], max = MAX_PLAYING): Set<T> {
  return new Set(
    [...items]
      .sort((a, b) => a.distance - b.distance)
      .slice(0, max)
      .map(({item}) => item)
  )
}

function update() {
  frame = 0
  if (document.hidden) {
    for (const video of visible) video.pause()
    return
  }
  const byPool = new Map<PreviewPool, {item: HTMLVideoElement; distance: number}[]>()
  for (const video of visible) {
    const pool = pools.get(video) ?? 'grid'
    const items = byPool.get(pool) ?? []
    items.push({item: video, distance: distanceFromCenter(video)})
    byPool.set(pool, items)
  }
  const playing = new Set<HTMLVideoElement>()
  for (const items of byPool.values()) for (const video of pickPlaying(items)) playing.add(video)
  for (const video of visible) {
    if (playing.has(video)) {
      if (video.paused) video.play().catch(() => undefined)
    } else if (!video.paused) {
      video.pause()
    }
  }
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(update)
}

function getObserver() {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target as HTMLVideoElement
        if (entry.isIntersecting && entry.intersectionRatio >= 0.25) {
          visible.add(video)
        } else {
          visible.delete(video)
          video.pause()
        }
      }
      schedule()
    },
    {threshold: [0, 0.25]}
  )
  if (!listening) {
    listening = true
    // Capture: the grid scrolls inside its own container, not the window.
    window.addEventListener('scroll', schedule, {capture: true, passive: true})
    window.addEventListener('resize', schedule, {passive: true})
    document.addEventListener('visibilitychange', schedule)
  }
  return observer
}

/** Registers a preview video; it plays when among the closest on screen. Returns a cleanup. */
export function registerPreview(video: HTMLVideoElement, pool: PreviewPool = 'grid'): () => void {
  pools.set(video, pool)
  getObserver().observe(video)
  return () => {
    observer?.unobserve(video)
    visible.delete(video)
    video.pause()
    schedule()
  }
}
