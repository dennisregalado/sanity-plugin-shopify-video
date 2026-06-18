import type {ShopifyVideoHandlerConfig} from './types'

interface TokenState {
  accessToken: string | null
  expiresAt: number
}

export function createAccessTokenResolver(config: ShopifyVideoHandlerConfig) {
  const fetcher = config.fetch || fetch
  const shopDomain = normalizeShopDomain(config.shopDomain)
  const tokenEndpoint = `https://${shopDomain}/admin/oauth/access_token`
  const tokenState: TokenState = {
    accessToken: config.adminAccessToken || null,
    expiresAt: config.adminAccessToken ? Number.POSITIVE_INFINITY : 0,
  }
  const refreshBufferMs = config.tokenRefreshBufferMs ?? 60_000

  return async function getAccessToken(): Promise<string> {
    if (tokenState.accessToken && Date.now() < tokenState.expiresAt - refreshBufferMs) {
      return tokenState.accessToken
    }

    if (!config.clientId || !config.clientSecret) {
      throw new Error('clientId and clientSecret are required when adminAccessToken is not set')
    }

    const response = await fetcher(tokenEndpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: config.clientId,
        client_secret: config.clientSecret,
      }),
    })

    const json = await response.json().catch(() => null)
    if (!response.ok) {
      throw new Error(
        json?.error_description || json?.error || `Token request failed: ${response.status}`
      )
    }

    if (!json?.access_token) {
      throw new Error('Shopify token response did not include an access token')
    }

    tokenState.accessToken = json.access_token
    tokenState.expiresAt = Date.now() + Number(json.expires_in || 0) * 1000
    return json.access_token
  }
}

export function normalizeShopDomain(shopDomain: string) {
  return shopDomain.replace(/^https?:\/\//, '').replace(/\/$/, '')
}
