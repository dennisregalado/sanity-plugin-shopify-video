import {useCallback} from 'react'
import {PatchEvent, set, setIfMissing, unset} from 'sanity'

import type {SetDialogState} from '../hooks/useDialogState'
import {useOpenDocument} from '../hooks/useOpenDocument'
import type {VideoAssetDocument} from '../shared/types'
import type {ShopifyVideoInputProps} from '../studio/types'
import VideosBrowser, {type VideosBrowserProps} from './VideosBrowser'

export interface Props extends Pick<ShopifyVideoInputProps, 'onChange' | 'path'> {
  asset?: VideoAssetDocument | null | undefined
  setDialogState: SetDialogState
}

export default function SelectAssets({
  asset: selectedAsset,
  onChange,
  path,
  setDialogState,
}: Props) {
  const openDocument = useOpenDocument()
  // Clicking a video chooses it; its menu's "View video" opens its document beside this one.
  const handleOpen = useCallback<Required<VideosBrowserProps>['onOpen']>(
    (asset) => {
      setDialogState(false)
      openDocument(asset, asset._id === selectedAsset?._id ? [...path, 'asset'] : [])
    },
    [openDocument, path, selectedAsset?._id, setDialogState]
  )

  const handleSelect = useCallback<Required<VideosBrowserProps>['onSelect']>(
    (chosenAsset) => {
      if (!chosenAsset?._id) {
        onChange(PatchEvent.from([unset(['asset'])]))
        setDialogState(false)
        return
      }
      if (chosenAsset._id !== selectedAsset?._id) {
        onChange(
          PatchEvent.from([
            setIfMissing({_type: 'shopify.video'}),
            set({_type: 'reference', _weak: true, _ref: chosenAsset._id}, ['asset']),
          ])
        )
      }
      setDialogState(false)
    },
    [onChange, setDialogState, selectedAsset]
  )

  return (
    <VideosBrowser
      onSelect={handleSelect}
      onOpen={handleOpen}
      selectedId={selectedAsset?._id}
      height="min(75vh, 900px)"
    />
  )
}
