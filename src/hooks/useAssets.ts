import {useMemo, useState} from 'react'
import {createHookFromObservableFactory, type DocumentStore, useDocumentStore} from 'sanity'

import {VIDEO_ASSET_TYPE} from '../shared/constants'
import type {VideoAssetDocument} from '../shared/types'
import {createSearchFilter} from '../util/createSearchFilter'
import {SANITY_API_VERSION} from './useClient'

export const ASSET_SORT_OPTIONS = {
  createdDesc: {groq: '_createdAt desc', label: 'Newest first'},
  createdAsc: {groq: '_createdAt asc', label: 'First created (oldest)'},
  filenameAsc: {groq: 'filename asc', label: 'By filename (A-Z)'},
  filenameDesc: {groq: 'filename desc', label: 'By filename (Z-A)'},
}

export type SortOption = keyof typeof ASSET_SORT_OPTIONS

export const PAGE_SIZE = 20

interface QueryInput {
  documentStore: DocumentStore
  sort: SortOption
  searchQuery: string
  page: number
}

interface QueryResult {
  total: number
  items: VideoAssetDocument[]
}

const useAssetPage = createHookFromObservableFactory<QueryResult, QueryInput>(
  ({documentStore, sort, searchQuery, page}) => {
    const search = createSearchFilter(searchQuery)
    const filter = [
      `_type == "${VIDEO_ASSET_TYPE}"`,
      `!(_id in path("drafts.**"))`,
      ...search.filter,
    ].join(' && ')
    const start = page * PAGE_SIZE

    // Count and slice on the server, so the browser never loads every asset.
    return documentStore.listenQuery(
      /* groq */ `{
        "total": count(*[${filter}]),
        "items": *[${filter}] | order(${ASSET_SORT_OPTIONS[sort].groq}) [${start}...${start + PAGE_SIZE}]
      }`,
      search.params,
      {apiVersion: SANITY_API_VERSION}
    )
  }
)

export default function useAssets() {
  const documentStore = useDocumentStore()
  const [sort, setSort] = useState<SortOption>('createdDesc')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)

  const [result, isLoading] = useAssetPage(
    useMemo(
      () => ({documentStore, sort, searchQuery, page}),
      [documentStore, sort, searchQuery, page]
    )
  )

  const total = result?.total ?? 0

  return {
    assets: result?.items ?? [],
    total,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    page,
    setPage,
    isLoading,
    sort,
    searchQuery,
    setSort: (value: SortOption) => {
      setSort(value)
      setPage(0)
    },
    setSearchQuery: (value: string) => {
      setSearchQuery(value)
      setPage(0)
    },
  }
}
