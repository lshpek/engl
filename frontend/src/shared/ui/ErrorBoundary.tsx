import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : "Непредвиденная ошибка экрана",
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Fallback UI handles display cleanly
  }

  private handleRecover = () => {
    this.setState({ hasError: false, message: "" });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="my-6 space-y-3 rounded-card border border-[var(--danger-border)] bg-[var(--danger-bg)] p-5 text-center">
          <div className="text-base font-semibold text-brand-danger">Сбой экрана</div>
          <p className="text-xs leading-relaxed text-ink-secondary">{this.state.message}</p>
          <button
            type="button"
            onClick={this.handleRecover}
            className="btn-primary flex h-11 w-full items-center justify-center rounded-control text-sm font-semibold"
          >
            Восстановить экран
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
