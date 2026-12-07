import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {TooltipText} from '../components/TooltipText';

function setOverflow(element: HTMLElement, truncated: boolean) {
  Object.defineProperty(element, 'scrollWidth', {configurable: true, value: truncated ? 200 : 80});
  Object.defineProperty(element, 'clientWidth', {configurable: true, value: 80});
  Object.defineProperty(element, 'scrollHeight', {configurable: true, value: 20});
  Object.defineProperty(element, 'clientHeight', {configurable: true, value: 20});
  fireEvent.resize(window);
}

describe('TooltipText', () => {
  it('shows the full text on hover only when the text is truncated', () => {
    render(<TooltipText as="p" className="truncate" data-testid="truncated-text">a very long file name.jpg</TooltipText>);
    const text = screen.getByTestId('truncated-text');
    setOverflow(text, true);

    fireEvent.mouseEnter(text);
    expect(screen.getByRole('tooltip')).toHaveTextContent('a very long file name.jpg');

    fireEvent.mouseLeave(text);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('opens on keyboard focus and click while preserving the provided click handler', () => {
    const onClick = vi.fn();
    render(<TooltipText as="button" className="truncate" data-testid="truncated-button" onClick={onClick}>long button text</TooltipText>);
    const button = screen.getByTestId('truncated-button');
    setOverflow(button, true);

    fireEvent.focus(button);
    expect(screen.getByRole('tooltip')).toHaveTextContent('long button text');
    fireEvent.keyDown(button, {key: 'Escape'});
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.click(button);
    expect(screen.getByRole('tooltip')).toHaveTextContent('long button text');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('closes a clicked tooltip when the user clicks elsewhere', () => {
    render(<>
      <TooltipText className="truncate" data-testid="truncated-text">long text</TooltipText>
      <button type="button">Outside</button>
    </>);
    const text = screen.getByTestId('truncated-text');
    setOverflow(text, true);

    fireEvent.click(text);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    fireEvent.pointerDown(screen.getByRole('button', {name: 'Outside'}));
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('does not make visible text focusable or show a tooltip', () => {
    render(<TooltipText className="truncate" data-testid="visible-text">short text</TooltipText>);
    const text = screen.getByTestId('visible-text');
    setOverflow(text, false);

    fireEvent.mouseEnter(text);
    expect(text).not.toHaveAttribute('tabindex');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});