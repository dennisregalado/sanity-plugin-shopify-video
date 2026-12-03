import {type CardTone, Stack} from '@sanity/ui'
import {useToast} from '@sanity/ui/toast'
import React, {useCallback, useReducer, useRef, useState} from 'react'
import type {SanityClient} from 'sanity'
import {PatchEvent, set, setIfMissing, unset} from 'sanity'

import {useResyncAsset} from '../hooks/useAssetActions'
import {type DialogState, type SetDialogState} from '../hooks/useDialogState'
import {useOpenDocument} from '../hooks/useOpenDocument'
import {isBusyStatus, VIDEO_FIELD_TYPE} from '../shared/constants'
import type {VideoAssetDocument} from '../shared/types'
import type {ShopifyVideoInputProps, ShopifyVideoPluginConfig} from '../studio/types'
import {UploadCancelledError, type UploadPhase, uploadVideo} from '../studio/upload'
import {trackUpload, untrackUpload, updateUpload, useTrackedUpload} from '../studio/uploads'
import {getFileMimeType, isAcceptedMimeType} from '../util/mimeTypes'
import AssetStatus from './AssetStatus'
import FieldVideoCard from './FieldVideoCard'
import InputBrowser from './InputBrowser'
import {UploadCard} from './Uploader.styled'
import UploadPlaceholder from './UploadPlaceholder'
import {UploadProgress} from './UploadProgress'

interface Props extends Pick<ShopifyVideoInputProps, 'onChange' | 'readOnly' | 'path'> {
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
  const openDocument = useOpenDocument()

  // Not aborted on unmount: setting the reference can create the document and remount the form.
  // The upload carries on, and the remounted field picks up its progress from the store.
  const tracked = useTrackedUpload(asset?._id)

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
      let assetId: string | undefined
      dispatch({type: 'start', filename: file.name})

      try {
        await uploadVideo({
          client,
          file,
          functionTimeoutMs: config.functionTimeoutMs,
          signal: controller.signal,
          onAssetCreated: (createdId) => {
            assetId = createdId
            trackUpload(createdId, {
              filename: file.name,
              phase: 'preparing',
              progress: 0,
              cancel: () => controller.abort(),
            })
            dispatch({type: 'created', assetId: createdId})
            setAssetReference(createdId)
          },
          onPhase: (phase) => {
            dispatch({type: 'phase', phase})
            if (assetId) updateUpload(assetId, {phase})
          },
          onProgress: (progress) => {
            dispatch({type: 'progress', progress})
            if (assetId) updateUpload(assetId, {progress})
          },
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
        if (assetId) untrackUpload(assetId)
        dispatch({type: 'reset'})
      }
    },
    [asset?._id, client, config, onChange, readOnly, setAssetReference, toast, upload.phase]
  )

  const handleCancel = useCallback(() => {
    if (abortRef.current) abortRef.current.abort()
    else tracked?.cancel()
  }, [tracked])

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

  // Empties the whole field, as the Mux input's "Clear field".
  const handleClear = useCallback(() => {
    onChange(PatchEvent.from([unset()]))
  }, [onChange])

  const handleResync = useCallback(() => {
    if (asset) resync(asset)
  }, [asset, resync])

  // This instance's upload, or one a previous mount of this field started.
  const active = upload.phase
    ? {phase: upload.phase, progress: upload.progress, filename: upload.filename}
    : tracked
  if (active) {
    let progress = 0
    if (active.phase === 'uploading') progress = active.progress
    if (active.phase === 'finishing') progress = 100
    return (
      <UploadProgress
        progress={progress}
        filename={active.filename}
        text={PHASE_TEXT[active.phase]}
        onCancel={active.phase === 'finishing' ? undefined : handleCancel}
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
        onPaste={(event) => {
          const files = event.clipboardData?.files
          if (files?.length) handleUpload(files)
        }}
      >
        {asset ? (
          <Stack gap={2}>
            <AssetStatus
              asset={asset}
              uploadingHere={Boolean(tracked) || upload.assetId === asset._id}
              onResync={readOnly ? undefined : handleResync}
              isResyncing={isRequesting}
            />
            <FieldVideoCard
              key={asset._id}
              asset={asset}
              readOnly={readOnly}
              accept={acceptMimeString}
              onView={() => openDocument(asset, [...props.path, 'asset'])}
              onBrowse={() => props.setDialogState('select-video')}
              onUpload={handleUpload}
              onResync={handleResync}
              canResync={
                !readOnly &&
                !isRequesting &&
                Boolean(asset.shopifyFileId) &&
                !isBusyStatus(asset.status)
              }
              onClear={handleClear}
            />
          </Stack>
        ) : (
          <UploadPlaceholder
            accept={acceptMimeString}
            dragState={dragState}
            onSelect={handleUpload}
            readOnly={!!readOnly}
            setDialogState={props.setDialogState}
          />
        )}
      </UploadCard>
      {props.dialogState === 'select-video' && (
        <InputBrowser
          asset={asset}
          onChange={onChange}
          path={props.path}
          setDialogState={props.setDialogState}
        />
      )}
    </>
  )
}
