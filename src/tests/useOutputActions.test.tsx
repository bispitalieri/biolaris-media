import {act, renderHook} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {openOutputDirectory, openOutputFile} from '@/lib/media';
import {useOutputActions} from '@/hooks/useOutputActions';

vi.mock('@/lib/media', () => ({
  openOutputDirectory: vi.fn(),
  openOutputFile: vi.fn(),
}));

describe('useOutputActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clears prior errors and reports failures when opening outputs', async () => {
    vi.mocked(openOutputFile).mockRejectedValueOnce(new Error('File unavailable'));
    vi.mocked(openOutputDirectory).mockResolvedValueOnce();
    const {result} = renderHook(() => useOutputActions());

    await act(async () => result.current.openOutput('/output/file.mp4'));

    expect(openOutputFile).toHaveBeenCalledWith('/output/file.mp4');
    expect(result.current.openError).toBe('Error: File unavailable');

    await act(async () => result.current.openOutputDirectory('/output'));

    expect(openOutputDirectory).toHaveBeenCalledWith('/output');
    expect(result.current.openError).toBeNull();
  });
});
