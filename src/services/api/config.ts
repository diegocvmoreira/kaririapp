// Central API Configuration for Kariri.app
// Configurado para Laravel REST API em https://api.kariri.app.br/api

import { diagnoseApiIssue, ApiDiagnosticReport, logFetchDiagnostics } from './diagnostics';
import { analytics } from '../analyticsService';

const OFFICIAL_API_BASE_URL = 'https://api.kariri.app.br/api';

function resolveApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (typeof envUrl === 'string' && envUrl.trim() !== '') {
    const normalized = envUrl.trim().replace(/\/+$/, '');
    try {
      const parsed = new URL(normalized);
      if (parsed.hostname === 'api.kariri.app.br') {
        return normalized;
      }
      if (parsed.hostname !== 'kariri.app.br' && parsed.hostname !== 'www.kariri.app.br') {
        return normalized;
      }
    } catch {
      // Ignora URL malformada e utiliza o endpoint oficial
    }
  }
  return OFFICIAL_API_BASE_URL;
}

export const API_BASE_URL = resolveApiBaseUrl();

// Toggle mock mode via VITE_USE_MOCK_DATA:
// Quando 'true', força dados mockados locais.
// Quando 'false' ou indefinido, realiza chamadas HTTP reais à API Laravel.
export const USE_MOCK_DATA =
  import.meta.env.VITE_USE_MOCK_DATA === 'true';

// Classe de erro customizada para tipar e diagnosticar status HTTP e erros de rede
export class ApiError extends Error {
  status: number;
  data: unknown;
  endpoint?: string;
  diagnostic: ApiDiagnosticReport;
  userFriendlyMessage: string;

  constructor(status: number, message: string, data?: unknown, endpoint?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.endpoint = endpoint;
    this.diagnostic = diagnoseApiIssue(status, message, data, endpoint);
    this.userFriendlyMessage = this.diagnostic.userMessage;

    // Dispara evento de analytics agregado por status (Sem PII)
    try {
      analytics.track('api_error', {
        http_status: status,
        endpoint_path: (endpoint || 'unknown').split('?')[0],
        diagnostic_category: this.diagnostic.category,
      });
    } catch {
      // Ignora falhas no track para não interromper fluxo de tratamento de erro
    }
  }
}

// Helper to simulate network latency for authentic UI feedback when mock data is used
export async function simulateNetworkDelay<T>(data: T, delayMs: number = 120): Promise<T> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(data), delayMs);
  });
}

// Reusable fetch wrapper with standard headers for Laravel REST API
export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('kariri_auth_token');
  const headers = new Headers({
    Accept: 'application/json',
    ...(options.headers as Record<string, string>),
  });

  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token && token.trim() !== '' && token !== 'undefined' && token !== 'null') {
    headers.set('Authorization', `Bearer ${token.trim()}`);
  }

  let response: Response;
  const fullUrl = `${API_BASE_URL}${endpoint}`;
  try {
    response = await fetch(fullUrl, {
      ...options,
      headers,
    });
  } catch (networkError: unknown) {
    logFetchDiagnostics({
      url: fullUrl,
      options,
      requestHeaders: headers,
      response: null,
      error: networkError,
    });
    const errorMsg = networkError instanceof Error ? networkError.message : 'Falha de conexão com a API';
    throw new ApiError(0, errorMsg, networkError, endpoint);
  }

  if (!response.ok) {
    logFetchDiagnostics({
      url: fullUrl,
      options,
      requestHeaders: headers,
      response,
    });
    const contentType = response.headers.get('content-type') || '';
    let errorBody: unknown = null;

    if (contentType.includes('application/json')) {
      errorBody = await response.json().catch(() => ({}));
    } else {
      errorBody = await response.text().catch(() => '');
    }

    let errorMessage = (errorBody as { message?: string })?.message;

    // Tratamento prioritário e incondicional de 401 (token expirado ou não autorizado)
    if (response.status === 401) {
      if (token || (typeof localStorage !== 'undefined' && localStorage.getItem('kariri_auth_token'))) {
        localStorage.removeItem('kariri_auth_token');
        localStorage.removeItem('kariri_user_profile');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('auth:expired'));
        }
      }
      if (!errorMessage || errorMessage.toLowerCase().includes('unauthenticated')) {
        errorMessage = 'Sessão não autorizada ou expirada (validade máxima de 30 dias).';
      }
    }

    if (!errorMessage) {
      if (typeof errorBody === 'string' && errorBody.trim().startsWith('<')) {
        errorMessage = `Servidor retornou resposta não-JSON (${response.status})`;
      } else {
        switch (response.status) {
          case 401:
            errorMessage = 'Sessão não autorizada ou expirada.';
            break;
          case 403:
            errorMessage = 'Acesso não permitido a este recurso.';
            break;
          case 404:
            errorMessage = 'Recurso não encontrado.';
            break;
          case 422: {
            const errorsObj = (errorBody as { errors?: Record<string, string[]> })?.errors;
            if (errorsObj) {
              errorMessage = Object.values(errorsObj).flat().join(', ');
            } else {
              errorMessage = 'Dados inválidos fornecidos.';
            }
            break;
          }
          case 500:
            errorMessage = 'Instabilidade no servidor da API.';
            break;
          default:
            errorMessage = `Erro ${response.status}: ${response.statusText}`;
        }
      }
    }

    throw new ApiError(response.status, errorMessage, errorBody, endpoint);
  }

  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }

  const rawText = await response.text();
  if (!rawText || rawText.trim() === '') {
    return undefined as T;
  }

  try {
    return JSON.parse(rawText) as T;
  } catch (parseErr) {
    throw new ApiError(
      response.status,
      'Servidor retornou resposta em formato JSON inválido.',
      {
        rawText: rawText.slice(0, 200),
        parseError: parseErr instanceof Error ? parseErr.message : String(parseErr),
      },
      endpoint
    );
  }
}
