import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Beklenmeyen ekran hatası' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-5">
          <div className="bg-white max-w-sm w-full rounded-2xl p-5 border border-[#E8E1D5] shadow-md text-center space-y-3">
            <div className="text-3xl">🔄</div>
            <h2 className="text-base font-extrabold text-[#2C3531]">
              Ekran Yenileniyor
            </h2>
            <p className="text-xs text-[#6B7671]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 rounded-xl bg-[#5F8575] text-white text-xs font-extrabold"
            >
              Masaya Geri Dön
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
