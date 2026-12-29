import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import AdsConnectStatus from './AdsConnectStatus';

const show = (status) =>
  render(
    <MemoryRouter>
      <AdsConnectStatus
        status={status}
        error="Server said no"
        connectingTitle="Connecting"
        connectingText="Syncing"
        successTitle="Connected!"
      />
    </MemoryRouter>
  );

describe('AdsConnectStatus', () => {
  it('shows only the connecting text while waiting', () => {
    show('connecting');
    expect(screen.getByText('Connecting')).toBeTruthy();
    expect(screen.queryByText('Connected!')).toBeNull();
  });

  it('shows success only on success', () => {
    show('success');
    expect(screen.getByText('Connected!')).toBeTruthy();
    expect(screen.queryByText('Server said no')).toBeNull();
  });

  it('shows the server reason on error, never success', () => {
    show('error');
    expect(screen.getByText('Server said no')).toBeTruthy();
    expect(screen.queryByText('Connected!')).toBeNull();
  });
});
