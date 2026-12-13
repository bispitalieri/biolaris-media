import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen} from '@testing-library/react';
import {CompressScreen} from '@/screens/compress/CompressScreen.tsx';
import {ConvertScreen} from '@/screens/convert/ConvertScreen.tsx';

vi.mock('@/components/DropZone', () => ({
  DropZone: ({onFiles, multiple}: {onFiles: (paths: string[]) => void; multiple?: boolean}) => (
    <button onClick={() => onFiles(multiple ? ['/first.jpg', '/second.jpg'] : ['/first.jpg'])}>Select files</button>
  ),
}));

vi.mock('@/components/ConversionQueue', () => ({
  ConversionQueue: ({items}: {items: {name: string}[]}) => <div>{items.map((item) => <span key={item.name}>{item.name}</span>)}</div>,
}));

vi.mock('@/screens/compress/components/CompressionQueue', () => ({
  CompressionQueue: ({items}: {items: {name: string}[]}) => <div>{items.map((item) => <span key={item.name}>{item.name}</span>)}</div>,
}));

vi.mock('@/lib/media', () => ({
  detectFileType: vi.fn(() => 'image'),
  enqueueCompression: vi.fn(),
  enqueueConversion: vi.fn(),
  getParallelism: vi.fn(() => new Promise<number>(() => {})),
  openOutputDirectory: vi.fn(),
  openOutputFile: vi.fn(),
  subscribeToProgress: vi.fn().mockResolvedValue(() => {}),
}));

vi.mock('@/lib/settings', () => ({
  getConfiguredFormat: vi.fn(() => 'png'),
  getConfiguredQuality: vi.fn(() => 80),
}));

vi.mock('@/providers/SettingsProvider', () => ({
  useAppSettings: () => ({settings: {general: {autoRenameOutputs: false}}}),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

describe('ConvertScreen and CompressScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('adds every selected file to the conversion queue', () => {
    render(<ConvertScreen/>);

    expect(screen.getByText(/description/)).toHaveTextContent(/concurrentProcesses/);
    fireEvent.click(screen.getByRole('button', {name: 'Select files'}));

    expect(screen.getByText('first.jpg')).toBeInTheDocument();
    expect(screen.getByText('second.jpg')).toBeInTheDocument();
  });

  it('adds every selected file to the compression queue', () => {
    render(<CompressScreen/>);

    expect(screen.getByText(/description/)).toHaveTextContent(/concurrentProcesses/);
    fireEvent.click(screen.getByRole('button', {name: 'Select files'}));

    expect(screen.getByText('first.jpg')).toBeInTheDocument();
    expect(screen.getByText('second.jpg')).toBeInTheDocument();
  });
});