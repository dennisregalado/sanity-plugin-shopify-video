import {createClient} from '@sanity/client'
import {durableEventHandler} from '@sanity/functions'

import {readConfigFromEnv, type ShopifyVideoFunctionConfig} from './config'
import {type FunctionAssetEvent, processVideoAsset} from './process'
import {createShopifyClient} from './shopify'
import {createDurableSteps} from './steps'
import {createSanityAssetStore} from './store'

export type {ShopifyVideoFunctionConfig} from './config'
export {readConfigFromEnv} from './config'
export type {FunctionAssetEvent, ProcessOptions, ProcessResult} from './process'
export {DEFAULT_PROCESS_OPTIONS, processVideoAsset} from './process'
export type {ShopifyConfig} from './shopify'
export {createShopifyClient} from './shopify'
export type {WorkflowSteps} from './steps'
export {createDurableSteps, createInlineSteps} from './steps'

const SANITY_API_VERSION = '2025-10-01'

export interface CreateShopifyVideoHandlerOptions {
  /** Override parts of the configuration read from environment variables. */
  config?: (fromEnv: ShopifyVideoFunctionConfig) => ShopifyVideoFunctionConfig
}

/**
 * Creates the durable Sanity Function handler. Use the default one from your function's
 * `index.ts`, imported then exported (the deploy installs only packages it finds in `import`
 * statements, so a bare `export {handler} from` ships without this package):
 *
 * ```ts
 * import {handler as shopifyVideoHandler} from 'sanity-plugin-shopify-video/function'
 *
 * export const handler = shopifyVideoHandler
 * ```
 */
export function createShopifyVideoHandler(options: CreateShopifyVideoHandlerOptions = {}) {
  return durableEventHandler(async ({context, event, step, logger}) => {
    const asset = event?.data as FunctionAssetEvent | undefined
    if (!asset?._id) {
      logger.warn('[shopify-video] invoked without a document, skipping')
      return {outcome: 'skipped', reason: 'invoked without a document'}
    }

    const fromEnv = readConfigFromEnv(process.env)
    const config = options.config ? options.config(fromEnv) : fromEnv

    const client = createClient({
      ...context.clientOptions,
      apiVersion: SANITY_API_VERSION,
      useCdn: false,
    })

    const result = await processVideoAsset(asset, {
      store: createSanityAssetStore(client),
      steps: createDurableSteps(step),
      getShopify: () => createShopifyClient(config.shopify),
      options: config.process,
      log: (message) => logger.info(`[shopify-video] ${message}`),
    })

    logger.info(`[shopify-video] ${asset._id}: ${JSON.stringify(result)}`)
    return result
  })
}

export const handler = createShopifyVideoHandler()
