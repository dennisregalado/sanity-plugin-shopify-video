import {definePlugin} from 'sanity'

import createStudioTool, {DEFAULT_TOOL_CONFIG} from './components/StudioTool'
import {shopifyVideoFieldRendering} from './studio/rendering'
import {schemaTypes, shopifyVideoField} from './studio/schema'
import type {ShopifyVideoPluginConfig} from './studio/types'

export {default as ShopifyVideoMedia} from './components/VideoMedia'
export {pickVideoSource} from './shared/sources'
export type {
  ShopifyPreviewImage,
  ShopifyVideoData,
  ShopifyVideoSource,
  ShopifyVideoValue,
  VideoAssetDocument,
  VideoAssetStatus,
} from './shared/types'
export {withShopifyVideoLocations} from './studio/locations'
export type {ShopifyVideoPluginConfig} from './studio/types'

export const defaultConfig: ShopifyVideoPluginConfig = {
  tool: DEFAULT_TOOL_CONFIG,
  acceptedMimeTypes: ['video/*'],
  functionTimeoutMs: 60_000,
}

/**
 * Adds the `shopify.video` field type. Uploads go straight to Shopify; the
 * `sanity-plugin-shopify-video/function` Sanity Function does the server-side work.
 */
export const shopifyVideo = definePlugin<Partial<ShopifyVideoPluginConfig> | void>((userConfig) => {
  const config: ShopifyVideoPluginConfig = {...defaultConfig, ...(userConfig || {})}

  return {
    name: 'shopify-video',
    schema: {
      types: [...schemaTypes, {...shopifyVideoField, ...shopifyVideoFieldRendering(config)}],
    },
    tools: config.tool === false ? undefined : [createStudioTool(config)],
  }
})
