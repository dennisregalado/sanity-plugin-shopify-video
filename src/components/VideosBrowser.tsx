import {SearchIcon} from '@sanity/icons'
import {Card, Flex, Grid, Label, Stack, Text, TextInput} from '@sanity/ui'

import useAssets from '../hooks/useAssets'
import type {VideoAssetDocument} from '../shared/types'
import PageSelector from './PageSelector'
import {SelectSortOptions} from './SelectSortOptions'
import SpinnerBox from './SpinnerBox'
import VideoInBrowser from './VideoInBrowser'

export interface VideosBrowserProps {
  onSelect?: (asset: VideoAssetDocument) => void
}

export default function VideosBrowser({onSelect}: VideosBrowserProps) {
  const {
    assets,
    total,
    page,
    pageCount,
    setPage,
    isLoading,
    searchQuery,
    setSearchQuery,
    setSort,
    sort,
  } = useAssets()

  return (
    <Stack padding={4} space={4} style={{minHeight: '50vh'}}>
      <Flex justify="space-between" align="center">
        <Flex align="center" gap={3}>
          <TextInput
            value={searchQuery}
            icon={SearchIcon}
            onInput={(e: React.FormEvent<HTMLInputElement>) =>
              setSearchQuery(e.currentTarget.value)
            }
            placeholder="Search videos"
          />
          <SelectSortOptions setSort={setSort} sort={sort} />
          <PageSelector page={page} setPage={setPage} total={pageCount} />
        </Flex>
      </Flex>
      <Stack space={3}>
        {total > 0 && (
          <Label muted>
            {total} video{total > 1 ? 's' : null}{' '}
            {searchQuery ? `matching "${searchQuery}"` : 'found'}
          </Label>
        )}
        <Grid
          gap={2}
          style={{
            gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
          }}
        >
          {assets.map((asset) => (
            <VideoInBrowser key={asset._id} asset={asset} onSelect={onSelect} />
          ))}
        </Grid>
      </Stack>
      {isLoading && <SpinnerBox />}

      {!isLoading && total === 0 && (
        <Card marginY={4} paddingX={4} paddingY={6} border radius={2} tone="transparent">
          <Text align="center" muted size={3}>
            {searchQuery ? `No videos found for "${searchQuery}"` : 'No videos in this dataset'}
          </Text>
        </Card>
      )}
    </Stack>
  )
}
