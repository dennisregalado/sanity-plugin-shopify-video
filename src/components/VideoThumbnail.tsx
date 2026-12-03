import {DocumentVideoIcon} from '@sanity/icons/DocumentVideo'
import {Card, Flex, Text} from '@sanity/ui'
import {type ReactNode, useEffect, useRef} from 'react'
import {styled} from 'styled-components'

import {getNativeVideoSources, pickVideoSource, resizeShopifyImage} from '../shared/sources'
import type {VideoAssetDocument} from '../shared/types'
import {registerPreview} from '../studio/inView'
import {THUMBNAIL_ASPECT_RATIO} from '../util/constants'

const Image = styled.img<{$cover?: boolean}>`
  display: block;
  width: 100%;
  height: 100%;
  object-fit: ${({$cover}) => ($cover ? 'cover' : 'contain')};
  object-position: center center;
`

const Video = styled.video<{$cover?: boolean}>`
  display: block;
  width: 100%;
  height: 100%;
  object-fit: ${({$cover}) => ($cover ? 'cover' : 'contain')};
  object-position: center center;
  background: black;
`

export default function VideoThumbnail({
  asset,
  animated,
  width,
  aspectRatio = THUMBNAIL_ASPECT_RATIO,
  bare = false,
}: {
  asset: Partial<VideoAssetDocument>
  animated?: boolean
  width?: number
  /** Defaults to 16:9. The browser passes each video's own ratio. */
  aspectRatio?: number
  /** No border or radius, filling its container edge to edge (the browser's cards). */
  bare?: boolean
}) {
  // Grid cards are at most a few hundred px wide: a 640px poster is plenty, even at 2x.
  const src = resizeShopifyImage(asset.video?.previewImage?.url, width ? width * 2 : 640)
  const source = pickVideoSource(asset.video?.sources)
  const title = asset.filename || asset.video?.filename || 'Shopify video'
  // Lowest quality for previews: the smallest MP4 (480p), never the adaptive stream.
  const streams = animated
    ? getNativeVideoSources(asset.video?.sources, {mp4: 'smallest', hls: false})
    : []
  const videoRef = useRef<HTMLVideoElement>(null)
  const playable = streams.length > 0

  // Plays only when among the few closest to the middle of the screen (studio/inView.ts).
  // `preload="none"` means nothing downloads until its first play.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !playable) return undefined
    return registerPreview(video)
  }, [playable])

  let preview: ReactNode
  if (playable) {
    preview = (
      <Video
        ref={videoRef}
        $cover={bare}
        loop
        muted
        playsInline
        preload="none"
        disablePictureInPicture
        poster={src || undefined}
        aria-label={`Preview for ${title}`}
      >
        {streams.map((stream) => (
          <source key={stream.src} src={stream.src} type={stream.type} />
        ))}
      </Video>
    )
  } else if (src) {
    preview = <Image $cover={bare} src={src} alt={`Preview for ${title}`} />
  } else if (source?.url) {
    preview = (
      <Video $cover={bare} muted playsInline preload="metadata" aria-label={`Preview for ${title}`}>
        <source src={source.url} type={source.mimeType || undefined} />
      </Video>
    )
  } else {
    preview = (
      <Flex align="center" justify="center" height="fill" direction="column" gap={2}>
        <Text muted size={4}>
          <DocumentVideoIcon />
        </Text>
        <Text muted size={1}>
          {asset.status === 'failed' ? 'No preview' : 'Preparing preview'}
        </Text>
      </Flex>
    )
  }

  return (
    <Card
      style={{
        aspectRatio,
        position: 'relative',
        maxWidth: width ? `${width}px` : undefined,
        width: '100%',
        height: bare ? '100%' : undefined,
        flex: 1,
      }}
      border={!bare}
      radius={bare ? 0 : 2}
      tone={src ? 'default' : 'transparent'}
    >
      {preview}
    </Card>
  )
}
