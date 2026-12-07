import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './discovery.css';
import './profiles.css';
import './support.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
