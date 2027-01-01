import { Component, type ErrorInfo, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error('PromptCheck render failed', error, info.componentStack)
  }

  render() {
    if (this.state.failed) return <main className="crash-fallback" role="alert">
      <h1>PromptCheck could not open this page</h1>
      <p>Reload the page to try again. Your saved browser data is still available.</p>
      <button type="button" onClick={() => window.location.reload()}>Reload PromptCheck</button>
    </main>
    return this.props.children
  }
}
