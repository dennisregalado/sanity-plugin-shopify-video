/**
 * The Studio's own document pane (Published / Draft chips, actions, form, footer), shown next to
 * the Videos grid. Same recipe as Presentation and sanity-plugin-visual-editor:
 * `StructureToolProvider` → `PaneLayout` → a minimal `PaneRouterContext` → `DocumentPane`.
 *
 * Studio v7 has no public way to embed a document pane, so `DocumentPane` and
 * `StructureToolProvider` come from its private structure entry (not covered by semver; check them
 * on every Studio upgrade), and the context from `sanity/_singletons`. That entry may only be
 * imported from lazily loaded code, which is why `StudioTool` loads this module with `lazy()`.
 *
 * The pane router is a small stack: reference links open the referenced document in the pane, and
 * the header's close button (the router's `BackLink`) goes back, closing the pane from the video.
 */
import {Card, Flex, Spinner} from '@sanity/ui'
import {
  forwardRef,
  type MouseEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useMemo,
  useRef,
} from 'react'
import {
  DocumentPane,
  StructureToolProvider,
} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/structure'
import {PaneRouterContext} from 'sanity/_singletons'
import {useRouter} from 'sanity/router'
import {PaneLayout} from 'sanity/structure'

type PaneParams = Record<string, string | undefined>

export type PanelEntry = {id: string; type: string; params: PaneParams}

type LinkProps = {children?: ReactNode; onClick?: (event: MouseEvent<HTMLAnchorElement>) => void}

/** An in-pane link: an anchor (the Studio styles these as buttons) that runs `action` on click. */
function paneLink<P extends object>(name: string, action: (props: P) => void) {
  const Link = forwardRef<HTMLAnchorElement, P & LinkProps>(function PaneLink(props, ref) {
    /* eslint-disable @typescript-eslint/no-unused-vars -- pulled out so they don't reach the anchor */
    const {
      children,
      onClick,
      // Router-only props the anchor must not get.
      childId: _childId,
      childType: _childType,
      childParameters: _childParameters,
      childPayload: _childPayload,
      documentId: _documentId,
      documentType: _documentType,
      parentRefPath: _parentRefPath,
      template: _template,
      params: _params,
      payload: _payload,
      searchParams: _searchParams,
      ...rest
    } = props as LinkProps & Record<string, unknown>
    /* eslint-enable @typescript-eslint/no-unused-vars */
    return (
      <a
        {...rest}
        ref={ref}
        href="#"
        onClick={(event) => {
          onClick?.(event)
          if (event.defaultPrevented) return
          event.preventDefault()
          action(props as P)
        }}
      >
        {children}
      </a>
    )
  })
  Link.displayName = name
  return Link
}

const noop = () => undefined

function queryString(params: PaneParams) {
  const defined = Object.entries(params).flatMap(([key, value]) =>
    value === undefined ? [] : [[key, value]]
  )
  return defined.length ? `?${new URLSearchParams(defined)}` : ''
}

export default function DocumentPanel({
  stack,
  onChange,
}: {
  /** Bottom first: the video's asset document, then any references opened from it. */
  stack: PanelEntry[]
  onChange: (stack: PanelEntry[]) => void
}) {
  const router = useRouter()
  const entry = stack[stack.length - 1]
  const depth = stack.length - 1

  const onParams = useCallback(
    (params: PaneParams) =>
      onChange(stack.map((item, index) => (index === depth ? {...item, params} : item))),
    [stack, depth, onChange]
  )
  const onOpen = useCallback((next: PanelEntry) => onChange([...stack, next]), [stack, onChange])
  const onBack = useCallback(() => onChange(stack.slice(0, -1)), [stack, onChange])
  // Intents the pane can't show itself (other tools) go through the Studio router.
  const onIntent = useCallback(
    (intent: string, params: Record<string, string>) => {
      if (intent === 'edit' && params.id && params.type) {
        onOpen({id: params.id, type: params.type, params: {}})
      } else {
        router.navigateIntent(intent, params)
      }
    },
    [onOpen, router]
  )

  // Links are components: keep their identity stable across renders, or every link remounts.
  const links = useRef({onOpen, onBack, onIntent})
  links.current = {onOpen, onBack, onIntent}
  const components = useMemo(
    () => ({
      BackLink: paneLink<object>('PaneBackLink', () => links.current.onBack()),
      ChildLink: paneLink<{childId: string; childType?: string}>('PaneChildLink', (props) => {
        if (props.childType) {
          links.current.onOpen({id: props.childId, type: props.childType, params: {}})
        } else {
          links.current.onIntent('edit', {id: props.childId})
        }
      }),
      ReferenceChildLink: paneLink<{documentId: string; documentType: string}>(
        'PaneReferenceChildLink',
        (props) =>
          links.current.onOpen({id: props.documentId, type: props.documentType, params: {}})
      ),
      ParameterizedLink: paneLink<object>('PaneParameterizedLink', noop),
    }),
    []
  )

  const routerValue = useMemo(
    () =>
      entry && {
        // Presentation's values: the pane is the first (and only) one in its group.
        index: 0,
        groupIndex: 0,
        siblingIndex: 0,
        payload: {},
        params: entry.params,
        hasGroupSiblings: false,
        groupLength: 1,
        routerPanesState: [],
        ...components,
        handleEditReference: (options: {id: string; type: string}) =>
          onOpen({id: options.id, type: options.type, params: {}}),
        replaceCurrent: noop,
        closeCurrent: onBack,
        closeCurrentAndAfter: onBack,
        duplicateCurrent: noop,
        setView: noop,
        setParams: onParams,
        setPayload: noop,
        navigateIntent: onIntent,
        createPathWithParams: (params: PaneParams) => queryString({...entry.params, ...params}),
      },
    [components, entry, onBack, onIntent, onOpen, onParams]
  )

  const pane = useMemo(
    () =>
      entry && {
        id: entry.id,
        type: 'document' as const,
        title: '',
        options: {id: entry.id, type: entry.type},
      },
    [entry]
  )

  if (!entry || !pane || !routerValue) return null
  return (
    <StructureToolProvider>
      <PaneLayout style={{height: '100%'}}>
        {/* The context's type is internal to `sanity/structure`; the value matches its shape. */}
        <PaneRouterContext.Provider value={routerValue as never}>
          <Suspense
            fallback={
              <Card height="fill">
                <Flex align="center" justify="center" height="fill">
                  <Spinner muted />
                </Flex>
              </Card>
            }
          >
            <DocumentPane
              // A new document is a new pane: drop the previous one's form state.
              key={`${depth}:${entry.id}`}
              paneKey="document"
              index={1}
              itemId="document"
              pane={pane as never}
            />
          </Suspense>
        </PaneRouterContext.Provider>
      </PaneLayout>
    </StructureToolProvider>
  )
}
