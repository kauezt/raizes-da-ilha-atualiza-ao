import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in application:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F2E4] text-[#172B2D] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl border border-[#44757A]/20 p-8 shadow-xl text-center space-y-4">
            <h1 className="font-serif text-2xl font-bold text-[#44757A]">
              Algo inesperado aconteceu
            </h1>
            <p className="text-sm text-[#172B2D]/75">
              Recarregue a página para continuar navegando no Raízes da Ilha.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-full bg-[#44757A] text-[#F6F2E4] text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
