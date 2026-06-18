import {DocumentVideoIcon, SearchIcon, UploadIcon} from '@sanity/icons'
import {Button, Card, Flex, Inline, Text} from '@sanity/ui'
import {useCallback} from 'react'

import type {SetDialogState} from '../hooks/useDialogState'
import {FileInputButton, type FileInputButtonProps} from './FileInputButton'

function formatAcceptString(accept: string): string {
  return accept
    .split(',')
    .map((type) => type.trim().replace('/*', ''))
    .join(' or ')
}

interface UploadPlaceholderProps {
  setDialogState: SetDialogState
  readOnly: boolean
  hovering: boolean
  onSelect: FileInputButtonProps['onSelect']
  accept: string
}

export default function UploadPlaceholder(props: UploadPlaceholderProps) {
  const {setDialogState, readOnly, onSelect, hovering, accept} = props
  const handleBrowse = useCallback(() => setDialogState('select-video'), [setDialogState])

  return (
    <Card
      sizing="border"
      tone={readOnly ? 'transparent' : 'inherit'}
      border
      radius={2}
      paddingX={3}
      paddingY={1}
      style={hovering ? {borderColor: 'transparent'} : undefined}
    >
      <Flex
        align="center"
        justify="space-between"
        gap={4}
        direction={['column', 'column', 'row']}
        paddingY={2}
        sizing="border"
      >
        <Flex align="center" justify="flex-start" gap={2} flex={1}>
          <Text muted>
            <DocumentVideoIcon />
          </Text>
          <Text size={1} muted>
            Drag a {formatAcceptString(accept)} file here
          </Text>
        </Flex>
        <Inline space={2}>
          <FileInputButton
            accept={accept}
            mode="bleed"
            tone="default"
            icon={UploadIcon}
            text="Upload"
            onSelect={onSelect}
          />
          <Button
            mode="bleed"
            icon={SearchIcon}
            text="Select"
            onClick={handleBrowse}
            disabled={readOnly}
          />
        </Inline>
      </Flex>
    </Card>
  )
}
