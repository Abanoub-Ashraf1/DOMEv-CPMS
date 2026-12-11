import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App.jsx';
import { AuthProvider } from './context/AuthContext/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext/ToastContext.jsx';
import { SimulationProvider } from './context/SimulationContext/SimulationContext.jsx';
import './styles/tokens/variables.css';
import './styles/base/global.css';
import './styles/base/cpms-modules.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <SimulationProvider>
            <App />
          </SimulationProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
