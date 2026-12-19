import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Kutilmagan xatolik yuz berdi.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#131314] text-[#e3e3e3] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#1e1f20] border border-[#2c2e33] p-6 space-y-4">
            <h1 className="text-lg font-semibold text-[#e3e3e3]">Xatolik yuz berdi</h1>
            <p className="text-sm text-[#9aa0a6] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#a8c7fa] text-[#062e6f] text-sm font-medium hover:bg-[#b8d2fb] transition-colors"
            >
              Sahifani yangilash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
