import {useCallback, useMemo, useState} from 'react'
import {type DocumentStore, useDocumentStore} from 'sanity'

import {VIDEO_ASSET_TYPE} from '../shared/constants'
import type {VideoAssetDocument} from '../shared/types'
import {createSearchFilter} from '../util/createSearchFilter'
import {SANITY_API_VERSION} from './useClient'
import {type Subscribable, useObservableValue} from './useObservableValue'

export const ASSET_SORT_OPTIONS = {
  createdDesc: {groq: '_createdAt desc', label: 'Newest first'},
  createdAsc: {groq: '_createdAt asc', label: 'Oldest first'},
  filenameAsc: {groq: 'filename asc', label: 'Filename A–Z'},
  filenameDesc: {groq: 'filename desc', label: 'Filename Z–A'},
}

export type SortOption = keyof typeof ASSET_SORT_OPTIONS

/** How many more videos each scroll to the end loads. */
export const BATCH_SIZE = 30

interface QueryInput {
  documentStore: DocumentStore
  sort: SortOption
  searchQuery: string
  limit: number
}

interface QueryResult {
  total: number
  items: VideoAssetDocument[]
}

// Only what the cards and details need, so a long list stays light.
const PROJECTION = /* groq */ `{
  _id, _type, _createdAt, status, error, filename, leaseUntil, shopifyFileId,
  shopifyMetaobjectId, handle, video
}`

function assetWindow({
  documentStore,
  sort,
  searchQuery,
  limit,
}: QueryInput): Subscribable<QueryResult> {
  const search = createSearchFilter(searchQuery)
  const filter = [
    `_type == "${VIDEO_ASSET_TYPE}"`,
    `!(_id in path("drafts.**"))`,
    ...search.filter,
  ].join(' && ')

  // A live window from the start: growing `limit` loads the next batch, and edits anywhere in
  // it (a status change, a new upload) show up without a refetch.
  return documentStore.listenQuery(
    /* groq */ `{
      "total": count(*[${filter}]),
      "items": *[${filter}] | order(${ASSET_SORT_OPTIONS[sort].groq}) [0...${limit}] ${PROJECTION}
    }`,
    search.params,
    {apiVersion: SANITY_API_VERSION}
  )
}

export default function useAssets() {
  const documentStore = useDocumentStore()
  const [sort, setSortState] = useState<SortOption>('createdDesc')
  const [searchQuery, setSearchQueryState] = useState('')
  const [limit, setLimit] = useState(BATCH_SIZE)

  const query = useObservableValue(
    useMemo(
      () => assetWindow({documentStore, sort, searchQuery, limit}),
      [documentStore, sort, searchQuery, limit]
    )
  )
  // As before: a failed query goes to the nearest error boundary.
  if (query.error) throw query.error
  const {value: result, isLoading} = query

  // Keep showing the previous window while the next one loads, so the grid doesn't flash empty.
  const [last, setLast] = useState<QueryResult | undefined>(undefined)
  if (result && result !== last) setLast(result)
  const current = result ?? last

  const total = current?.total ?? 0
  const assets = current?.items ?? []
  const hasMore = assets.length < total

  const loadMore = useCallback(() => {
    if (!isLoading && hasMore) setLimit((value) => value + BATCH_SIZE)
  }, [hasMore, isLoading])

  return {
    assets,
    total,
    hasMore,
    loadMore,
    isLoading,
    sort,
    searchQuery,
    setSort: (value: SortOption) => {
      setSortState(value)
      setLimit(BATCH_SIZE)
    },
    setSearchQuery: (value: string) => {
      setSearchQueryState(value)
      setLimit(BATCH_SIZE)
    },
  }
}
