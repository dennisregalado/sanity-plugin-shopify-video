import {ErrorOutlineIcon, SyncIcon, WarningOutlineIcon} from '@sanity/icons'
import {Button, Card, Flex, Spinner, Stack, Text} from '@sanity/ui'
import {useEffect, useState} from 'react'

import {isBusyStatus, isTriggerStatus, isWorkingStatus} from '../shared/constants'
import type {VideoAssetDocument} from '../shared/types'

const STATUS_TEXT: Record<string, string> = {
  requested: 'Preparing upload…',
  preparing: 'Preparing upload…',
  awaitingUpload: 'Waiting for the file to upload…',
  uploaded: 'Sending to Shopify…',
  processing: 'Shopify is processing this video…',
  checkRequested: 'Shopify is processing this video…',
  syncRequested: 'Syncing with Shopify…',
  syncing: 'Syncing with Shopify…',
}

/** Re-renders when a lease expires, so a stalled asset is noticed without polling the server. */
function useIsStalled(asset: VideoAssetDocument): boolean {
  const leaseUntil = asset.leaseUntil ? Date.parse(asset.leaseUntil) : NaN
  const [now, setNow] = useState(() => Date.now())
  const working = isWorkingStatus(asset.status)

  useEffect(() => {
    if (!working || Number.isNaN(leaseUntil) || leaseUntil <= now) return undefined
    const timer = setTimeout(() => setNow(Date.now()), leaseUntil - now + 1000)
    return () => clearTimeout(timer)
  }, [working, leaseUntil, now])

  return working && !Number.isNaN(leaseUntil) && leaseUntil < now
}

export interface AssetStatusProps {
  asset: VideoAssetDocument
  /** True while this Studio tab is uploading the file for this asset. */
  isUploadingHere?: boolean
  onResync?: () => void
  isResyncing?: boolean
}

/** Shows what the Sanity Function is doing with an asset. Renders nothing once it is ready. */
export default function AssetStatus({
  asset,
  isUploadingHere,
  onResync,
  isResyncing,
}: AssetStatusProps) {
  const stalled = useIsStalled(asset)
  const canResync = Boolean(asset.shopifyFileId && onResync)

  if (!asset.status || asset.status === 'ready') return null

  if (asset.status === 'failed' || stalled) {
    return (
      <Card padding={3} radius={2} tone={stalled ? 'caution' : 'critical'} border>
        <Flex gap={3} align="flex-start">
          <Text size={1}>{stalled ? <WarningOutlineIcon /> : <ErrorOutlineIcon />}</Text>
          <Stack space={3} flex={1}>
            <Text size={1} weight="semibold">
              {stalled ? 'Processing seems to have stopped' : 'Video processing failed'}
            </Text>
            <Text size={1} muted>
              {stalled
                ? 'The Shopify video function did not report back in time.'
                : asset.error || 'No error details were reported.'}
            </Text>
            {!canResync && (
              <Text size={1} muted>
                Upload the file again to retry.
              </Text>
            )}
          </Stack>
          {canResync && (
            <Button
              icon={SyncIcon}
              mode="ghost"
              text="Retry"
              fontSize={1}
              padding={2}
              loading={isResyncing}
              onClick={onResync}
            />
          )}
        </Flex>
      </Card>
    )
  }

  if (asset.status === 'awaitingUpload' && !isUploadingHere) {
    return (
      <Card padding={3} radius={2} tone="caution" border>
        <Text size={1}>The upload was interrupted. Upload the file again.</Text>
      </Card>
    )
  }

  if (isBusyStatus(asset.status)) {
    return (
      <Card padding={3} radius={2} tone="primary" border>
        <Flex gap={3} align="center">
          <Spinner muted />
          <Text size={1}>
            {STATUS_TEXT[asset.status] || 'Working…'}
            {isTriggerStatus(asset.status) || !asset.attempt ? '' : ` (check ${asset.attempt + 1})`}
          </Text>
        </Flex>
      </Card>
    )
  }

  return null
}
