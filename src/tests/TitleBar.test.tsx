import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen} from '@testing-library/react';
import {isTauri} from '@tauri-apps/api/core';
import TitleBar from '../components/TitleBar';
import {platform} from "@tauri-apps/plugin-os";

const windowApi = vi.hoisted(() => ({
  close: vi.fn(),
  minimize: vi.fn(),
  setTitle: vi.fn(),
  toggleMaximize: vi.fn(),
}));
const osApi = vi.hoisted(() => ({platform: vi.fn()}));

vi.mock('@tauri-apps/api/core', () => ({isTauri: vi.fn()}));
vi.mock('@tauri-apps/plugin-os', () => osApi);
vi.mock('@tauri-apps/api/window', () => ({getCurrentWindow: () => windowApi}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t: (key: string) => key})}));

describe('TitleBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(platform).mockReturnValue('windows');
  });

  it('places controls on the right and drives the current window', () => {
    render(<TitleBar title="Convert"/>);

    expect(screen.getByRole('banner')).toHaveAttribute('data-controls-position', 'right');
    expect(screen.getByText(/Convert/)).toHaveAttribute('data-tauri-drag-region', 'true');
    fireEvent.click(screen.getByRole('button', {name: 'windowMinimize'}));
    fireEvent.click(screen.getByRole('button', {name: 'windowMaximize'}));
    fireEvent.click(screen.getByRole('button', {name: 'windowClose'}));

    expect(windowApi.minimize).toHaveBeenCalledOnce();
    expect(windowApi.toggleMaximize).toHaveBeenCalledOnce();
    expect(windowApi.close).toHaveBeenCalledOnce();
  });

  it('updates the document and native window title', () => {
    const {rerender} = render(<TitleBar title="Convert"/>);

    expect(screen.getByText(/Convert/)).toBeInTheDocument();
    expect(document.title).toBe('Convert');
    expect(windowApi.setTitle).toHaveBeenCalledWith('Convert');

    rerender(<TitleBar title="Compress"/>);

    expect(screen.getByText(/Compress/)).toBeInTheDocument();
    expect(document.title).toBe('Compress');
    expect(windowApi.setTitle).toHaveBeenLastCalledWith('Compress');
  });

  it('renders notification actions in the title bar', () => {
    render(<TitleBar title="Convert" actions={<button type="button">Notifications</button>} />);

    expect(screen.getByRole('button', {name: 'Notifications'})).toBeInTheDocument();
  });

  it('places macOS traffic-light controls on the left', () => {
    vi.mocked(platform).mockReturnValue('macos');

    render(<TitleBar title="Convert"/>);

    expect(screen.getByRole('banner')).toHaveAttribute('data-controls-position', 'left');
  });

  it('minimizes on macOS titlebar double-click without starting a second drag', () => {
    vi.mocked(platform).mockReturnValue('macos');

    render(<TitleBar title="Convert"/>);

    const title = screen.getByText(/Convert/);
    fireEvent.mouseDown(title, {button: 0, detail: 1});
    fireEvent.mouseUp(title, {button: 0, detail: 1});
    fireEvent.mouseDown(title, {button: 0, detail: 2});
    fireEvent.mouseUp(title, {button: 0, detail: 2});
    fireEvent.doubleClick(title);

    expect(title).toHaveAttribute('data-tauri-drag-region', 'true');
    expect(windowApi.minimize).toHaveBeenCalledOnce();
    expect(windowApi.toggleMaximize).not.toHaveBeenCalled();
  });

  it('renders centered, compact macOS controls with the zoom glyph', () => {
    vi.mocked(platform).mockReturnValue('macos');

    render(<TitleBar title="Convert"/>);

    const buttons = [
      screen.getByRole('button', {name: 'windowClose'}),
      screen.getByRole('button', {name: 'windowMinimize'}),
      screen.getByRole('button', {name: 'windowMaximize'}),
    ];

    buttons.forEach((button) => {
      expect(button).toHaveClass('h-3.5', 'w-3.5', 'place-items-center');
      expect(button.querySelector('svg')).toHaveClass('h-[6px]', 'w-[6px]');
    });

    expect(screen.getByRole('button', {name: 'windowMaximize'}).querySelector('path'))
      .toHaveAttribute('d', 'M2.25 2.25 1 1m0 0v1.5M1 1h1.5M3.75 2.25 5 1m0 0v1.5M5 1H3.5M2.25 3.75 1 5m0 0V3.5M1 5h1.5M3.75 3.75 5 5m0 0V3.5M5 5H3.5');
  });

  it('shows all macOS control icons when hovering any traffic-light button', () => {
    vi.mocked(platform).mockReturnValue('macos');

    render(<TitleBar title="Convert"/>);

    const buttons = [
      screen.getByRole('button', {name: 'windowClose'}),
      screen.getByRole('button', {name: 'windowMinimize'}),
      screen.getByRole('button', {name: 'windowMaximize'}),
    ];
    const controls = buttons[0].parentElement;

    expect(controls).toHaveClass('group/traffic-lights');
    buttons.forEach((button) => {
      expect(button.querySelector('svg')).toHaveClass('group-hover/traffic-lights:opacity-100');
    });
  });

  it('omits maximize controls for non-resizable windows', () => {
    render(<TitleBar title="Convert" maximizable={false}/>);

    expect(screen.queryByRole('button', {name: 'windowMaximize'})).not.toBeInTheDocument();
    fireEvent.doubleClick(screen.getByText(/Convert/));
    expect(windowApi.toggleMaximize).not.toHaveBeenCalled();
  });
});