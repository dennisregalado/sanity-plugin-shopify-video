import {uuid as generateUuid} from '@sanity/uuid'
import type {SanityClient} from 'sanity'

import type {
  NormalizedShopifyVideoAsset,
  ShopifyVideoPluginConfig,
  StagedUploadTarget,
  UploadActionRequest,
  UploadActionResponse,
  VideoAssetDocument,
} from '../util/types'

export async function requestShopifyVideoAction(
  endpoint: string,
  payload: UploadActionRequest
): Promise<UploadActionResponse> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  })

  const json = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(json?.error || `Shopify video request failed with ${response.status}`)
  }

  return json as UploadActionResponse
}

export function uploadToStagedTarget({
  file,
  target,
  onProgress,
}: {
  file: File
  target: StagedUploadTarget
  onProgress: (percent: number) => void
}) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const body = new FormData()

    for (const parameter of target.parameters) {
      body.append(parameter.name, parameter.value)
    }
    body.append('file', file)

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return
      onProgress(Math.round((event.loaded / event.total) * 80))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(85)
        resolve()
      } else {
        reject(new Error(`Shopify staged upload failed with ${xhr.status}`))
      }
    }
    xhr.onerror = () => reject(new Error('Shopify staged upload failed'))
    xhr.open(target.httpMethod || 'POST', target.url)
    xhr.send(body)
  })
}

export async function uploadVideoFile({
  client,
  config,
  file,
  onProgress,
}: {
  client: SanityClient
  config: ShopifyVideoPluginConfig
  file: File
  onProgress: (percent: number) => void
}): Promise<VideoAssetDocument> {
  onProgress(1)
  const staged = await requestShopifyVideoAction(config.apiEndpoint, {
    action: 'stagedUpload',
    filename: file.name,
    mimeType: file.type || 'video/mp4',
    fileSize: file.size,
  })

  if (staged.action !== 'stagedUpload') {
    throw new Error('Unexpected response while preparing Shopify upload')
  }

  onProgress(5)
  await uploadToStagedTarget({file, target: staged.target, onProgress})
  onProgress(90)

  const completed = await requestShopifyVideoAction(config.apiEndpoint, {
    action: 'completeUpload',
    filename: file.name,
    resourceUrl: staged.target.resourceUrl,
  })

  if (completed.action !== 'completeUpload') {
    throw new Error('Unexpected response while completing Shopify upload')
  }

  onProgress(95)
  const document = toVideoAssetDocument(completed.asset)
  await client.createOrReplace(document)
  onProgress(100)
  return document
}

export async function syncVideoAsset({
  client,
  config,
  asset,
}: {
  client: SanityClient
  config: ShopifyVideoPluginConfig
  asset: VideoAssetDocument
}) {
  if (!asset.shopifyFileId) {
    throw new Error('Asset has no Shopify file ID')
  }

  const response = await requestShopifyVideoAction(config.apiEndpoint, {
    action: 'syncAsset',
    shopifyFileId: asset.shopifyFileId,
    handle: asset.handle,
  })

  if (response.action !== 'syncAsset') {
    throw new Error('Unexpected response while syncing Shopify video')
  }

  const document = toVideoAssetDocument(response.asset, asset._id)
  await client.createOrReplace(document)
  return document
}

export function toVideoAssetDocument(
  asset: NormalizedShopifyVideoAsset,
  id = `shopify.videoAsset.${generateUuid()}`
): VideoAssetDocument {
  return {
    _id: id,
    _type: 'shopify.videoAsset',
    status: asset.status,
    filename: asset.filename,
    handle: asset.handle,
    shopifyFileId: asset.shopifyFileId,
    shopifyMetaobjectId: asset.shopifyMetaobjectId,
    duration: asset.duration,
    previewImage: asset.previewImage,
    sources: asset.sources?.map((source) => ({
      _key: source._key || generateUuid(),
      ...source,
    })),
    data: {
      ...asset.data,
      sources: asset.data.sources?.map((source) => ({
        _key: source._key || generateUuid(),
        ...source,
      })),
    },
  }
}
