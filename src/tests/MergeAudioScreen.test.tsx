import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MergeAudioScreen} from '../screens/MergeAudioScreen';

vi.mock('../components/DropZone', () => ({
  DropZone: ({onFiles}: {onFiles: (paths: string[]) => void}) => (
    <button type="button" onClick={() => onFiles(['/music/first.mp3', '/music/second.mp3'])}>Pick audio</button>
  ),
}));

vi.mock('@tauri-apps/api/core', () => ({
  convertFileSrc: (path: string) => `asset://${path}`,
}));

vi.mock('../lib/media', () => ({
  enqueueMergeAudio: vi.fn().mockResolvedValue('job-1'),
  openOutputDirectory: vi.fn(),
  openOutputFile: vi.fn(),
  prepareAudioPreview: vi.fn(),
  probeAudioFile: vi.fn().mockResolvedValue(undefined),
  showInFinder: vi.fn().mockResolvedValue(undefined),
  subscribeToProgress: vi.fn().mockResolvedValue(() => {}),
}));

vi.mock('@/providers/SettingsProvider', () => ({
  useAppSettings: () => ({
    settings: {
      general: {autoRenameOutputs: false},
      mergeAudio: {format: 'first', addChapterMarkers: false},
    },
    updateSettings: vi.fn(),
  }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) => values
      ? `${key}:${Object.values(values).join(',')}`
      : key,
  }),
}));

describe('MergeAudioScreen track reordering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('moves a track to the drop position and highlights the target while dragging', async () => {
    const {container} = render(<MergeAudioScreen/>);
    fireEvent.click(screen.getByRole('button', {name: 'Pick audio'}));

    await waitFor(() => {
      expect(screen.getByText('first.mp3')).toBeInTheDocument();
      expect(screen.getByText('second.mp3')).toBeInTheDocument();
    });

    const firstHandle = screen.getByRole('button', {name: 'reorder:first.mp3'});
    const secondRow = container.querySelector<HTMLElement>('[data-audio-track-path="/music/second.mp3"]');
    if (!secondRow) throw new Error('Second audio row was not rendered');
    Object.defineProperty(firstHandle, 'setPointerCapture', {value: vi.fn()});
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: () => secondRow,
    });
    vi.spyOn(secondRow, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 200,
      left: 0,
      right: 500,
      width: 500,
      height: 100,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(firstHandle, {pointerId: 7, button: 0, clientX: 10, clientY: 110});
    fireEvent.pointerMove(firstHandle, {pointerId: 7, clientX: 20, clientY: 180});
    expect(secondRow).toHaveClass('border-b-2');

    fireEvent.pointerUp(firstHandle, {pointerId: 7, button: 0, clientX: 20, clientY: 180});

    await waitFor(() => {
      const rows = [...container.querySelectorAll<HTMLElement>('[data-audio-track-path]')];
      expect(rows.map((row) => row.dataset.audioTrackPath)).toEqual([
        '/music/second.mp3',
        '/music/first.mp3',
      ]);
    });
  });
});
