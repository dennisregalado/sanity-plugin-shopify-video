import {
  type BlueprintDurableConfig,
  type BlueprintFunctionResourceEventResourceDataset,
  defineDurableFunction,
} from '@sanity/blueprints'

import {FUNCTION_FILTER, FUNCTION_PROJECTION} from '../shared/constants'

export interface ShopifyVideoFunctionOptions extends Partial<
  Omit<BlueprintDurableConfig, 'event'>
> {
  /** Limit the function to one dataset, e.g. `{type: 'dataset', id: 'projectId.production'}`. */
  resource?: BlueprintFunctionResourceEventResourceDataset
}

/**
 * Blueprint resource for the Shopify video function. Add it to `sanity.blueprint.ts`:
 *
 * ```ts
 * import {defineBlueprint} from '@sanity/blueprints'
 * import {defineShopifyVideoFunction} from 'sanity-plugin-shopify-video/blueprint'
 *
 * export default defineBlueprint({resources: [defineShopifyVideoFunction()]})
 * ```
 *
 * It is a durable function: while Shopify processes a video, the function is suspended between
 * status checks instead of running.
 */
export function defineShopifyVideoFunction(options: ShopifyVideoFunctionOptions = {}) {
  const {resource, name = 'shopify-video', ...rest} = options
  return defineDurableFunction({
    // Per step. A step makes a few Shopify and Content Lake requests, with retries.
    timeout: 60,
    // The whole run, including waiting for Shopify. Must exceed SHOPIFY_VIDEO_MAX_PROCESSING_MINUTES.
    durableTimeout: 24 * 60 * 60,
    ...rest,
    name,
    src: rest.src ?? `functions/${name}`,
    event: {
      type: 'document',
      on: ['create', 'update'],
      filter: FUNCTION_FILTER,
      projection: FUNCTION_PROJECTION as `{${string}}`,
      ...(resource ? {resource} : {}),
    },
  })
}
