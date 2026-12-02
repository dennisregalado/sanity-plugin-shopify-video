import {DocumentVideoIcon} from '@sanity/icons'
import {Card, Flex, Text} from '@sanity/ui'
import type {ReactNode} from 'react'
import {styled} from 'styled-components'

import {THUMBNAIL_ASPECT_RATIO} from '../util/constants'
import type {ShopifyVideoSource, VideoAssetDocument} from '../util/types'

const Image = styled.img`
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center center;
`

const Video = styled.video`
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center center;
  background: black;
`

function pickPlayableSource(sources: ShopifyVideoSource[] = []) {
  return (
    sources.find((source) => source.mimeType === 'video/mp4') ||
    sources.find((source) => source.format === 'mp4') ||
    sources[0]
  )
}

export default function VideoThumbnail({
  asset,
  animated,
  width,
}: {
  asset: Partial<VideoAssetDocument>
  animated?: boolean
  width?: number
}) {
  const src = asset.previewImage?.url || asset.data?.preview?.url
  const source = pickPlayableSource(asset.sources || asset.data?.sources)
  const title = asset.filename || asset.handle || asset.shopifyFileId || 'Shopify video'

  let preview: ReactNode
  if (animated && source?.url) {
    preview = (
      <Video
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        poster={src || undefined}
        aria-label={`Preview for ${title}`}
      >
        <source src={source.url} type={source.mimeType || undefined} />
      </Video>
    )
  } else if (src) {
    preview = <Image src={src} alt={`Preview for ${title}`} />
  } else if (source?.url) {
    preview = (
      <Video muted playsInline preload="metadata" aria-label={`Preview for ${title}`}>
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
          Preparing preview
        </Text>
      </Flex>
    )
  }

  return (
    <Card
      style={{
        aspectRatio: THUMBNAIL_ASPECT_RATIO,
        position: 'relative',
        maxWidth: width ? `${width}px` : undefined,
        width: '100%',
        flex: 1,
      }}
      border
      radius={2}
      tone={src ? 'default' : 'transparent'}
    >
      {preview}
    </Card>
  )
}
