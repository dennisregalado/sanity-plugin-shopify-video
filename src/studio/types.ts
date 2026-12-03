import type {ComponentType} from 'react'
import type {ObjectInputProps} from 'sanity'

import type {ShopifyVideoValue} from '../shared/types'

export interface ShopifyVideoPluginConfig {
  /** Adds a "Videos" tool for browsing uploaded videos. Set to `false` to hide it. */
  tool: false | {title?: string; icon?: ComponentType}
  acceptedMimeTypes: string[]
  /** Reject files larger than this many bytes before uploading. */
  maxAssetFileSize?: number
  /**
   * How long the Studio waits for the Sanity Function to prepare an upload before giving up.
   * The first invocation after a deploy can take a few seconds to start.
   */
  functionTimeoutMs: number
}

export type ShopifyVideoInputProps = ObjectInputProps<ShopifyVideoValue>
