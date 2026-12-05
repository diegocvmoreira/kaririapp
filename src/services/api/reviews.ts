import { apiClient, simulateNetworkDelay, USE_MOCK_DATA, ApiError } from './config';
import { Review, User } from '../../types';

export interface CreateReviewInput {
  rating: number;
  comment: string;
}

export type ReviewModerationStatus = 'pending' | 'published' | 'rejected' | 'archived';
export type AdminReviewDecisionStatus = 'published' | 'rejected' | 'archived';

export interface AdminReviewUser {
  id: number;
  name: string;
  email?: string;
  avatar?: string | null;
}

export interface AdminReviewPlace {
  id: number;
  name: string;
  slug?: string;
}

export interface AdminReviewItem {
  id: number;
  place_id: number;
  user_id?: number;
  rating: number;
  comment: string;
  status: ReviewModerationStatus;
  created_at: string;
  updated_at?: string;
  user?: AdminReviewUser | null;
  place?: AdminReviewPlace | null;
  user_name: string;
  user_email?: string;
  user_avatar?: string;
  place_name: string;
  place_slug?: string;
}

export interface LaravelPaginationLinks {
  first?: string | null;
  last?: string | null;
  prev?: string | null;
  next?: string | null;
}

export interface LaravelPaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from?: number | null;
  to?: number | null;
}

export interface PaginatedAdminReviewsResponse {
  data: AdminReviewItem[];
  links?: LaravelPaginationLinks;
  meta?: LaravelPaginationMeta;
}

function normalizeReviewStatus(rawStatus: unknown): ReviewModerationStatus {
  if (
    rawStatus === 'pending' ||
    rawStatus === 'published' ||
    rawStatus === 'rejected' ||
    rawStatus === 'archived'
  ) {
    return rawStatus;
  }
  return 'pending';
}

function normalizeAdminReview(raw: Record<string, unknown>): AdminReviewItem {
  const userObj =
    raw.user && typeof raw.user === 'object' ? (raw.user as Record<string, unknown>) : null;
  const placeObj =
    raw.place && typeof raw.place === 'object' ? (raw.place as Record<string, unknown>) : null;

  const userId = userObj?.id
    ? Number(userObj.id)
    : raw.user_id
    ? Number(raw.user_id)
    : undefined;
  const placeId = placeObj?.id
    ? Number(placeObj.id)
    : Number(raw.place_id || 0);

  const userName = String(
    userObj?.name || raw.user_name || (userId ? `Usuário #${userId}` : 'Usuário')
  );
  const userEmail =
    typeof userObj?.email === 'string'
      ? userObj.email
      : typeof raw.user_email === 'string'
      ? raw.user_email
      : undefined;
  const userAvatar =
    typeof userObj?.avatar === 'string'
      ? userObj.avatar
      : typeof raw.user_avatar === 'string'
      ? raw.user_avatar
      : undefined;

  const placeName = String(
    placeObj?.name || raw.place_name || (placeId ? `Local #${placeId}` : 'Local não identificado')
  );
  const placeSlug =
    typeof placeObj?.slug === 'string'
      ? placeObj.slug
      : typeof raw.place_slug === 'string'
      ? raw.place_slug
      : undefined;

  return {
    id: Number(raw.id || 0),
    place_id: placeId,
    user_id: userId,
    rating: Number(raw.rating || 0),
    comment: String(raw.comment || raw.content || ''),
    status: normalizeReviewStatus(raw.status),
    created_at: String(raw.created_at || ''),
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
    user: userObj
      ? {
          id: Number(userObj.id || userId || 0),
          name: userName,
          email: userEmail,
          avatar: (userObj.avatar as string | null | undefined) ?? null,
        }
      : null,
    place: placeObj
      ? {
          id: Number(placeObj.id || placeId || 0),
          name: placeName,
          slug: placeSlug,
        }
      : null,
    user_name: userName,
    user_email: userEmail,
    user_avatar: userAvatar,
    place_name: placeName,
    place_slug: placeSlug,
  };
}

function handleAdminReviewError(err: unknown, endpoint: string): never {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      throw new ApiError(
        401,
        'Sessão não autorizada ou expirada (401). Entre novamente como administrador para moderar avaliações.',
        err.data,
        endpoint
      );
    }
    if (err.status === 403) {
      throw new ApiError(
        403,
        'Acesso negado (403): apenas usuários administradores podem acessar ou moderar avaliações.',
        err.data,
        endpoint
      );
    }
    if (err.status === 422) {
      const errorsObj = (err.data as { errors?: Record<string, string[]> })?.errors;
      if (errorsObj) {
        const formatted = Object.values(errorsObj).flat().join('. ');
        throw new ApiError(422, formatted || err.message, err.data, endpoint);
      }
    }
  }
  throw err;
}

// Armazenamento em memória para reviews (utilizado exclusivamente quando VITE_USE_MOCK_DATA=true)
let inMemoryReviews: Review[] = [
  {
    id: 101,
    place_id: 1,
    user_id: 10,
    user_name: 'Mariana Lima',
    rating: 5,
    comment: 'Lugar maravilhoso! Atendimento impecável e culinária autêntica do Cariri.',
    status: 'published',
    created_at: 'Há 2 dias',
  },
  {
    id: 102,
    place_id: 2,
    user_id: 11,
    user_name: 'Carlos Eduardo',
    rating: 4,
    comment: 'Excelente experiência com vista panorâmica da Chapada do Araripe.',
    status: 'pending',
    created_at: 'Há 3 horas',
  },
  {
    id: 103,
    place_id: 3,
    user_id: 12,
    user_name: 'Ana Beatriz',
    rating: 5,
    comment: 'Ambiente acolhedor e comida deliciosa no centro de Juazeiro.',
    status: 'pending',
    created_at: 'Há 5 horas',
  },
];

export const reviewsApi = {
  /**
   * Lista avaliações para moderação administrativa.
   * GET /admin/reviews ou GET /admin/reviews?status=...
   */
  async getAdminAll(status?: string, page: number = 1): Promise<PaginatedAdminReviewsResponse> {
    const params = new URLSearchParams();
    if (status && status !== 'all') {
      params.set('status', status);
    }
    if (page > 1) {
      params.set('page', String(page));
    }
    const query = params.toString();
    const endpoint = query ? `/admin/reviews?${query}` : '/admin/reviews';

    if (USE_MOCK_DATA) {
      const filtered = inMemoryReviews
        .filter((rev) => !status || status === 'all' || rev.status === status)
        .map((rev) =>
          normalizeAdminReview({
            ...rev,
            user: { id: rev.user_id || 0, name: rev.user_name },
            place: { id: rev.place_id, name: `Local #${rev.place_id}` },
          })
        );
      return simulateNetworkDelay(
        {
          data: filtered,
          meta: {
            current_page: 1,
            last_page: 1,
            per_page: filtered.length || 15,
            total: filtered.length,
            from: filtered.length > 0 ? 1 : 0,
            to: filtered.length,
          },
        },
        120
      );
    }

    try {
      const response = await apiClient<unknown>(endpoint);
      const resObj =
        response && typeof response === 'object' ? (response as Record<string, unknown>) : {};

      let rawItems: unknown[] = [];
      let rawMeta: Record<string, unknown> | undefined;
      let rawLinks: Record<string, unknown> | undefined;

      if (Array.isArray(response)) {
        rawItems = response;
      } else if (Array.isArray(resObj.data)) {
        rawItems = resObj.data;
        if (resObj.meta && typeof resObj.meta === 'object') {
          rawMeta = resObj.meta as Record<string, unknown>;
        } else if (typeof resObj.total === 'number' || typeof resObj.current_page === 'number') {
          rawMeta = resObj;
        }
        if (resObj.links && typeof resObj.links === 'object' && !Array.isArray(resObj.links)) {
          rawLinks = resObj.links as Record<string, unknown>;
        }
      } else if (
        resObj.data &&
        typeof resObj.data === 'object' &&
        Array.isArray((resObj.data as Record<string, unknown>).data)
      ) {
        const nested = resObj.data as Record<string, unknown>;
        rawItems = nested.data as unknown[];
        rawMeta =
          nested.meta && typeof nested.meta === 'object'
            ? (nested.meta as Record<string, unknown>)
            : nested;
      }

      const items = rawItems
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map(normalizeAdminReview);

      const currentPage = Number(rawMeta?.current_page || page || 1);
      const lastPage = Math.max(1, Number(rawMeta?.last_page || 1));
      const perPage = Number(rawMeta?.per_page || items.length || 15);
      const total = Number(rawMeta?.total ?? items.length);

      return {
        data: items,
        links: rawLinks
          ? {
              first: (rawLinks.first as string | null | undefined) ?? null,
              last: (rawLinks.last as string | null | undefined) ?? null,
              prev: (rawLinks.prev as string | null | undefined) ?? null,
              next: (rawLinks.next as string | null | undefined) ?? null,
            }
          : undefined,
        meta: {
          current_page: currentPage,
          last_page: lastPage,
          per_page: perPage,
          total,
          from:
            rawMeta?.from !== undefined && rawMeta?.from !== null
              ? Number(rawMeta.from)
              : items.length > 0
              ? (currentPage - 1) * perPage + 1
              : 0,
          to:
            rawMeta?.to !== undefined && rawMeta?.to !== null
              ? Number(rawMeta.to)
              : (currentPage - 1) * perPage + items.length,
        },
      };
    } catch (err: unknown) {
      handleAdminReviewError(err, endpoint);
    }
  },

  /**
   * Atualiza o status administrativo de uma avaliação.
   * PUT /admin/reviews/{reviewId} com { status: 'published' | 'rejected' | 'archived' }
   */
  async updateAdminStatus(
    reviewId: number,
    status: AdminReviewDecisionStatus
  ): Promise<AdminReviewItem> {
    const endpoint = `/admin/reviews/${reviewId}`;

    if (USE_MOCK_DATA) {
      const target = inMemoryReviews.find((r) => r.id === reviewId);
      if (!target) {
        throw new ApiError(404, 'Avaliação não encontrada.', null, endpoint);
      }
      target.status = status;
      return simulateNetworkDelay(
        normalizeAdminReview({
          ...target,
          user: { id: target.user_id || 0, name: target.user_name },
          place: { id: target.place_id, name: `Local #${target.place_id}` },
        }),
        120
      );
    }

    try {
      const response = await apiClient<unknown>(endpoint, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });

      const raw =
        (response as { data?: Record<string, unknown> })?.data ||
        (response as Record<string, unknown>);

      if (raw && typeof raw === 'object' && raw.id) {
        return normalizeAdminReview(raw);
      }

      throw new ApiError(500, 'Resposta inválida ao atualizar avaliação.', response, endpoint);
    } catch (err: unknown) {
      handleAdminReviewError(err, endpoint);
    }
  },

  /**
   * Submete uma nova avaliação para um local.
   * Conforme o requisito de moderação S4 / P0-04, toda nova review nasce com status 'pending'
   * e aguarda aprovação da curadoria antes de ser publicada e computada nas médias.
   */
  async addReview(placeId: number, input: CreateReviewInput): Promise<Review> {
    if (input.comment.trim().length < 10) {
      throw new ApiError(
        422,
        'O comentário deve ter no mínimo 10 caracteres para enriquecer a comunidade.',
        { comment: ['Mínimo 10 caracteres'] },
        '/reviews'
      );
    }

    if (USE_MOCK_DATA) {
      let currentUser: User | null = null;
      try {
        const stored = localStorage.getItem('kariri_user_profile');
        if (stored) currentUser = JSON.parse(stored);
      } catch {
        // ignore
      }

      const localReview: Review = {
        id: Date.now(),
        place_id: placeId,
        user_id: currentUser?.id,
        user_name: currentUser?.name || 'Explorador do Cariri',
        user_avatar: currentUser?.avatar || undefined,
        rating: input.rating,
        comment: input.comment.trim(),
        status: 'pending', // Obrigatoriamente 'pending' até aprovação
        created_at: 'Agora mesmo',
      };
      inMemoryReviews.unshift(localReview);
      return simulateNetworkDelay(localReview, 150);
    }

    try {
      // O backend Laravel usa a rota aninhada autenticada /places/{id}/reviews.
      const response = await apiClient<unknown>(`/places/${placeId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: input.rating,
          comment: input.comment.trim(),
        }),
      });

      const raw = (response as { data?: Record<string, unknown> })?.data || (response as Record<string, unknown>);
      if (raw && (raw.id || raw.comment)) {
        return {
          id: Number(raw.id || Date.now()),
          place_id: Number(raw.place_id || placeId),
          user_id: raw.user_id ? Number(raw.user_id) : undefined,
          user_name: String(raw.user_name || 'Explorador do Cariri'),
          user_avatar: (raw.user_avatar as string) || undefined,
          rating: Number(raw.rating || input.rating),
          comment: String(raw.comment || raw.content || input.comment),
          status: (raw.status as Review['status']) || 'pending',
          created_at: String(raw.created_at || 'Agora mesmo'),
        };
      }

      throw new ApiError(500, 'Resposta inválida ao cadastrar avaliação.', raw, '/reviews');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          throw new ApiError(
            401,
            'Sua sessão expirou. Por favor, entre na sua conta para publicar a avaliação.',
            err.data,
            '/reviews'
          );
        }
        if (err.status === 409) {
          throw new ApiError(409, 'Você já avaliou este local.', err.data, '/reviews');
        }
        if (err.status === 429) {
          throw new ApiError(
            429,
            'Muitas avaliações em curto período. Por favor, aguarde alguns instantes.',
            err.data,
            '/reviews'
          );
        }
        if (err.status === 422) {
          const errorsObj = (err.data as { errors?: Record<string, string[]> })?.errors;
          if (errorsObj) {
            const formatted = Object.values(errorsObj).flat().join('. ');
            throw new ApiError(422, formatted, err.data, '/reviews');
          }
        }
      }
      throw err;
    }
  },
};

