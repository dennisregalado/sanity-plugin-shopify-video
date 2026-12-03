import type {CSSProperties} from 'react'

/** Fewer layers than sanity-plugin-web-vitals' eight: each blurs a playing video every frame. */
const LAYER_COUNT = 3
/** Blur of the top layer; each layer down multiplies it, reaching 36px at the bottom. */
const MIN_BLUR = 0.28125
const MAX_BLUR = 36

/**
 * A blur that strengthens toward the bottom, behind a card's title, so the video does not show
 * through the text. Stacked layers, each blurring more than the one above and masked to its own
 * band, read as one ramp. Same technique as sanity-plugin-web-vitals' site card, with three layers
 * instead of eight: on a grid of playing videos the browser recomputes every layer each frame.
 */
const BLUR_LAYERS = Array.from({length: LAYER_COUNT}, (_, i) => {
  const step = 100 / LAYER_COUNT
  const stop = (n: number) => `${step * (i + n)}%`
  const mask = `linear-gradient(to bottom, rgb(0 0 0 / 0) ${stop(0)}, rgb(0 0 0) ${stop(1)}, rgb(0 0 0) ${stop(2)}, rgb(0 0 0 / 0) ${stop(3)})`
  const radius = MIN_BLUR * (MAX_BLUR / MIN_BLUR) ** (i / (LAYER_COUNT - 1))
  const blur = `blur(${radius.toFixed(2)}px)`
  return {
    position: 'absolute',
    inset: 0,
    backdropFilter: blur,
    WebkitBackdropFilter: blur,
    maskImage: mask,
    WebkitMaskImage: mask,
  } satisfies CSSProperties
})

export default function ProgressiveBlur() {
  return (
    <div aria-hidden style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
      {BLUR_LAYERS.map((style) => (
        <div key={style.backdropFilter} style={style} />
      ))}
    </div>
  )
}
