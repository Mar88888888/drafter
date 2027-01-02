import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import '@fontsource/dela-gothic-one/latin.css';
import '@fontsource/dela-gothic-one/latin-ext.css';
import '@fontsource/dela-gothic-one/cyrillic.css';
import '@fontsource/asap-condensed/latin-500.css';
import '@fontsource/asap-condensed/latin-700.css';
import '@fontsource/asap-condensed/latin-ext-500.css';
import '@fontsource/asap-condensed/latin-ext-700.css';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
