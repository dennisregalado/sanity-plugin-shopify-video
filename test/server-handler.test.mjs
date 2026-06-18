import assert from 'node:assert/strict'
import {test} from 'node:test'

import {createShopifyVideoHandler} from '../dist/server/index.mjs'

function createRequest(body) {
  return new Request('https://example.com/api/shopify-video', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  })
}

test('stagedUpload requests a Shopify VIDEO target with file size', async () => {
  let graphqlBody
  const handler = createShopifyVideoHandler({
    shopDomain: 'example.myshopify.com',
    adminAccessToken: 'shpat_test',
    fetch: async (_url, init) => {
      graphqlBody = JSON.parse(init.body)
      return Response.json({
        data: {
          stagedUploadsCreate: {
            stagedTargets: [
              {
                url: 'https://upload.example.com',
                resourceUrl: 'https://cdn.example.com/tmp/video.mp4',
                parameters: [{name: 'key', value: 'tmp/video.mp4'}],
              },
            ],
            userErrors: [],
          },
        },
      })
    },
  })

  const response = await handler(
    createRequest({
      action: 'stagedUpload',
      filename: 'hero.mp4',
      mimeType: 'video/mp4',
      fileSize: 12345,
    })
  )
  const json = await response.json()

  assert.equal(response.status, 200)
  assert.equal(graphqlBody.variables.input[0].resource, 'VIDEO')
  assert.equal(graphqlBody.variables.input[0].fileSize, '12345')
  assert.equal(json.target.resourceUrl, 'https://cdn.example.com/tmp/video.mp4')
})

test('completeUpload returns Shopify userErrors as a failed response', async () => {
  const handler = createShopifyVideoHandler({
    shopDomain: 'example.myshopify.com',
    adminAccessToken: 'shpat_test',
    fetch: async () =>
      Response.json({
        data: {
          fileCreate: {
            files: [],
            userErrors: [{message: 'Invalid original source', field: ['files']}],
          },
        },
      }),
  })

  const response = await handler(
    createRequest({
      action: 'completeUpload',
      resourceUrl: 'https://cdn.example.com/tmp/video.mp4',
      filename: 'hero.mp4',
    })
  )
  const json = await response.json()

  assert.equal(response.status, 502)
  assert.match(json.error, /Invalid original source/)
})

test('completeUpload normalizes ready video data and uses configured metaobject type', async () => {
  const seenBodies = []
  const handler = createShopifyVideoHandler({
    shopDomain: 'example.myshopify.com',
    adminAccessToken: 'shpat_test',
    metaobjectType: 'video',
    fetch: async (_url, init) => {
      const body = JSON.parse(init.body)
      seenBodies.push(body)

      if (body.query.includes('fileCreate')) {
        return Response.json({
          data: {
            fileCreate: {
              files: [videoNode()],
              userErrors: [],
            },
          },
        })
      }

      return Response.json({
        data: {
          metaobjectUpsert: {
            metaobject: {
              id: 'gid://shopify/Metaobject/1',
              handle: 'hero',
              type: 'video',
            },
            userErrors: [],
          },
        },
      })
    },
  })

  const response = await handler(
    createRequest({
      action: 'completeUpload',
      resourceUrl: 'https://cdn.example.com/tmp/video.mp4',
      filename: 'hero.mp4',
    })
  )
  const json = await response.json()
  const metaobjectBody = seenBodies.find((body) => body.query.includes('metaobjectUpsert'))

  assert.equal(response.status, 200)
  assert.equal(metaobjectBody.variables.handle.type, 'video')
  assert.equal(metaobjectBody.variables.metaobject.fields[0].key, 'reference')
  assert.equal(json.asset.shopifyFileId, 'gid://shopify/Video/1')
  assert.equal(json.asset.sources[0].url, 'https://cdn.example.com/video.mp4')
  assert.equal(json.asset.previewImage.url, 'https://cdn.example.com/preview.jpg')
})

test('client credentials are exchanged for a cached Admin API token', async () => {
  const calls = []
  const handler = createShopifyVideoHandler({
    shopDomain: 'example.myshopify.com',
    clientId: 'client_id',
    clientSecret: 'client_secret',
    fetch: async (url, init) => {
      calls.push({url: String(url), init})

      if (String(url).includes('/admin/oauth/access_token')) {
        const body = String(init.body)
        assert.match(body, /grant_type=client_credentials/)
        assert.match(body, /client_id=client_id/)
        assert.match(body, /client_secret=client_secret/)
        return Response.json({
          access_token: 'fetched_token',
          scope: 'read_files,write_files',
          expires_in: 86399,
        })
      }

      assert.equal(init.headers['X-Shopify-Access-Token'], 'fetched_token')
      return Response.json({
        data: {
          stagedUploadsCreate: {
            stagedTargets: [
              {
                url: 'https://upload.example.com',
                resourceUrl: 'https://cdn.example.com/tmp/video.mp4',
                parameters: [],
              },
            ],
            userErrors: [],
          },
        },
      })
    },
  })

  await handler(
    createRequest({
      action: 'stagedUpload',
      filename: 'hero.mp4',
      mimeType: 'video/mp4',
      fileSize: 12345,
    })
  )
  await handler(
    createRequest({
      action: 'stagedUpload',
      filename: 'hero-2.mp4',
      mimeType: 'video/mp4',
      fileSize: 12345,
    })
  )

  const tokenCalls = calls.filter((call) => call.url.includes('/admin/oauth/access_token'))
  const graphqlCalls = calls.filter((call) => call.url.includes('/graphql.json'))
  assert.equal(tokenCalls.length, 1)
  assert.equal(graphqlCalls.length, 2)
})

test('metaobject field-key errors explain metaobjectVideoFieldKey', async () => {
  const handler = createShopifyVideoHandler({
    shopDomain: 'example.myshopify.com',
    adminAccessToken: 'shpat_test',
    fetch: async (_url, init) => {
      const body = JSON.parse(init.body)

      if (body.query.includes('fileCreate')) {
        return Response.json({
          data: {
            fileCreate: {
              files: [videoNode()],
              userErrors: [],
            },
          },
        })
      }

      return Response.json({
        data: {
          metaobjectUpsert: {
            metaobject: null,
            userErrors: [{message: 'Field definition "reference" does not exist'}],
          },
        },
      })
    },
  })

  const response = await handler(
    createRequest({
      action: 'completeUpload',
      resourceUrl: 'https://cdn.example.com/tmp/video.mp4',
      filename: 'hero.mp4',
    })
  )
  const json = await response.json()

  assert.equal(response.status, 502)
  assert.match(json.error, /Field definition "reference" does not exist/)
  assert.match(json.error, /metaobjectVideoFieldKey/)
})

function videoNode() {
  return {
    id: 'gid://shopify/Video/1',
    alt: 'Hero',
    createdAt: '2026-06-18T00:00:00Z',
    duration: 120000,
    filename: 'hero.mp4',
    fileErrors: [],
    fileStatus: 'READY',
    mediaContentType: 'VIDEO',
    mediaErrors: [],
    originalSource: {
      format: 'mp4',
      height: 1080,
      mimeType: 'video/mp4',
      url: 'https://cdn.example.com/original.mp4',
      width: 1920,
    },
    preview: {
      image: {
        url: 'https://cdn.example.com/preview.jpg',
        width: 1200,
        height: 675,
        altText: 'Hero',
      },
      status: 'READY',
    },
    sources: [
      {
        format: 'mp4',
        height: 1080,
        mimeType: 'video/mp4',
        url: 'https://cdn.example.com/video.mp4',
        width: 1920,
      },
    ],
    status: 'READY',
    updatedAt: '2026-06-18T00:00:01Z',
  }
}
