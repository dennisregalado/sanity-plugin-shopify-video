import type {SanityClient} from '@sanity/client'

import {UPLOAD_TICKET_TYPE, uploadTicketId} from '../shared/constants'
import type {UploadTicketDocument, VideoAssetDocument} from '../shared/types'

/** The few Content Lake operations the function needs. Swapped for an in-memory fake in tests. */
export interface AssetStore {
  /**
   * Atomically moves an asset into a working status. Returns false when another invocation
   * changed the document first (revision mismatch), in which case this invocation should stop.
   */
  claim(id: string, rev: string | undefined, set: Partial<VideoAssetDocument>): Promise<boolean>
  update(
    id: string,
    set: Partial<VideoAssetDocument>,
    unset?: (keyof VideoAssetDocument)[]
  ): Promise<void>
  getTicket(assetId: string): Promise<UploadTicketDocument | null>
  putTicket(ticket: Omit<UploadTicketDocument, '_id' | '_type'>): Promise<void>
  deleteTicket(assetId: string): Promise<void>
}

export function createSanityAssetStore(client: SanityClient): AssetStore {
  return {
    async claim(id, rev, set) {
      const patch = client.patch(id).set(set)
      try {
        await (rev ? patch.ifRevisionId(rev) : patch).commit({visibility: 'sync'})
        return true
      } catch (error) {
        if ((error as {statusCode?: number}).statusCode === 409) return false
        throw error
      }
    },

    async update(id, set, unset = []) {
      let patch = client.patch(id).set(set)
      if (unset.length) patch = patch.unset(unset as string[])
      await patch.commit({visibility: 'sync'})
    },

    async getTicket(assetId) {
      return (await client.getDocument<UploadTicketDocument>(uploadTicketId(assetId))) ?? null
    },

    async putTicket(ticket) {
      await client.createOrReplace({
        ...ticket,
        _id: uploadTicketId(ticket.assetId),
        _type: UPLOAD_TICKET_TYPE,
      })
    },

    async deleteTicket(assetId) {
      await client.delete(uploadTicketId(assetId))
    },
  }
}
