import {
  CalendarIcon,
  CheckmarkIcon,
  ClockIcon,
  PlayIcon,
  SearchIcon,
  TagIcon,
} from '@sanity/icons'
import {Box, Button, Card, Dialog, Flex, Grid, Inline, Stack, Text} from '@sanity/ui'
import React from 'react'
import {styled} from 'styled-components'

import {syncVideoAsset} from '../actions/shopifyVideo'
import {useClient} from '../hooks/useClient'
import {THUMBNAIL_ASPECT_RATIO} from '../util/constants'
import {formatSeconds} from '../util/formatSeconds'
import type {ShopifyVideoPluginConfig, ShopifyVideoSource, VideoAssetDocument} from '../util/types'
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

function pickPlayableSource(sources: ShopifyVideoSource[] = []) {
  return (
    sources.find((source) => source.mimeType === 'video/mp4') ||
    sources.find((source) => source.format === 'mp4') ||
    sources[0]
  )
}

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
  const title = asset.filename || asset.handle || 'Shopify video'
  const source = pickPlayableSource(asset.sources || asset.data?.sources)
  const duration = asset.duration ? formatSeconds(asset.duration / 1000) : null
  const uploadedOn = formatDate(asset.data?.createdAt)
  const resolution =
    source?.width && source.height ? `${source.width} x ${source.height}` : undefined

  return (
    <Dialog header={title} id={`shopify-video-details-${asset._id}`} onClose={onClose} width={3}>
      <Box padding={4}>
        <Grid columns={[1, 1, 2]} gap={4}>
          <Stack space={4}>
            <VideoPlayer asset={asset} />
            <Inline space={2}>
              <Button text={isSyncing ? 'Syncing' : 'Resync'} mode="ghost" onClick={onSync} />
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
                <DetailLine label="Status" value={asset.status || asset.data?.status} />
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
                    const title =
                      reference.title ||
                      reference.name ||
                      reference.slug?.current ||
                      reference._id

                    return (
                      <Card key={reference._id} border radius={2} padding={3}>
                        <Stack space={2}>
                          <Text size={1} weight="semibold">
                            {title}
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
  config,
}: {
  onSelect?: (asset: VideoAssetDocument) => void
  asset: VideoAssetDocument
  config: ShopifyVideoPluginConfig
}) {
  const client = useClient()
  const attemptedSyncRef = React.useRef<string | null>(null)
  const [currentAsset, setCurrentAsset] = React.useState(asset)
  const [detailsOpen, setDetailsOpen] = React.useState(false)
  const [isSyncing, setIsSyncing] = React.useState(false)
  const [references, setReferences] = React.useState<AssetReference[]>([])
  const hasPreview = Boolean(currentAsset.previewImage?.url || currentAsset.data?.preview?.url)
  const select = React.useCallback(() => onSelect?.(currentAsset), [onSelect, currentAsset])
  const openDetails = React.useCallback(() => setDetailsOpen(true), [])
  const closeDetails = React.useCallback(() => setDetailsOpen(false), [])

  const handleSync = React.useCallback(async () => {
    if (!currentAsset.shopifyFileId) return
    setIsSyncing(true)
    try {
      setCurrentAsset(await syncVideoAsset({client, config, asset: currentAsset}))
    } finally {
      setIsSyncing(false)
    }
  }, [client, config, currentAsset])

  React.useEffect(() => {
    setCurrentAsset(asset)
  }, [asset])

  React.useEffect(() => {
    if (hasPreview || !currentAsset.shopifyFileId || attemptedSyncRef.current === currentAsset._id) {
      return undefined
    }

    let cancelled = false
    attemptedSyncRef.current = currentAsset._id

    syncVideoAsset({client, config, asset: currentAsset})
      .then((syncedAsset) => {
        if (!cancelled) setCurrentAsset(syncedAsset)
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [client, config, currentAsset, hasPreview])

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
        {assetId: currentAsset._id}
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
  }, [client, currentAsset._id, detailsOpen])

  if (!currentAsset) return null

  return (
    <Card border padding={2} sizing="border" radius={2}>
      <Stack space={3} height="fill">
        <PlayButton
          aria-label={`Open details for ${currentAsset.filename || currentAsset.handle || 'Shopify video'}`}
          onClick={openDetails}
          type="button"
        >
          <div data-play>
            <PlayIcon />
          </div>
          <div style={{aspectRatio: THUMBNAIL_ASPECT_RATIO}}>
            <VideoThumbnail asset={currentAsset} animated />
          </div>
        </PlayButton>
        <VideoMetadata asset={currentAsset} />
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
          asset={currentAsset}
          references={references}
          isSyncing={isSyncing}
          onClose={closeDetails}
          onSync={handleSync}
        />
      )}
    </Card>
  )
}
