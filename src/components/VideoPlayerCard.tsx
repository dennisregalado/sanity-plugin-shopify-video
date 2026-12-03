import {PlayIcon} from '@sanity/icons/Play'
import {Card} from '@sanity/ui'
import {type ReactNode, useCallback, useMemo, useRef, useState} from 'react'
import {styled} from 'styled-components'

import {formatDuration, getNativeVideoSources, resizeShopifyImage} from '../shared/sources'
import type {VideoAssetDocument} from '../shared/types'
import {CardAction, CardFooter, CardMenu, HoverOverlay, videoCardStyles} from './VideoCardParts'
import VideoThumbnail from './VideoThumbnail'

const Root = styled(Card)`
  ${videoCardStyles}
  aspect-ratio: 16 / 9;
  background: black;

  /* While playing, the card's title, overlay and play action fade out over the native player. */
  [data-idle] {
    transition: opacity 150ms ease;
  }
  &[data-playing='true'] [data-idle] {
    opacity: 0;
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    [data-idle] {
      transition: none;
    }
  }
`

const fill = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  display: 'block',
  objectFit: 'contain',
} as const

/**
 * A Shopify video as the masonry grid's card at 16:9, with a play action. The native player is
 * underneath the whole time, so playing fades the card out over it with no layout shift; the card
 * comes back when the video ends. Used by the field and by the video's own document, each with its
 * own `menu` items (the "…" top right, always visible).
 */
export default function VideoPlayerCard({
  asset,
  menu,
  children,
}: {
  asset: VideoAssetDocument
  /** The "…" menu's items; no menu without them. */
  menu?: ReactNode
  /** Rendered inside the card, after the menu (the field's file input). */
  children?: ReactNode
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)

  const title = asset.filename || asset.video?.filename || 'Shopify video'
  // HLS first (adaptive, native in Safari and Chromium), the largest MP4 for the rest.
  const streams = useMemo(() => getNativeVideoSources(asset.video?.sources), [asset.video?.sources])
  const poster = resizeShopifyImage(asset.video?.previewImage?.url, 1280)
  const playable = streams.length > 0

  const play = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    setPlaying(true)
    video.focus()
    video.play().catch(() => undefined)
  }, [])

  return (
    <Root radius={2} border data-playing={playing}>
      {playable ? (
        <video
          ref={videoRef}
          controls={playing}
          playsInline
          preload="none"
          poster={poster}
          tabIndex={playing ? 0 : -1}
          onEnded={() => setPlaying(false)}
          style={fill}
        >
          {streams.map((stream) => (
            <source key={stream.src} src={stream.src} type={stream.type} />
          ))}
        </video>
      ) : (
        <div style={fill}>
          <VideoThumbnail asset={asset} aspectRatio={16 / 9} bare />
        </div>
      )}

      <div
        data-idle
        aria-hidden={playing || undefined}
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
        }}
      >
        {playable ? (
          <CardAction aria-label={`Play ${title}`} onClick={play} tabIndex={playing ? -1 : 0}>
            <HoverOverlay icon={PlayIcon} />
          </CardAction>
        ) : null}
        <CardFooter title={title} duration={formatDuration(asset.video?.duration)} />
      </div>

      {menu ? (
        <CardMenu title={title} alwaysVisible>
          {menu}
        </CardMenu>
      ) : null}
      {children}
    </Root>
  )
}
