import {Text, type TextProps} from '@sanity/ui'
import {useLayoutEffect, useRef, useState} from 'react'

import {splitFilename} from '../shared/sources'

let canvas: HTMLCanvasElement | undefined

/** The longest start of `base` that fits `width` with "…" and the extension after it. */
export function truncateToFit(
  base: string,
  suffix: string,
  width: number,
  measure: (text: string) => number
): string {
  if (measure(base + suffix) <= width) return base
  let low = 0
  let high = base.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (measure(`${base.slice(0, mid)}…${suffix}`) <= width) low = mid
    else high = mid - 1
  }
  return `${base.slice(0, low).trimEnd()}…`
}

/**
 * A filename on one line that keeps its extension when it doesn't fit: the name is cut in the
 * middle, tight against the extension, as `baggu-2e22….mp4`. Measured with the text's own font,
 * again whenever its width changes.
 */
export default function FileTitle({
  name,
  ...props
}: {name: string; style?: React.CSSProperties} & TextProps) {
  const {base, extension} = splitFilename(name)
  const ref = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(base)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return undefined
    const fit = () => {
      canvas ??= document.createElement('canvas')
      const context = canvas.getContext('2d')
      if (!context) return
      context.font = getComputedStyle(element).font
      const measure = (text: string) => context.measureText(text).width
      setShown(truncateToFit(base, extension, element.clientWidth, measure))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [base, extension])

  return (
    <Text {...props} title={name}>
      <span ref={ref} style={{display: 'block', whiteSpace: 'nowrap', overflow: 'hidden'}}>
        {shown}
        {extension}
      </span>
    </Text>
  )
}
