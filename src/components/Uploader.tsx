import {ErrorOutlineIcon, SearchIcon, TrashIcon, UploadIcon} from '@sanity/icons'
import {Button, CardTone, Flex, Inline, Text, useToast} from '@sanity/ui'
import React, {useCallback, useReducer, useRef, useState} from 'react'
import type {SanityClient} from 'sanity'
import {PatchEvent, set, setIfMissing, unset} from 'sanity'

import {uploadVideoFile} from '../actions/shopifyVideo'
import {type DialogState, type SetDialogState} from '../hooks/useDialogState'
import type {
  ShopifyVideoInputProps,
  ShopifyVideoPluginConfig,
  VideoAssetDocument,
} from '../util/types'
import {FileInputButton} from './FileInputButton'
import InputBrowser from './InputBrowser'
import {UploadCard} from './Uploader.styled'
import UploadPlaceholder from './UploadPlaceholder'
import {UploadProgress} from './UploadProgress'
import VideoPlayer from './VideoPlayer'

interface Props extends Pick<ShopifyVideoInputProps, 'onChange' | 'readOnly'> {
  config: ShopifyVideoPluginConfig
  client: SanityClient
  asset: VideoAssetDocument | null | undefined
  dialogState: DialogState
  setDialogState: SetDialogState
}

interface State {
  progress: number | null
  filename?: string
  error: Error | null
}

const INITIAL_STATE: State = {
  progress: null,
  filename: undefined,
  error: null,
}

type Action =
  | {type: 'start'; filename: string}
  | {type: 'progress'; progress: number}
  | {type: 'error'; error: Error}
  | {type: 'reset'}

export default function Uploader(props: Props) {
  const toast = useToast()
  const dragEnteredEls = useRef<EventTarget[]>([])
  const [dragState, setDragState] = useState<'valid' | 'invalid' | null>(null)
  const [state, dispatch] = useReducer((prev: State, action: Action): State => {
    switch (action.type) {
      case 'start':
        return {progress: 0, filename: action.filename, error: null}
      case 'progress':
        return {...prev, progress: action.progress}
      case 'error':
        return {...INITIAL_STATE, error: action.error}
      case 'reset':
        return INITIAL_STATE
      default:
        return prev
    }
  }, INITIAL_STATE)

  const acceptMimeString = props.config.acceptedMimeTypes.join(',')

  const isInvalidFile = useCallback(
    (file: File) => {
      return !props.config.acceptedMimeTypes.some((acceptedType) => {
        const pattern = `^${acceptedType.replace('*', '.*')}$`
        return new RegExp(pattern).test(file.type)
      })
    },
    [props.config.acceptedMimeTypes]
  )

  const handleUpload = useCallback(
    async (files: FileList | File[]) => {
      if (props.readOnly) return
      const file = Array.from(files)[0]
      if (!file) return
      if (isInvalidFile(file)) {
        toast.push({
          status: 'error',
          title: `Invalid file type. Accepted types: ${props.config.acceptedMimeTypes.join(', ')}`,
        })
        return
      }
      if (props.config.maxAssetFileSize && file.size > props.config.maxAssetFileSize) {
        toast.push({
          status: 'error',
          title: 'File is too large for this video field',
        })
        return
      }

      try {
        dispatch({type: 'start', filename: file.name})
        const asset = await uploadVideoFile({
          client: props.client,
          config: props.config,
          file,
          onProgress: (progress) => dispatch({type: 'progress', progress}),
        })
        props.onChange(
          PatchEvent.from([
            setIfMissing({_type: 'shopify.video', asset: {}}),
            set({_type: 'reference', _weak: true, _ref: asset._id}, ['asset']),
          ])
        )
        dispatch({type: 'reset'})
      } catch (error) {
        dispatch({
          type: 'error',
          error: error instanceof Error ? error : new Error('Shopify video upload failed'),
        })
      }
    },
    [isInvalidFile, props, toast]
  )

  const handleDrop: React.DragEventHandler<HTMLDivElement> = (event) => {
    event.preventDefault()
    event.stopPropagation()
    setDragState(null)
    if (props.readOnly) return
    if (dragState === 'invalid') {
      toast.push({status: 'error', title: 'Invalid file type'})
      return
    }
    handleUpload(event.dataTransfer.files)
  }

  const handleDragOver: React.DragEventHandler<HTMLDivElement> = (event) => {
    event.preventDefault()
    event.stopPropagation()
  }

  const handleDragEnter: React.DragEventHandler<HTMLDivElement> = (event) => {
    event.stopPropagation()
    dragEnteredEls.current.push(event.target)
    const type = event.dataTransfer.items?.[0]?.type || ''
    const isValidType = props.config.acceptedMimeTypes.some((acceptedType) => {
      const pattern = `^${acceptedType.replace('*', '.*')}$`
      return new RegExp(pattern).test(type)
    })
    setDragState(isValidType ? 'valid' : 'invalid')
  }

  const handleDragLeave: React.DragEventHandler<HTMLDivElement> = (event) => {
    event.stopPropagation()
    const idx = dragEnteredEls.current.indexOf(event.target)
    if (idx > -1) dragEnteredEls.current.splice(idx, 1)
    if (dragEnteredEls.current.length === 0) setDragState(null)
  }

  const handleRemove = useCallback(() => {
    props.onChange(PatchEvent.from([unset(['asset'])]))
  }, [props])

  if (state.error) {
    return (
      <Flex gap={3} direction="column" justify="center" align="center" padding={4}>
        <Text size={5} muted>
          <ErrorOutlineIcon />
        </Text>
        <Text>Something went wrong</Text>
        <Text size={1} muted weight="semibold" style={{textAlign: 'center'}}>
          {state.error.message}
        </Text>
        <Button text="Upload another file" onClick={() => dispatch({type: 'reset'})} />
      </Flex>
    )
  }

  if (state.progress !== null) {
    return <UploadProgress progress={state.progress} filename={state.filename} text="Uploading" />
  }

  let tone: CardTone | undefined
  if (dragState) tone = dragState === 'valid' ? 'positive' : 'critical'

  return (
    <>
      <UploadCard
        tone={tone}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDragEnter={handleDragEnter}
        onPaste={() => undefined}
      >
        {props.asset ? (
          <VideoPlayer asset={props.asset}>
            {!props.readOnly && (
              <Flex justify="flex-end" padding={2}>
                <Inline space={2}>
                  <FileInputButton
                    accept={acceptMimeString}
                    mode="bleed"
                    icon={UploadIcon}
                    text="Replace"
                    onSelect={handleUpload}
                  />
                  <Button
                    mode="bleed"
                    icon={SearchIcon}
                    text="Select"
                    onClick={() => props.setDialogState('select-video')}
                  />
                  <Button
                    mode="bleed"
                    tone="critical"
                    icon={TrashIcon}
                    text="Remove"
                    onClick={handleRemove}
                  />
                </Inline>
              </Flex>
            )}
          </VideoPlayer>
        ) : (
          <UploadPlaceholder
            accept={acceptMimeString}
            hovering={dragState !== null}
            onSelect={handleUpload}
            readOnly={!!props.readOnly}
            setDialogState={props.setDialogState}
          />
        )}
      </UploadCard>
      {props.dialogState === 'select-video' && (
        <InputBrowser
          asset={props.asset}
          config={props.config}
          onChange={props.onChange}
          setDialogState={props.setDialogState}
        />
      )}
    </>
  )
}
