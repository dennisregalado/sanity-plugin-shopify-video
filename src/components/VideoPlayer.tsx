import {Card, Flex, Text} from '@sanity/ui'
import {type PropsWithChildren, useMemo} from 'react'

import {MIN_ASPECT_RATIO} from '../util/constants'
import type {ShopifyVideoSource, VideoAssetDocument} from '../util/types'
import VideoThumbnail from './VideoThumbnail'

function pickPlayableSource(sources: ShopifyVideoSource[] = []) {
  return (
    sources.find((source) => source.mimeType === 'video/mp4') ||
    sources.find((source) => source.format === 'mp4') ||
    sources[0]
  )
}

export default function VideoPlayer({
  asset,
  children,
}: PropsWithChildren<{
  asset: VideoAssetDocument
}>) {
  const source = useMemo(() => pickPlayableSource(asset.sources || asset.data?.sources), [asset])
  const poster = asset.previewImage?.url || asset.data?.preview?.url
  const width = source?.width || asset.previewImage?.width || 16
  const height = source?.height || asset.previewImage?.height || 9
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
