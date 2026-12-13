import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MergeAudioScreen} from '../screens/MergeAudioScreen';

vi.mock('../components/DropZone', () => ({
  DropZone: ({onFiles}: {onFiles: (paths: string[]) => void}) => (
    <>
      <button type="button" onClick={() => onFiles(['/music/first.mp3', '/music/second.mp3'])}>Pick audio</button>
      <button type="button" onClick={() => onFiles(['/music/audiobook.m4b'])}>Pick audiobook</button>
    </>
  ),
}));

vi.mock('@tauri-apps/api/core', () => ({
  convertFileSrc: (path: string) => `asset://${path}`,
}));

vi.mock('../lib/media', () => ({
  enqueueMergeAudio: vi.fn().mockResolvedValue('job-1'),
  openOutputDirectory: vi.fn(),
  openOutputFile: vi.fn(),
  prepareAudioPreview: vi.fn().mockImplementation((path: string) => Promise.resolve(path)),
  probeAudioFile: vi.fn().mockResolvedValue({duration: 1}),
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

describe('MergeAudioScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hints the browser to decode M4B previews as MP4 audio', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const {container} = render(<MergeAudioScreen/>);
    fireEvent.click(screen.getByRole('button', {name: 'Pick audiobook'}));

    await screen.findByText('audiobook.m4b');
    fireEvent.click(screen.getByRole('button', {name: 'play:audiobook.m4b'}));

    const source = await waitFor(() => {
      const element = container.querySelector('audio source');
      expect(element).toHaveAttribute('type', 'audio/mp4');
      return element;
    });
    expect(source).toHaveAttribute('src', 'asset:///music/audiobook.m4b');
    expect(play).toHaveBeenCalled();

    const audio = container.querySelector('audio');
    if (!audio) throw new Error('Audio preview was not rendered');
    Object.defineProperty(audio, 'paused', {configurable: true, value: false});
    Object.defineProperty(audio, 'currentSrc', {
      configurable: true,
      value: 'asset:///music/audiobook.m4b',
    });
    fireEvent.error(audio);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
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
