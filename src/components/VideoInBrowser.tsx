import {CheckmarkCircleIcon} from '@sanity/icons/CheckmarkCircle'
import {EyeOpenIcon} from '@sanity/icons/EyeOpen'
import {Card} from '@sanity/ui'
import {MenuItem} from '@sanity/ui/menu'
import {useCallback} from 'react'
import {styled} from 'styled-components'

import {formatDuration, getVideoAspectRatio} from '../shared/sources'
import type {VideoAssetDocument} from '../shared/types'
import {THUMBNAIL_ASPECT_RATIO} from '../util/constants'
import {CardAction, CardFooter, CardMenu, HoverOverlay, videoCardStyles} from './VideoCardParts'
import VideoThumbnail from './VideoThumbnail'

const Root = styled(Card)`
  ${videoCardStyles}
`

export default function VideoInBrowser({
  asset,
  onOpen,
  onSelect,
  selected = false,
}: {
  asset: VideoAssetDocument
  /**
   * Open the video's document: the card's click in the Videos tool, "View video" in its menu
   * in the field picker.
   */
  onOpen?: (asset: VideoAssetDocument) => void
  /** Field picker: choose the video for the field. The card's click. */
  onSelect?: (asset: VideoAssetDocument) => void
  /** The card whose document is open. */
  selected?: boolean
}) {
  // In the picker the card selects and the menu opens; in the Videos tool the card opens.
  const primary = useCallback(() => (onSelect ?? onOpen)?.(asset), [asset, onOpen, onSelect])
  const open = useCallback(() => onOpen?.(asset), [asset, onOpen])

  const title = asset.filename || asset.video?.filename || 'Shopify video'
  // Natural ratio for the masonry grid; 16:9 until Shopify has processed the video.
  const aspectRatio = getVideoAspectRatio(asset.video) ?? THUMBNAIL_ASPECT_RATIO

  return (
    <Root
      // Same corners and border as the Studio's own reference and document cards.
      radius={2}
      border
      style={{
        aspectRatio,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        outline: selected ? '2px solid var(--card-focus-ring-color)' : undefined,
        outlineOffset: 2,
      }}
    >
      <CardAction
        aria-label={onSelect ? `Select ${title}` : `Open ${title}`}
        aria-pressed={onSelect ? undefined : selected}
        onClick={primary}
      >
        <VideoThumbnail asset={asset} animated aspectRatio={aspectRatio} bare />
        <HoverOverlay icon={CheckmarkCircleIcon} />
      </CardAction>

      {onSelect && onOpen ? (
        <CardMenu title={title}>
          <MenuItem icon={EyeOpenIcon} text="View video" onClick={open} />
        </CardMenu>
      ) : null}

      <CardFooter title={title} duration={formatDuration(asset.video?.duration)} />
    </Root>
  )
}
