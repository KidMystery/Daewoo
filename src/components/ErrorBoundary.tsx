import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Dayfund] Unhandled error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="content">
          <section className="panel">
            <h3>Something went wrong.</h3>
            <p>{this.state.error.message}</p>
            <button className="submit" onClick={() => this.setState({ error: null })}>
              Try again
            </button>
          </section>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
