import {beforeEach, describe, expect, it} from 'vitest'

import {clearShopifyTokenCache, createShopifyClient} from '../src/function/shopify'
import {FUNCTION_FILTER} from '../src/shared/constants'
import {pickVideoSource} from '../src/shared/sources'
import {getFileMimeType, isAcceptedMimeType} from '../src/util/mimeTypes'

function recordingFetch(responses: ((url: string, body: unknown) => Response)[]) {
  const calls: {url: string; body: unknown; headers: Record<string, string>}[] = []
  const fetcher = (async (url: string, init?: RequestInit) => {
    const body =
      init?.body instanceof URLSearchParams
        ? Object.fromEntries(init.body)
        : JSON.parse(String(init?.body))
    calls.push({url, body, headers: init?.headers as Record<string, string>})
    const respond = responses[Math.min(calls.length - 1, responses.length - 1)]
    return respond(url, body)
  }) as typeof fetch
  return {fetcher, calls}
}

describe('createShopifyClient', () => {
  beforeEach(() => clearShopifyTokenCache())

  it('exchanges client credentials for a token once and reuses it', async () => {
    const {fetcher, calls} = recordingFetch([
      () => Response.json({access_token: 'tok', expires_in: 86399}),
      () => Response.json({data: {node: {id: 'gid://shopify/Video/1', fileStatus: 'READY'}}}),
    ])
    const client = createShopifyClient({
      shopDomain: 'https://example.myshopify.com/',
      clientId: 'id',
      clientSecret: 'secret',
      fetch: fetcher,
    })

    await client.getVideo('gid://shopify/Video/1')
    await client.getVideo('gid://shopify/Video/1')

    expect(calls.map((call) => call.url)).toEqual([
      'https://example.myshopify.com/admin/oauth/access_token',
      'https://example.myshopify.com/admin/api/2026-10/graphql.json',
      'https://example.myshopify.com/admin/api/2026-10/graphql.json',
    ])
    expect(calls[0].body).toMatchObject({grant_type: 'client_credentials', client_id: 'id'})
    expect(calls[1].headers['X-Shopify-Access-Token']).toBe('tok')
  })

  it('requests a VIDEO staged upload with the file size as a string', async () => {
    const {fetcher, calls} = recordingFetch([
      () =>
        Response.json({
          data: {
            stagedUploadsCreate: {
              stagedTargets: [{url: 'https://up', resourceUrl: 'https://res', parameters: []}],
              userErrors: [],
            },
          },
        }),
    ])
    const client = createShopifyClient({
      shopDomain: 'example.myshopify.com',
      adminAccessToken: 'shpat',
      fetch: fetcher,
    })

    const target = await client.createStagedUpload({
      filename: 'hero.mp4',
      mimeType: 'video/mp4',
      fileSize: 12345,
    })

    const input = (calls[0].body as {variables: {input: Record<string, string>[]}}).variables
      .input[0]
    expect(input).toMatchObject({resource: 'VIDEO', fileSize: '12345', httpMethod: 'POST'})
    expect(target.resourceUrl).toBe('https://res')
  })

  it('turns userErrors into a readable error', async () => {
    const {fetcher} = recordingFetch([
      () =>
        Response.json({
          data: {metaobjectUpsert: {metaobject: null, userErrors: [{message: 'Field is invalid'}]}},
        }),
    ])
    const client = createShopifyClient({
      shopDomain: 'example.myshopify.com',
      adminAccessToken: 'shpat',
      fetch: fetcher,
    })

    await expect(client.upsertMetaobject({type: 'video', handle: 'h', fields: []})).rejects.toThrow(
      'metaobjectUpsert: Field is invalid'
    )
  })

  it('retries throttled requests', async () => {
    const {fetcher, calls} = recordingFetch([
      () => new Response('slow down', {status: 429}),
      () => Response.json({data: {node: {id: 'gid://shopify/Video/1'}}}),
    ])
    const client = createShopifyClient({
      shopDomain: 'example.myshopify.com',
      adminAccessToken: 'shpat',
      fetch: fetcher,
    })

    await expect(client.getVideo('gid://shopify/Video/1')).resolves.toMatchObject({
      id: 'gid://shopify/Video/1',
    })
    expect(calls).toHaveLength(2)
  })

  it('refuses to start without credentials', () => {
    expect(() => createShopifyClient({shopDomain: 'example.myshopify.com'})).toThrow(
      /credentials are not configured/
    )
  })
})

describe('shared helpers', () => {
  it('only wakes the function for trigger statuses', () => {
    expect(FUNCTION_FILTER).toBe(
      '_type == "shopify.videoAsset" && status in ["requested", "uploaded", "syncRequested"]'
    )
  })

  it('prefers the largest MP4 source', () => {
    expect(
      pickVideoSource([
        {_key: 'a', url: 'hls', format: 'm3u8'},
        {_key: 'b', url: '480', mimeType: 'video/mp4', height: 480},
        {_key: 'c', url: '1080', mimeType: 'video/mp4', height: 1080},
      ])?.url
    ).toBe('1080')
  })

  it('matches accept patterns and infers types from extensions', () => {
    expect(isAcceptedMimeType('video/quicktime', ['video/*'])).toBe(true)
    expect(isAcceptedMimeType('image/png', ['video/*'])).toBe(false)
    expect(isAcceptedMimeType('video/mp4', ['video/mp4'])).toBe(true)
    expect(getFileMimeType({name: 'clip.MOV', type: ''})).toBe('video/quicktime')
  })
})

describe('getVideoAspectRatio', () => {
  it('uses the largest rendition, falls back to the poster, and clamps extremes', async () => {
    const {getVideoAspectRatio} = await import('../src/shared/sources')
    expect(
      getVideoAspectRatio({
        sources: [
          {_key: 'a', url: 'a', width: 640, height: 360},
          {_key: 'b', url: 'b', width: 1080, height: 1920},
        ],
      })
    ).toBeCloseTo(1080 / 1920)
    expect(getVideoAspectRatio({sources: [], previewImage: {width: 1000, height: 800}})).toBe(1.25)
    expect(
      getVideoAspectRatio({sources: [{_key: 'c', url: 'c', width: 100, height: 1000}]})
    ).toBeCloseTo(9 / 21)
    expect(getVideoAspectRatio({sources: []})).toBeUndefined()
  })
})

describe('getNativeVideoSources', () => {
  it('puts HLS first, then the smallest or largest MP4', async () => {
    const {getNativeVideoSources} = await import('../src/shared/sources')
    const sources = [
      {_key: 'a', url: 'mp4-1080', mimeType: 'video/mp4', format: 'mp4', height: 1080},
      {_key: 'b', url: 'hls', mimeType: 'application/x-mpegURL', format: 'm3u8', height: 1080},
      {_key: 'c', url: 'mp4-480', mimeType: 'video/mp4', format: 'mp4', height: 480},
    ]
    expect(getNativeVideoSources(sources, {mp4: 'smallest'})).toEqual([
      {src: 'hls', type: 'application/vnd.apple.mpegurl'},
      {src: 'mp4-480', type: 'video/mp4'},
    ])
    expect(getNativeVideoSources(sources).map((s) => s.src)).toEqual(['hls', 'mp4-1080'])
    expect(getNativeVideoSources(null)).toEqual([])
  })
})

describe('preview quality', () => {
  it('skips HLS when asked and resizes Shopify posters only', async () => {
    const {getNativeVideoSources, resizeShopifyImage} = await import('../src/shared/sources')
    const sources = [
      {_key: 'a', url: 'mp4-1080', mimeType: 'video/mp4', format: 'mp4', height: 1080},
      {_key: 'b', url: 'hls', mimeType: 'application/x-mpegURL', format: 'm3u8', height: 1080},
      {_key: 'c', url: 'mp4-480', mimeType: 'video/mp4', format: 'mp4', height: 480},
    ]
    expect(getNativeVideoSources(sources, {mp4: 'smallest', hls: false})).toEqual([
      {src: 'mp4-480', type: 'video/mp4'},
    ])
    expect(resizeShopifyImage('https://cdn.shopify.com/p.jpg?v=1', 640)).toBe(
      'https://cdn.shopify.com/p.jpg?v=1&width=640'
    )
    expect(resizeShopifyImage('https://example.com/p.jpg', 640)).toBe('https://example.com/p.jpg')
  })
})

describe('pickPlaying', () => {
  it('keeps the closest previews to the middle, up to the cap', async () => {
    const {pickPlaying} = await import('../src/studio/inView')
    const items = [50, 400, 10, 300, 20, 900, 5, 60].map((distance, item) => ({item, distance}))
    expect([...pickPlaying(items, 6)].sort()).toEqual([0, 2, 3, 4, 6, 7])
    expect(pickPlaying(items, 6).size).toBe(6)
  })
})

describe('withShopifyVideoLocations', () => {
  const resolvers = {
    project: {
      select: {title: 'main.title', slug: 'slug.current'},
      resolve: (doc: {title?: string; slug?: string} | null) => ({
        message: 'Preview this project',
        locations: doc?.slug
          ? [{title: doc.title ?? 'Untitled', href: `/projects/${doc.slug}`}]
          : [],
      }),
    },
    post: {
      select: {title: 'title', slug: 'slug.current'},
      resolve: (doc: {title?: string; slug?: string} | null) => ({
        locations: doc?.slug ? [{title: doc.title ?? 'Untitled', href: `/blog/${doc.slug}`}] : [],
      }),
    },
  }

  it('queries the documents referencing the video with each type`s selected fields', async () => {
    const {buildReferencingQuery} = await import('../src/studio/locations')
    const {query, types} = buildReferencingQuery(resolvers)
    expect(types).toEqual(['project', 'post'])
    expect(query).toContain('references($id) && _type in $types')
    expect(query).toContain('_type == "project" => {"title": main.title, "slug": slug.current}')
  })

  it('merges the referencing documents` own locations, once per href', async () => {
    const {mergeLocations} = await import('../src/studio/locations')
    expect(
      mergeLocations(resolvers, [
        {_type: 'project', title: 'Baggu', slug: 'baggu'},
        {_type: 'post', title: 'Hello', slug: 'hello'},
        {_type: 'project', title: 'Baggu again', slug: 'baggu'},
        {_type: 'header'},
      ])
    ).toEqual([
      {title: 'Baggu', href: '/projects/baggu'},
      {title: 'Hello', href: '/blog/hello'},
    ])
  })

  it('adds a resolver for Shopify video documents and keeps the others', async () => {
    const {withShopifyVideoLocations} = await import('../src/studio/locations')
    const wrapped = withShopifyVideoLocations(resolvers)
    expect(wrapped.project).toBe(resolvers.project)
    expect(typeof (wrapped as Record<string, unknown>)['shopify.videoAsset']).toBe('function')
  })
})

describe('playback pools', () => {
  it('caps each pool on its own', async () => {
    const {pickPlaying} = await import('../src/studio/inView')
    const grid = [1, 2, 3, 4, 5, 6, 7].map((distance) => ({item: `g${distance}`, distance}))
    const media = [1, 2, 3].map((distance) => ({item: `m${distance}`, distance}))
    expect(pickPlaying(grid).size + pickPlaying(media).size).toBe(9)
  })
})

describe('asset status', () => {
  it('describes failures, stalls, interruptions and work', async () => {
    const {describeAssetStatus} = await import('../src/shared/status')
    const now = Date.parse('2026-12-02T12:00:00Z')
    expect(describeAssetStatus({status: 'ready'})).toBeNull()
    expect(describeAssetStatus({status: 'failed', error: 'Bad file'})).toMatchObject({
      tone: 'critical',
      message: 'Bad file',
    })
    expect(
      describeAssetStatus({status: 'processing', leaseUntil: '2026-12-02T11:59:00Z'}, {now})
    ).toMatchObject({tone: 'critical'})
    expect(
      describeAssetStatus({status: 'processing', leaseUntil: '2026-12-02T12:05:00Z'}, {now})
    ).toMatchObject({tone: 'default', busy: true})
    expect(describeAssetStatus({status: 'awaitingUpload'})).toMatchObject({tone: 'caution'})
    expect(describeAssetStatus({status: 'awaitingUpload'}, {uploadingHere: true})).toMatchObject({
      busy: true,
    })
  })

  it('puts a failure in the locations banner, red, and keeps the pages', async () => {
    const {videoLocationsState} = await import('../src/studio/locations')
    const resolvers = {
      post: {
        select: {slug: 'slug.current'},
        resolve: (doc: {slug?: string} | null) => ({
          locations: [{title: 'Post', href: `/blog/${doc?.slug}`}],
        }),
      },
    }
    const documents = [{_type: 'post', slug: 'a'}]
    expect(videoLocationsState(resolvers, {asset: {status: 'ready'}, documents})).toEqual({
      locations: [{title: 'Post', href: '/blog/a'}],
    })
    expect(
      videoLocationsState(resolvers, {asset: {status: 'failed', error: 'Bad file'}, documents})
    ).toEqual({
      locations: [{title: 'Post', href: '/blog/a'}],
      message: 'Bad file',
      tone: 'critical',
    })
  })
})

describe('card text', () => {
  it('formats durations and keeps the extension apart for truncation', async () => {
    const {formatDuration, splitFilename} = await import('../src/shared/sources')
    expect(formatDuration(5_400)).toBe('0:05')
    expect(formatDuration(83_000)).toBe('1:23')
    expect(formatDuration(3_723_000)).toBe('1:02:03')
    expect(formatDuration(null)).toBeUndefined()
    expect(splitFilename('baggu-2e228ba5.mp4')).toEqual({base: 'baggu-2e228ba5', extension: '.mp4'})
    expect(splitFilename('Shopify video')).toEqual({base: 'Shopify video', extension: ''})
    expect(splitFilename('.hidden')).toEqual({base: '.hidden', extension: ''})
  })
})

describe('truncateToFit', () => {
  it('cuts the name tight against the extension', async () => {
    const {truncateToFit} = await import('../src/components/FileTitle')
    const measure = (text: string) => text.length // 1 unit per character
    expect(truncateToFit('short', '.mp4', 20, measure)).toBe('short')
    expect(truncateToFit('baggu-2e228ba5', '.mp4', 12, measure)).toBe('baggu-2…')
    expect(truncateToFit('baggu-2e228ba5', '.mp4', 3, measure)).toBe('…')
  })
})
