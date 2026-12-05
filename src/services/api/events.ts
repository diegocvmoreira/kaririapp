import { apiClient, simulateNetworkDelay, USE_MOCK_DATA, ApiError } from './config';
import { EventItem } from '../../types';
import { mockEvents } from '../../mocks/mockEvents';

export interface EventFilters {
  city_slug?: string;
  category?: string;
  is_featured?: boolean;
}

function normalizeCategoryCompare(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(e|de|da|do)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function adaptEvent(raw: Record<string, unknown>): EventItem {
  const cityObj = raw.city && typeof raw.city === 'object' ? (raw.city as Record<string, unknown>) : null;
  const catObj = raw.category && typeof raw.category === 'object' ? (raw.category as Record<string, unknown>) : null;
  const placeObj = raw.place && typeof raw.place === 'object' ? (raw.place as Record<string, unknown>) : null;

  const parsedPrice =
    raw.price !== undefined && raw.price !== null && raw.price !== ''
      ? Number(raw.price)
      : undefined;
  const validPrice = parsedPrice !== undefined && Number.isFinite(parsedPrice) ? parsedPrice : undefined;

  const hasExplicitIsFree = raw.is_free !== undefined && raw.is_free !== null;
  const isFree = hasExplicitIsFree
    ? raw.is_free === true || raw.is_free === 1 || raw.is_free === '1'
    : validPrice === undefined || validPrice === 0;

  const priceText = raw.price_text
    ? String(raw.price_text)
    : isFree
    ? 'Gratuito'
    : raw.is_price_on_request
    ? 'A consultar'
    : validPrice !== undefined
    ? `R$ ${validPrice.toFixed(2).replace('.', ',')}`
    : 'Sob consulta';

  const startDate = String(raw.start_date || '');
  const displayDate = raw.display_date
    ? String(raw.display_date)
    : startDate
    ? (() => {
        const clean = startDate.slice(0, 10);
        const parsed = new Date(`${clean}T00:00:00`);
        return Number.isNaN(parsed.getTime()) ? startDate : parsed.toLocaleDateString('pt-BR');
      })()
    : '';

  const rawCityId = raw.city_id ?? cityObj?.id;
  const rawCategoryId = raw.category_id ?? catObj?.id;
  const rawPlaceId = raw.place_id ?? placeObj?.id;

  return {
    id: Number(raw.id),
    place_id:
      rawPlaceId !== undefined && rawPlaceId !== null && rawPlaceId !== ''
        ? Number(rawPlaceId)
        : null,
    city_id:
      rawCityId !== undefined && rawCityId !== null && rawCityId !== ''
        ? Number(rawCityId)
        : undefined,
    category_id:
      rawCategoryId !== undefined && rawCategoryId !== null && rawCategoryId !== ''
        ? Number(rawCategoryId)
        : undefined,
    title: String(raw.title || ''),
    slug: String(raw.slug || ''),
    description: String(raw.description || ''),
    cover_image: String(raw.cover_image || raw.image || ''),
    start_date: startDate,
    end_date: raw.end_date ? String(raw.end_date) : undefined,
    display_date: displayDate,
    start_time: String(raw.start_time || '19:00'),
    end_time: raw.end_time ? String(raw.end_time) : undefined,
    place_name: String(raw.place_name || raw.location_name || placeObj?.name || ''),
    city_name: String(raw.city_name || cityObj?.name || ''),
    city_slug: String(raw.city_slug || cityObj?.slug || ''),
    address: String(raw.address || placeObj?.address || ''),
    price_text: priceText,
    price: validPrice,
    price_min:
      raw.price_min !== undefined && raw.price_min !== null && raw.price_min !== ''
        ? Number(raw.price_min)
        : undefined,
    price_max:
      raw.price_max !== undefined && raw.price_max !== null && raw.price_max !== ''
        ? Number(raw.price_max)
        : undefined,
    is_price_on_request:
      raw.is_price_on_request !== undefined ? Boolean(raw.is_price_on_request) : undefined,
    is_free: isFree,
    ticket_url: raw.ticket_url ? String(raw.ticket_url) : undefined,
    organizer: raw.organizer ? String(raw.organizer) : undefined,
    category: String((catObj ? catObj.name : raw.category) || raw.category_name || 'Cultura & Arte'),
    is_featured: Boolean(raw.is_featured ?? (raw.featured === 1 || raw.featured === true)),
    age_rating: raw.age_rating ? (String(raw.age_rating) as EventItem['age_rating']) : undefined,
    recurrence: raw.recurrence ? String(raw.recurrence) : undefined,
    event_status: raw.event_status
      ? (String(raw.event_status) as EventItem['event_status'])
      : undefined,
    accessibility_info: Array.isArray(raw.accessibility_info)
      ? (raw.accessibility_info as string[])
      : undefined,
    safety_info: Array.isArray(raw.safety_info) ? (raw.safety_info as string[]) : undefined,
    status: raw.status ? (String(raw.status) as EventItem['status']) : undefined,
  };
}

export const eventsApi = {
  /**
   * 1. eventsApi.getAll
   * Busca agenda de eventos. Suporta filtros por cidade e categoria.
   * Quando VITE_USE_MOCK_DATA=false, trata 404, 403, 422 e erros de rede sem fallback silencioso.
   */
  async getAll(filtersOrCity?: string | EventFilters, category?: string): Promise<EventItem[]> {
    const filters: EventFilters =
      typeof filtersOrCity === 'string'
        ? { city_slug: filtersOrCity || undefined, category }
        : filtersOrCity || {};

    if (USE_MOCK_DATA) {
      return this.filterMockEvents(filters);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new ApiError(
        0,
        'Sem conexão com a internet. Verifique sua rede e tente novamente.',
        { offline: true },
        '/events'
      );
    }

    const queryParams = new URLSearchParams();
    if (filters.city_slug && filters.city_slug !== 'all') {
      queryParams.set('city', filters.city_slug);
    }
    if (filters.category) {
      queryParams.set('category', filters.category);
    }
    if (filters.is_featured) {
      queryParams.set('featured', '1');
    }

    const url = queryParams.toString() ? `/events?${queryParams.toString()}` : '/events';
    const response = await apiClient<unknown>(url);

    const rawList = Array.isArray(response)
      ? response
      : Array.isArray((response as { data?: unknown[] })?.data)
      ? (response as { data: unknown[] }).data
      : Array.isArray((response as { data?: { data?: unknown[] } })?.data?.data)
      ? (response as { data: { data: unknown[] } }).data.data
      : [];

    const publicList = rawList.filter((item) => {
      const st = String((item as Record<string, unknown>)?.status || '').toLowerCase();
      return !st || st === 'published';
    });

    let adapted = publicList.map((item) => adaptEvent(item as Record<string, unknown>));

    if (filters.city_slug && filters.city_slug !== 'all') {
      adapted = adapted.filter((e) => e.city_slug === filters.city_slug);
    }
    if (filters.category) {
      const targetCat = normalizeCategoryCompare(filters.category);
      adapted = adapted.filter((e) => {
        const eventCat = normalizeCategoryCompare(e.category);
        return (
          eventCat === targetCat ||
          eventCat.includes(targetCat) ||
          targetCat.includes(eventCat)
        );
      });
    }

    return adapted;
  },

  async getAdminAll(): Promise<EventItem[]> {
    if (USE_MOCK_DATA) return [...mockEvents];
    const response = await apiClient<unknown>('/admin/events');
    const list = Array.isArray(response)
      ? response
      : Array.isArray((response as { data?: unknown[] })?.data)
      ? (response as { data: unknown[] }).data
      : Array.isArray((response as { data?: { data?: unknown[] } })?.data?.data)
      ? (response as { data: { data: unknown[] } }).data.data
      : [];
    return list.map((item) => adaptEvent(item as Record<string, unknown>));
  },

  /**
   * 2. eventsApi.getFeatured
   * Retorna eventos destacados na página inicial ou destaques de agenda.
   */
  async getFeatured(): Promise<EventItem[]> {
    if (USE_MOCK_DATA) {
      const featured = mockEvents.filter((e) => e.is_featured);
      return simulateNetworkDelay(featured, 100);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new ApiError(
        0,
        'Sem conexão com a internet. Verifique sua rede e tente novamente.',
        { offline: true },
        '/events'
      );
    }

    const allEvents = await this.getAll();
    const featuredOnly = allEvents.filter((e) => e.is_featured);
    return featuredOnly.length > 0 ? featuredOnly : allEvents.slice(0, 4);
  },

  /**
   * 3. eventsApi.getBySlug
   * Busca detalhes completos do evento pelo slug na rota /events/:slug.
   * Com VITE_USE_MOCK_DATA=false, um status 404 é propagado como ApiError com categoria ROTA.
   */
  async getBySlug(slug: string): Promise<EventItem | null> {
    if (USE_MOCK_DATA) {
      const event = mockEvents.find((e) => e.slug === slug) || null;
      return simulateNetworkDelay(event, 100);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new ApiError(
        0,
        'Sem conexão com a internet. Verifique sua rede e tente novamente.',
        { offline: true },
        `/events/${slug}`
      );
    }

    const response = await apiClient<unknown>(`/events/${slug}`);
    const raw =
      (response as { data?: Record<string, unknown> })?.data ||
      (response as Record<string, unknown>);

    if (raw && (raw.id || raw.title)) {
      return adaptEvent(raw);
    }
    return null;
  },

  filterMockEvents(filters?: EventFilters): EventItem[] {
    let events = mockEvents.filter((e) => !e.status || e.status === 'published');

    if (filters?.city_slug && filters.city_slug !== 'all') {
      events = events.filter((e) => e.city_slug === filters.city_slug);
    }

    if (filters?.category) {
      const catLower = filters.category.toLowerCase();
      events = events.filter(
        (e) =>
          e.category.toLowerCase().includes(catLower) ||
          catLower.includes(e.category.toLowerCase())
      );
    }

    if (filters?.is_featured) {
      events = events.filter((e) => e.is_featured);
    }

    return events;
  },

  /**
   * 4. eventsApi.create (Admin CRUD)
   * Cria novo evento via POST /admin/events
   */
  async create(data: Partial<EventItem>): Promise<EventItem> {
    if (USE_MOCK_DATA) {
      const newEvent: EventItem = {
        id: Date.now(),
        place_id: data.place_id || null,
        city_id: data.city_id || 1,
        category_id: data.category_id || 1,
        title: data.title || 'Novo Evento',
        slug: data.slug || (data.title ? data.title.toLowerCase().replace(/\s+/g, '-') : `evento-${Date.now()}`),
        description: data.description || '',
        cover_image: data.cover_image || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1000&q=80',
        start_date: data.start_date || '2026-11-01',
        end_date: data.end_date,
        display_date: data.display_date || (data.start_date ? new Date(data.start_date).toLocaleDateString('pt-BR') : 'A definir'),
        start_time: data.start_time || '19:00',
        end_time: data.end_time,
        place_name: data.place_name || 'Cariri',
        city_name: data.city_name || 'Crato',
        city_slug: data.city_slug || 'crato',
        address: data.address || '',
        price_text: data.is_free ? 'Gratuito' : (data.price ? `R$ ${data.price.toFixed(2)}` : 'A consultar'),
        price: data.price,
        is_free: !!data.is_free,
        ticket_url: data.ticket_url,
        organizer: data.organizer || 'Organização Local',
        category: data.category || 'Cultura & Arte',
        is_featured: !!data.is_featured,
        status: data.status || 'published',
      };
      mockEvents.unshift(newEvent);
      return simulateNetworkDelay(newEvent, 150);
    }

    const sanitizeImageUrl = (url?: string) => {
      if (!url) return undefined;
      const trimmed = url.trim();
      if (!trimmed || /^data:/i.test(trimmed)) return undefined;
      if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) return trimmed;
      return undefined;
    };
    const validCover = sanitizeImageUrl(data.cover_image);

    const payload = {
      title: data.title,
      slug: data.slug,
      description: data.description,
      place_id: data.place_id,
      city_id: data.city_id,
      category_id: data.category_id,
      start_date: data.start_date,
      end_date: data.end_date,
      start_time: data.start_time,
      end_time: data.end_time,
      place_name: data.place_name,
      location_name: data.place_name,
      address: data.address,
      price: data.price,
      price_min: data.price_min,
      price_max: data.price_max,
      is_price_on_request: data.is_price_on_request,
      is_free: data.is_free ? 1 : 0,
      ticket_url: data.ticket_url,
      organizer: data.organizer,
      category: data.category,
      age_rating: data.age_rating,
      recurrence: data.recurrence,
      accessibility_info: data.accessibility_info,
      safety_info: data.safety_info,
      featured: data.is_featured ? 1 : 0,
      status: data.status,
      cover_image: validCover,
      image: validCover,
    };

    const response = await apiClient<unknown>('/admin/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const raw =
      (response as { data?: Record<string, unknown> })?.data ||
      (response as Record<string, unknown>);
    return adaptEvent(raw);
  },

  /**
   * Envia uma contribuição de evento autenticada para moderação via POST /contributions/events.
   * Rejeita e sanitiza estritamente qualquer string em Base64, aceitando apenas URLs http/https.
   */
  async submitContribution(data: Partial<EventItem>): Promise<EventItem> {
    if (USE_MOCK_DATA) return this.create({ ...data, status: 'pending' });

    const sanitizeUrl = (url?: string) =>
      url && /^https?:\/\//i.test(url.trim()) ? url.trim() : undefined;
    const validCover = sanitizeUrl(data.cover_image);

    const payload = {
      title: data.title,
      slug: data.slug,
      description: data.description,
      place_id: data.place_id,
      city_id: data.city_id,
      category_id: data.category_id,
      start_date: data.start_date,
      end_date: data.end_date,
      start_time: data.start_time,
      end_time: data.end_time,
      place_name: data.place_name,
      location_name: data.place_name,
      address: data.address,
      price: data.is_free ? 0 : data.price,
      price_min: data.price_min,
      price_max: data.price_max,
      is_price_on_request: data.is_price_on_request,
      is_free: data.is_free ? 1 : 0,
      ticket_url: data.ticket_url,
      organizer: data.organizer,
      category: data.category,
      age_rating: data.age_rating,
      recurrence: data.recurrence,
      accessibility_info: data.accessibility_info,
      safety_info: data.safety_info,
      cover_image: validCover,
    };

    const response = await apiClient<unknown>('/contributions/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const raw =
      (response as { data?: Record<string, unknown> })?.data ||
      (response as Record<string, unknown>);
    return adaptEvent(raw);
  },

  /** Alias para submitContribution para compatibilidade retroativa */
  async submitSuggestion(data: Partial<EventItem>): Promise<EventItem> {
    return this.submitContribution(data);
  },

  /**
   * Busca exclusivamente as contribuições de eventos cadastradas pelo usuário logado via GET /contributions/mine/events.
   * Não realiza fallback para catálogo geral nem cria mocks em produção.
   */
  async getMyContributions(): Promise<EventItem[]> {
    if (USE_MOCK_DATA) {
      const pendingEvents = mockEvents.filter((e) => e.status === 'pending');
      return simulateNetworkDelay(pendingEvents, 120);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new ApiError(
        0,
        'Sem conexão com a internet. Verifique sua rede e tente novamente.',
        { offline: true },
        '/contributions/mine/events'
      );
    }

    const response = await apiClient<unknown>('/contributions/mine/events');
    const list = Array.isArray(response)
      ? response
      : (response as { data?: unknown[] })?.data || [];

    return list.map((item) => adaptEvent(item as Record<string, unknown>));
  },

  /**
   * 5. eventsApi.getById (Admin CRUD)
   * Busca um evento por ID via GET /admin/events/{id}
   */
  async getById(id: number): Promise<EventItem> {
    if (USE_MOCK_DATA) {
      const match = mockEvents.find((e) => e.id === id);
      if (!match) throw new Error('Evento não encontrado');
      return simulateNetworkDelay(match, 100);
    }

    const response = await apiClient<unknown>(`/admin/events/${id}`);
    const raw =
      (response as { data?: Record<string, unknown> })?.data ||
      (response as Record<string, unknown>);
    return adaptEvent(raw);
  },

  /**
   * 6. eventsApi.update (Admin CRUD)
   * Atualiza um evento via PUT /admin/events/{id}
   */
  async update(id: number, data: Partial<EventItem>): Promise<EventItem> {
    if (USE_MOCK_DATA) {
      const index = mockEvents.findIndex((e) => e.id === id);
      if (index === -1) throw new Error('Evento não encontrado');
      mockEvents[index] = { ...mockEvents[index], ...data };
      return simulateNetworkDelay(mockEvents[index], 120);
    }

    const validCover =
      data.cover_image === undefined
        ? undefined
        : data.cover_image.trim() === ''
        ? null
        : /^data:/i.test(data.cover_image.trim())
        ? undefined
        : data.cover_image.trim();

    const payload = {
      title: data.title,
      slug: data.slug,
      description: data.description,
      place_id: data.place_id,
      city_id: data.city_id,
      category_id: data.category_id,
      start_date: data.start_date,
      end_date: data.end_date,
      start_time: data.start_time,
      end_time: data.end_time,
      place_name: data.place_name,
      location_name: data.place_name,
      address: data.address,
      price: data.price,
      price_min: data.price_min,
      price_max: data.price_max,
      is_price_on_request: data.is_price_on_request,
      is_free: data.is_free !== undefined ? (data.is_free ? 1 : 0) : undefined,
      ticket_url: data.ticket_url,
      organizer: data.organizer,
      category: data.category,
      age_rating: data.age_rating,
      recurrence: data.recurrence,
      accessibility_info: data.accessibility_info,
      safety_info: data.safety_info,
      featured: data.is_featured !== undefined ? (data.is_featured ? 1 : 0) : undefined,
      status: data.status,
      cover_image: validCover,
      image: validCover,
    };

    const response = await apiClient<unknown>(`/admin/events/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }).catch((err) => {
      if (err instanceof ApiError && (err.status === 405 || err.status === 404)) {
        return apiClient<unknown>(`/admin/events/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      throw err;
    });

    const raw =
      (response as { data?: Record<string, unknown> })?.data ||
      (response as Record<string, unknown>);
    return adaptEvent(raw);
  },

  /**
   * 7. eventsApi.delete (Admin CRUD)
   * Exclui um evento via DELETE /admin/events/{id}
   */
  async delete(id: number): Promise<boolean> {
    if (USE_MOCK_DATA) {
      const index = mockEvents.findIndex((e) => e.id === id);
      if (index !== -1) {
        mockEvents.splice(index, 1);
      }
      return simulateNetworkDelay(true, 100);
    }

    await apiClient(`/admin/events/${id}`, {
      method: 'DELETE',
    });
    return true;
  },

  /**
   * 8. eventsApi.updateStatus (Admin CRUD)
   * Altera status de publicação de um evento
   */
  async updateStatus(id: number, status: EventItem['status']): Promise<boolean> {
    return this.update(id, { status }).then(() => true);
  },
};
