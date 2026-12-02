import type {VideoAssetDocument, VideoAssetStatus} from '../shared/types'
import {describeFileErrors, normalizeVideo} from './normalize'
import type {MetaobjectDefinitionInfo, ShopifyClient, ShopifyVideoNode} from './shopify'
import type {WorkflowSteps} from './steps'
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
  /** How long to wait for Shopify to finish processing before marking the asset failed. */
  maxProcessingMs: number
  /** Delays between Shopify status checks. The last value repeats. */
  pollDelaysMs: number[]
  /** Delay between checks once a video has been processing for over an hour. */
  slowPollDelayMs: number
}

export const DEFAULT_PROCESS_OPTIONS: ProcessOptions = {
  metaobjectType: 'video',
  videoFieldKey: 'video',
  titleFieldKey: 'title',
  autoCreateDefinition: true,
  maxProcessingMs: 6 * 60 * 60_000,
  pollDelaysMs: [5_000, 10_000, 15_000, 30_000, 60_000, 120_000],
  slowPollDelayMs: 10 * 60_000,
}

/** Fields the function receives for each event (see FUNCTION_PROJECTION). */
export type FunctionAssetEvent = Pick<
  VideoAssetDocument,
  '_id' | '_rev' | 'status' | 'filename' | 'mimeType' | 'fileSize' | 'shopifyFileId'
>

export interface ProcessDeps {
  store: AssetStore
  steps: WorkflowSteps
  /** Created lazily, so configuration errors are reported on the asset instead of only in logs. */
  getShopify: () => ShopifyClient
  options: ProcessOptions
  log?: (message: string) => void
}

export type ProcessResult =
  | {outcome: 'skipped'; reason: string}
  | {outcome: 'done'; status: VideoAssetStatus}
  | {outcome: 'failed'; error: string}

interface WaitState {
  startedAt?: number
  checkedAt?: number
  video?: ShopifyVideoNode
}

// Metaobject definitions rarely change; cache them for the life of a warm container.
const definitionCache = new Map<string, MetaobjectDefinitionInfo>()

export function clearDefinitionCache() {
  definitionCache.clear()
}

/**
 * Durable workflow for one trigger status of a video asset.
 *
 * Every side effect runs inside `steps.run`, so when the durable function resumes and replays
 * this code, completed steps return their recorded result instead of running again. Code outside
 * steps must stay deterministic.
 */
export async function processVideoAsset(
  asset: FunctionAssetEvent,
  deps: ProcessDeps
): Promise<ProcessResult> {
  const {store, steps, options} = deps
  const log = deps.log ?? (() => undefined)
  const id = asset._id

  let shopify: ShopifyClient | undefined
  const getShopify = () => (shopify ??= deps.getShopify())

  /** Atomically takes ownership of the asset, so a duplicate event never runs the same work. */
  function claim(status: VideoAssetStatus): Promise<boolean> {
    return steps.run('claim', () =>
      store.claim(id, asset._rev, {
        status,
        leaseUntil: new Date(Date.now() + options.maxProcessingMs + 10 * 60_000).toISOString(),
      })
    )
  }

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

  /** Polls Shopify until the file is READY or FAILED, suspending between checks. */
  async function waitForShopify(fileId: string): Promise<ShopifyVideoNode> {
    const state = await steps.waitForCondition<WaitState>('wait-for-shopify', {
      initial: {},
      poll: async (previous) => {
        const now = Date.now()
        return {
          startedAt: previous.startedAt ?? now,
          checkedAt: now,
          video: await getShopify().getVideo(fileId),
        }
      },
      next: (current, attempt) => {
        const status = current.video?.fileStatus
        if (status === 'READY' || status === 'FAILED') return null
        const elapsed = (current.checkedAt ?? 0) - (current.startedAt ?? 0)
        if (elapsed >= options.maxProcessingMs) return null
        if (elapsed >= 60 * 60_000) return options.slowPollDelayMs
        const delays = options.pollDelaysMs
        return delays[Math.min(attempt - 1, delays.length - 1)] ?? options.slowPollDelayMs
      },
    })

    const video = state.video
    if (video?.fileStatus === 'READY') return video
    if (video?.fileStatus === 'FAILED') {
      throw new Error(`Shopify could not process the video: ${describeFileErrors(video)}`)
    }
    throw new Error(
      `Shopify was still processing the video after ${Math.round(
        options.maxProcessingMs / 60_000
      )} minutes. Try Resync later.`
    )
  }

  /** Upserts the metaobject and stores the video data. Idempotent, so safe to retry. */
  async function finish(video: ShopifyVideoNode): Promise<ProcessResult> {
    await steps.run('finish', async () => {
      const definition = await ensureDefinition()
      const fields = [{key: options.videoFieldKey, value: video.id}]
      if (definition.fieldKeys.includes(options.titleFieldKey)) {
        fields.push({key: options.titleFieldKey, value: asset.filename || video.filename || id})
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
        },
        ['error', 'leaseUntil']
      )
    })
    return {outcome: 'done', status: 'ready'}
  }

  async function run(): Promise<ProcessResult> {
    switch (asset.status) {
      case 'requested': {
        if (!(await claim('preparing'))) return {outcome: 'skipped', reason: 'claimed elsewhere'}
        await steps.run('prepare-upload', async () => {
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
        })
        return {outcome: 'done', status: 'awaitingUpload'}
      }

      case 'uploaded': {
        if (!(await claim('processing'))) return {outcome: 'skipped', reason: 'claimed elsewhere'}
        let fileId = asset.shopifyFileId
        if (!fileId) {
          const createdId = await steps.run('create-file', async () => {
            const ticket = await store.getTicket(id)
            if (!ticket) throw new Error('Upload ticket not found. Upload the file again.')
            const video = await getShopify().createVideoFile({
              resourceUrl: ticket.resourceUrl,
              alt: asset.filename || '',
            })
            return video.id
          })
          fileId = createdId
          // Recorded separately, so a retry of this step can never create a second Shopify file.
          await steps.run('save-file-id', async () => {
            await store.update(id, {shopifyFileId: createdId})
            await store.deleteTicket(id).catch(() => undefined)
          })
        }
        return finish(await waitForShopify(fileId))
      }

      case 'syncRequested': {
        if (!(await claim('syncing'))) return {outcome: 'skipped', reason: 'claimed elsewhere'}
        if (!asset.shopifyFileId) throw new Error('Asset has no Shopify file to sync')
        return finish(await waitForShopify(asset.shopifyFileId))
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
    await steps.run('mark-failed', () =>
      store.update(id, {status: 'failed', error: message}, ['leaseUntil'])
    )
    return {outcome: 'failed', error: message}
  }
}
