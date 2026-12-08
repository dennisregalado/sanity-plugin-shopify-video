import {useMemo} from 'react'
import {isReference, useDocumentPreviewStore} from 'sanity'

import type {Reference, VideoAssetDocument} from '../shared/types'
import {useObservableValue} from './useObservableValue'

const PATHS = [
  '_type',
  'status',
  'filename',
  'mimeType',
  'fileSize',
  'error',
  'leaseUntil',
  'shopifyFileId',
  'shopifyMetaobjectId',
  'handle',
  'video',
]

/** Live (real-time) values of the referenced asset document. */
export function useAssetDocument(reference: Reference | null | undefined) {
  const id = isReference(reference) ? reference._ref : ''
  const documentPreviewStore = useDocumentPreviewStore()
  // What `useDocumentValues` did before Studio v7 made it private: observe the paths through the
  // preview store, which follows the document live.
  const source = useMemo(
    () => (id ? documentPreviewStore.observePaths({_type: 'reference', _ref: id}, PATHS) : null),
    [documentPreviewStore, id]
  )
  const result = useObservableValue(source)
  const fields = result.value as Omit<VideoAssetDocument, '_id'> | null | undefined
  const value: VideoAssetDocument | null =
    id && fields ? ({...fields, _id: id} as VideoAssetDocument) : null
  return {value, isLoading: result.isLoading, error: result.error}
}
