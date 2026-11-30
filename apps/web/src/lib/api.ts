const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
export const API_URL = (rawApiUrl || 'http://localhost:3333').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code?: string,
    message?: string,
  ) {
    super(message ?? `Erro na requisição (status ${String(status)})`);
    this.name = 'ApiError';
  }
}

export async function apiClient<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage: string | undefined;
    try {
      const data = (await response.json()) as { error?: string; message?: string };
      errorCode = data.error;
      errorMessage = data.message;
    } catch {
      // Falha ao ler JSON de erro
    }
    throw new ApiError(response.status, errorCode, errorMessage);
  }

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    return (await response.json()) as T;
  }

  return (await response.text()) as unknown as T;
}
