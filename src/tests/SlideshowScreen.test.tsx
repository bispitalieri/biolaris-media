import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {SlideshowScreen} from '../screens/SlideshowScreen';
import {enqueueSlideshow, subscribeToProgress} from '../lib/media';

vi.mock('../components/DropZone', () => ({
  DropZone: ({onFiles}: {onFiles: (paths: string[]) => void}) => (
    <button type="button" onClick={() => onFiles(['/images/first.jpg', '/videos/clip.mp4'])}>Pick media</button>
  ),
}));

vi.mock('@tauri-apps/api/core', () => ({
  convertFileSrc: (path: string) => `asset://${path}`,
}));

vi.mock('../lib/media', () => ({
  enqueueSlideshow: vi.fn().mockResolvedValue('job-1'),
  getSlideshowFileInfo: vi.fn().mockResolvedValue([
    {path: '/images/first.jpg', sizeBytes: 2048},
    {path: '/videos/clip.mp4', sizeBytes: 2048},
  ]),
  subscribeToProgress: vi.fn().mockResolvedValue(() => {}),
}));

vi.mock('../lib/settings', () => ({
  useAppSettings: () => ({settings: {general: {autoRenameOutputs: false}}}),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) => values
      ? `${key}:${Object.values(values).join(',')}`
      : key,
    i18n: {language: 'en'},
  }),
}));

describe('SlideshowScreen options popover', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens and closes the options popover with outside click and Escape', async () => {
    render(<SlideshowScreen/>);

    const trigger = screen.getByRole('button', {name: 'slideshowOptions'});
    fireEvent.click(trigger);
    expect(await screen.findByRole('dialog', {name: 'slideshowOptions'})).toBeInTheDocument();

    fireEvent.keyDown(document, {key: 'Escape'});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    await screen.findByRole('dialog', {name: 'slideshowOptions'});
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('uses the live popover settings when creating a slideshow', async () => {
    render(<SlideshowScreen/>);
    fireEvent.click(screen.getByRole('button', {name: 'Pick media'}));
    fireEvent.click(screen.getByRole('button', {name: 'slideshowOptions'}));
    await screen.findByRole('dialog', {name: 'slideshowOptions'});
    fireEvent.change(screen.getByRole('combobox', {name: 'slideshowResolution'}), {target: {value: '4k'}});
    fireEvent.change(screen.getByRole('slider', {name: 'slideshowSecondsPerImage'}), {target: {value: '5'}});
    fireEvent.change(screen.getByRole('textbox', {name: 'slideshowOutputName'}), {target: {value: 'trip'}});

    const preview = screen.getByLabelText('slideshowPreview:clip.mp4');
    Object.defineProperties(preview, {
      videoWidth: {value: 1920},
      videoHeight: {value: 1080},
      duration: {value: 6.25},
    });
    fireEvent.loadedMetadata(preview);

    await waitFor(() => {
      expect(preview.closest('article')).toHaveTextContent('1920 × 1080 · 2 KB · 00:00:06');
    });

    fireEvent.click(screen.getByRole('button', {name: 'createSlideshow'}));

    await waitFor(() => {
      expect(enqueueSlideshow).toHaveBeenCalledWith({
        filePaths: ['/images/first.jpg', '/videos/clip.mp4'],
        outputName: 'trip',
        resolution: '4k',
        secondsPerSlide: 5,
        autoRenameOutputs: false,
      });
    });
    expect(subscribeToProgress).toHaveBeenCalled();
  });
});
