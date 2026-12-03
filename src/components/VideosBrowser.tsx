import {SearchIcon} from '@sanity/icons/Search'
import {Box, Card, Flex, Skeleton, Text, TextInput, TextSkeleton} from '@sanity/ui'
import {useVirtualizer} from '@tanstack/react-virtual'
import {useEffect, useLayoutEffect, useRef, useState} from 'react'

import useAssets from '../hooks/useAssets'
import {getVideoAspectRatio} from '../shared/sources'
import type {VideoAssetDocument} from '../shared/types'
import {THUMBNAIL_ASPECT_RATIO} from '../util/constants'
import {SelectSortOptions} from './SelectSortOptions'
import VideoInBrowser from './VideoInBrowser'

/** Gap between columns and between cards, in px. */
const GAP = 12
/** Columns are at least this wide; more fit as the pane grows. */
const MIN_COLUMN_WIDTH = 240
/** Side padding of the scroll area. */
const PADDING = 16
/** Placeholder shapes while loading: a mix of portrait, square and landscape, like real videos. */
const SKELETON_RATIOS = [9 / 16, 16 / 9, 4 / 5, 1, 16 / 9, 3 / 4, 9 / 16, 4 / 3]

export interface VideosBrowserProps {
  onSelect?: (asset: VideoAssetDocument) => void
  /** Videos tool: open a video's document next to the grid. */
  onOpen?: (asset: VideoAssetDocument) => void
  /** The video whose document is open, highlighted in the grid. */
  selectedId?: string
  /** Height of the whole browser. The grid scrolls inside it. */
  height?: string
}

export default function VideosBrowser({
  onSelect,
  onOpen,
  selectedId,
  height = '100%',
}: VideosBrowserProps) {
  const {assets, total, hasMore, loadMore, isLoading, searchQuery, setSearchQuery, setSort, sort} =
    useAssets()

  return (
    <Flex direction="column" style={{height, minHeight: 0}}>
      {/* One row, like a Structure list pane's toolbar: search, count, sort. */}
      <Card borderBottom paddingX={3} paddingY={2}>
        <Flex align="center" gap={2}>
          <Box flex={1}>
            <TextInput
              value={searchQuery}
              icon={SearchIcon}
              fontSize={1}
              radius={2}
              clearButton={Boolean(searchQuery)}
              onClear={() => setSearchQuery('')}
              onInput={(e: React.FormEvent<HTMLInputElement>) =>
                setSearchQuery(e.currentTarget.value)
              }
              placeholder="Search videos"
            />
          </Box>
          {isLoading && total === 0 ? (
            <TextSkeleton animated size={1} style={{width: 64}} />
          ) : (
            <Text size={1} muted style={{whiteSpace: 'nowrap'}}>
              {total} video{total === 1 ? '' : 's'}
            </Text>
          )}
          <SelectSortOptions setSort={setSort} sort={sort} />
        </Flex>
      </Card>

      {!isLoading && total === 0 ? (
        <Box padding={3}>
          <Card paddingX={4} paddingY={6} border radius={2} tone="transparent">
            <Text align="center" muted size={3}>
              {searchQuery ? `No videos found for "${searchQuery}"` : 'No videos in this dataset'}
            </Text>
          </Card>
        </Box>
      ) : (
        // A fresh grid per search and sort, so lanes are laid out from scratch.
        <MasonryGrid
          key={`${sort}|${searchQuery}`}
          assets={assets}
          hasMore={hasMore}
          isLoading={isLoading}
          loadMore={loadMore}
          onSelect={onSelect}
          onOpen={onOpen}
          selectedId={selectedId}
        />
      )}
    </Flex>
  )
}

function MasonryGrid({
  assets,
  hasMore,
  isLoading,
  loadMore,
  onSelect,
  onOpen,
  selectedId,
}: {
  assets: VideoAssetDocument[]
  hasMore: boolean
  isLoading: boolean
  loadMore: () => void
  onSelect?: (asset: VideoAssetDocument) => void
  onOpen?: (asset: VideoAssetDocument) => void
  selectedId?: string
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element) return undefined
    setWidth(element.clientWidth - PADDING * 2)
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const lanes = Math.max(1, Math.floor((width + GAP) / (MIN_COLUMN_WIDTH + GAP)))
  const columnWidth = width > 0 ? (width - GAP * (lanes - 1)) / lanes : MIN_COLUMN_WIDTH

  // Skeleton cards after the videos: a few rows while the first batch loads, then one per column
  // while there are more to load.
  let skeletons = 0
  if (isLoading && assets.length === 0) skeletons = lanes * 4
  else if (hasMore) skeletons = lanes

  const virtualizer = useVirtualizer({
    count: assets.length + skeletons,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => assets[index]?._id ?? `skeleton-${index - assets.length}`,
    // Exact, not a guess: every card is its video's aspect ratio at the column width.
    estimateSize: (index) =>
      columnWidth /
      (index < assets.length
        ? (getVideoAspectRatio(assets[index]?.video) ?? THUMBNAIL_ASPECT_RATIO)
        : SKELETON_RATIOS[index % SKELETON_RATIOS.length]),
    lanes,
    gap: GAP,
    paddingStart: GAP,
    paddingEnd: PADDING,
    overscan: 1,
    // Sizes are exact, so the shortest-column assignment can be made from them up front.
    laneAssignmentMode: 'estimate',
  })

  // Card heights scale with the column width.
  useEffect(() => {
    virtualizer.measure()
  }, [virtualizer, columnWidth])

  const items = virtualizer.getVirtualItems()
  const lastRendered = items.length ? items[items.length - 1].index : -1

  // Infinite scroll: load the next batch when the last rendered cards near the end of the list.
  useEffect(() => {
    if (hasMore && !isLoading && lastRendered >= assets.length - lanes * 3) loadMore()
  }, [assets.length, hasMore, isLoading, lanes, lastRendered, loadMore])

  return (
    <div
      ref={scrollRef}
      style={{flex: 1, minHeight: 0, overflowY: 'auto', paddingInline: PADDING, contain: 'strict'}}
    >
      <div style={{position: 'relative', width: '100%', height: virtualizer.getTotalSize()}}>
        {items.map((item) => {
          const asset = assets[item.index]
          return (
            <div
              key={item.key}
              style={{
                position: 'absolute',
                top: 0,
                left: item.lane * (columnWidth + GAP),
                width: columnWidth,
                height: item.size,
                transform: `translateY(${item.start}px)`,
              }}
            >
              {asset ? (
                <VideoInBrowser
                  asset={asset}
                  onSelect={onSelect}
                  onOpen={onOpen}
                  selected={asset._id === selectedId}
                />
              ) : (
                <Skeleton animated radius={2} style={{width: '100%', height: '100%'}} />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
