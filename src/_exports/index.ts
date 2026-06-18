import {definePlugin} from 'sanity'

import createStudioTool, {DEFAULT_TOOL_CONFIG} from '../components/StudioTool'
import {shopifyVideoCustomRendering} from '../plugin'
import {schemaTypes, shopifyVideoSchema} from '../schema'
import type {ShopifyVideoPluginConfig} from '../util/types'

export type {ShopifyVideoPluginConfig, VideoAssetDocument} from '../util/types'

export const defaultConfig: ShopifyVideoPluginConfig = {
  apiEndpoint: '/api/shopify-video',
  tool: DEFAULT_TOOL_CONFIG,
  acceptedMimeTypes: ['video/*'],
}

export const shopifyVideoInput = definePlugin<Partial<ShopifyVideoPluginConfig> | void>(
  (userConfig) => {
    const config: ShopifyVideoPluginConfig = {
      ...defaultConfig,
      ...(userConfig || {}),
      acceptedMimeTypes: userConfig?.acceptedMimeTypes || defaultConfig.acceptedMimeTypes,
    }

    return {
      name: 'shopify-video-input',
      schema: {
        types: [
          ...schemaTypes,
          {
            ...shopifyVideoSchema,
            ...shopifyVideoCustomRendering(config),
          },
        ],
      },
      tools: config.tool === false ? undefined : [createStudioTool(config)],
    }
  }
)
