import {VIDEO_SOURCE_TYPE} from '../shared/constants'
import type {ShopifyVideoData, ShopifyVideoSource} from '../shared/types'
import type {ShopifyVideoNode} from './shopify'

export function normalizeVideo(video: ShopifyVideoNode): ShopifyVideoData {
  const image = video.preview?.image
  return {
    id: video.id,
    alt: video.alt ?? null,
    filename: video.filename ?? null,
    duration: video.duration ?? null,
    createdAt: video.createdAt ?? null,
    updatedAt: video.updatedAt ?? null,
    previewImage: image?.url
      ? {
          url: image.url,
          width: image.width ?? null,
          height: image.height ?? null,
          altText: image.altText ?? null,
        }
      : null,
    sources: (video.sources || [])
      .filter((source) => Boolean(source.url))
      .map(
        (source, index): ShopifyVideoSource => ({
          // Deterministic keys, so a resync doesn't churn the document.
          _key: `${source.format || 'source'}-${source.height || 0}-${index}`.replace(
            /[^a-zA-Z0-9-]/g,
            ''
          ),
          _type: VIDEO_SOURCE_TYPE,
          url: source.url,
          mimeType: source.mimeType ?? null,
          format: source.format ?? null,
          width: source.width ?? null,
          height: source.height ?? null,
        })
      ),
  }
}

export function describeFileErrors(video: ShopifyVideoNode): string {
  const messages = (video.fileErrors || []).map((error) => error.message).filter(Boolean)
  return messages.length ? messages.join('; ') : 'no error details returned'
}
