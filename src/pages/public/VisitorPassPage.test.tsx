import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ScanQr, VisitorPassPage } from './VisitorPassPage';

// 2026-12-08: a BioStation 3 reads QR with its face camera at 30–100 cm and needed the phone moved to and
// fro. The pass QR is now the smallest grid a Tcheck code fits (21×21 at error correction L, version 1)
// with the standard 4-square white border, so each square is as big as the screen allows.
describe('ScanQr', () => {
  const codes = ['TCQ' + '0123456789ABCDEFGHJK', 'TCB' + 'ZYXWVTSRQPNMKJHGFEDC', 'TCD' + 'MNPQRSTVWXYZ01234567'];

  it.each(codes)('renders %s as a 21×21 grid plus a 4-square border (29×29), black on white', (value) => {
    const html = renderToStaticMarkup(<ScanQr value={value} title="Visitor pass QR code" />);
    expect(html).toContain('viewBox="0 0 29 29"');
    expect(html).toMatch(/fill="#FFFFFF"/i);
    expect(html).toMatch(/fill="#000000"/i);
    expect(html).toContain('arm');
  });
});

// 2026-12-08: a phone that had just opened its pass was refused as "open on another phone" 2 s later. The
// page now keeps its key in memory (storage may fail) and checks one unexpected refusal again.
describe('VisitorPassPage: the phone keeps its pass', () => {
  const TOKEN = 'TCVAN1QV084B3DDF9QTPW8Y';
  const KEY = 'k'.repeat(32);
  const now = Date.now();
  const pass = {
    schoolName: 'SBS', logoUrl: null, guestFirstName: 'Jonathan', hostName: 'Joyce Mutua', hostTitle: null, purpose: 'Test',
    validFrom: new Date(now - 60_000).toISOString(), validUntil: new Date(now + 3_600_000).toISOString(), opensAt: new Date(now - 60_000).toISOString(),
    code: '123456', status: 'VALID', multiDay: false, barrier: true,
  };
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('sends its key on every QR request even when storage fails, and rides out one stray "another phone"', async () => {
    // Storage that throws on write and has nothing to read: only the page's memory can hold the key.
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);
    const activateKeys: (string | null)[] = [];
    let activations = 0;
    const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (url.endsWith('/open')) return json(200, { ...pass, canActivate: true, deviceKey: KEY });
      if (url.endsWith('/activate')) {
        activateKeys.push(headers['X-Pass-Device'] ?? null);
        activations += 1;
        if (activations === 1) return json(200, { credential: { value: 'TCQ0123456789ABCDEFGHJK', state: 'PENDING' } });
        if (activations === 2) return json(409, { code: 'PASS_ALREADY_OPEN', error: 'This pass is already open on another phone.' });
        return json(200, { credential: { value: 'TCQ0123456789ABCDEFGHJK', state: 'LIVE' } });
      }
      return json(200, { ...pass, canActivate: false, needsOpen: true });
    }));
    render(<MemoryRouter initialEntries={[`/pass/${TOKEN}`]}><Routes><Route path="/pass/:qrToken" element={<VisitorPassPage />} /></Routes></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /open my pass/i }));
    await waitFor(() => expect(screen.getByTitle('Visitor pass QR code')).toBeTruthy(), { timeout: 8000 });
    expect(activations).toBe(3);
    expect(activateKeys).toEqual([KEY, KEY, KEY]);
    expect(screen.queryByText(/open on another phone/i)).toBeNull();
  }, 15_000);

  it('a refusal that persists still tells the visitor', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      const body = url.endsWith('/activate') ? { code: 'PASS_ALREADY_OPEN', error: 'x' } : { ...pass, canActivate: true };
      return Promise.resolve(new Response(JSON.stringify(body), { status: url.endsWith('/activate') ? 409 : 200, headers: { 'Content-Type': 'application/json' } }));
    }));
    render(<MemoryRouter initialEntries={[`/pass/${TOKEN}`]}><Routes><Route path="/pass/:qrToken" element={<VisitorPassPage />} /></Routes></MemoryRouter>);
    expect(await screen.findByText(/open on another phone/i)).toBeTruthy();
  });
});
