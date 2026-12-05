import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen} from '@testing-library/react';
import {invoke, isTauri} from '@tauri-apps/api/core';
import {RuntimeLicensesScreen} from '../screens/RuntimeLicensesScreen';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => ({
      runtimeLicensesTitle: 'Runtime licenses',
      runtimeLicensesName: 'Name',
      runtimeLicensesAuthor: 'Author',
      runtimeLicensesLicense: 'License',
      runtimeLicensesLoading: 'Loading license information…',
      runtimeLicensesLoadError: 'Runtime license information is not available.',
      runtimeLicensesEmpty: 'No license entries are available for this platform.',
      runtimeLicensesClose: 'Close license information',
      runtimeLicensesShowDependencies: 'Show dependencies',
      runtimeLicensesHideDependencies: 'Hide dependencies',
    }[key] ?? key),
  }),
}));

describe('RuntimeLicensesScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isTauri).mockReturnValue(true);
  });

  it('loads and displays runtime license entries', async () => {
    const entries = [
      {name: 'Media tool', author: 'Biolaris', license: 'MIT'},
      {name: 'Dependency', author: 'Contributor', license: 'BSD-3-Clause', dependencyOf: 'Media tool'},
    ];
    vi.mocked(invoke).mockImplementation(async <T,>() => entries as T);

    render(<RuntimeLicensesScreen/>);

    const table = await screen.findByRole('table');
    expect(table.parentElement).toHaveClass('px-5', 'pb-5');
    expect(table.parentElement).not.toHaveClass('p-5', 'pt-5');
    for (const column of ['Name', 'Author', 'License']) {
      expect(screen.getByRole('columnheader', {name: column})).toHaveClass('sticky', 'top-0');
    }
    expect(screen.getByText('Media tool')).toBeInTheDocument();
    expect(screen.queryByText('Dependency')).not.toBeInTheDocument();
    const runtimeRow = screen.getByRole('row', {name: /Media tool/});
    expect(runtimeRow.querySelector('td')).not.toHaveClass('sticky');
    const showDependenciesButton = screen.getByRole('button', {name: 'Show dependencies: Media tool'});
    expect(showDependenciesButton.textContent).toBe('');
    expect(showDependenciesButton.querySelector('svg')).toBeInTheDocument();
    fireEvent.click(showDependenciesButton);
    expect(screen.getByText('Dependency')).toBeInTheDocument();
    for (const cell of runtimeRow.querySelectorAll('td')) {
      expect(cell).toHaveClass('sticky', 'top-[41px]');
    }
    const hideDependenciesButton = screen.getByRole('button', {name: 'Hide dependencies: Media tool'});
    expect(hideDependenciesButton.textContent).toBe('');
    expect(hideDependenciesButton.querySelector('svg')).toBeInTheDocument();
    fireEvent.click(hideDependenciesButton);
    expect(screen.queryByText('Dependency')).not.toBeInTheDocument();
    expect(runtimeRow.querySelector('td')).not.toHaveClass('sticky');
    expect(invoke).toHaveBeenCalledWith('get_runtime_licenses');
  });

  it('shows an error when runtime licenses cannot be loaded', async () => {
    vi.mocked(invoke).mockRejectedValue(new Error('Unavailable'));

    render(<RuntimeLicensesScreen/>);

    expect(await screen.findByRole('alert')).toHaveTextContent('Runtime license information is not available.');
  });
});