import {beforeEach, describe, expect, it, vi} from 'vitest';
import {render, screen} from '@testing-library/react';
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

    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Media tool')).toBeInTheDocument();
    expect(screen.getByText('Dependency')).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith('get_runtime_licenses');
  });

  it('shows an error when runtime licenses cannot be loaded', async () => {
    vi.mocked(invoke).mockRejectedValue(new Error('Unavailable'));

    render(<RuntimeLicensesScreen/>);

    expect(await screen.findByRole('alert')).toHaveTextContent('Runtime license information is not available.');
  });
});