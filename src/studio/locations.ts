import type {DocumentStore} from 'sanity'
import type {
  DocumentLocation,
  DocumentLocationResolverObject,
  DocumentLocationsState,
} from 'sanity/presentation'

import {VIDEO_ASSET_TYPE} from '../shared/constants'
import {describeAssetStatus, statusExpiresAt} from '../shared/status'
import type {VideoAssetDocument} from '../shared/types'
import {isUploading} from './uploads'

const API_VERSION = '2025-10-01'

type Resolvers = Record<string, unknown>
type ReferencingDocument = {_type: string} & Record<string, unknown>
type AssetStatusFields = Pick<VideoAssetDocument, 'status' | 'error' | 'leaseUntil'>

let bannerEnabled = false

/** Whether `withShopifyVideoLocations` is in use: the banner then shows the asset's status. */
export function isStatusInBanner(): boolean {
  return bannerEnabled
}
type ObjectResolver = DocumentLocationResolverObject<string>

function isObjectResolver(value: unknown): value is ObjectResolver {
  return (
    typeof value === 'object' &&
    value !== null &&
    'select' in value &&
    'resolve' in value &&
    typeof (value as ObjectResolver).resolve === 'function'
  )
}

/**
 * The GROQ projection of each type's `select`: the same fields its resolver gets from the preview
 * store, read for every document that references the video in one query.
 */
export function buildReferencingQuery(resolvers: Resolvers): {query: string; types: string[]} {
  const entries = Object.entries(resolvers).filter((entry): entry is [string, ObjectResolver] =>
    isObjectResolver(entry[1])
  )
  const branches = entries.map(([type, resolver]) => {
    const fields = Object.entries(resolver.select as Record<string, string>)
      .map(([key, path]) => `${JSON.stringify(key)}: ${path}`)
      .join(', ')
    return `_type == ${JSON.stringify(type)} => {${fields}}`
  })
  return {
    types: entries.map(([type]) => type),
    query: `{
      "asset": *[_id == $id][0]{status, error, leaseUntil},
      "documents": *[references($id) && _type in $types && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]{_id, _type${
        branches.length ? `, ${branches.join(', ')}` : ''
      }}
    }`,
  }
}

/** Every location the referencing documents' own resolvers give, once per `href`. */
export function mergeLocations(
  resolvers: Resolvers,
  documents: ReferencingDocument[]
): DocumentLocation[] {
  const seen = new Set<string>()
  const locations: DocumentLocation[] = []
  for (const document of documents) {
    const resolver = resolvers[document._type]
    if (!isObjectResolver(resolver)) continue
    const state = resolver.resolve(document as never) as DocumentLocationsState | null | undefined
    for (const location of state?.locations ?? []) {
      if (seen.has(location.href)) continue
      seen.add(location.href)
      locations.push(location)
    }
  }
  return locations
}

/**
 * Adds "Used on N pages" to Shopify video documents, from your existing document location
 * resolvers (Presentation's `resolve.locations`, or sanity-plugin-visual-editor's). A video's
 * pages are the pages of the documents that use it, each resolved by its own type's resolver, so
 * no URL rules are repeated here.
 *
 * ```ts
 * resolve: {
 *   locations: withShopifyVideoLocations({page: …, project: …, post: …}),
 * }
 * ```
 *
 * Only `defineLocations({select, resolve})` resolvers are followed. The added resolver is a
 * function, which sanity-plugin-visual-editor supports per type; it updates live as documents
 * start or stop using the video.
 */
/**
 * The banner for one video: where it is used, and its processing status in place of the count
 * while it is not ready. Red with the error when processing failed.
 */
export function videoLocationsState(
  resolvers: Resolvers,
  {asset, documents}: {asset?: AssetStatusFields | null; documents?: ReferencingDocument[] | null},
  options?: {now?: number; uploadingHere?: boolean}
): DocumentLocationsState {
  const locations = mergeLocations(resolvers, documents ?? [])
  const info = asset ? describeAssetStatus(asset, options) : null
  if (!info) return {locations}
  return {
    locations,
    message: info.message,
    tone: info.tone === 'default' ? undefined : info.tone,
  }
}

/**
 * Adds "Used on N pages" to Shopify video documents, from your existing document location
 * resolvers (Presentation's `resolve.locations`, or sanity-plugin-visual-editor's). A video's
 * pages are the pages of the documents that use it, each resolved by its own type's resolver, so
 * no URL rules are repeated here. While a video is processing or has failed, the banner says so
 * (red, with the error, on failure) instead of the count.
 *
 * ```ts
 * resolve: {
 *   locations: withShopifyVideoLocations({page: …, project: …, post: …}),
 * }
 * ```
 *
 * Only `defineLocations({select, resolve})` resolvers are followed. The added resolver is a
 * function, which sanity-plugin-visual-editor supports per type; it updates live.
 */
export function withShopifyVideoLocations<T extends Resolvers>(resolvers: T): T {
  const {query, types} = buildReferencingQuery(resolvers)
  bannerEnabled = true

  const videoLocations = (
    params: {id: string},
    context: {documentStore: DocumentStore}
  ): {subscribe: (next: (state: DocumentLocationsState) => void) => {unsubscribe: () => void}} => ({
    subscribe(next) {
      let timer: ReturnType<typeof setTimeout> | undefined
      const emit = (result: {
        asset?: AssetStatusFields | null
        documents?: ReferencingDocument[]
      }) => {
        clearTimeout(timer)
        next(videoLocationsState(resolvers, result, {uploadingHere: isUploading(params.id)}))
        // A lease running out turns "processing" into "stopped" with no mutation to say so.
        const expiresAt = result.asset ? statusExpiresAt(result.asset) : undefined
        if (expiresAt) timer = setTimeout(() => emit(result), expiresAt - Date.now())
      }
      const subscription = context.documentStore
        .listenQuery(query, {id: params.id, types}, {apiVersion: API_VERSION})
        .subscribe((result: unknown) => emit((result ?? {}) as Parameters<typeof emit>[0]))
      return {
        unsubscribe: () => {
          clearTimeout(timer)
          subscription.unsubscribe()
        },
      }
    },
  })

  return {...resolvers, [VIDEO_ASSET_TYPE]: videoLocations}
}
