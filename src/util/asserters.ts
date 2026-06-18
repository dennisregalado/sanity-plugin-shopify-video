import {type InputProps, isObjectInputProps, type PreviewLayoutKey, type PreviewProps} from 'sanity'

import type {ShopifyVideoInputPreviewProps, ShopifyVideoInputProps} from './types'

export function isShopifyVideoInputProps(props: InputProps): props is ShopifyVideoInputProps {
  return isObjectInputProps(props) && props.schemaType.type?.name === 'shopify.video'
}

export function isShopifyVideoInputPreviewProps(
  props: PreviewProps<PreviewLayoutKey>
): props is ShopifyVideoInputPreviewProps {
  return props.schemaType?.type?.name === 'shopify.video'
}

export function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}
