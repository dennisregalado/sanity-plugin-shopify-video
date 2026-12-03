import {DocumentVideoIcon} from '@sanity/icons/DocumentVideo'
import {useEffect, useRef} from 'react'

import {getNativeVideoSources, resizeShopifyImage} from '../shared/sources'
import type {ShopifyVideoData} from '../shared/types'
import {registerPreview} from '../studio/inView'

/**
 * A Shopify video as a document preview's `media`: in search, lists and reference fields it
 * plays inline, muted and looping, at the lowest quality (the smallest MP4) behind a tiny poster.
 * Like the grid, it plays only while on screen and among the few closest to the middle.
 */
export default function VideoMedia({video}: {video?: Partial<ShopifyVideoData> | null}) {
  const ref = useRef<HTMLVideoElement>(null)
  // The media box is at most ~50px: a 120px poster covers 2x screens.
  const poster = resizeShopifyImage(video?.previewImage?.url, 120)
  const streams = getNativeVideoSources(video?.sources, {mp4: 'smallest', hls: false})
  const playable = streams.length > 0

  useEffect(() => {
    const element = ref.current
    if (!element || !playable) return undefined
    return registerPreview(element, 'media')
  }, [playable])

  if (!playable && !poster) return <DocumentVideoIcon />

  const style = {display: 'block', width: '100%', height: '100%', objectFit: 'cover'} as const
  if (!playable) return <img src={poster} alt="" style={style} />

  return (
    <video
      ref={ref}
      loop
      muted
      playsInline
      preload="none"
      disablePictureInPicture
      poster={poster || undefined}
      aria-hidden
      style={{...style, background: 'black'}}
    >
      {streams.map((stream) => (
        <source key={stream.src} src={stream.src} type={stream.type} />
      ))}
    </video>
  )
}
