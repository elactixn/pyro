import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  name: string;
  children: React.ReactNode;
  onReset?: () => void;
  compact?: boolean;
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

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering issue occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[Pyro Empire:${this.props.name}] Caught UI boundary error:`, error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        className={`flex items-center justify-center w-full h-full bg-[#090d16]/95 text-slate-100 ${
          this.props.compact ? 'p-4' : 'p-8'
        }`}
      >
        <div className="max-w-md w-full rounded-2xl border border-amber-400/25 bg-[#101624]/90 backdrop-blur-xl p-6 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0 text-amber-300">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs uppercase tracking-[0.16em] text-amber-300/90 font-semibold">
                {this.props.name} Recovery
              </div>
              <h3 className="text-base font-semibold text-white mt-1">
                Something interrupted this view
              </h3>
              <p className="text-xs text-slate-300/85 mt-1.5 leading-relaxed break-words">
                Your saved empire progress and show timeline draft are safe. Reload this panel to continue cleanly.
              </p>
              {this.state.errorMessage && (
                <div className="mt-3 rounded-lg bg-slate-950/75 border border-white/10 px-3 py-2 text-[11px] font-mono text-slate-400 truncate">
                  {this.state.errorMessage}
                </div>
              )}
              <button
                type="button"
                onClick={this.handleReset}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-400 text-slate-950 font-semibold text-xs px-4 py-2 hover:bg-amber-300 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reload {this.props.name}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
