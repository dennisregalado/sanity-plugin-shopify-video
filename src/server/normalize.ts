import type {NormalizedShopifyVideoAsset, ShopifyMetaobjectNode, ShopifyVideoNode} from './types'

export function normalizeShopifyVideoAsset({
  video,
  metaobject,
  handle,
}: {
  video: ShopifyVideoNode
  metaobject?: ShopifyMetaobjectNode
  handle?: string
}): NormalizedShopifyVideoAsset {
  const sources = video.sources || []
  const previewImage = video.preview?.image || undefined
  const errors = [...(video.fileErrors || []), ...(video.mediaErrors || [])]

  return {
    status: video.status || video.fileStatus || undefined,
    filename: video.filename || undefined,
    handle: metaobject?.handle || handle,
    shopifyFileId: video.id,
    shopifyMetaobjectId: metaobject?.id,
    duration: video.duration || undefined,
    previewImage,
    sources,
    data: {
      id: video.id,
      alt: video.alt,
      createdAt: video.createdAt,
      duration: video.duration,
      filename: video.filename,
      fileStatus: video.fileStatus,
      mediaContentType: video.mediaContentType,
      originalSource: video.originalSource,
      preview: previewImage,
      sources,
      status: video.status,
      updatedAt: video.updatedAt,
      errors,
    },
  }
}

export function createHandleFromFilename(filename: string) {
  const fallback = `video-${Date.now()}`
  const handle = filename
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return handle || fallback
}

export function isReady(video: ShopifyVideoNode) {
  const hasPlayableVideo = video.status === 'READY' || Boolean(video.sources?.length)
  const hasPreviewImage = Boolean(video.preview?.image?.url)

  return hasPlayableVideo && hasPreviewImage
}
