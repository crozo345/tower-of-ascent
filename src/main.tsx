import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles/app.css';
import './styles/windward.css';
import { loadSummit } from './game/assets/Summit';

const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(<div role="status" style={{ color: 'white', padding: 24 }}>Tower of Ascent…</div>);
void loadSummit().catch(error => console.warn('Using built-in artwork', error)).then(() => root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
));
