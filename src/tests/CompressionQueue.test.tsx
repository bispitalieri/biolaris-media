import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen} from '@testing-library/react';
import {CompressionQueue, type CompressionQueueItem} from '../screens/compress/components/CompressionQueue.tsx';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, number>) => {
      const translations: Record<string, string> = {
        statusReady: 'Ready',
        statusRunning: 'Running',
        statusCompleted: 'Completed',
        statusFailed: 'Failed',
        concurrentProcesses: 'Up to {{count}} processes',
        fileCount: 'Files ({{count}})',
        selectAll: 'Select all',
        selectedCount: '{{count}} selected',
        settings: 'Settings',
        quality: 'Quality',
        qualityForSelected: 'Quality for selected',
        compressionQualityFor: 'Compression quality for {{name}}',
        file: 'Compress',
        selected: 'Compress selected ({{count}})',
        deselectAll: 'Deselect all',
        selectFile: 'Select {{name}}',
        clearQueue: 'Clear queue',
        removeCompleted: 'Remove completed',
        emptyQueue: 'Queue is empty',
        openOutputFile: 'Open file',
        openOutputDirectory: 'Open folder',
        removeFile: 'Remove {{name}}',
      };
      let result = translations[key] ?? key;
      if (params) {
        for (const [name, value] of Object.entries(params)) {
          result = result.replace(`{{${name}}}`, String(value));
        }
      }
      return result;
    },
  }),
}));

describe('CompressionQueue', () => {
  const onChange = vi.fn();
  const onCompress = vi.fn();
  const onCompressMany = vi.fn();
  const onOpenOutput = vi.fn();
  const onOpenOutputDirectory = vi.fn();
  const onRemove = vi.fn();
  const onRemoveCompleted = vi.fn();
  const onClear = vi.fn();

  const items: CompressionQueueItem[] = [
    {path: '/one.jpg', name: 'one.jpg', quality: 40, status: 'ready', progress: 0},
    {path: '/two.png', name: 'two.png', quality: 60, status: 'failed', progress: 0},
    {path: '/done.jpg', name: 'done.jpg', quality: 50, status: 'completed', progress: 100, outputPath: '/done-compressed.jpg'},
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('places queue actions and selected compression controls in the sticky bottom bar', async () => {
    const {container} = render(
      <CompressionQueue
        items={items}
        onChange={onChange}
        onCompress={onCompress}
        onCompressMany={onCompressMany}
        onOpenOutput={onOpenOutput}
        onOpenOutputDirectory={onOpenOutputDirectory}
        onRemove={onRemove}
        onRemoveCompleted={onRemoveCompleted}
        onClear={onClear}
      />,
    );

    const actionBar = container.querySelector('.sticky.bottom-4');
    expect(actionBar).toContainElement(screen.getByText(/Files \(3\)/));
    expect(screen.queryByText('Compression queue')).not.toBeInTheDocument();
    expect(actionBar).toContainElement(screen.getByRole('button', {name: 'Remove completed'}));
    const clearQueueButton = screen.getByRole('button', {name: 'Clear queue'});
    expect(actionBar).toContainElement(clearQueueButton);
    expect(clearQueueButton).toHaveClass('text-red-400');
    expect(clearQueueButton).toHaveTextContent('Clear queue');

    expect(screen.queryByText('Select all')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', {name: 'Select all'}));
    expect(actionBar).toContainElement(screen.getByText('3 selected'));
    const settingsButton = screen.getByRole('button', {name: 'Settings'});
    expect(settingsButton).toHaveTextContent('Settings');
    fireEvent.click(settingsButton);

    const options = await screen.findByRole('dialog', {name: 'Settings'});
    expect(options).toContainElement(screen.getByLabelText('Quality for selected'));
    fireEvent.change(screen.getByLabelText('Quality for selected'), {target: {value: '70'}});
    expect(onChange).toHaveBeenCalledWith('/one.jpg', {quality: 70});
    expect(onChange).toHaveBeenCalledWith('/two.png', {quality: 70});

    const compressSelectedButton = screen.getByRole('button', {name: 'Compress selected (2)'});
    expect(compressSelectedButton).toHaveTextContent('Compress selected (2)');
    fireEvent.click(compressSelectedButton);
    expect(onCompressMany).toHaveBeenCalledOnce();
    expect(onCompressMany).toHaveBeenCalledWith([items[0], items[1]]);
    expect(onCompress).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', {name: 'Deselect all'}));
    expect(screen.queryByText('3 selected')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Deselect all'})).not.toBeInTheDocument();
  });
});
