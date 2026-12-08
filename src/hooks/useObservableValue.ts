import {useEffect, useState} from 'react'

/** The part of an RxJS `Observable` this hook uses, so the plugin needn't depend on `rxjs`. */
export interface Subscribable<T> {
  subscribe(observer: {next: (value: T) => void; error: (error: unknown) => void}): {
    unsubscribe: () => void
  }
}

type State<T> = {source: Subscribable<T>; value?: T; error?: unknown}

/**
 * The latest value of `source`. A new `source` starts over: loading, with no value, until it
 * emits. `null` means there is nothing to observe. Memoize `source`, or it resubscribes on every
 * render.
 *
 * Replaces `createHookFromObservableFactory` and `useDocumentValues`, which Studio v7 moved to its
 * private entries.
 */
export function useObservableValue<T>(source: Subscribable<T> | null): {
  value: T | undefined
  error: unknown
  isLoading: boolean
} {
  const [state, setState] = useState<State<T> | undefined>(undefined)

  useEffect(() => {
    if (!source) return undefined
    const subscription = source.subscribe({
      next: (value) => setState({source, value}),
      error: (error) => setState({source, error: error ?? new Error('Observable failed')}),
    })
    return () => subscription.unsubscribe()
  }, [source])

  if (!source) return {value: undefined, error: undefined, isLoading: false}
  // Still showing the previous source's state: the new one hasn't emitted yet.
  if (state?.source !== source) return {value: undefined, error: undefined, isLoading: true}
  return {value: state.value, error: state.error, isLoading: false}
}
