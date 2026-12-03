import {
  type BlueprintDurableConfig,
  type BlueprintFunctionResourceEventResourceDataset,
  defineDurableFunction,
  defineRobotToken,
} from '@sanity/blueprints'

import {FUNCTION_FILTER, FUNCTION_PROJECTION} from '../shared/constants'

export interface ShopifyVideoFunctionOptions extends Partial<
  Omit<BlueprintDurableConfig, 'event'>
> {
  /** Limit the function to one dataset, e.g. `{type: 'dataset', id: 'projectId.production'}`. */
  resource?: BlueprintFunctionResourceEventResourceDataset
}

/**
 * The durable function resource on its own. It needs a token that can write documents: pass
 * `robotToken`, or use {@link defineShopifyVideoResources}, which defines one.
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

export interface ShopifyVideoResourcesOptions extends ShopifyVideoFunctionOptions {
  /** The Sanity project the function writes to. The robot token gets the editor role on it. */
  projectId: string
}

/**
 * The function plus the robot token it writes with. Durable functions, unlike plain document
 * functions, get no write token automatically. Spread it into `sanity.blueprint.ts`:
 *
 * ```ts
 * import {defineBlueprint} from '@sanity/blueprints'
 * import {defineShopifyVideoResources} from 'sanity-plugin-shopify-video/blueprint'
 *
 * export default defineBlueprint({
 *   resources: [...defineShopifyVideoResources({projectId: 'yourProjectId'})],
 * })
 * ```
 */
export function defineShopifyVideoResources(options: ShopifyVideoResourcesOptions) {
  const {projectId, ...functionOptions} = options
  const name = functionOptions.name ?? 'shopify-video'
  const robotName = `${name}-robot`
  return [
    defineRobotToken({
      name: robotName,
      label: 'Shopify video function',
      memberships: [{resourceType: 'project', resourceId: projectId, roleNames: ['editor']}],
    }),
    defineShopifyVideoFunction({...functionOptions, robotToken: `$.resources.${robotName}`}),
  ]
}
