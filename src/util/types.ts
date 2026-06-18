import type {ObjectInputProps, PreviewLayoutKey, PreviewProps, SchemaType} from 'sanity'

export interface ShopifyVideoSource {
  _key?: string
  format?: string | null
  height?: number | null
  mimeType?: string | null
  url: string
  width?: number | null
}

export interface ShopifyPreviewImage {
  url?: string | null
  width?: number | null
  height?: number | null
  altText?: string | null
}

export interface ShopifyVideoData {
  id: string
  alt?: string | null
  createdAt?: string | null
  duration?: number | null
  filename?: string | null
  fileStatus?: string | null
  mediaContentType?: string | null
  originalSource?: ShopifyVideoSource | null
  preview?: ShopifyPreviewImage | null
  sources?: ShopifyVideoSource[]
  status?: string | null
  updatedAt?: string | null
  errors?: {message?: string; code?: string; field?: string[]}[]
}

export interface VideoAssetDocument {
  _id: string
  _type: 'shopify.videoAsset'
  _createdAt?: string
  _updatedAt?: string
  status?: string
  filename?: string
  handle?: string
  shopifyFileId?: string
  shopifyMetaobjectId?: string
  duration?: number
  previewImage?: ShopifyPreviewImage
  sources?: ShopifyVideoSource[]
  data?: ShopifyVideoData
}

export interface NormalizedShopifyVideoAsset {
  status?: string
  filename?: string
  handle?: string
  shopifyFileId: string
  shopifyMetaobjectId?: string
  duration?: number
  previewImage?: ShopifyPreviewImage
  sources: ShopifyVideoSource[]
  data: ShopifyVideoData
}

export interface StagedUploadTarget {
  url: string
  resourceUrl: string
  httpMethod?: 'POST' | 'PUT'
  parameters: {name: string; value: string}[]
}

export interface ShopifyVideoPluginConfig {
  apiEndpoint: string
  tool:
    | false
    | {
        title?: string
        icon?: React.ComponentType
      }
  acceptedMimeTypes: string[]
  maxAssetFileSize?: number
}

export type Reference = {_type: 'reference'; _ref: string; _weak?: boolean}

export type ShopifyVideoInputProps = ObjectInputProps<{
  asset?: Reference
}>

export interface ShopifyVideoInputPreviewProps extends Omit<
  PreviewProps<PreviewLayoutKey>,
  'value'
> {
  schemaType: SchemaType
  value?: {
    asset?: Reference
  } | null
}

export type UploadActionRequest =
  | {
      action: 'stagedUpload'
      filename: string
      mimeType: string
      fileSize: number
    }
  | {
      action: 'completeUpload'
      resourceUrl: string
      filename: string
      handle?: string
      alt?: string
    }
  | {
      action: 'syncAsset'
      shopifyFileId: string
      handle?: string
    }

export type UploadActionResponse =
  | {
      action: 'stagedUpload'
      target: StagedUploadTarget
    }
  | {
      action: 'completeUpload' | 'syncAsset'
      asset: NormalizedShopifyVideoAsset
    }
