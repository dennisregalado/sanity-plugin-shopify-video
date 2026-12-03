import {type DurableOperations, UnrecoverableError} from '@sanity/functions'

import {ShopifyError} from './shopify'

/**
 * The durable operations the workflow uses. Production maps these onto Sanity durable function
 * steps; tests use the inline implementation below.
 */
export interface WorkflowSteps {
  /** Runs a side effect once. On replay, the recorded result is returned instead. */
  run<T>(name: string, handler: () => Promise<T>): Promise<T>
  /**
   * Calls `poll` until `next` says to stop. Between polls the function is suspended, so long
   * waits cost nothing and are not limited by the function timeout.
   */
  waitForCondition<T>(
    name: string,
    options: {
      initial: T
      poll: (state: T) => Promise<T>
      /** Return the delay before the next poll in milliseconds, or `null` to stop. */
      next: (state: T, attempt: number) => number | null
    }
  ): Promise<T>
}

/** Errors that a retry could fix: throttling, Shopify/Sanity 5xx, network failures. */
export function isRetryableError(error: unknown): boolean {
  if (error instanceof ShopifyError) return Boolean(error.options.retryable)
  const statusCode = (error as {statusCode?: number} | null)?.statusCode
  if (typeof statusCode === 'number') return statusCode === 429 || statusCode >= 500
  // fetch() rejects with a TypeError on network failures.
  return error instanceof TypeError
}

const STEP_RETRY = {maxAttempts: 4, delay: {seconds: 10}}

export function createDurableSteps(step: DurableOperations): WorkflowSteps {
  return {
    run(name, handler) {
      return step.run({
        name,
        retry: STEP_RETRY,
        handler: async () => {
          try {
            return await handler()
          } catch (error) {
            if (isRetryableError(error)) throw error
            // Don't burn retries on errors that will fail the same way every time.
            throw new UnrecoverableError(error instanceof Error ? error.message : String(error))
          }
        },
      })
    },

    waitForCondition(name, {initial, poll, next}) {
      return step.waitForCondition({
        name,
        initial,
        poller: (state) => poll(state),
        next: (state, {attempt}) => {
          const delayMs = next(state, attempt)
          if (delayMs === null) return {shouldRetry: false}
          return {shouldRetry: true, delay: {seconds: Math.max(1, Math.round(delayMs / 1000))}}
        },
      })
    },
  }
}

/** Runs steps directly, sleeping between polls. Used by tests. */
export function createInlineSteps(
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
): WorkflowSteps {
  return {
    run: (_name, handler) => handler(),
    async waitForCondition(_name, {initial, poll, next}) {
      let state = initial
      for (let attempt = 1; ; attempt++) {
        state = await poll(state)
        const delayMs = next(state, attempt)
        if (delayMs === null) return state
        await sleep(delayMs)
      }
    },
  }
}
