import type {VideoAssetStatus} from './types'

export const PLUGIN_NAME = 'shopify-video' as const

export const VIDEO_FIELD_TYPE = 'shopify.video' as const
export const VIDEO_ASSET_TYPE = 'shopify.videoAsset' as const
export const VIDEO_DATA_TYPE = 'shopify.videoData' as const
export const VIDEO_SOURCE_TYPE = 'shopify.videoSource' as const
export const PREVIEW_IMAGE_TYPE = 'shopify.previewImage' as const
export const UPLOAD_TICKET_TYPE = 'shopify.videoUploadTicket' as const

/**
 * Asset IDs live in the root path (no `.`), so frontends can read them without a token.
 * They are also valid Shopify metaobject handles (lowercase, digits, hyphens).
 */
export const ASSET_ID_PREFIX = 'shopify-video-'

/**
 * Upload tickets hold a short-lived signed upload URL. The `.` puts them in a private path,
 * so only authenticated Studio users and the function can read them.
 */
export const UPLOAD_TICKET_ID_PREFIX = 'shopify-video-upload.'

export function uploadTicketId(assetId: string): string {
  return `${UPLOAD_TICKET_ID_PREFIX}${assetId}`
}

/** Statuses the Studio (or the function itself) sets to ask the function to do work. */
export const TRIGGER_STATUSES = [
  'requested',
  'uploaded',
  'checkRequested',
  'syncRequested',
] as const satisfies readonly VideoAssetStatus[]

/** Statuses the function holds while it owns an asset. */
export const WORKING_STATUSES = [
  'preparing',
  'processing',
  'syncing',
] as const satisfies readonly VideoAssetStatus[]

export function isTriggerStatus(status: unknown): boolean {
  return (TRIGGER_STATUSES as readonly unknown[]).includes(status)
}

export function isWorkingStatus(status: unknown): boolean {
  return (WORKING_STATUSES as readonly unknown[]).includes(status)
}

export function isBusyStatus(status: unknown): boolean {
  return isTriggerStatus(status) || isWorkingStatus(status) || status === 'awaitingUpload'
}

/** GROQ filter used by the Sanity Function. Only trigger statuses wake it up. */
export const FUNCTION_FILTER = `_type == "${VIDEO_ASSET_TYPE}" && status in [${TRIGGER_STATUSES.map(
  (status) => `"${status}"`
).join(', ')}]`

export const FUNCTION_PROJECTION = `{_id, _rev, _type, status, filename, mimeType, fileSize, shopifyFileId, attempt}`
