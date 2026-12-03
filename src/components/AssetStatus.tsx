import {ErrorOutlineIcon} from '@sanity/icons/ErrorOutline'
import {SyncIcon} from '@sanity/icons/Sync'
import {WarningOutlineIcon} from '@sanity/icons/WarningOutline'
import {Button, Card, Flex, Spinner, Text} from '@sanity/ui'
import {useEffect, useState} from 'react'

import {describeAssetStatus, statusExpiresAt} from '../shared/status'
import type {VideoAssetDocument} from '../shared/types'

/** The asset's status in the field, one line; nothing once it is ready. */
export default function AssetStatus({
  asset,
  uploadingHere,
  onResync,
  isResyncing,
}: {
  asset: VideoAssetDocument
  /** True while this Studio tab is uploading the file for this asset. */
  uploadingHere?: boolean
  onResync?: () => void
  isResyncing?: boolean
}) {
  // Re-render when a lease runs out, so a stalled function shows without polling.
  const [now, setNow] = useState(Date.now)
  const expiresAt = statusExpiresAt(asset, now)
  useEffect(() => {
    if (!expiresAt) return undefined
    const timer = setTimeout(() => setNow(Date.now()), expiresAt - Date.now())
    return () => clearTimeout(timer)
  }, [expiresAt])

  const info = describeAssetStatus(asset, {now, uploadingHere})
  if (!info) return null

  const canRetry = info.tone === 'critical' && Boolean(asset.shopifyFileId && onResync)
  let icon = <Spinner muted />
  if (info.tone === 'critical') icon = <ErrorOutlineIcon />
  else if (info.tone === 'caution') icon = <WarningOutlineIcon />

  return (
    <Card padding={3} radius={2} tone={info.tone === 'default' ? 'primary' : info.tone} border>
      <Flex gap={3} align="center">
        <Text size={1}>{icon}</Text>
        <Text size={1} style={{flex: 1}}>
          {info.message}
        </Text>
        {canRetry && (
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
