import {PlayIcon} from '@sanity/icons/Play'
import {Box, Flex} from '@sanity/ui'
import {lazy, Suspense, useCallback, useState} from 'react'
import type {Tool} from 'sanity'

import {VIDEO_ASSET_TYPE} from '../shared/constants'
import type {VideoAssetDocument} from '../shared/types'
import type {ShopifyVideoPluginConfig} from '../studio/types'
import type {PanelEntry} from './DocumentPanel'
import VideosBrowser from './VideosBrowser'

// Lazy: it imports Studio internals that v7 allows only in lazily loaded code.
const DocumentPanel = lazy(() => import('./DocumentPanel'))

/**
 * The Videos tool: the masonry grid, and the Studio's own document pane on the right for the
 * video that is open, as sanity-plugin-visual-editor shows the page's document next to the site.
 */
function StudioTool() {
  // Bottom first: the open video's asset, then any references opened from its pane.
  const [stack, setStack] = useState<PanelEntry[]>([])
  const openVideo = useCallback(
    (asset: VideoAssetDocument) =>
      setStack((current) =>
        // Clicking the open video again closes the pane.
        current[0]?.id === asset._id ? [] : [{id: asset._id, type: VIDEO_ASSET_TYPE, params: {}}]
      ),
    []
  )

  return (
    <Flex style={{height: '100%'}}>
      <Box flex={1} style={{minWidth: 0, height: '100%'}}>
        <VideosBrowser height="100%" onOpen={openVideo} selectedId={stack[0]?.id} />
      </Box>
      {stack.length > 0 && (
        <Box
          style={{
            width: 'clamp(360px, 34%, 560px)',
            flexShrink: 0,
            height: '100%',
            borderLeft: '1px solid var(--card-border-color)',
          }}
        >
          <Suspense fallback={null}>
            <DocumentPanel stack={stack} onChange={setStack} />
          </Suspense>
        </Box>
      )}
    </Flex>
  )
}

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
