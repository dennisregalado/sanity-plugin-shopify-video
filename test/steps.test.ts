import {type DurableOperations, UnrecoverableError} from '@sanity/functions'
import {describe, expect, it} from 'vitest'

import {ShopifyError} from '../src/function/shopify'
import {createDurableSteps, isRetryableError} from '../src/function/steps'

function fakeDurableOperations() {
  const calls: {op: string; args: Record<string, unknown>}[] = []
  const step = {
    async run(args: {handler: (ctx: {attempt: number}) => Promise<unknown>}) {
      calls.push({op: 'run', args})
      return args.handler({attempt: 1})
    },
    async waitForCondition(args: {
      initial: unknown
      poller: (state: unknown, ctx: {attempt: number}) => Promise<unknown>
      next: (state: unknown, ctx: {attempt: number}) => unknown
    }) {
      calls.push({op: 'waitForCondition', args})
      const state = await args.poller(args.initial, {attempt: 1})
      return {state, decision: args.next(state, {attempt: 1})}
    },
  }
  return {step: step as unknown as DurableOperations, calls}
}

describe('createDurableSteps', () => {
  it('runs steps with a retry strategy', async () => {
    const {step, calls} = fakeDurableOperations()

    await expect(createDurableSteps(step).run('claim', async () => true)).resolves.toBe(true)
    expect(calls[0].args).toMatchObject({
      name: 'claim',
      retry: {maxAttempts: 4, delay: {seconds: 10}},
    })
  })

  it('turns non-retryable errors into UnrecoverableError', async () => {
    const {step} = fakeDurableOperations()
    const steps = createDurableSteps(step)

    const fatal = steps.run('x', async () => {
      throw new ShopifyError('fileCreate: invalid file')
    })
    await expect(fatal).rejects.toBeInstanceOf(UnrecoverableError)
    await expect(fatal).rejects.toThrow('fileCreate: invalid file')

    const transient = steps.run('y', async () => {
      throw new ShopifyError('throttled', {retryable: true})
    })
    await expect(transient).rejects.not.toBeInstanceOf(UnrecoverableError)
  })

  it('converts millisecond delays to durable durations', async () => {
    const {step} = fakeDurableOperations()

    const keepGoing = (await createDurableSteps(step).waitForCondition('wait', {
      initial: 0,
      poll: async (n) => n + 1,
      next: () => 15_000,
    })) as unknown as {decision: unknown}
    const stop = (await createDurableSteps(step).waitForCondition('wait', {
      initial: 0,
      poll: async (n) => n + 1,
      next: () => null,
    })) as unknown as {decision: unknown}

    expect(keepGoing.decision).toEqual({shouldRetry: true, delay: {seconds: 15}})
    expect(stop.decision).toEqual({shouldRetry: false})
  })
})

describe('isRetryableError', () => {
  it('retries throttling, 5xx and network errors only', () => {
    expect(isRetryableError(new ShopifyError('x', {retryable: true}))).toBe(true)
    expect(isRetryableError(new ShopifyError('x'))).toBe(false)
    expect(isRetryableError(Object.assign(new Error('x'), {statusCode: 503}))).toBe(true)
    expect(isRetryableError(Object.assign(new Error('x'), {statusCode: 409}))).toBe(false)
    expect(isRetryableError(new TypeError('fetch failed'))).toBe(true)
    expect(isRetryableError(new Error('Only video files can be uploaded'))).toBe(false)
  })
})
