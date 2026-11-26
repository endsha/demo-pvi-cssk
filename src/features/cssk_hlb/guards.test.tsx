import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { PATHS } from '../../routes';
import { RequireInformation } from './guards';
import type { OrderResult } from './services/csskHlbService';
import { useCsskHlbStore } from './store';

const ROUTES = PATHS.webviews.csskHlb;

const order: OrderResult = {
  orderId: 'o1',
  orderCode: 'C1',
  totalPremium: 1,
  startDate: '2026-10-01',
  endDate: '2027-09-30',
  paymentUrl: 'https://pay.example/checkout',
};

function LocationProbe() {
  const { pathname } = useLocation();
  return <span data-testid="pathname">{pathname}</span>;
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <LocationProbe />
      <Routes>
        <Route path={ROUTES.pattern}>
          <Route path="information" element={<div>info</div>} />
          <Route
            path="review"
            element={
              <RequireInformation>
                <div data-testid="child">review</div>
              </RequireInformation>
            }
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

afterEach(() => {
  useCsskHlbStore.getState().reset();
});

describe('cssk_hlb guards', () => {
  it('renders review once Step 1 is done — does NOT require an order yet (order is only created on Review confirm)', () => {
    useCsskHlbStore.setState({
      informationCompleted: true,
      form: { buyer: {}, insuredPersons: [{}], invoice: {} },
    });
    renderAt(ROUTES.step('review'));
    expect(screen.getByTestId('child')).toHaveTextContent('review');
  });

  it('redirects to information when Step 1 is not done yet', () => {
    renderAt(ROUTES.step('review'));
    expect(screen.getByTestId('pathname')).toHaveTextContent(ROUTES.step('information'));
  });
});

describe('cssk_hlb store', () => {
  it('restart() drops the order but keeps form draft + UTM', () => {
    useCsskHlbStore.setState({
      order,
      informationCompleted: true,
      reviewConfirmed: true,
      utm: { utm_source: 'hlb' },
      form: { buyer: { fullName: 'A' }, insuredPersons: [{}], invoice: {} },
    });
    useCsskHlbStore.getState().restart();
    const s = useCsskHlbStore.getState();
    expect(s.order).toBeUndefined();
    expect(s.informationCompleted).toBe(false);
    expect(s.reviewConfirmed).toBe(false);
    expect(s.utm).toEqual({ utm_source: 'hlb' });
    expect(s.form.buyer.fullName).toBe('A');
  });

  it('persists the order snapshot but not the form PII', () => {
    useCsskHlbStore.setState({
      order,
      form: { buyer: { fullName: 'PII' }, insuredPersons: [{}], invoice: {} },
    });
    const raw = sessionStorage.getItem('pvi-cssk-hlb-draft') ?? '';
    expect(raw).toContain('"orderCode":"C1"');
    expect(raw).not.toContain('PII');
  });
});
