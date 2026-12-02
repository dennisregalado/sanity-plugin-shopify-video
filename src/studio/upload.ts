import {uuid} from '@sanity/uuid'
import type {SanityClient} from 'sanity'

import {ASSET_ID_PREFIX, uploadTicketId, VIDEO_ASSET_TYPE} from '../shared/constants'
import type {UploadTicketDocument, VideoAssetDocument} from '../shared/types'
import {getFileMimeType} from '../util/mimeTypes'

export class UploadCancelledError extends Error {
  constructor() {
    super('Upload cancelled')
    this.name = 'UploadCancelledError'
  }
}

export type UploadPhase = 'preparing' | 'uploading' | 'finishing'

export interface UploadVideoOptions {
  client: SanityClient
  file: File
  /** Called once the asset document exists, so the field can reference it right away. */
  onAssetCreated: (assetId: string) => void
  onPhase: (phase: UploadPhase) => void
  onProgress: (percent: number) => void
  functionTimeoutMs: number
  signal?: AbortSignal
}

export function createAssetId(): string {
  return `${ASSET_ID_PREFIX}${uuid()}`
}

/**
 * Uploads a video without any custom server endpoint:
 *
 * 1. Create a `shopify.videoAsset` with status `requested`.
 * 2. The Sanity Function writes a private upload ticket (a signed Shopify upload URL).
 * 3. Upload the file straight to Shopify, then mark the asset `uploaded`.
 *
 * From there the function creates the Shopify file and metaobject, and the field follows the
 * asset's status through the Studio's real-time listener.
 */
export async function uploadVideo(options: UploadVideoOptions): Promise<string> {
  const {client, file, signal} = options
  const assetId = createAssetId()
  const ticketId = uploadTicketId(assetId)
  let created = false

  try {
    options.onPhase('preparing')
    const ticket = await requestTicket({
      ...options,
      assetId,
      ticketId,
      onCreated: () => {
        created = true
        options.onAssetCreated(assetId)
      },
    })

    options.onPhase('uploading')
    await uploadToShopify({file, ticket, signal, onProgress: options.onProgress})

    options.onPhase('finishing')
    await client.patch(assetId).set({status: 'uploaded'}).commit()
    return assetId
  } catch (error) {
    if (created) {
      if (error instanceof UploadCancelledError) {
        await client
          .transaction()
          .delete(assetId)
          .delete(ticketId)
          .commit()
          .catch(() => undefined)
      } else {
        const message = error instanceof Error ? error.message : 'Upload failed'
        await client
          .patch(assetId)
          .set({status: 'failed', error: message})
          .commit()
          .catch(() => undefined)
      }
    }
    throw error
  }
}

function requestTicket({
  client,
  file,
  functionTimeoutMs,
  signal,
  assetId,
  ticketId,
  onCreated,
}: UploadVideoOptions & {
  assetId: string
  ticketId: string
  onCreated: () => void
}): Promise<UploadTicketDocument> {
  return new Promise((resolve, reject) => {
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const finish = (error: Error | null, ticket?: UploadTicketDocument) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      subscription.unsubscribe()
      signal?.removeEventListener('abort', onAbort)
      if (error) reject(error)
      else resolve(ticket!)
    }
    const onAbort = () => finish(new UploadCancelledError())

    // Listen before creating the asset, so the ticket can't be written before we're watching.
    const subscription = client
      .listen<
        UploadTicketDocument | VideoAssetDocument
      >('*[_id in [$assetId, $ticketId]]', {assetId, ticketId}, {events: ['welcome', 'mutation'], includeResult: true, visibility: 'query'})
      .subscribe({
        next: (event) => {
          if (event.type === 'welcome') {
            const asset: VideoAssetDocument = {
              _id: assetId,
              _type: VIDEO_ASSET_TYPE,
              status: 'requested',
              filename: file.name,
              mimeType: getFileMimeType(file) || 'video/mp4',
              fileSize: file.size,
            }
            client
              .create(asset)
              .then(() => {
                onCreated()
                timer = setTimeout(
                  () =>
                    finish(
                      new Error(
                        'The Shopify video function did not respond. Check that it is deployed (npx sanity blueprints deploy) and its logs (npx sanity functions logs shopify-video).'
                      )
                    ),
                  functionTimeoutMs
                )
              })
              .catch((error) => finish(error))
            return
          }
          if (event.type !== 'mutation' || !event.result) return
          if (event.documentId === ticketId) {
            finish(null, event.result as UploadTicketDocument)
          } else if (event.documentId === assetId) {
            const asset = event.result as VideoAssetDocument
            if (asset.status === 'failed') finish(new Error(asset.error || 'Upload failed'))
          }
        },
        error: (error) => finish(error instanceof Error ? error : new Error(String(error))),
      })

    if (signal?.aborted) onAbort()
    else signal?.addEventListener('abort', onAbort)
  })
}

function uploadToShopify({
  file,
  ticket,
  signal,
  onProgress,
}: {
  file: File
  ticket: UploadTicketDocument
  signal?: AbortSignal
  onProgress: (percent: number) => void
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const body = new FormData()
    for (const parameter of ticket.parameters) body.append(parameter.name, parameter.value)
    // Shopify (GCS) requires the file to be the last form field.
    body.append('file', file)

    const onAbort = () => xhr.abort()
    signal?.addEventListener('abort', onAbort)
    const cleanup = () => signal?.removeEventListener('abort', onAbort)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      cleanup()
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100)
        resolve()
      } else {
        reject(new Error(`Upload to Shopify failed with HTTP ${xhr.status}`))
      }
    }
    xhr.onerror = () => {
      cleanup()
      reject(new Error('Upload to Shopify failed. Check your network connection.'))
    }
    xhr.onabort = () => {
      cleanup()
      reject(new UploadCancelledError())
    }
    xhr.open('POST', ticket.url)
    xhr.send(body)
  })
}
