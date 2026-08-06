import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { OuiDataProvider } from './contexts/OuiDataContext';
import './styles/app.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <OuiDataProvider>
      <App />
    </OuiDataProvider>
  </React.StrictMode>,
);
