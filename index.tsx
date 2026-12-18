
import React, { Component, ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// ... (keep showError and window.onerror logic) ...

function showError(title: string, message: string, details: string) {
  const errorDiv = document.createElement('div');
  errorDiv.style.position = 'fixed';
  errorDiv.style.top = '0';
  errorDiv.style.left = '0';
  errorDiv.style.width = '100vw';
  errorDiv.style.height = '100vh';
  errorDiv.style.backgroundColor = 'rgba(50, 0, 0, 0.95)';
  errorDiv.style.color = '#fff';
  errorDiv.style.padding = '40px';
  errorDiv.style.zIndex = '2147483647'; // Max Z-Index
  errorDiv.style.fontFamily = 'monospace';
  errorDiv.style.whiteSpace = 'pre-wrap';
  errorDiv.style.overflow = 'auto';
  
  errorDiv.innerHTML = `
    <h1 style="color: #ff5555; font-size: 24px; margin-bottom: 20px;">${title}</h1>
    <p style="font-size: 16px; font-weight: bold; margin-bottom: 10px;">${message}</p>
    <pre style="background: rgba(0,0,0,0.5); padding: 20px; border: 1px solid #ff5555; border-radius: 4px;">${details}</pre>
    <button onclick="this.parentElement.remove()" style="margin-top: 20px; padding: 10px 20px; background: #fff; color: #000; border: none; cursor: pointer; font-weight: bold;">DISMISS</button>
  `;
  document.body.appendChild(errorDiv);
}

// Synchronous Errors
window.onerror = function(message, source, lineno, colno, error) {
  console.error("Global Error Caught:", error);
  showError("Runtime Error", String(message), 
    `Source: ${source}:${lineno}:${colno}\n\nStack:\n${error?.stack || 'No stack trace'}`
  );
  return false;
};

// Promise Rejections (Async Errors)
window.addEventListener('unhandledrejection', (event) => {
  console.error("Unhandled Rejection:", event.reason);
  showError("Unhandled Promise Rejection", event.reason?.message || String(event.reason), 
    event.reason?.stack || 'No stack trace'
  );
});

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

// React Error Boundary
class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("React Error Boundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 20, color: '#ff5555', background: '#110000', height: '100vh', fontFamily: 'monospace' }}>
          <h1 style={{fontSize: '24px', marginBottom: '20px'}}>React Render Error</h1>
          <p style={{marginBottom: '20px', fontWeight: 'bold'}}>{this.state.error?.message}</p>
          <pre style={{whiteSpace: 'pre-wrap', background: '#000', padding: '10px'}}>{this.state.error?.stack}</pre>
        </div>
      );
    }

    return this.props.children;
  }
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
