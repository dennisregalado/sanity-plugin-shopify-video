import {isReference} from 'sanity'
import {useDocumentValues} from 'sanity'

import type {Reference, VideoAssetDocument} from '../util/types'

const path = [
  'status',
  'filename',
  'handle',
  'shopifyFileId',
  'shopifyMetaobjectId',
  'duration',
  'previewImage',
  'sources',
  'data',
]
export const useAssetDocumentValues = (asset: Reference | null | undefined) =>
  useDocumentValues<VideoAssetDocument | null | undefined>(
    isReference(asset) ? asset._ref! : '',
    path
  )
