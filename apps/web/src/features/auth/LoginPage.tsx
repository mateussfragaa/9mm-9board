import { AlertCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from './useAuth';

function SlackIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.528 2.528 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.528 2.528 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
    </svg>
  );
}

function resolveErrorMessage(code: string | null, rawMessage: string | null): string | null {
  if (!code && !rawMessage) {
    return null;
  }

  const messageLower = (rawMessage ?? '').toLowerCase();
  const codeLower = (code ?? '').toLowerCase();

  if (
    messageLower.includes('9mm.com.br') ||
    codeLower === 'blocked_domain' ||
    messageLower.includes('contas corporativas')
  ) {
    return 'Acesso restrito: utilize uma conta corporativa autorizada (@9mm.com.br) no Slack.';
  }

  if (messageLower.includes('desativada') || codeLower === 'user_inactive') {
    return 'Sua conta de usuário está desativada no 9Board. Procure um administrador.';
  }

  if (codeLower === 'oauth_denied' || messageLower.includes('cancelada ou negada')) {
    return 'Autenticação cancelada ou negada no Slack. Tente novamente.';
  }

  if (codeLower === 'invalid_oauth_state' || codeLower === 'invalid_state') {
    return 'A sessão de login expirou ou é inválida. Por favor, tente novamente.';
  }

  if (codeLower === 'oauth_not_configured') {
    return 'O login com o Slack ainda não está configurado neste ambiente.';
  }

  if (rawMessage) {
    return rawMessage;
  }

  return 'Ocorreu um erro ao processar sua autenticação com o Slack. Tente novamente.';
}

export function LoginPage() {
  const { loginWithSlack } = useAuth();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errorCode = params.get('error');
    const msg = params.get('message');

    const resolved = resolveErrorMessage(errorCode, msg);
    if (resolved) {
      setErrorMessage(resolved);

      // Limpa os parâmetros de erro da barra de endereço sem recarregar a página
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0E1012] px-4 py-12 text-[#F3F4F6]">
      <main className="w-full max-w-md">
        <div className="rounded-2xl border border-[#26292E] bg-[#16181A] p-8 shadow-2xl">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-[#FACC15] text-2xl font-black text-[#0E1012] shadow-md">
              9
            </div>
            <p className="text-[11px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
              CONTROLE CENTRAL
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F4F6]">
              Entrar no 9Board
            </h1>
            <p className="mt-2 text-xs text-[#9CA3AF]">
              Acesso exclusivo para equipe e colaboradores da 9mm Propaganda.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-3 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 p-3.5 text-xs text-[#FCA5A5]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
              <div className="flex-1">
                <p className="font-semibold text-[#EF4444]">Falha de autenticação</p>
                <p className="mt-0.5 leading-relaxed text-[#FCA5A5]">{errorMessage}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                }}
                className="text-[#9CA3AF] transition-colors hover:text-[#F3F4F6]"
                title="Fechar aviso"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="space-y-4">
            <button
              type="button"
              onClick={loginWithSlack}
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-lg bg-[#FACC15] px-4 py-3 text-sm font-bold text-[#0E1012] shadow-sm transition-all hover:bg-[#EAB308] active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-[#FACC15] focus:ring-offset-2 focus:ring-offset-[#16181A]"
            >
              <SlackIcon className="h-4 w-4 shrink-0" />
              <span>Entrar com Slack</span>
            </button>

            <div className="rounded-lg border border-[#26292E] bg-[#0E1012] p-3 text-center">
              <p className="text-[11px] text-[#9CA3AF]">
                Restrito ao domínio{' '}
                <strong className="font-semibold text-[#F3F4F6]">@9mm.com.br</strong>
              </p>
            </div>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-[#6B7280]">
          9Board · Sistema Operacional de Pautas e Demandas
        </p>
      </main>
    </div>
  );
}
