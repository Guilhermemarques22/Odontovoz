import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { PaginaPublica } from './PaginaPublica';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PaginaPublica />
  </StrictMode>,
);
