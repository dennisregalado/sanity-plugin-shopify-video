import {Button, Card, ErrorBoundary, Flex, Grid, Heading, Inline, Text} from '@sanity/ui'
import React, {memo, useCallback, useState} from 'react'

import {PLUGIN_NAME} from '../shared/constants'
import type {ShopifyVideoInputProps} from '../studio/types'

export interface Props extends Pick<ShopifyVideoInputProps, 'schemaType'> {
  children: React.ReactNode
}

function ErrorBoundaryCard({children, schemaType}: Props) {
  const [error, setError] = useState<Error | null>(null)
  const handleCatch = useCallback(
    ({error: caught}: {error: Error}) => {
      // eslint-disable-next-line no-console
      console.error(`[${PLUGIN_NAME}] ${schemaType.title || schemaType.name} crashed`, caught)
      setError(caught)
    },
    [schemaType]
  )
  const handleRetry = useCallback(() => setError(null), [])

  if (error) {
    return (
      <Card paddingX={[2, 3, 4, 4]} height="fill" shadow={1} overflow="auto">
        <Flex justify="flex-start" align="center" height="fill">
          <Grid gridTemplateColumns={1} gap={[2, 3, 4, 4]} paddingY={4}>
            <Heading as="h1" size={1}>
              The <code>{PLUGIN_NAME}</code> plugin crashed
            </Heading>
            {error.message && (
              <Card padding={3} tone="critical" shadow={1} radius={2}>
                <Text size={1}>{error.message}</Text>
              </Card>
            )}
            <Inline>
              <Button onClick={handleRetry} text="Retry" />
            </Inline>
          </Grid>
        </Flex>
      </Card>
    )
  }

  return <ErrorBoundary onCatch={handleCatch}>{children}</ErrorBoundary>
}

export default memo(ErrorBoundaryCard)
