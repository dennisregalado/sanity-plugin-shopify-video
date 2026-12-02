import {isReference, useDocumentValues} from 'sanity'

import type {Reference, VideoAssetDocument} from '../shared/types'

const PATHS = [
  '_type',
  'status',
  'filename',
  'mimeType',
  'fileSize',
  'error',
  'leaseUntil',
  'attempt',
  'shopifyFileId',
  'shopifyMetaobjectId',
  'handle',
  'video',
]

/** Live (real-time) values of the referenced asset document. */
export function useAssetDocument(reference: Reference | null | undefined) {
  const id = isReference(reference) ? reference._ref : ''
  const result = useDocumentValues<Omit<VideoAssetDocument, '_id'>>(id, PATHS)
  const value: VideoAssetDocument | null =
    id && result.value ? ({...result.value, _id: id} as VideoAssetDocument) : null
  return {value, isLoading: Boolean(id) && result.isLoading, error: result.error}
}
