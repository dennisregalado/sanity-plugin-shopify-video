/**
 * Framework-agnostic helpers for reading Shopify videos on a frontend.
 * This entry has no Studio or React dependencies.
 */
export {pickVideoSource} from '../shared/sources'
export type {
  ShopifyPreviewImage,
  ShopifyVideoData,
  ShopifyVideoSource,
  ShopifyVideoValue,
  VideoAssetDocument,
  VideoAssetStatus,
} from '../shared/types'

/**
 * GROQ projection for a `shopify.video` field. Use it as `video{${shopifyVideoProjection}}`.
 *
 * Returns `null` fields until Shopify has finished processing the video (`status == "ready"`).
 */
export const shopifyVideoProjection = /* groq */ `
  "status": asset->status,
  "metaobjectId": asset->shopifyMetaobjectId,
  "handle": asset->handle,
  ...asset->video{id, alt, filename, duration, previewImage, sources[]{url, mimeType, format, width, height}}
`
