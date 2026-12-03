import {EyeOpenIcon} from '@sanity/icons/EyeOpen'
import {ResetIcon} from '@sanity/icons/Reset'
import {SearchIcon} from '@sanity/icons/Search'
import {SyncIcon} from '@sanity/icons/Sync'
import {UploadIcon} from '@sanity/icons/Upload'
import {MenuDivider, MenuItem} from '@sanity/ui/menu'
import {useRef} from 'react'

import type {VideoAssetDocument} from '../shared/types'
import {MenuLabel} from './VideoCardParts'
import VideoPlayerCard from './VideoPlayerCard'

/** Invisible but rendered (not `display: none`), so `click()` opens the picker everywhere. */
const hiddenInput = {
  position: 'absolute',
  width: 1,
  height: 1,
  opacity: 0,
  pointerEvents: 'none',
} as const

/**
 * The field's video: the player card, with a menu that follows the Mux input's: View video, then
 * "Replace" (Upload, Browse, Resync from Shopify), then Clear field.
 */
export default function FieldVideoCard({
  asset,
  readOnly,
  accept,
  onView,
  onBrowse,
  onUpload,
  onResync,
  canResync,
  onClear,
}: {
  asset: VideoAssetDocument
  readOnly?: boolean
  accept: string
  onView: () => void
  onBrowse: () => void
  onUpload: (files: FileList) => void
  onResync: () => void
  /** False while Shopify has no file yet, the video is processing, or a resync is on its way. */
  canResync: boolean
  /** Empties the whole field. */
  onClear: () => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <VideoPlayerCard
      asset={asset}
      menu={
        <>
          <MenuItem icon={EyeOpenIcon} text="View video" onClick={onView} />
          {readOnly ? null : (
            <>
              <MenuDivider />
              <MenuLabel>Replace</MenuLabel>
              {/* Opens the card's file input within the click. A <label> doesn't work here: the
                  menu closes on click and removes it before the browser follows it to the input. */}
              <MenuItem
                icon={UploadIcon}
                text="Upload"
                onClick={() => fileInputRef.current?.click()}
              />
              <MenuItem icon={SearchIcon} text="Browse" onClick={onBrowse} />
              <MenuItem
                icon={SyncIcon}
                text="Resync from Shopify"
                onClick={onResync}
                disabled={!canResync}
              />
              <MenuDivider />
              <MenuItem tone="critical" icon={ResetIcon} text="Clear field" onClick={onClear} />
            </>
          )}
        </>
      }
    >
      {/* Outside the menu, so it is still there after the menu closes. */}
      {readOnly ? null : (
        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          tabIndex={-1}
          aria-hidden
          style={hiddenInput}
          onChange={(event) => {
            if (event.target.files?.length) onUpload(event.target.files)
            event.target.value = ''
          }}
        />
      )}
    </VideoPlayerCard>
  )
}
