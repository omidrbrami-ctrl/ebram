import React from 'react';
import { formatFriendlyFirestoreError } from '../firebase/config';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: formatFriendlyFirestoreError(error),
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      const isFa = typeof document !== 'undefined' && document.documentElement.lang === 'fa';
      return (
        <div
          dir={isFa ? 'rtl' : 'ltr'}
          className="min-h-screen bg-[#F7F7F5] text-[#141517] flex items-center justify-center px-6 py-16"
        >
          <div className="max-w-lg w-full bg-white border border-[#E2E3E0] p-8 space-y-4">
            <h1 className="font-display text-3xl text-[#141517]">
              {isFa ? 'مشکلی در نمایش صفحه پیش آمد' : 'Something interrupted the page'}
            </h1>
            <p className="text-sm text-[#585B60] leading-relaxed">{this.state.message}</p>
            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.history.pushState({}, '', '/');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                className="px-5 py-2.5 text-sm font-medium bg-[#141517] text-white hover:bg-[#C8102E] transition-colors"
              >
                {isFa ? 'بازگشت به خانه' : 'Return Home'}
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 text-sm font-medium border border-[#C9CBC6] text-[#141517] hover:bg-[#EFEFED] transition-colors"
              >
                {isFa ? 'بارگذاری مجدد' : 'Reload'}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
