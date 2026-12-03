import {AccessDeniedIcon} from '@sanity/icons/AccessDenied'
import {DocumentVideoIcon} from '@sanity/icons/DocumentVideo'
import {ReadOnlyIcon} from '@sanity/icons/ReadOnly'
import {SearchIcon} from '@sanity/icons/Search'
import {UploadIcon} from '@sanity/icons/Upload'
import {Button, Card, Flex, Text} from '@sanity/ui'
import {useCallback} from 'react'

import type {SetDialogState} from '../hooks/useDialogState'
import {FileInputButton, type FileInputButtonProps} from './FileInputButton'

interface UploadPlaceholderProps {
  setDialogState: SetDialogState
  readOnly: boolean
  /** A file being dragged over the field: one it accepts, or not. */
  dragState: 'valid' | 'invalid' | null
  onSelect: FileInputButtonProps['onSelect']
  accept: string
}

/** The empty field, laid out as the Studio's own image and file inputs. */
export default function UploadPlaceholder(props: UploadPlaceholderProps) {
  const {setDialogState, readOnly, onSelect, dragState, accept} = props
  const handleBrowse = useCallback(() => setDialogState('select-video'), [setDialogState])

  let icon = <DocumentVideoIcon />
  let message = 'Drag or paste video here'
  if (readOnly) {
    icon = <ReadOnlyIcon />
    message = 'Read only'
  } else if (dragState === 'invalid') {
    icon = <AccessDeniedIcon />
    message = "Can't upload this file here"
  } else if (dragState === 'valid') {
    message = 'Drop to upload video'
  }

  return (
    <Card tone={readOnly ? 'transparent' : 'inherit'} border paddingX={3} paddingY={2} radius={2}>
      <Flex align="center" justify="space-between" gap={4} wrap="wrap">
        <Flex align="center" gap={3} paddingLeft={1} flex={1} style={{pointerEvents: 'none'}}>
          {/* The Studio's `Icon size={1}`: a 21px icon pulled in by -0.375rem, in the muted color. */}
          <Flex style={{margin: '-0.375rem', color: 'var(--card-muted-fg-color)', fontSize: 21}}>
            {icon}
          </Flex>
          <Text size={1} muted>
            {message}
          </Text>
        </Flex>
        <Flex align="center" justify="center" gap={1} wrap="wrap">
          <FileInputButton
            accept={accept}
            mode="bleed"
            tone="default"
            padding={2}
            gap={2}
            icon={UploadIcon}
            text="Upload"
            onSelect={onSelect}
            disabled={readOnly}
          />
          {/* The Studio's own buttons here: 8px padding, 8px between icon and text. */}
          <Button
            mode="bleed"
            padding={2}
            gap={2}
            icon={SearchIcon}
            text="Select"
            onClick={handleBrowse}
            disabled={readOnly}
          />
        </Flex>
      </Flex>
    </Card>
  )
}
