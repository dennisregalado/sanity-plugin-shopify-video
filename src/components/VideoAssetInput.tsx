import {SyncIcon} from '@sanity/icons/Sync'
import {Stack} from '@sanity/ui'
import {MenuItem} from '@sanity/ui/menu'
import type {ObjectInputProps} from 'sanity'

import {useResyncAsset} from '../hooks/useAssetActions'
import {isBusyStatus} from '../shared/constants'
import type {VideoAssetDocument} from '../shared/types'
import {isStatusInBanner} from '../studio/locations'
import AssetStatus from './AssetStatus'
import VideoPlayerCard from './VideoPlayerCard'

/**
 * The `shopify.videoAsset` document's form: the field's player card (its menu: Resync from
 * Shopify), above the (collapsed, read-only) Shopify data. With `withShopifyVideoLocations`, the locations banner above the form
 * shows the processing status and errors; without it, they show here.
 */
export default function VideoAssetInput(props: ObjectInputProps) {
  const asset = props.value as VideoAssetDocument | undefined
  const {resync, isRequesting} = useResyncAsset()

  if (!asset?._id) return props.renderDefault(props)

  const busy = isBusyStatus(asset.status)
  return (
    <Stack gap={5}>
      <Stack gap={3}>
        {isStatusInBanner() ? null : (
          <AssetStatus asset={asset} onResync={() => resync(asset)} isResyncing={isRequesting} />
        )}
        {/* The field's card and player; its menu only resyncs. Nothing to show until Shopify
            has the file. */}
        {asset.video?.sources?.length ? (
          <VideoPlayerCard
            key={asset._id}
            asset={asset}
            menu={
              asset.shopifyFileId ? (
                <MenuItem
                  icon={SyncIcon}
                  text={busy ? 'Syncing…' : 'Resync from Shopify'}
                  onClick={() => resync(asset)}
                  // Not the form's `readOnly`: the type is read-only so its Shopify data isn't
                  // hand-edited, and resyncing is an action, not an edit.
                  disabled={busy || isRequesting}
                />
              ) : undefined
            }
          />
        ) : null}
      </Stack>
      {props.renderDefault(props)}
    </Stack>
  )
}
