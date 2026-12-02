import {
  type BlueprintDocumentFunctionConfig,
  type BlueprintDocumentFunctionResourceEvent,
  defineDocumentFunction,
} from '@sanity/blueprints'

import {FUNCTION_FILTER, FUNCTION_PROJECTION} from '../shared/constants'

export interface ShopifyVideoFunctionOptions extends Partial<
  Omit<BlueprintDocumentFunctionConfig, 'event'>
> {
  /** Limit the function to one dataset, e.g. `{type: 'dataset', id: 'projectId.production'}`. */
  resource?: BlueprintDocumentFunctionResourceEvent['resource']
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
 */
export function defineShopifyVideoFunction(options: ShopifyVideoFunctionOptions = {}) {
  const {resource, name = 'shopify-video', ...rest} = options
  return defineDocumentFunction({
    // Waiting for Shopify to process a video happens inside the function, so it needs the
    // maximum timeout. Most invocations finish in seconds.
    timeout: 900,
    ...rest,
    name,
    src: rest.src ?? `functions/${name}`,
    event: {
      on: ['create', 'update'],
      filter: FUNCTION_FILTER,
      projection: FUNCTION_PROJECTION as `{${string}}`,
      ...(resource ? {resource} : {}),
    },
  })
}
