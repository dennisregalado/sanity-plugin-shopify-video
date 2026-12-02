/**
 * Lifecycle of a `shopify.videoAsset` document.
 *
 * - The Studio sets `requested`, uploads the file, then sets `uploaded`. It sets `syncRequested`
 *   for a resync.
 * - The function moves `requested` to `preparing` and then `awaitingUpload`; `uploaded`,
 *   `checkRequested` and `syncRequested` to `processing`/`syncing` and then `ready`, `failed`
 *   or `checkRequested` (hand-off to a fresh invocation).
 */
export type VideoAssetStatus =
  | 'requested'
  | 'preparing'
  | 'awaitingUpload'
  | 'uploaded'
  | 'processing'
  | 'checkRequested'
  | 'syncRequested'
  | 'syncing'
  | 'ready'
  | 'failed'

export interface ShopifyPreviewImage {
  url: string
  width?: number | null
  height?: number | null
  altText?: string | null
}

/** Matches the shape of the Shopify `Video.sources` field. */
export interface ShopifyVideoSource {
  _key: string
  _type?: 'shopify.videoSource'
  url: string
  mimeType?: string | null
  format?: string | null
  width?: number | null
  height?: number | null
}

/** Normalized Shopify `Video` file, stored on the asset once Shopify has processed it. */
export interface ShopifyVideoData {
  id: string
  alt?: string | null
  filename?: string | null
  /** Duration in milliseconds, as Shopify reports it. */
  duration?: number | null
  createdAt?: string | null
  updatedAt?: string | null
  previewImage?: ShopifyPreviewImage | null
  sources: ShopifyVideoSource[]
}

export interface VideoAssetDocument {
  _id: string
  _type: 'shopify.videoAsset'
  _rev?: string
  _createdAt?: string
  _updatedAt?: string
  status?: VideoAssetStatus
  filename?: string
  mimeType?: string
  fileSize?: number
  error?: string | null
  /** ISO timestamp after which a working status is considered stalled. */
  leaseUntil?: string | null
  /** How many times the function has re-scheduled a processing check. */
  attempt?: number
  shopifyFileId?: string
  shopifyMetaobjectId?: string
  /** Shopify metaobject handle. Always equal to the asset `_id`. */
  handle?: string
  video?: ShopifyVideoData | null
}

export interface StagedUploadParameter {
  _key: string
  name: string
  value: string
}

export interface UploadTicketDocument {
  _id: string
  _type: 'shopify.videoUploadTicket'
  assetId: string
  url: string
  resourceUrl: string
  parameters: StagedUploadParameter[]
}

export interface Reference {
  _type: 'reference'
  _ref: string
  _weak?: boolean
}

export interface ShopifyVideoValue {
  _type?: 'shopify.video'
  asset?: Reference
}
