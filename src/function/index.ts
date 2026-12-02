import {createClient} from '@sanity/client'
import {documentEventHandler} from '@sanity/functions'

import {readConfigFromEnv, type ShopifyVideoFunctionConfig} from './config'
import {type FunctionAssetEvent, processVideoAsset} from './process'
import {createShopifyClient} from './shopify'
import {createSanityAssetStore} from './store'

export type {ShopifyVideoFunctionConfig} from './config'
export {readConfigFromEnv} from './config'
export type {FunctionAssetEvent, ProcessOptions, ProcessResult} from './process'
export {DEFAULT_PROCESS_OPTIONS, processVideoAsset} from './process'
export type {ShopifyConfig} from './shopify'
export {createShopifyClient} from './shopify'

const SANITY_API_VERSION = '2025-10-01'

export interface CreateShopifyVideoHandlerOptions {
  /** Override parts of the configuration read from environment variables. */
  config?: (fromEnv: ShopifyVideoFunctionConfig) => ShopifyVideoFunctionConfig
}

/**
 * Creates the Sanity Function handler. Re-export it from your function's `index.ts`:
 *
 * ```ts
 * export {handler} from 'sanity-plugin-shopify-video/function'
 * ```
 */
export function createShopifyVideoHandler(options: CreateShopifyVideoHandlerOptions = {}) {
  return documentEventHandler<FunctionAssetEvent>(async ({context, event}) => {
    const fromEnv = readConfigFromEnv(process.env)
    const config = options.config ? options.config(fromEnv) : fromEnv

    const client = createClient({
      ...context.clientOptions,
      apiVersion: SANITY_API_VERSION,
      useCdn: false,
    })

    const result = await processVideoAsset(event.data, {
      store: createSanityAssetStore(client),
      getShopify: () => createShopifyClient(config.shopify),
      options: config.process,
      // eslint-disable-next-line no-console
      log: (message) => console.log(`[shopify-video] ${message}`),
    })

    // eslint-disable-next-line no-console
    console.log(`[shopify-video] ${event.data._id}: ${JSON.stringify(result)}`)
  })
}

export const handler = createShopifyVideoHandler()
