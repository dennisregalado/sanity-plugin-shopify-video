import {useCallback, useSyncExternalStore} from 'react'

import type {UploadPhase} from './upload'

/** An upload in progress, tracked by its asset ID. */
export interface TrackedUpload {
  filename: string
  phase: UploadPhase
  progress: number
  cancel: () => void
}

/**
 * In-flight uploads live outside React. Setting the field's reference can create the document
 * (a new singleton or a first edit), and the Studio then remounts the form: the upload must keep
 * going and the remounted field must keep showing its progress.
 */
const uploads = new Map<string, TrackedUpload>()
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

export function trackUpload(assetId: string, upload: TrackedUpload) {
  uploads.set(assetId, upload)
  emit()
}

export function updateUpload(assetId: string, patch: Partial<TrackedUpload>) {
  const current = uploads.get(assetId)
  if (!current) return
  uploads.set(assetId, {...current, ...patch})
  emit()
}

export function untrackUpload(assetId: string) {
  if (uploads.delete(assetId)) emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The upload in progress for an asset, if this Studio tab is uploading it. */
export function useTrackedUpload(assetId: string | undefined): TrackedUpload | undefined {
  const getSnapshot = useCallback(() => (assetId ? uploads.get(assetId) : undefined), [assetId])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/** Whether this Studio tab is uploading the file for an asset (outside React). */
export function isUploading(assetId: string): boolean {
  return uploads.has(assetId)
}
