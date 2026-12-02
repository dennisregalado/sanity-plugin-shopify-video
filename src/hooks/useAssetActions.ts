import {useToast} from '@sanity/ui'
import {useCallback, useState} from 'react'

import type {VideoAssetDocument} from '../shared/types'
import {useClient} from './useClient'

/**
 * Asks the Sanity Function to refresh an asset from Shopify. This only writes a trigger status;
 * the function does the work and the Studio sees the result in real time.
 */
export function useResyncAsset() {
  const client = useClient()
  const toast = useToast()
  const [isRequesting, setIsRequesting] = useState(false)

  const resync = useCallback(
    async (asset: Pick<VideoAssetDocument, '_id' | 'shopifyFileId'>) => {
      if (!asset.shopifyFileId) return
      setIsRequesting(true)
      try {
        await client
          .patch(asset._id)
          .set({status: 'syncRequested', attempt: 0})
          .unset(['error'])
          .commit()
      } catch (error) {
        toast.push({
          status: 'error',
          title: 'Could not request a resync',
          description: error instanceof Error ? error.message : undefined,
        })
      } finally {
        setIsRequesting(false)
      }
    },
    [client, toast]
  )

  return {resync, isRequesting}
}
