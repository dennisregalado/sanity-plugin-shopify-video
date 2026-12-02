import {DEFAULT_PROCESS_OPTIONS, type ProcessOptions} from './process'
import type {ShopifyConfig} from './shopify'

export interface ShopifyVideoFunctionConfig {
  shopify: ShopifyConfig
  process: ProcessOptions
}

type Env = Record<string, string | undefined>

/**
 * Reads configuration from function environment variables
 * (`npx sanity functions env add shopify-video KEY value`).
 */
export function readConfigFromEnv(env: Env): ShopifyVideoFunctionConfig {
  const maxWaitSeconds = toNumber(env.SHOPIFY_VIDEO_MAX_WAIT_SECONDS)
  return {
    shopify: {
      shopDomain: env.SHOPIFY_SHOP_DOMAIN || '',
      clientId: env.SHOPIFY_CLIENT_ID,
      clientSecret: env.SHOPIFY_CLIENT_SECRET,
      adminAccessToken: env.SHOPIFY_ADMIN_ACCESS_TOKEN,
      apiVersion: env.SHOPIFY_API_VERSION,
    },
    process: {
      ...DEFAULT_PROCESS_OPTIONS,
      metaobjectType: env.SHOPIFY_VIDEO_METAOBJECT_TYPE || DEFAULT_PROCESS_OPTIONS.metaobjectType,
      videoFieldKey:
        env.SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY || DEFAULT_PROCESS_OPTIONS.videoFieldKey,
      titleFieldKey:
        env.SHOPIFY_VIDEO_METAOBJECT_TITLE_KEY || DEFAULT_PROCESS_OPTIONS.titleFieldKey,
      autoCreateDefinition: env.SHOPIFY_VIDEO_AUTO_CREATE_DEFINITION !== 'false',
      maxFileSize: toNumber(env.SHOPIFY_VIDEO_MAX_FILE_SIZE),
      maxWaitMs: maxWaitSeconds ? maxWaitSeconds * 1000 : DEFAULT_PROCESS_OPTIONS.maxWaitMs,
    },
  }
}

function toNumber(value: string | undefined): number | undefined {
  if (!value) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}
