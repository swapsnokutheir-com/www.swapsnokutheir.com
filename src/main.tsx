import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/main.css';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirebaseProvider } from './contexts/FirebaseContext';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { Analytics } from '@vercel/analytics/react';

if (typeof window !== 'undefined') {
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason: 'gm_authFailure' } }));
  };
  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    const message = args
      .map((item) => (typeof item === 'string' ? item : item instanceof Error ? item.message : ''))
      .join(' ');
    if (message.includes('OverQuotaMapError') || message.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason: message } }));
    }
    originalConsoleError.apply(console, args);
  };
}

injectSpeedInsights();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <FirebaseProvider>
        <App />
        <Analytics />
      </FirebaseProvider>
    </ErrorBoundary>
  </StrictMode>
);

