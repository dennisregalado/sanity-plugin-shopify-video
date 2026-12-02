import {CalendarIcon, ClockIcon} from '@sanity/icons'
import {Inline, Stack, Text} from '@sanity/ui'

import type {VideoAssetDocument} from '../shared/types'
import {formatSeconds} from '../util/formatSeconds'
import IconInfo from './IconInfo'

const VideoMetadata = (props: {asset: VideoAssetDocument}) => {
  if (!props.asset) return null

  const {video} = props.asset
  const title = props.asset.filename || video?.filename || 'Shopify video'
  const createdAt = video?.createdAt ? new Date(video.createdAt) : null
  const duration = video?.duration ? formatSeconds(video.duration / 1000) : null

  return (
    <Stack space={2}>
      <Text
        size={1}
        weight="semibold"
        style={{
          wordWrap: 'break-word',
        }}
      >
        {title}
      </Text>
      <Inline space={3}>
        {duration && <IconInfo text={duration} icon={ClockIcon} size={1} muted />}
        {createdAt && (
          <IconInfo
            text={createdAt.toISOString().split('T')[0]}
            icon={CalendarIcon}
            size={1}
            muted
          />
        )}
      </Inline>
    </Stack>
  )
}

export default VideoMetadata
