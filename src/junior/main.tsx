import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import JuniorLab from './JuniorLab';

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><JuniorLab /></StrictMode>);
