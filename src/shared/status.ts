import {isWorkingStatus} from './constants'
import type {VideoAssetDocument} from './types'

const BUSY_TEXT: Record<string, string> = {
  requested: 'Preparing upload…',
  preparing: 'Preparing upload…',
  awaitingUpload: 'Uploading…',
  uploaded: 'Sending to Shopify…',
  processing: 'Shopify is processing this video…',
  syncRequested: 'Syncing with Shopify…',
  syncing: 'Syncing with Shopify…',
}

export interface AssetStatusInfo {
  tone: 'critical' | 'caution' | 'default'
  message: string
  busy: boolean
}

type StatusFields = Pick<VideoAssetDocument, 'status' | 'error' | 'leaseUntil'>

/**
 * One description of an asset's state, for both the field and the document's banner. Nothing once
 * it is ready. A function that stops renewing its lease counts as failed.
 */
export function describeAssetStatus(
  asset: StatusFields,
  {now = Date.now(), uploadingHere = false}: {now?: number; uploadingHere?: boolean} = {}
): AssetStatusInfo | null {
  const {status} = asset
  if (!status || status === 'ready') return null
  if (status === 'failed') {
    return {tone: 'critical', message: asset.error || 'Processing failed.', busy: false}
  }
  const leaseUntil = asset.leaseUntil ? Date.parse(asset.leaseUntil) : NaN
  if (isWorkingStatus(status) && leaseUntil < now) {
    return {
      tone: 'critical',
      message: 'Processing stopped: the Shopify video function stopped responding.',
      busy: false,
    }
  }
  if (status === 'awaitingUpload' && !uploadingHere) {
    return {
      tone: 'caution',
      message: 'The upload was interrupted. Upload the file again.',
      busy: false,
    }
  }
  return {tone: 'default', message: BUSY_TEXT[status] ?? 'Working…', busy: true}
}

/** When the description will change on its own (a lease running out), if it will. */
export function statusExpiresAt(asset: StatusFields, now = Date.now()): number | undefined {
  const leaseUntil = asset.leaseUntil ? Date.parse(asset.leaseUntil) : NaN
  return isWorkingStatus(asset.status) && leaseUntil >= now ? leaseUntil + 1000 : undefined
}
