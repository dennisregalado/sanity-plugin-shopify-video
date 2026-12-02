import {PlayIcon} from '@sanity/icons'
import type {Tool} from 'sanity'

import type {ShopifyVideoPluginConfig} from '../studio/types'
import VideosBrowser from './VideosBrowser'

const StudioTool = () => <VideosBrowser />

export const DEFAULT_TOOL_CONFIG = {
  icon: PlayIcon,
  title: 'Videos',
}

export default function createStudioTool(config: ShopifyVideoPluginConfig): Tool {
  const toolConfig = typeof config.tool === 'object' ? config.tool : DEFAULT_TOOL_CONFIG
  return {
    name: 'shopify-videos',
    icon: toolConfig.icon || DEFAULT_TOOL_CONFIG.icon,
    title: toolConfig.title || DEFAULT_TOOL_CONFIG.title,
    component: StudioTool,
  }
}
