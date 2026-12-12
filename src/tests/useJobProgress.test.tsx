import {act, renderHook, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {JobUpdate} from '@/lib/media';
import {useJobProgress} from '@/hooks/useJobProgress';

const {subscribeToProgress} = vi.hoisted(() => ({subscribeToProgress: vi.fn()}));
vi.mock('@/lib/media', () => ({subscribeToProgress}));

describe('useJobProgress', () => {
  let emitUpdate: ((update: JobUpdate) => void) | undefined;
  let unlisten: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    emitUpdate = undefined;
    unlisten = vi.fn();
    subscribeToProgress.mockImplementation((callback: (update: JobUpdate) => void) => {
      emitUpdate = callback;
      return Promise.resolve(unlisten);
    });
  });

  it('buffers early updates and replays them when the job is registered', async () => {
    const handler = vi.fn();
    const update: JobUpdate = {
      id: 'job-1',
      status: 'completed',
      progress: 100,
      outputPath: '/output/file.mp4',
      error: null,
    };
    const {result, unmount} = renderHook(() => useJobProgress());

    await waitFor(() => expect(emitUpdate).toBeDefined());
    act(() => emitUpdate?.(update));
    act(() => expect(result.current.registerJob('job-1', handler)).toBe(true));

    expect(handler).toHaveBeenCalledWith(update);
    unmount();
    expect(unlisten).toHaveBeenCalledOnce();
  });

  it('routes live updates only to their registered job handler', async () => {
    const handler = vi.fn();
    const update: JobUpdate = {
      id: 'job-2',
      status: 'running',
      progress: 42,
      outputPath: null,
      error: null,
    };
    const {result} = renderHook(() => useJobProgress());

    await waitFor(() => expect(emitUpdate).toBeDefined());
    act(() => result.current.registerJob('job-2', handler));
    act(() => emitUpdate?.(update));

    expect(handler).toHaveBeenCalledWith(update);
  });
});