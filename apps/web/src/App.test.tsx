import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { App } from './App.tsx';

it('shows the placeholder page', () => {
  render(<App />);

  expect(screen.getByRole('heading', { name: 'Drafter' })).toBeDefined();
});
