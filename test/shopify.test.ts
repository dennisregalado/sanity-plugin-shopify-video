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
      '_type == "shopify.videoAsset" && status in ["requested", "uploaded", "checkRequested", "syncRequested"]'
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
