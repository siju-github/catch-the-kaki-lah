/**
 * Resilient React ErrorBoundary for Catch the Kaki Lah.
 * Prevents React 19 from unmounting the entire UI into an empty screen if
 * a Firestore permission error, WebGL context loss, or unexpected exception occurs.
 */

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      hasError: true,
      errorMessage: msg,
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('[ErrorBoundary] Caught rendering error:', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return <>{this.props.fallback}</>;
      }

      let displayMessage = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error && parsed.operationType) {
          displayMessage = `Firestore (${parsed.operationType} on ${parsed.path ?? 'root'}): ${parsed.error}`;
        }
      } catch {
        // Use raw message
      }

      return (
        <div className="min-h-screen bg-[#120D0A] text-[#FDF8F0] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border border-amber-500/50 bg-[#1A120D] p-6 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/20 border border-amber-400 flex items-center justify-center text-amber-300">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display font-bold text-xl text-amber-300">
              Alamak! Something Spilled at the Kopitiam Table
            </h1>
            <p className="text-xs sm:text-sm text-[#D6C7B2] leading-relaxed break-words bg-[#120D0A] p-3 rounded-xl border border-amber-900/40 font-mono">
              {displayMessage || 'An unexpected UI error occurred.'}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#120D0A] font-display font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Table &amp; Continue Playing</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
