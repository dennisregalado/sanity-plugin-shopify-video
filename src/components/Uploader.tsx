import {SearchIcon, TrashIcon, UploadIcon} from '@sanity/icons'
import {Button, CardTone, Flex, Inline, Stack, useToast} from '@sanity/ui'
import React, {useCallback, useEffect, useReducer, useRef, useState} from 'react'
import type {SanityClient} from 'sanity'
import {PatchEvent, set, setIfMissing, unset} from 'sanity'

import {useResyncAsset} from '../hooks/useAssetActions'
import {type DialogState, type SetDialogState} from '../hooks/useDialogState'
import {VIDEO_FIELD_TYPE} from '../shared/constants'
import type {VideoAssetDocument} from '../shared/types'
import type {ShopifyVideoInputProps, ShopifyVideoPluginConfig} from '../studio/types'
import {UploadCancelledError, type UploadPhase, uploadVideo} from '../studio/upload'
import {getFileMimeType, isAcceptedMimeType} from '../util/mimeTypes'
import AssetStatus from './AssetStatus'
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

interface UploadState {
  phase: UploadPhase | null
  progress: number
  filename?: string
  assetId?: string
}

const IDLE: UploadState = {phase: null, progress: 0}

type Action =
  | {type: 'start'; filename: string}
  | {type: 'created'; assetId: string}
  | {type: 'phase'; phase: UploadPhase}
  | {type: 'progress'; progress: number}
  | {type: 'reset'}

function reducer(state: UploadState, action: Action): UploadState {
  switch (action.type) {
    case 'start':
      return {phase: 'preparing', progress: 0, filename: action.filename}
    case 'created':
      return {...state, assetId: action.assetId}
    case 'phase':
      return {...state, phase: action.phase}
    case 'progress':
      return {...state, progress: action.progress}
    case 'reset':
      return IDLE
    default:
      return state
  }
}

const PHASE_TEXT: Record<UploadPhase, string> = {
  preparing: 'Preparing',
  uploading: 'Uploading',
  finishing: 'Finishing',
}

export default function Uploader(props: Props) {
  const {client, config, onChange, readOnly, asset} = props
  const toast = useToast()
  const dragEnteredEls = useRef<EventTarget[]>([])
  const abortRef = useRef<AbortController | null>(null)
  const [dragState, setDragState] = useState<'valid' | 'invalid' | null>(null)
  const [upload, dispatch] = useReducer(reducer, IDLE)
  const {resync, isRequesting} = useResyncAsset()

  // Abort an in-flight upload when the field unmounts.
  useEffect(() => () => abortRef.current?.abort(), [])

  const acceptMimeString = config.acceptedMimeTypes.join(',')

  const setAssetReference = useCallback(
    (assetId: string) =>
      onChange(
        PatchEvent.from([
          setIfMissing({_type: VIDEO_FIELD_TYPE}),
          set({_type: 'reference', _weak: true, _ref: assetId}, ['asset']),
        ])
      ),
    [onChange]
  )

  const handleUpload = useCallback(
    async (files: FileList | File[]) => {
      if (readOnly || upload.phase) return
      const file = Array.from(files)[0]
      if (!file) return
      if (!isAcceptedMimeType(getFileMimeType(file), config.acceptedMimeTypes)) {
        toast.push({
          status: 'error',
          title: `Invalid file type. Accepted types: ${config.acceptedMimeTypes.join(', ')}`,
        })
        return
      }
      if (config.maxAssetFileSize && file.size > config.maxAssetFileSize) {
        toast.push({status: 'error', title: 'File is too large for this video field'})
        return
      }

      const controller = new AbortController()
      abortRef.current = controller
      const previousRef = asset?._id
      dispatch({type: 'start', filename: file.name})

      try {
        await uploadVideo({
          client,
          file,
          functionTimeoutMs: config.functionTimeoutMs,
          signal: controller.signal,
          onAssetCreated: (assetId) => {
            dispatch({type: 'created', assetId})
            setAssetReference(assetId)
          },
          onPhase: (phase) => dispatch({type: 'phase', phase}),
          onProgress: (progress) => dispatch({type: 'progress', progress}),
        })
      } catch (error) {
        if (error instanceof UploadCancelledError) {
          // Restore whatever the field pointed at before this upload.
          onChange(
            PatchEvent.from(
              previousRef
                ? [set({_type: 'reference', _weak: true, _ref: previousRef}, ['asset'])]
                : [unset(['asset'])]
            )
          )
        } else {
          toast.push({
            status: 'error',
            title: 'Shopify video upload failed',
            description: error instanceof Error ? error.message : undefined,
          })
        }
      } finally {
        abortRef.current = null
        dispatch({type: 'reset'})
      }
    },
    [asset?._id, client, config, onChange, readOnly, setAssetReference, toast, upload.phase]
  )

  const handleCancel = useCallback(() => abortRef.current?.abort(), [])

  const handleDrop: React.DragEventHandler<HTMLDivElement> = (event) => {
    event.preventDefault()
    event.stopPropagation()
    setDragState(null)
    if (readOnly) return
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
    setDragState(isAcceptedMimeType(type, config.acceptedMimeTypes) ? 'valid' : 'invalid')
  }

  const handleDragLeave: React.DragEventHandler<HTMLDivElement> = (event) => {
    event.stopPropagation()
    const idx = dragEnteredEls.current.indexOf(event.target)
    if (idx > -1) dragEnteredEls.current.splice(idx, 1)
    if (dragEnteredEls.current.length === 0) setDragState(null)
  }

  const handleRemove = useCallback(() => {
    onChange(PatchEvent.from([unset(['asset'])]))
  }, [onChange])

  const handleResync = useCallback(() => {
    if (asset) resync(asset)
  }, [asset, resync])

  if (upload.phase) {
    let progress = 0
    if (upload.phase === 'uploading') progress = upload.progress
    if (upload.phase === 'finishing') progress = 100
    return (
      <UploadProgress
        progress={progress}
        filename={upload.filename}
        text={PHASE_TEXT[upload.phase]}
        onCancel={upload.phase === 'finishing' ? undefined : handleCancel}
      />
    )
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
        {asset ? (
          <Stack space={2}>
            <AssetStatus
              asset={asset}
              isUploadingHere={upload.assetId === asset._id}
              onResync={readOnly ? undefined : handleResync}
              isResyncing={isRequesting}
            />
            <VideoPlayer asset={asset}>
              {!readOnly && (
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
          </Stack>
        ) : (
          <UploadPlaceholder
            accept={acceptMimeString}
            hovering={dragState !== null}
            onSelect={handleUpload}
            readOnly={!!readOnly}
            setDialogState={props.setDialogState}
          />
        )}
      </UploadCard>
      {props.dialogState === 'select-video' && (
        <InputBrowser asset={asset} onChange={onChange} setDialogState={props.setDialogState} />
      )}
    </>
  )
}
