import {createAccessTokenResolver, normalizeShopDomain} from './auth'
import type {
  ShopifyGraphqlUserError,
  ShopifyMetaobjectNode,
  ShopifyVideoHandlerConfig,
  ShopifyVideoNode,
  StagedUploadTarget,
} from './types'

const VIDEO_FIELDS = /* GraphQL */ `
  id
  alt
  createdAt
  duration
  filename
  fileStatus
  mediaContentType
  originalSource {
    format
    height
    mimeType
    url
    width
  }
  preview {
    image {
      url
      width
      height
      altText
    }
    status
  }
  sources {
    format
    height
    mimeType
    url
    width
  }
  status
  updatedAt
  fileErrors {
    code
    message
  }
  mediaErrors {
    code
    message
  }
`

export class ShopifyAdminError extends Error {
  constructor(
    message: string,
    readonly errors?: ShopifyGraphqlUserError[]
  ) {
    super(message)
    this.name = 'ShopifyAdminError'
  }
}

export function createShopifyAdminClient(config: ShopifyVideoHandlerConfig) {
  const apiVersion = config.apiVersion || '2026-04'
  const fetcher = config.fetch || fetch
  const getAccessToken = createAccessTokenResolver(config)
  const shopDomain = normalizeShopDomain(config.shopDomain)
  const endpoint = `https://${shopDomain}/admin/api/${apiVersion}/graphql.json`

  async function graphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const response = await fetcher(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': await getAccessToken(),
      },
      body: JSON.stringify({query, variables}),
    })

    const json = await response.json().catch(() => null)
    if (!response.ok) {
      throw new ShopifyAdminError(`Shopify Admin request failed with ${response.status}`)
    }
    if (json?.errors?.length) {
      throw new ShopifyAdminError(
        json.errors[0]?.message || 'Shopify Admin GraphQL error',
        json.errors
      )
    }
    return json.data as T
  }

  return {
    async stagedUpload(input: {
      filename: string
      mimeType: string
      fileSize: number
    }): Promise<StagedUploadTarget> {
      const data = await graphql<{
        stagedUploadsCreate: {
          stagedTargets: StagedUploadTarget[]
          userErrors: ShopifyGraphqlUserError[]
        }
      }>(
        /* GraphQL */ `
          mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
            stagedUploadsCreate(input: $input) {
              stagedTargets {
                url
                resourceUrl
                parameters {
                  name
                  value
                }
              }
              userErrors {
                field
                message
              }
            }
          }
        `,
        {
          input: [
            {
              filename: input.filename,
              mimeType: input.mimeType,
              fileSize: String(input.fileSize),
              httpMethod: 'POST',
              resource: 'VIDEO',
            },
          ],
        }
      )

      assertNoUserErrors(data.stagedUploadsCreate.userErrors)
      const target = data.stagedUploadsCreate.stagedTargets[0]
      if (!target) throw new ShopifyAdminError('Shopify did not return a staged upload target')
      return {...target, httpMethod: 'POST'}
    },

    async fileCreate(input: {
      resourceUrl: string
      filename: string
      alt?: string
    }): Promise<ShopifyVideoNode> {
      const data = await graphql<{
        fileCreate: {
          files: ShopifyVideoNode[]
          userErrors: ShopifyGraphqlUserError[]
        }
      }>(
        /* GraphQL */ `
          mutation fileCreate($files: [FileCreateInput!]!) {
            fileCreate(files: $files) {
              files {
                ... on Video {
                  ${VIDEO_FIELDS}
                }
              }
              userErrors {
                field
                message
                code
              }
            }
          }
        `,
        {
          files: [
            {
              alt: input.alt || input.filename,
              contentType: 'VIDEO',
              originalSource: input.resourceUrl,
            },
          ],
        }
      )

      assertNoUserErrors(data.fileCreate.userErrors)
      const video = data.fileCreate.files[0]
      if (!video?.id) throw new ShopifyAdminError('Shopify did not return a video file')
      return video
    },

    async videoById(id: string): Promise<ShopifyVideoNode> {
      const data = await graphql<{node: ShopifyVideoNode | null}>(
        /* GraphQL */ `
          query videoById($id: ID!) {
            node(id: $id) {
              ... on Video {
                ${VIDEO_FIELDS}
              }
            }
          }
        `,
        {id}
      )

      if (!data.node?.id) throw new ShopifyAdminError('Shopify video was not found')
      return data.node
    },

    async metaobjectUpsert(input: {
      type: string
      handle: string
      videoFieldKey: string
      videoId: string
    }): Promise<ShopifyMetaobjectNode> {
      const data = await graphql<{
        metaobjectUpsert: {
          metaobject: ShopifyMetaobjectNode | null
          userErrors: ShopifyGraphqlUserError[]
        }
      }>(
        /* GraphQL */ `
          mutation metaobjectUpsert(
            $handle: MetaobjectHandleInput!
            $metaobject: MetaobjectUpsertInput!
          ) {
            metaobjectUpsert(handle: $handle, metaobject: $metaobject) {
              metaobject {
                id
                handle
                type
              }
              userErrors {
                field
                message
                code
              }
            }
          }
        `,
        {
          handle: {
            type: input.type,
            handle: input.handle,
          },
          metaobject: {
            fields: [
              {
                key: input.videoFieldKey,
                value: input.videoId,
              },
            ],
          },
        }
      )

      const userErrors = data.metaobjectUpsert.userErrors
      if (userErrors?.length) {
        throw new ShopifyAdminError(
          [
            ...userErrors.map((error) => error.message),
            `Metaobject type "${input.type}" must have a field with key "${input.videoFieldKey}".`,
            'Set metaobjectVideoFieldKey to the actual Shopify field key for your video file reference.',
          ].join(' '),
          userErrors
        )
      }

      const metaobject = data.metaobjectUpsert.metaobject
      if (!metaobject?.id) throw new ShopifyAdminError('Shopify did not return a metaobject')
      return metaobject
    },
  }
}

function assertNoUserErrors(errors?: ShopifyGraphqlUserError[]) {
  if (errors?.length) {
    throw new ShopifyAdminError(errors.map((error) => error.message).join(', '), errors)
  }
}
