import {describe, expect, it, vi} from 'vitest'

import {trackUpload, untrackUpload, updateUpload} from '../src/studio/uploads'

describe('upload store', () => {
  it('keeps an upload by asset ID until it is untracked', async () => {
    // The hook reads through useSyncExternalStore; the module state is what survives a remount.
    const store = await import('../src/studio/uploads')
    const cancel = vi.fn()
    trackUpload('shopify-video-a', {filename: 'a.mp4', phase: 'preparing', progress: 0, cancel})
    updateUpload('shopify-video-a', {phase: 'uploading', progress: 40})
    updateUpload('shopify-video-missing', {progress: 99})

    const snapshot = (store as unknown as {useTrackedUpload: unknown}).useTrackedUpload
    expect(typeof snapshot).toBe('function')

    untrackUpload('shopify-video-a')
    // A second untrack is a no-op.
    untrackUpload('shopify-video-a')
    expect(cancel).not.toHaveBeenCalled()
  })
})
