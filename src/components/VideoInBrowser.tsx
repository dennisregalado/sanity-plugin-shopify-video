import {CalendarIcon, CheckmarkIcon, ClockIcon, PlayIcon, SearchIcon, TagIcon} from '@sanity/icons'
import {Box, Button, Card, Dialog, Flex, Grid, Inline, Stack, Text} from '@sanity/ui'
import React from 'react'
import {styled} from 'styled-components'

import {useResyncAsset} from '../hooks/useAssetActions'
import {useClient} from '../hooks/useClient'
import {isBusyStatus} from '../shared/constants'
import {pickVideoSource} from '../shared/sources'
import type {VideoAssetDocument} from '../shared/types'
import {THUMBNAIL_ASPECT_RATIO} from '../util/constants'
import {formatSeconds} from '../util/formatSeconds'
import AssetStatus from './AssetStatus'
import IconInfo from './IconInfo'
import VideoMetadata from './VideoMetadata'
import VideoPlayer from './VideoPlayer'
import VideoThumbnail from './VideoThumbnail'

interface AssetReference {
  _id: string
  _type: string
  title?: string
  name?: string
  slug?: {current?: string}
}

const PlayButton = styled.button`
  display: block;
  padding: 0;
  margin: 0;
  border: none;
  border-radius: 0.1875rem;
  position: relative;
  cursor: pointer;
  width: 100%;
  background: transparent;

  > div[data-play] {
    z-index: 1;
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    color: var(--card-fg-color);
    background: var(--card-bg-color);
    width: auto;
    height: 30%;
    aspect-ratio: 1;
    border-radius: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
    box-sizing: border-box;
    opacity: 0;
    transition: opacity 120ms ease-in-out;
    pointer-events: none;

    > svg {
      display: block;
      width: 70%;
      height: auto;
      transform: translateX(5%);
    }
  }

  &:hover > div[data-play],
  &:focus-visible > div[data-play] {
    opacity: 0.9;
  }
`

function formatDate(value?: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return null
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

function DetailLine({
  label,
  value,
  icon,
}: {
  label: string
  value?: string | number | null
  icon?: React.FC
}) {
  if (!value) return null

  return (
    <Stack space={1}>
      {icon ? <IconInfo icon={icon} text={label} size={1} /> : <Text size={1}>{label}</Text>}
      <Text size={1} muted style={{wordBreak: 'break-word'}}>
        {value}
      </Text>
    </Stack>
  )
}

function DetailsDialog({
  asset,
  references,
  isSyncing,
  onClose,
  onSync,
}: {
  asset: VideoAssetDocument
  references: AssetReference[]
  isSyncing: boolean
  onClose: () => void
  onSync: () => void
}) {
  const {video} = asset
  const title = asset.filename || video?.filename || 'Shopify video'
  const source = pickVideoSource(video?.sources)
  const duration = video?.duration ? formatSeconds(video.duration / 1000) : null
  const uploadedOn = formatDate(video?.createdAt || asset._createdAt)
  const busy = isBusyStatus(asset.status)
  const resolution =
    source?.width && source.height ? `${source.width} x ${source.height}` : undefined

  return (
    <Dialog header={title} id={`shopify-video-details-${asset._id}`} onClose={onClose} width={3}>
      <Box padding={4}>
        <Grid columns={[1, 1, 2]} gap={4}>
          <Stack space={4}>
            <AssetStatus asset={asset} onResync={onSync} isResyncing={isSyncing} />
            <VideoPlayer asset={asset} />
            <Inline space={2}>
              <Button
                text={busy ? 'Syncing' : 'Resync'}
                mode="ghost"
                onClick={onSync}
                loading={isSyncing}
                disabled={busy || !asset.shopifyFileId}
              />
            </Inline>
          </Stack>
          <Stack space={4}>
            <Inline space={2}>
              <Button text="Details" mode="ghost" selected />
              <Button
                icon={SearchIcon}
                text={`Used by (${references.length})`}
                mode="ghost"
                disabled={references.length === 0}
              />
            </Inline>
            <Card border radius={2} padding={3}>
              <Stack space={4}>
                <DetailLine label="Duration" value={duration} icon={ClockIcon} />
                <DetailLine label="Uploaded on" value={uploadedOn} icon={CalendarIcon} />
                <DetailLine label="Status" value={asset.status} />
                <DetailLine label="Max resolution" value={resolution} />
                <DetailLine label="Handle" value={asset.handle} />
                <DetailLine label="Shopify file GID" value={asset.shopifyFileId} icon={TagIcon} />
                <DetailLine label="Shopify metaobject GID" value={asset.shopifyMetaobjectId} />
              </Stack>
            </Card>
            {references.length > 0 && (
              <Card border radius={2} padding={3}>
                <Stack space={3}>
                  <Text size={1} weight="semibold">
                    Used by
                  </Text>
                  {references.map((reference) => {
                    const referenceTitle =
                      reference.title || reference.name || reference.slug?.current || reference._id

                    return (
                      <Card key={reference._id} border radius={2} padding={3}>
                        <Stack space={2}>
                          <Text size={1} weight="semibold">
                            {referenceTitle}
                          </Text>
                          <Text size={1} muted>
                            {reference._type}
                          </Text>
                        </Stack>
                      </Card>
                    )
                  })}
                </Stack>
              </Card>
            )}
          </Stack>
        </Grid>
      </Box>
    </Dialog>
  )
}

export default function VideoInBrowser({
  onSelect,
  asset,
}: {
  onSelect?: (asset: VideoAssetDocument) => void
  asset: VideoAssetDocument
}) {
  const client = useClient()
  const {resync, isRequesting} = useResyncAsset()
  const [detailsOpen, setDetailsOpen] = React.useState(false)
  const [references, setReferences] = React.useState<AssetReference[]>([])
  const select = React.useCallback(() => onSelect?.(asset), [onSelect, asset])
  const openDetails = React.useCallback(() => setDetailsOpen(true), [])
  const closeDetails = React.useCallback(() => setDetailsOpen(false), [])
  const handleSync = React.useCallback(() => resync(asset), [asset, resync])

  React.useEffect(() => {
    if (!detailsOpen) return undefined

    let cancelled = false
    client
      .fetch<AssetReference[]>(
        /* groq */ `*[_id != $assetId && references($assetId)] | order(_updatedAt desc)[0...25] {
          _id,
          _type,
          title,
          name,
          slug
        }`,
        {assetId: asset._id}
      )
      .then((documents) => {
        if (!cancelled) setReferences(documents)
      })
      .catch(() => {
        if (!cancelled) setReferences([])
      })

    return () => {
      cancelled = true
    }
  }, [client, asset._id, detailsOpen])

  const title = asset.filename || asset.video?.filename || 'Shopify video'

  return (
    <Card border padding={2} sizing="border" radius={2}>
      <Stack space={3} height="fill">
        <PlayButton aria-label={`Open details for ${title}`} onClick={openDetails} type="button">
          <div data-play>
            <PlayIcon />
          </div>
          <div style={{aspectRatio: THUMBNAIL_ASPECT_RATIO}}>
            <VideoThumbnail asset={asset} animated />
          </div>
        </PlayButton>
        <VideoMetadata asset={asset} />
        <Flex gap={2}>
          <Button fontSize={2} padding={2} mode="ghost" text="Details" onClick={openDetails} />
          {onSelect ? (
            <Button
              icon={CheckmarkIcon}
              fontSize={2}
              padding={2}
              mode="ghost"
              text="Select"
              tone="positive"
              onClick={select}
            />
          ) : null}
        </Flex>
      </Stack>
      {detailsOpen && (
        <DetailsDialog
          asset={asset}
          references={references}
          isSyncing={isRequesting}
          onClose={closeDetails}
          onSync={handleSync}
        />
      )}
    </Card>
  )
}
