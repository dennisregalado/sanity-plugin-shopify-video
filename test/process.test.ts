import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

import {
  clearDefinitionCache,
  DEFAULT_PROCESS_OPTIONS,
  type FunctionAssetEvent,
  type ProcessOptions,
  processVideoAsset,
} from '../src/function/process'
import type {ShopifyClient, ShopifyVideoNode} from '../src/function/shopify'
import {createInlineSteps, type WorkflowSteps} from '../src/function/steps'
import type {AssetStore} from '../src/function/store'
import type {UploadTicketDocument, VideoAssetDocument} from '../src/shared/types'

const ASSET_ID = 'shopify-video-1234'
const FILE_ID = 'gid://shopify/Video/1'

function createStore(initial: Partial<VideoAssetDocument>) {
  const asset: VideoAssetDocument = {
    _id: ASSET_ID,
    _type: 'shopify.videoAsset',
    _rev: 'r1',
    ...initial,
  }
  let ticket: UploadTicketDocument | null = null
  let revision = 1
  const store: AssetStore = {
    async claim(_id, rev, set) {
      if (rev && rev !== asset._rev) return false
      Object.assign(asset, set, {_rev: `r${++revision}`})
      return true
    },
    async update(_id, set, unset = []) {
      Object.assign(asset, set, {_rev: `r${++revision}`})
      for (const key of unset) delete asset[key]
    },
    async getTicket() {
      return ticket
    },
    async putTicket(value) {
      ticket = {
        ...value,
        _id: `shopify-video-upload.${value.assetId}`,
        _type: 'shopify.videoUploadTicket',
      }
    },
    async deleteTicket() {
      ticket = null
    },
  }
  return {
    store,
    asset,
    getTicket: () => ticket,
    setTicket: (value: UploadTicketDocument | null) => {
      ticket = value
    },
  }
}

function readyVideo(overrides: Partial<ShopifyVideoNode> = {}): ShopifyVideoNode {
  return {
    id: FILE_ID,
    filename: 'hero.mp4',
    fileStatus: 'READY',
    duration: 12_000,
    preview: {image: {url: 'https://cdn.shopify.com/preview.jpg', width: 1920, height: 1080}},
    sources: [
      {url: 'https://cdn.shopify.com/hero.m3u8', mimeType: 'application/x-mpegURL', format: 'm3u8'},
      {
        url: 'https://cdn.shopify.com/hero-720.mp4',
        mimeType: 'video/mp4',
        format: 'mp4',
        height: 720,
      },
    ],
    ...overrides,
  }
}

function createShopify(statuses: ShopifyVideoNode['fileStatus'][] = ['READY']) {
  const calls: string[] = []
  let definitionExists = true
  const upserts: {handle: string; fields: {key: string; value: string}[]}[] = []
  let check = 0
  const client = {
    async createStagedUpload() {
      calls.push('createStagedUpload')
      return {
        url: 'https://upload.example.com',
        resourceUrl: 'https://upload.example.com/tmp/hero.mp4',
        parameters: [{name: 'key', value: 'tmp/hero.mp4'}],
      }
    },
    async createVideoFile() {
      calls.push('createVideoFile')
      return readyVideo({fileStatus: 'UPLOADED', sources: []})
    },
    async getVideo() {
      calls.push('getVideo')
      const status = statuses[Math.min(check++, statuses.length - 1)]
      return status === 'READY' ? readyVideo() : readyVideo({fileStatus: status, sources: []})
    },
    async getMetaobjectDefinition() {
      calls.push('getMetaobjectDefinition')
      return definitionExists ? {id: 'def', type: 'video', fieldKeys: ['title', 'video']} : null
    },
    async createMetaobjectDefinition() {
      calls.push('createMetaobjectDefinition')
      definitionExists = true
      return {id: 'def', type: 'video', fieldKeys: ['title', 'video']}
    },
    async upsertMetaobject(input: {handle: string; fields: {key: string; value: string}[]}) {
      calls.push('upsertMetaobject')
      upserts.push(input)
      return {id: 'gid://shopify/Metaobject/9', handle: input.handle}
    },
  }
  return {
    client: client as unknown as ShopifyClient,
    calls,
    upserts,
    removeDefinition: () => {
      definitionExists = false
    },
  }
}

/** Inline steps whose sleeps advance the mocked clock instead of waiting. */
const fastSteps = () =>
  createInlineSteps(async (ms) => {
    vi.setSystemTime(Date.now() + ms)
  })

function deps(
  store: AssetStore,
  shopify: ShopifyClient,
  options: Partial<ProcessOptions> = {},
  steps: WorkflowSteps = fastSteps()
) {
  return {
    store,
    steps,
    getShopify: () => shopify,
    options: {...DEFAULT_PROCESS_OPTIONS, ...options},
  }
}

/**
 * Mimics durable replay: step results are recorded by name, and a replay returns the recorded
 * result instead of running the step again.
 */
function createRecordingSteps() {
  const recorded = new Map<string, unknown>()
  const executed: string[] = []
  const inline = fastSteps()
  const steps: WorkflowSteps = {
    async run(name, handler) {
      if (recorded.has(name)) return recorded.get(name) as never
      executed.push(name)
      const result = await handler()
      recorded.set(name, result)
      return result
    },
    async waitForCondition(name, options) {
      if (recorded.has(name)) return recorded.get(name) as never
      executed.push(name)
      const result = await inline.waitForCondition(name, options)
      recorded.set(name, result)
      return result
    },
  }
  return {steps, executed}
}

function eventFrom(asset: VideoAssetDocument): FunctionAssetEvent {
  const {_id, _rev, status, filename, mimeType, fileSize, shopifyFileId} = asset
  return {_id, _rev, status, filename, mimeType, fileSize, shopifyFileId}
}

function uploadTicket(): UploadTicketDocument {
  return {
    _id: `shopify-video-upload.${ASSET_ID}`,
    _type: 'shopify.videoUploadTicket',
    assetId: ASSET_ID,
    url: 'https://upload.example.com',
    resourceUrl: 'https://upload.example.com/tmp/hero.mp4',
    parameters: [],
  }
}

describe('processVideoAsset', () => {
  beforeEach(() => {
    clearDefinitionCache()
    vi.useFakeTimers({toFake: ['Date']})
    vi.setSystemTime(0)
  })
  afterEach(() => vi.useRealTimers())

  it('requested: writes a private upload ticket and waits for the upload', async () => {
    const {store, asset, getTicket} = createStore({
      status: 'requested',
      filename: 'hero.mp4',
      mimeType: 'video/mp4',
      fileSize: 1000,
    })
    const shopify = createShopify()

    const result = await processVideoAsset(eventFrom(asset), deps(store, shopify.client))

    expect(result).toEqual({outcome: 'done', status: 'awaitingUpload'})
    expect(asset.status).toBe('awaitingUpload')
    expect(asset.leaseUntil).toBeUndefined()
    expect(getTicket()?.resourceUrl).toBe('https://upload.example.com/tmp/hero.mp4')
    expect(getTicket()?.parameters).toEqual([{_key: 'p0', name: 'key', value: 'tmp/hero.mp4'}])
  })

  it('requested: rejects non-video files without calling Shopify', async () => {
    const {store, asset} = createStore({
      status: 'requested',
      filename: 'notes.pdf',
      mimeType: 'application/pdf',
      fileSize: 10,
    })
    const shopify = createShopify()

    const result = await processVideoAsset(eventFrom(asset), deps(store, shopify.client))

    expect(result.outcome).toBe('failed')
    expect(asset.status).toBe('failed')
    expect(asset.error).toMatch(/Only video files/)
    expect(shopify.calls).toEqual([])
  })

  it('uploaded: creates the file, waits for READY, and upserts the metaobject by asset ID', async () => {
    const {store, asset, setTicket, getTicket} = createStore({
      status: 'uploaded',
      filename: 'hero.mp4',
    })
    setTicket(uploadTicket())
    const shopify = createShopify(['PROCESSING', 'PROCESSING', 'READY'])

    const result = await processVideoAsset(eventFrom(asset), deps(store, shopify.client))

    expect(result).toEqual({outcome: 'done', status: 'ready'})
    expect(asset.status).toBe('ready')
    expect(asset.shopifyFileId).toBe(FILE_ID)
    expect(asset.handle).toBe(ASSET_ID)
    expect(asset.leaseUntil).toBeUndefined()
    expect(asset.video?.sources.map((source) => source._key)).toEqual(['m3u8-0-0', 'mp4-720-1'])
    expect(getTicket()).toBeNull()
    expect(shopify.calls.filter((call) => call === 'getVideo')).toHaveLength(3)
    expect(shopify.upserts).toEqual([
      {
        type: 'video',
        handle: ASSET_ID,
        fields: [
          {key: 'video', value: FILE_ID},
          {key: 'title', value: 'hero.mp4'},
        ],
      },
    ])
  })

  it('uploaded: does not create a second Shopify file when the asset already has one', async () => {
    const {store, asset} = createStore({status: 'uploaded', shopifyFileId: FILE_ID})
    const shopify = createShopify()

    await processVideoAsset(eventFrom(asset), deps(store, shopify.client))

    expect(shopify.calls).not.toContain('createVideoFile')
    expect(asset.status).toBe('ready')
  })

  it('replaying a resumed run repeats no side effects', async () => {
    const {store, asset, setTicket} = createStore({status: 'uploaded', filename: 'hero.mp4'})
    setTicket(uploadTicket())
    const shopify = createShopify(['PROCESSING', 'READY'])
    const {steps, executed} = createRecordingSteps()
    const event = eventFrom(asset)

    const first = await processVideoAsset(event, deps(store, shopify.client, {}, steps))
    const callsAfterFirstRun = [...shopify.calls]
    // A durable function re-runs the handler from the top with the same event when it resumes.
    const replay = await processVideoAsset(event, deps(store, shopify.client, {}, steps))

    expect(first).toEqual({outcome: 'done', status: 'ready'})
    expect(replay).toEqual(first)
    expect(executed).toEqual(['claim', 'create-file', 'save-file-id', 'wait-for-shopify', 'finish'])
    expect(shopify.calls).toEqual(callsAfterFirstRun)
    expect(shopify.calls.filter((call) => call === 'createVideoFile')).toHaveLength(1)
  })

  it('backs off between checks and slows down after an hour', async () => {
    const {store, asset} = createStore({status: 'syncRequested', shopifyFileId: FILE_ID})
    // READY on the 9th check.
    const shopify = createShopify([...Array(8).fill('PROCESSING'), 'READY'])
    const delays: number[] = []
    const steps = createInlineSteps(async (ms) => {
      delays.push(ms)
      vi.setSystemTime(Date.now() + ms)
    })

    await processVideoAsset(
      eventFrom(asset),
      deps(store, shopify.client, {pollDelaysMs: [1_000, 30 * 60_000]}, steps)
    )

    expect(delays).toEqual([
      1_000,
      30 * 60_000,
      30 * 60_000,
      // Past one hour of processing: the slow interval.
      ...Array(5).fill(DEFAULT_PROCESS_OPTIONS.slowPollDelayMs),
    ])
    expect(asset.status).toBe('ready')
  })

  it('fails when Shopify is still processing after maxProcessingMs', async () => {
    const {store, asset} = createStore({status: 'syncRequested', shopifyFileId: FILE_ID})
    const shopify = createShopify(['PROCESSING'])

    const result = await processVideoAsset(
      eventFrom(asset),
      deps(store, shopify.client, {maxProcessingMs: 2 * 60_000})
    )

    expect(result.outcome).toBe('failed')
    expect(asset.status).toBe('failed')
    expect(asset.error).toMatch(/still processing the video after 2 minutes/)
  })

  it('marks the asset failed when Shopify fails to process the video', async () => {
    const {store, asset} = createStore({status: 'syncRequested', shopifyFileId: FILE_ID})
    const shopify = createShopify(['FAILED'])

    await processVideoAsset(eventFrom(asset), deps(store, shopify.client))

    expect(asset.status).toBe('failed')
    expect(asset.error).toMatch(/could not process/)
  })

  it('skips when another invocation already claimed the asset', async () => {
    const {store, asset} = createStore({status: 'uploaded'})
    const shopify = createShopify()

    const result = await processVideoAsset(
      {...eventFrom(asset), _rev: 'stale'},
      deps(store, shopify.client)
    )

    expect(result.outcome).toBe('skipped')
    expect(asset.status).toBe('uploaded')
    expect(shopify.calls).toEqual([])
  })

  it('creates the metaobject definition when it is missing', async () => {
    const {store, asset} = createStore({status: 'syncRequested', shopifyFileId: FILE_ID})
    const shopify = createShopify()
    shopify.removeDefinition()

    await processVideoAsset(eventFrom(asset), deps(store, shopify.client))

    expect(shopify.calls).toContain('createMetaobjectDefinition')
    expect(asset.status).toBe('ready')
  })

  it('reports configuration errors on the asset', async () => {
    const {store, asset} = createStore({
      status: 'requested',
      filename: 'hero.mp4',
      mimeType: 'video/mp4',
      fileSize: 1,
    })

    await processVideoAsset(eventFrom(asset), {
      ...deps(store, createShopify().client),
      getShopify: () => {
        throw new Error('Shopify shop domain is not configured')
      },
    })

    expect(asset.status).toBe('failed')
    expect(asset.error).toBe('Shopify shop domain is not configured')
  })

  it('ignores statuses that need no work', async () => {
    const {store, asset} = createStore({status: 'ready'})
    const shopify = createShopify()

    const result = await processVideoAsset(eventFrom(asset), deps(store, shopify.client))

    expect(result.outcome).toBe('skipped')
    expect(shopify.calls).toEqual([])
  })
})
