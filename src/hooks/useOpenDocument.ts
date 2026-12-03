import {useCallback, useContext} from 'react'
import {getPublishedId, type Path} from 'sanity'
import {useRouter} from 'sanity/router'
import {PaneRouterContext} from 'sanity/structure'

/**
 * Opens a document beside the one being edited, as a reference field does: a pane to the right in
 * Structure (the pane router's `handleEditReference`), or through the `edit` intent elsewhere.
 *
 * `parentRefPath` is the path of the reference to the document, when the field already points at
 * it. Structure warns "This reference has been removed" when the reference there doesn't match,
 * so for any other document it is left empty.
 */
export function useOpenDocument() {
  const paneRouter = useContext(PaneRouterContext)
  const {navigateIntent} = useRouter()

  return useCallback(
    (document: {_id: string; _type: string}, parentRefPath: Path = []) => {
      const id = getPublishedId(document._id)
      try {
        paneRouter.handleEditReference({
          id,
          type: document._type,
          parentRefPath,
          template: {id: document._type},
        })
      } catch {
        // Outside a Structure pane the router context is the default, which throws.
        navigateIntent('edit', {id, type: document._type})
      }
    },
    [navigateIntent, paneRouter]
  )
}
