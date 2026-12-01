import React from 'react';
import { productionLogger } from '../../utils/productionLogger';

interface AppErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
  message: string;
}

function isDynamicImportOrChunkError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|error loading dynamically imported module/i.test(
    msg
  );
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      isChunkError: false,
      message: '',
    };
  }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const chunkErr = isDynamicImportOrChunkError(error);
    const rawMsg = error instanceof Error ? error.message : String(error || 'Unexpected error');
    return {
      hasError: true,
      isChunkError: chunkErr,
      message: rawMsg,
    };
  }

  componentDidCatch(error: unknown, errorInfo?: React.ErrorInfo) {
    if (isDynamicImportOrChunkError(error) && typeof window !== 'undefined') {
      try {
        const key = 'lenzo_chunk_reload_at';
        const lastReload = Number(window.sessionStorage.getItem(key) || '0');
        const now = Date.now();
        if (!lastReload || now - lastReload > 15_000) {
          window.sessionStorage.setItem(key, String(now));
          window.location.reload();
          return;
        }
      } catch {
        // ignore storage errors
      }
    }
    productionLogger.crash('crash', error instanceof Error ? `${error.name}: ${error.message}` : String(error || 'Render crash'), {
      componentStack: errorInfo?.componentStack ? errorInfo.componentStack.slice(0, 180) : undefined,
      isChunkError: isDynamicImportOrChunkError(error),
    });
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh w-full bg-[#090418] text-white flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-3xl bg-[#160B2E] border border-white/15 p-6 text-center shadow-2xl space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-[#FF007A] to-[#8B20FF] flex items-center justify-center text-xl font-black">
            !
          </div>
          <h2 className="text-lg font-extrabold tracking-tight">
            {this.state.isChunkError ? 'Connection Interrupted' : 'Something Went Wrong'}
          </h2>
          <p className="text-xs text-white/70 leading-relaxed">
            {this.state.isChunkError
              ? 'A screen module could not finish loading because of a temporary network drop. Tap below to reload cleanly.'
              : 'The app hit an unexpected issue. Tap reload to continue.'}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#FF007A] to-[#8B20FF] text-white font-bold text-sm active:scale-[0.98] transition-transform"
          >
            Reload App
          </button>
        </div>
      </div>
    );
  }
}
