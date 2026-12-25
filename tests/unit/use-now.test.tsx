// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeldFor } from '../../src/renderer/src/components/HeldFor';
import { RelativeTime } from '../../src/renderer/src/components/RelativeTime';
import { useNow } from '../../src/renderer/src/hooks/useNow';

const START = Date.parse('2026-01-01T12:00:00.000Z');
const checkedAt = new Date(START - 5_000).toISOString();
const statusSince = new Date(START - 120_000).toISOString();

function Rows({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <p key={index}>
          <span data-testid="checked">
            <RelativeTime value={checkedAt} />
          </span>
          <span data-testid="held">
            <HeldFor since={statusSince} />
          </span>
        </p>
      ))}
    </>
  );
}

const texts = (id: string) => [
  ...new Set(screen.getAllByTestId(id).map((node) => node.textContent)),
];

function Now({ intervalMs }: { intervalMs: number }) {
  return <span data-testid={`every-${intervalMs}`}>{useNow(intervalMs) - START}</span>;
}

describe('useNow shared clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('runs a single interval however many rows are on screen', () => {
    render(<Rows count={100} />);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('updates every row on a tick', () => {
    render(<Rows count={3} />);
    expect(texts('checked')).toEqual(['5 s ago']);
    expect(texts('held')).toEqual(['for 2 min']);

    act(() => void vi.advanceTimersByTime(60_000));

    expect(texts('checked')).toEqual(['1 min ago']);
    expect(texts('held')).toEqual(['for 3 min']);
  });

  it('stops the interval only when the last subscriber unmounts', () => {
    const view = render(<Rows count={3} />);
    view.rerender(<Rows count={1} />);
    expect(vi.getTimerCount()).toBe(1);

    act(() => void vi.advanceTimersByTime(1_000));
    expect(texts('checked')).toEqual(['6 s ago']);

    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows the current time when mounted again after an idle gap', () => {
    render(<Rows count={3} />).unmount();
    vi.setSystemTime(START + 600_000);

    render(<Rows count={3} />);

    expect(texts('checked')).toEqual(['10 min ago']);
    expect(texts('held')).toEqual(['for 12 min']);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('keeps callers with different intervals on their own cadence', () => {
    const view = render(
      <>
        <Now intervalMs={1_000} />
        <Now intervalMs={5_000} />
      </>,
    );
    expect(vi.getTimerCount()).toBe(2);

    act(() => void vi.advanceTimersByTime(4_000));
    expect(screen.getByTestId('every-1000')).toHaveTextContent(/^4000$/);
    expect(screen.getByTestId('every-5000')).toHaveTextContent(/^0$/);

    act(() => void vi.advanceTimersByTime(1_000));
    expect(screen.getByTestId('every-5000')).toHaveTextContent(/^5000$/);

    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
