import type {UploadActionRequest} from '../util/types'
import {createHandleFromFilename, isReady, normalizeShopifyVideoAsset} from './normalize'
import {createShopifyAdminClient, ShopifyAdminError} from './shopifyAdmin'
import type {ShopifyVideoHandlerConfig, ShopifyVideoNode} from './types'

export function createShopifyVideoHandler(config: ShopifyVideoHandlerConfig) {
  assertConfig(config)
  const client = createShopifyAdminClient(config)
  const metaobjectType = config.metaobjectType || 'video'
  const videoFieldKey = config.metaobjectVideoFieldKey || 'reference'
  const pollAttempts = config.pollAttempts ?? 20
  const pollIntervalMs = config.pollIntervalMs ?? 1500

  return async function shopifyVideoHandler(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return jsonResponse({}, 204)
    }
    if (request.method !== 'POST') {
      return jsonResponse({error: 'Method not allowed'}, 405)
    }

    try {
      const body = (await request.json()) as UploadActionRequest

      switch (body.action) {
        case 'stagedUpload': {
          assertString(body.filename, 'filename')
          assertString(body.mimeType, 'mimeType')
          assertNumber(body.fileSize, 'fileSize')
          const target = await client.stagedUpload({
            filename: body.filename,
            mimeType: body.mimeType,
            fileSize: body.fileSize,
          })
          return jsonResponse({action: 'stagedUpload', target})
        }

        case 'completeUpload': {
          assertString(body.resourceUrl, 'resourceUrl')
          assertString(body.filename, 'filename')
          const handle = body.handle || createHandleFromFilename(body.filename)
          const initialVideo = await client.fileCreate({
            resourceUrl: body.resourceUrl,
            filename: body.filename,
            alt: body.alt,
          })
          const video = await waitForVideo(initialVideo)
          const metaobject = await client.metaobjectUpsert({
            type: metaobjectType,
            handle,
            videoFieldKey,
            videoId: video.id,
          })
          return jsonResponse({
            action: 'completeUpload',
            asset: normalizeShopifyVideoAsset({video, metaobject, handle}),
          })
        }

        case 'syncAsset': {
          assertString(body.shopifyFileId, 'shopifyFileId')
          const video = await client.videoById(body.shopifyFileId)
          let metaobject
          if (body.handle) {
            metaobject = await client.metaobjectUpsert({
              type: metaobjectType,
              handle: body.handle,
              videoFieldKey,
              videoId: video.id,
            })
          }
          return jsonResponse({
            action: 'syncAsset',
            asset: normalizeShopifyVideoAsset({video, metaobject, handle: body.handle}),
          })
        }

        default:
          return jsonResponse({error: 'Unknown action'}, 400)
      }
    } catch (error) {
      const status = error instanceof ShopifyAdminError ? 502 : 400
      const message = error instanceof Error ? error.message : 'Shopify video request failed'
      return jsonResponse({error: message}, status)
    }
  }

  async function waitForVideo(video: ShopifyVideoNode): Promise<ShopifyVideoNode> {
    let current = video
    for (let attempt = 0; attempt < pollAttempts; attempt++) {
      if (isReady(current)) return current
      await delay(pollIntervalMs)
      current = await client.videoById(video.id)
    }
    return current
  }
}

function assertConfig(config: ShopifyVideoHandlerConfig) {
  assertString(config.shopDomain, 'shopDomain')
  if (config.adminAccessToken) return
  assertString(config.clientId, 'clientId')
  assertString(config.clientSecret, 'clientSecret')
}

function assertString(value: unknown, name: string): asserts value is string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${name} is required`)
  }
}

function assertNumber(value: unknown, name: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${name} must be a number`)
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}
