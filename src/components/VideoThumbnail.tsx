import {DocumentVideoIcon} from '@sanity/icons'
import {Card, Flex, Text} from '@sanity/ui'
import type {ReactNode} from 'react'
import {styled} from 'styled-components'

import {pickVideoSource} from '../shared/sources'
import type {VideoAssetDocument} from '../shared/types'
import {THUMBNAIL_ASPECT_RATIO} from '../util/constants'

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

export default function VideoThumbnail({
  asset,
  animated,
  width,
}: {
  asset: Partial<VideoAssetDocument>
  animated?: boolean
  width?: number
}) {
  const src = asset.video?.previewImage?.url
  const source = pickVideoSource(asset.video?.sources)
  const title = asset.filename || asset.video?.filename || 'Shopify video'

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
          {asset.status === 'failed' ? 'No preview' : 'Preparing preview'}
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
