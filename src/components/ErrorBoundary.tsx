import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMsg = error.message || 'An unexpected rendering error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.operationType) {
        displayMsg = `Firestore ${parsed.operationType} failed${parsed.path ? ` (${parsed.path})` : ''}: ${parsed.error || 'Permission or connectivity error'}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: displayMsg };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Swapno Kutheir ErrorBoundary:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0B0B] text-[#F5F0E7] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg border border-[#9E2A2B]/50 bg-[#171717] p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#D8C6A5]">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#9E2A2B]" />
              <h2 className="font-display text-xl font-semibold">Application Recovery Notice</h2>
            </div>
            <p className="text-xs leading-relaxed text-[#C8B69E] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-2 rounded-md bg-[#F5F0E7] px-4 py-2 text-xs font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Try Recovering View
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
