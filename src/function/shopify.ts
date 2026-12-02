import type {ShopifyPreviewImage} from '../shared/types'

export const DEFAULT_SHOPIFY_API_VERSION = '2026-10'

export interface ShopifyConfig {
  shopDomain: string
  /** Dev Dashboard app credentials. Exchanged for an Admin API token (client credentials grant). */
  clientId?: string
  clientSecret?: string
  /** Alternative to client credentials, mostly for quick local tests. */
  adminAccessToken?: string
  apiVersion?: string
  fetch?: typeof fetch
}

export interface ShopifyUserError {
  field?: string[] | null
  message: string
  code?: string | null
}

export interface ShopifyVideoNode {
  id: string
  alt?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  duration?: number | null
  filename?: string | null
  fileStatus?: 'UPLOADED' | 'PROCESSING' | 'READY' | 'FAILED' | string | null
  fileErrors?: ShopifyUserError[] | null
  preview?: {image?: ShopifyPreviewImage | null; status?: string | null} | null
  sources?: {
    url: string
    mimeType?: string | null
    format?: string | null
    width?: number | null
    height?: number | null
  }[]
}

export interface StagedUploadTarget {
  url: string
  resourceUrl: string
  parameters: {name: string; value: string}[]
}

export interface MetaobjectDefinitionInfo {
  id: string
  type: string
  fieldKeys: string[]
}

export class ShopifyError extends Error {
  constructor(
    message: string,
    readonly options: {retryable?: boolean; userErrors?: ShopifyUserError[]} = {}
  ) {
    super(message)
    this.name = 'ShopifyError'
  }
}

const VIDEO_FIELDS = /* GraphQL */ `
  id
  alt
  createdAt
  updatedAt
  duration
  filename
  fileStatus
  fileErrors {
    code
    message
  }
  preview {
    status
    image {
      url
      width
      height
      altText
    }
  }
  sources {
    url
    mimeType
    format
    width
    height
  }
`

export function normalizeShopDomain(shopDomain: string): string {
  return shopDomain
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
}

interface CachedToken {
  token: string
  expiresAt: number
}

// Module scope survives between invocations in a warm function container.
const tokenCache = new Map<string, CachedToken>()

const TOKEN_REFRESH_BUFFER_MS = 60_000
const MAX_GRAPHQL_ATTEMPTS = 4

export function createShopifyClient(config: ShopifyConfig) {
  const shopDomain = normalizeShopDomain(config.shopDomain)
  const apiVersion = config.apiVersion || DEFAULT_SHOPIFY_API_VERSION
  const fetcher = config.fetch || fetch
  const endpoint = `https://${shopDomain}/admin/api/${apiVersion}/graphql.json`

  if (!shopDomain) throw new ShopifyError('Shopify shop domain is not configured')
  if (!config.adminAccessToken && !(config.clientId && config.clientSecret)) {
    throw new ShopifyError(
      'Shopify credentials are not configured. Set SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET.'
    )
  }

  async function getAccessToken(): Promise<string> {
    if (config.adminAccessToken) return config.adminAccessToken

    const cacheKey = `${shopDomain}:${config.clientId}`
    const cached = tokenCache.get(cacheKey)
    if (cached && Date.now() < cached.expiresAt - TOKEN_REFRESH_BUFFER_MS) return cached.token

    const response = await fetcher(`https://${shopDomain}/admin/oauth/access_token`, {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: config.clientId!,
        client_secret: config.clientSecret!,
      }),
    })
    const json = (await response.json().catch(() => null)) as {
      access_token?: string
      expires_in?: number
      error?: string
      error_description?: string
    } | null

    if (!response.ok || !json?.access_token) {
      throw new ShopifyError(
        `Shopify token request failed (${response.status}): ${
          json?.error_description || json?.error || 'no access token returned'
        }. Check SHOPIFY_CLIENT_ID / SHOPIFY_CLIENT_SECRET and that the app is installed on ${shopDomain}.`
      )
    }

    const expiresInMs = Number(json.expires_in || 0) * 1000
    tokenCache.set(cacheKey, {
      token: json.access_token,
      expiresAt: expiresInMs > 0 ? Date.now() + expiresInMs : Number.POSITIVE_INFINITY,
    })
    return json.access_token
  }

  async function graphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    let lastError: unknown
    for (let attempt = 1; attempt <= MAX_GRAPHQL_ATTEMPTS; attempt++) {
      try {
        return await graphqlOnce<T>(query, variables)
      } catch (error) {
        lastError = error
        const retryable = error instanceof ShopifyError && error.options.retryable
        if (!retryable || attempt === MAX_GRAPHQL_ATTEMPTS) throw error
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
      }
    }
    throw lastError
  }

  async function graphqlOnce<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const response = await fetcher(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': await getAccessToken(),
      },
      body: JSON.stringify({query, variables}),
    })

    if (response.status === 429 || response.status >= 500) {
      throw new ShopifyError(`Shopify Admin API responded with ${response.status}`, {
        retryable: true,
      })
    }

    const json = (await response.json().catch(() => null)) as {
      data?: T
      errors?: {message: string; extensions?: {code?: string}}[]
    } | null

    if (!response.ok) {
      throw new ShopifyError(
        `Shopify Admin API responded with ${response.status}${
          json?.errors?.[0]?.message ? `: ${json.errors[0].message}` : ''
        }`
      )
    }
    if (json?.errors?.length) {
      const throttled = json.errors.some((error) => error.extensions?.code === 'THROTTLED')
      throw new ShopifyError(json.errors.map((error) => error.message).join('; '), {
        retryable: throttled,
      })
    }
    if (!json?.data) throw new ShopifyError('Shopify Admin API returned no data')
    return json.data
  }

  return {
    async createStagedUpload(input: {
      filename: string
      mimeType: string
      fileSize: number
    }): Promise<StagedUploadTarget> {
      const data = await graphql<{
        stagedUploadsCreate: {
          stagedTargets: StagedUploadTarget[] | null
          userErrors: ShopifyUserError[]
        }
      }>(
        /* GraphQL */ `
          mutation StagedUploadsCreate($input: [StagedUploadInput!]!) {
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
      assertNoUserErrors('stagedUploadsCreate', data.stagedUploadsCreate.userErrors)
      const target = data.stagedUploadsCreate.stagedTargets?.[0]
      if (!target?.url || !target.resourceUrl) {
        throw new ShopifyError('Shopify did not return a staged upload target')
      }
      return target
    },

    async createVideoFile(input: {resourceUrl: string; alt: string}): Promise<ShopifyVideoNode> {
      const data = await graphql<{
        fileCreate: {files: ShopifyVideoNode[] | null; userErrors: ShopifyUserError[]}
      }>(
        /* GraphQL */ `
          mutation FileCreate($files: [FileCreateInput!]!) {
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
        {files: [{alt: input.alt, contentType: 'VIDEO', originalSource: input.resourceUrl}]}
      )
      assertNoUserErrors('fileCreate', data.fileCreate.userErrors)
      const video = data.fileCreate.files?.[0]
      if (!video?.id) throw new ShopifyError('Shopify did not return the created video file')
      return video
    },

    async getVideo(id: string): Promise<ShopifyVideoNode> {
      const data = await graphql<{node: ShopifyVideoNode | null}>(
        /* GraphQL */ `
          query Video($id: ID!) {
            node(id: $id) {
              ... on Video {
                ${VIDEO_FIELDS}
              }
            }
          }
        `,
        {id}
      )
      if (!data.node?.id) throw new ShopifyError(`Shopify video ${id} was not found`)
      return data.node
    },

    async getMetaobjectDefinition(type: string): Promise<MetaobjectDefinitionInfo | null> {
      const data = await graphql<{
        metaobjectDefinitionByType: {
          id: string
          type: string
          fieldDefinitions: {key: string}[]
        } | null
      }>(
        /* GraphQL */ `
          query MetaobjectDefinition($type: String!) {
            metaobjectDefinitionByType(type: $type) {
              id
              type
              fieldDefinitions {
                key
              }
            }
          }
        `,
        {type}
      )
      const definition = data.metaobjectDefinitionByType
      if (!definition) return null
      return {
        id: definition.id,
        type: definition.type,
        fieldKeys: definition.fieldDefinitions.map((field) => field.key),
      }
    },

    async createMetaobjectDefinition(input: {
      type: string
      videoFieldKey: string
      titleFieldKey: string
    }): Promise<MetaobjectDefinitionInfo> {
      const data = await graphql<{
        metaobjectDefinitionCreate: {
          metaobjectDefinition: {id: string; type: string} | null
          userErrors: ShopifyUserError[]
        }
      }>(
        /* GraphQL */ `
          mutation MetaobjectDefinitionCreate($definition: MetaobjectDefinitionCreateInput!) {
            metaobjectDefinitionCreate(definition: $definition) {
              metaobjectDefinition {
                id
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
          definition: {
            type: input.type,
            name: 'Video',
            displayNameKey: input.titleFieldKey,
            access: {storefront: 'PUBLIC_READ'},
            fieldDefinitions: [
              {key: input.titleFieldKey, name: 'Title', type: 'single_line_text_field'},
              {
                key: input.videoFieldKey,
                name: 'Video',
                type: 'file_reference',
                required: true,
                validations: [{name: 'file_type_options', value: '["Video"]'}],
              },
            ],
          },
        }
      )
      assertNoUserErrors('metaobjectDefinitionCreate', data.metaobjectDefinitionCreate.userErrors)
      const definition = data.metaobjectDefinitionCreate.metaobjectDefinition
      if (!definition) throw new ShopifyError('Shopify did not return the metaobject definition')
      return {
        id: definition.id,
        type: definition.type,
        fieldKeys: [input.titleFieldKey, input.videoFieldKey],
      }
    },

    async upsertMetaobject(input: {
      type: string
      handle: string
      fields: {key: string; value: string}[]
    }): Promise<{id: string; handle: string}> {
      const data = await graphql<{
        metaobjectUpsert: {
          metaobject: {id: string; handle: string} | null
          userErrors: ShopifyUserError[]
        }
      }>(
        /* GraphQL */ `
          mutation MetaobjectUpsert(
            $handle: MetaobjectHandleInput!
            $metaobject: MetaobjectUpsertInput!
          ) {
            metaobjectUpsert(handle: $handle, metaobject: $metaobject) {
              metaobject {
                id
                handle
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
          handle: {type: input.type, handle: input.handle},
          metaobject: {fields: input.fields},
        }
      )
      assertNoUserErrors('metaobjectUpsert', data.metaobjectUpsert.userErrors)
      const metaobject = data.metaobjectUpsert.metaobject
      if (!metaobject?.id) throw new ShopifyError('Shopify did not return the metaobject')
      return metaobject
    },
  }
}

export type ShopifyClient = ReturnType<typeof createShopifyClient>

function assertNoUserErrors(operation: string, errors: ShopifyUserError[] | null | undefined) {
  if (!errors?.length) return
  const message = errors.map((error) => error.message).join('; ')
  const missingScope = errors.some((error) => /access denied|scope/i.test(error.message))
  throw new ShopifyError(
    `${operation}: ${message}${
      missingScope ? ' (check the app has the access scopes listed in the README)' : ''
    }`,
    {userErrors: errors}
  )
}

/** Clears cached Admin API tokens. Exposed for tests. */
export function clearShopifyTokenCache() {
  tokenCache.clear()
}
