import { Component } from 'react';
export default class ErrorBoundary extends Component {
    state = { hasError: false };
    static getDerivedStateFromError(error) {
        return { hasError: true, message: error.message };
    }
    componentDidCatch(_error, _info) { }
    render() {
        if (this.state.hasError) {
            return (<div className="min-h-screen flex items-center justify-center bg-surface p-6">
          <div className="card max-w-md p-8 text-center">
            <div className="h-14 w-14 rounded-xl2 bg-red-50 flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl text-red-500 font-bold">!</span>
            </div>
            <h1 className="text-lg font-semibold mb-2">Something went wrong</h1>
            <p className="text-sm text-gray-500 mb-6 leading-relaxed">
              An unexpected error occurred while rendering this page. Please refresh to try again.
            </p>
            <button onClick={() => window.location.reload()} className="btn-primary w-full">
              Refresh page
            </button>
          </div>
        </div>);
        }
        return this.props.children;
    }
}
