import type {
  NormalizedShopifyVideoAsset,
  ShopifyPreviewImage,
  ShopifyVideoSource,
  StagedUploadTarget,
} from '../util/types'

export interface ShopifyVideoHandlerConfig {
  shopDomain: string
  adminAccessToken?: string
  clientId?: string
  clientSecret?: string
  apiVersion?: string
  metaobjectType?: string
  metaobjectVideoFieldKey?: string
  fetch?: typeof fetch
  pollAttempts?: number
  pollIntervalMs?: number
  tokenRefreshBufferMs?: number
}

export interface ShopifyGraphqlUserError {
  field?: string[]
  message: string
  code?: string
}

export interface ShopifyVideoNode {
  id: string
  alt?: string | null
  createdAt?: string | null
  duration?: number | null
  filename?: string | null
  fileErrors?: ShopifyGraphqlUserError[]
  fileStatus?: string | null
  mediaContentType?: string | null
  mediaErrors?: ShopifyGraphqlUserError[]
  originalSource?: ShopifyVideoSource | null
  preview?: {
    image?: ShopifyPreviewImage | null
    status?: string | null
  } | null
  sources?: ShopifyVideoSource[]
  status?: string | null
  updatedAt?: string | null
}

export interface ShopifyMetaobjectNode {
  id: string
  handle: string
  type: string
}

export type {NormalizedShopifyVideoAsset, StagedUploadTarget}
