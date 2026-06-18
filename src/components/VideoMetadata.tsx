import {CalendarIcon, ClockIcon} from '@sanity/icons'
import {Inline, Stack, Text} from '@sanity/ui'

import {formatSeconds} from '../util/formatSeconds'
import type {VideoAssetDocument} from '../util/types'
import IconInfo from './IconInfo'

const VideoMetadata = (props: {asset: VideoAssetDocument}) => {
  if (!props.asset) return null

  const title = props.asset.filename || props.asset.handle || 'Shopify video'
  const createdAt = props.asset.data?.createdAt ? new Date(props.asset.data.createdAt) : null
  const duration = props.asset.duration ? formatSeconds(props.asset.duration / 1000) : null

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
