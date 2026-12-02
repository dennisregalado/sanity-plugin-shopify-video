import type {VideoAssetDocument, VideoAssetStatus} from '../shared/types'
import {describeFileErrors, normalizeVideo} from './normalize'
import {type MetaobjectDefinitionInfo, type ShopifyClient, type ShopifyVideoNode} from './shopify'
import type {AssetStore} from './store'

export interface ProcessOptions {
  /** Shopify metaobject type that wraps each video. */
  metaobjectType: string
  /** Key of the `file_reference` field on that metaobject type. */
  videoFieldKey: string
  /** Key of an optional text field that receives the filename. Skipped if the definition lacks it. */
  titleFieldKey: string
  /** Create the metaobject definition when it doesn't exist yet. */
  autoCreateDefinition: boolean
  /** Reject uploads larger than this many bytes. */
  maxFileSize?: number
  /** How long one invocation waits for Shopify before handing off to a fresh invocation. */
  maxWaitMs: number
  /** How many hand-offs are allowed before the asset is marked as failed. */
  maxCheckAttempts: number
  /** Delays between Shopify status checks. The last value repeats. */
  pollIntervalsMs: number[]
}

export const DEFAULT_PROCESS_OPTIONS: ProcessOptions = {
  metaobjectType: 'video',
  videoFieldKey: 'video',
  titleFieldKey: 'title',
  autoCreateDefinition: true,
  maxWaitMs: 13 * 60_000,
  // Each hand-off is a new invocation in the same lineage chain, which Sanity caps at 16.
  maxCheckAttempts: 12,
  pollIntervalsMs: [2_000, 3_000, 5_000, 8_000, 10_000, 15_000, 20_000],
}

/** Fields the function receives for each event (see FUNCTION_PROJECTION). */
export type FunctionAssetEvent = Pick<
  VideoAssetDocument,
  '_id' | '_rev' | 'status' | 'filename' | 'mimeType' | 'fileSize' | 'shopifyFileId' | 'attempt'
>

export interface ProcessDeps {
  store: AssetStore
  /** Created lazily, so configuration errors are reported on the asset instead of only in logs. */
  getShopify: () => ShopifyClient
  options: ProcessOptions
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  log?: (message: string) => void
}

export type ProcessResult =
  | {outcome: 'skipped'; reason: string}
  | {outcome: 'done'; status: VideoAssetStatus}
  | {outcome: 'failed'; error: string}

// Metaobject definitions rarely change; cache them for the life of a warm container.
const definitionCache = new Map<string, MetaobjectDefinitionInfo>()

export function clearDefinitionCache() {
  definitionCache.clear()
}

/**
 * Advances a video asset one step through its lifecycle. Every step starts by claiming the
 * asset with an optimistic revision check, so duplicate events never run the same step twice.
 */
export async function processVideoAsset(
  asset: FunctionAssetEvent,
  deps: ProcessDeps
): Promise<ProcessResult> {
  const {store, options} = deps
  const now = deps.now ?? Date.now
  const sleep = deps.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)))
  const log = deps.log ?? (() => undefined)
  const id = asset._id

  const leaseUntil = () => new Date(now() + options.maxWaitMs + 60_000).toISOString()

  async function claim(status: VideoAssetStatus): Promise<boolean> {
    const claimed = await store.claim(id, asset._rev, {status, leaseUntil: leaseUntil()})
    if (!claimed) log(`${id}: changed by another invocation, skipping`)
    return claimed
  }

  let shopify: ShopifyClient | undefined
  const getShopify = () => (shopify ??= deps.getShopify())

  async function ensureDefinition(): Promise<MetaobjectDefinitionInfo> {
    const cached = definitionCache.get(options.metaobjectType)
    if (cached) return cached

    let definition = await getShopify().getMetaobjectDefinition(options.metaobjectType)
    if (!definition) {
      if (!options.autoCreateDefinition) {
        throw new Error(
          `Shopify metaobject definition "${options.metaobjectType}" does not exist. Create it, or enable automatic creation.`
        )
      }
      log(`Creating Shopify metaobject definition "${options.metaobjectType}"`)
      definition = await getShopify().createMetaobjectDefinition({
        type: options.metaobjectType,
        videoFieldKey: options.videoFieldKey,
        titleFieldKey: options.titleFieldKey,
      })
    }
    if (!definition.fieldKeys.includes(options.videoFieldKey)) {
      throw new Error(
        `Shopify metaobject "${options.metaobjectType}" has no field "${options.videoFieldKey}" (fields: ${
          definition.fieldKeys.join(', ') || 'none'
        }). Set SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY to its file reference field.`
      )
    }
    definitionCache.set(options.metaobjectType, definition)
    return definition
  }

  async function finish(video: ShopifyVideoNode): Promise<ProcessResult> {
    const definition = await ensureDefinition()
    const fields = [{key: options.videoFieldKey, value: video.id}]
    if (definition.fieldKeys.includes(options.titleFieldKey)) {
      fields.push({
        key: options.titleFieldKey,
        value: asset.filename || video.filename || id,
      })
    }
    // The handle is the asset ID: unique per upload, so uploads can never overwrite each other.
    const metaobject = await getShopify().upsertMetaobject({
      type: options.metaobjectType,
      handle: id,
      fields,
    })
    await store.update(
      id,
      {
        status: 'ready',
        shopifyFileId: video.id,
        shopifyMetaobjectId: metaobject.id,
        handle: metaobject.handle,
        video: normalizeVideo(video),
        attempt: 0,
      },
      ['error', 'leaseUntil']
    )
    return {outcome: 'done', status: 'ready'}
  }

  async function waitForReady(fileId: string, attempt: number): Promise<ProcessResult> {
    const deadline = now() + options.maxWaitMs
    for (let check = 0; ; check++) {
      const video = await getShopify().getVideo(fileId)
      if (video.fileStatus === 'READY') return finish(video)
      if (video.fileStatus === 'FAILED') {
        throw new Error(`Shopify could not process the video: ${describeFileErrors(video)}`)
      }
      const intervals = options.pollIntervalsMs
      const delay = intervals[Math.min(check, intervals.length - 1)] ?? 10_000
      if (now() + delay > deadline) break
      await sleep(delay)
    }

    if (attempt + 1 >= options.maxCheckAttempts) {
      throw new Error('Timed out waiting for Shopify to process the video. Try Resync later.')
    }
    // Hand off to a fresh invocation instead of running past the function timeout.
    await store.update(id, {status: 'checkRequested', attempt: attempt + 1}, ['leaseUntil'])
    log(`${id}: still processing, scheduled check ${attempt + 2}`)
    return {outcome: 'done', status: 'checkRequested'}
  }

  async function run(): Promise<ProcessResult> {
    switch (asset.status) {
      case 'requested': {
        if (!(await claim('preparing'))) return {outcome: 'skipped', reason: 'claimed elsewhere'}
        const {filename, mimeType, fileSize} = asset
        if (!filename || !mimeType || typeof fileSize !== 'number') {
          throw new Error('Asset is missing filename, mimeType or fileSize')
        }
        if (!mimeType.startsWith('video/')) {
          throw new Error(`Only video files can be uploaded (got ${mimeType})`)
        }
        if (options.maxFileSize && fileSize > options.maxFileSize) {
          throw new Error(`File is larger than the ${options.maxFileSize} byte limit`)
        }
        const target = await getShopify().createStagedUpload({filename, mimeType, fileSize})
        await store.putTicket({
          assetId: id,
          url: target.url,
          resourceUrl: target.resourceUrl,
          parameters: target.parameters.map((parameter, index) => ({
            _key: `p${index}`,
            name: parameter.name,
            value: parameter.value,
          })),
        })
        await store.update(id, {status: 'awaitingUpload'}, ['error', 'leaseUntil'])
        return {outcome: 'done', status: 'awaitingUpload'}
      }

      case 'uploaded': {
        if (!(await claim('processing'))) return {outcome: 'skipped', reason: 'claimed elsewhere'}
        let fileId = asset.shopifyFileId
        if (!fileId) {
          const ticket = await store.getTicket(id)
          if (!ticket) throw new Error('Upload ticket not found. Upload the file again.')
          const video = await getShopify().createVideoFile({
            resourceUrl: ticket.resourceUrl,
            alt: asset.filename || '',
          })
          fileId = video.id
          // Save the file ID right away, so a crash after this point never creates a duplicate.
          await store.update(id, {shopifyFileId: fileId})
          await store.deleteTicket(id).catch(() => undefined)
        }
        return waitForReady(fileId, 0)
      }

      case 'checkRequested': {
        if (!(await claim('processing'))) return {outcome: 'skipped', reason: 'claimed elsewhere'}
        if (!asset.shopifyFileId) throw new Error('Asset has no Shopify file to check')
        return waitForReady(asset.shopifyFileId, asset.attempt || 0)
      }

      case 'syncRequested': {
        if (!(await claim('syncing'))) return {outcome: 'skipped', reason: 'claimed elsewhere'}
        if (!asset.shopifyFileId) throw new Error('Asset has no Shopify file to sync')
        return waitForReady(asset.shopifyFileId, 0)
      }

      default:
        return {outcome: 'skipped', reason: `status "${asset.status}" needs no work`}
    }
  }

  try {
    return await run()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    log(`${id}: failed: ${message}`)
    await store.update(id, {status: 'failed', error: message}, ['leaseUntil'])
    return {outcome: 'failed', error: message}
  }
}
