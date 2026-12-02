import {Card, Flex, Text} from '@sanity/ui'
import {type PropsWithChildren, useMemo} from 'react'

import {pickVideoSource} from '../shared/sources'
import type {VideoAssetDocument} from '../shared/types'
import {MIN_ASPECT_RATIO} from '../util/constants'
import VideoThumbnail from './VideoThumbnail'

export default function VideoPlayer({
  asset,
  children,
}: PropsWithChildren<{
  asset: VideoAssetDocument
}>) {
  const source = useMemo(() => pickVideoSource(asset.video?.sources), [asset.video?.sources])
  const previewImage = asset.video?.previewImage
  const poster = previewImage?.url
  const width = source?.width || previewImage?.width || 16
  const height = source?.height || previewImage?.height || 9
  const aspectRatio = Math.max(MIN_ASPECT_RATIO, width / height)

  if (!source?.url) {
    return (
      <Card border radius={2}>
        <VideoThumbnail asset={asset} />
        {children}
      </Card>
    )
  }

  return (
    <Card
      tone="transparent"
      style={{
        position: 'relative',
      }}
    >
      <video
        controls
        playsInline
        preload="metadata"
        poster={poster || undefined}
        style={{
          aspectRatio,
          display: 'block',
          width: '100%',
          background: 'black',
          objectFit: 'contain',
        }}
      >
        <source src={source.url} type={source.mimeType || undefined} />
        <Flex align="center" justify="center">
          <Text muted>Your browser cannot preview this video.</Text>
        </Flex>
      </video>
      {children}
    </Card>
  )
}
