import {
  apiClient,
  simulateNetworkDelay,
  USE_MOCK_DATA,
  ApiError,
} from './config';
import { Place, EventItem } from '../../types';
import { mockPlaces } from '../../mocks/mockPlaces';
import { mockEvents } from '../../mocks/mockEvents';
import { placesApi } from './places';
import { eventsApi, adaptEvent } from './events';
import { mapApiPlaceToPlace, ApiPlaceRaw } from './mappers/placeMapper';

const FAVORITES_STORAGE_KEY = 'kariri_favorite_place_ids';
const FAVORITES_EVENTS_STORAGE_KEY = 'kariri_favorite_event_ids';

interface FavoriteRecord {
  id: number;
  user_id: number;
  place_id?: number | null;
  event_id?: number | null;
  created_at?: string;
  updated_at?: string;
  place?: ApiPlaceRaw;
  event?: Record<string, unknown>;
}

interface FavoriteListResponse {
  data?: FavoriteRecord[];
}

function getAuthToken(): string | null {
  try {
    return localStorage.getItem('kariri_auth_token');
  } catch {
    return null;
  }
}

function getStoredFavoriteIds(): number[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveStoredFavoriteIds(ids: number[]): void {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Não interrompe a aplicação se o localStorage estiver indisponível.
  }
}

function getStoredFavoriteEventIds(): number[] {
  try {
    const raw = localStorage.getItem(FAVORITES_EVENTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveStoredFavoriteEventIds(ids: number[]): void {
  try {
    localStorage.setItem(
      FAVORITES_EVENTS_STORAGE_KEY,
      JSON.stringify(ids)
    );
  } catch {
    // Não interrompe a aplicação se o localStorage estiver indisponível.
  }
}

function extractFavoriteRecords(
  response: FavoriteRecord[] | FavoriteListResponse
): FavoriteRecord[] {
  if (Array.isArray(response)) {
    return response;
  }

  return Array.isArray(response?.data) ? response.data : [];
}

async function getFavoriteRecords(): Promise<FavoriteRecord[]> {
  const token = getAuthToken();
  if (!token) {
    return [];
  }

  try {
    const response = await apiClient<
      FavoriteRecord[] | FavoriteListResponse
    >('/favorites');

    return extractFavoriteRecords(response);
  } catch (err: unknown) {
    if (
      (err instanceof ApiError && err.status === 401) ||
      (err &&
        typeof err === 'object' &&
        'status' in err &&
        (err as { status: number }).status === 401)
    ) {
      return [];
    }
    throw err;
  }
}

async function findPlaceFavoriteId(
  placeId: number
): Promise<number | null> {
  const token = getAuthToken();
  if (!token) return null;
  const records = await getFavoriteRecords();
  const favorite = records.find(
    (record) => Number(record.place_id) === placeId
  );
  return favorite?.id ?? null;
}

async function findEventFavoriteId(
  eventId: number
): Promise<number | null> {
  const token = getAuthToken();
  if (!token) return null;
  const records = await getFavoriteRecords();
  const favorite = records.find(
    (record) => Number(record.event_id) === eventId
  );
  return favorite?.id ?? null;
}

export const favoritesApi = {
  getInitialIds(): number[] {
    return getStoredFavoriteIds();
  },

  getInitialEventIds(): number[] {
    return getStoredFavoriteEventIds();
  },

  async getFavorites(): Promise<Place[]> {
    if (USE_MOCK_DATA) {
      const ids = getStoredFavoriteIds();
      const favorites = mockPlaces.filter((place) =>
        ids.includes(place.id)
      );
      return simulateNetworkDelay(favorites, 100);
    }

    const token = getAuthToken();
    if (!token) {
      const ids = getStoredFavoriteIds();
      if (ids.length === 0) return [];
      const allPlaces = await placesApi.getAll();
      return allPlaces.filter((p) => ids.includes(p.id));
    }

    const records = await getFavoriteRecords();
    const embeddedPlaces = records
      .filter((record) => record.place)
      .map((record) => mapApiPlaceToPlace(record.place!));

    const missingPlaceIds = records
      .filter((record) => record.place_id && !record.place)
      .map((record) => Number(record.place_id));

    let apiPlaces = embeddedPlaces;
    if (missingPlaceIds.length > 0) {
      const allPlaces = await placesApi.getAll();
      const extraPlaces = allPlaces.filter(
        (p) =>
          missingPlaceIds.includes(p.id) &&
          !apiPlaces.some((existing) => existing.id === p.id)
      );
      apiPlaces = [...apiPlaces, ...extraPlaces];
    }

    saveStoredFavoriteIds(apiPlaces.map((p) => p.id));
    return apiPlaces;
  },

  async addFavorite(placeId: number): Promise<boolean> {
    if (USE_MOCK_DATA) {
      const ids = getStoredFavoriteIds();
      if (!ids.includes(placeId)) {
        saveStoredFavoriteIds([...ids, placeId]);
      }
      return simulateNetworkDelay(true, 50);
    }

    const token = getAuthToken();
    if (!token) {
      const ids = getStoredFavoriteIds();
      if (!ids.includes(placeId)) {
        saveStoredFavoriteIds([...ids, placeId]);
      }
      return true;
    }

    try {
      await apiClient('/favorites', {
        method: 'POST',
        body: JSON.stringify({
          place_id: placeId,
        }),
      });
      const ids = getStoredFavoriteIds();
      if (!ids.includes(placeId)) {
        saveStoredFavoriteIds([...ids, placeId]);
      }
      return true;
    } catch (err: unknown) {
      console.warn('Erro ao sincronizar adição de favorito na API:', err);
      return false;
    }
  },

  async removeFavorite(placeId: number): Promise<boolean> {
    if (USE_MOCK_DATA) {
      const ids = getStoredFavoriteIds().filter((id) => id !== placeId);
      saveStoredFavoriteIds(ids);
      return simulateNetworkDelay(true, 50);
    }

    const token = getAuthToken();
    if (!token) {
      const ids = getStoredFavoriteIds().filter((id) => id !== placeId);
      saveStoredFavoriteIds(ids);
      return true;
    }

    try {
      const favoriteId = await findPlaceFavoriteId(placeId);
      if (favoriteId) {
        await apiClient(`/favorites/${favoriteId}`, {
          method: 'DELETE',
        });
      }
      const ids = getStoredFavoriteIds().filter((id) => id !== placeId);
      saveStoredFavoriteIds(ids);
      return true;
    } catch (err: unknown) {
      console.warn('Erro ao sincronizar remoção de favorito na API:', err);
      return false;
    }
  },

  async isFavorite(placeId: number): Promise<boolean> {
    const ids = getStoredFavoriteIds();
    if (ids.includes(placeId)) {
      return true;
    }

    if (USE_MOCK_DATA) {
      return false;
    }

    const token = getAuthToken();
    if (!token) {
      return false;
    }

    try {
      const records = await getFavoriteRecords();
      return records.some(
        (record) => Number(record.place_id) === placeId
      );
    } catch {
      return false;
    }
  },

  async getFavoriteEvents(): Promise<EventItem[]> {
    if (USE_MOCK_DATA) {
      const ids = getStoredFavoriteEventIds();
      const favorites = mockEvents.filter((event) =>
        ids.includes(event.id)
      );
      return simulateNetworkDelay(favorites, 100);
    }

    const token = getAuthToken();
    if (!token) {
      const ids = getStoredFavoriteEventIds();
      if (ids.length === 0) return [];
      const allEvents = await eventsApi.getAll();
      return allEvents.filter((e) => ids.includes(e.id));
    }

    const records = await getFavoriteRecords();
    const embeddedEvents = records
      .filter((record) => record.event)
      .map((record) => adaptEvent(record.event!));

    const missingEventIds = records
      .filter((record) => record.event_id && !record.event)
      .map((record) => Number(record.event_id));

    let apiEvents = embeddedEvents;
    if (missingEventIds.length > 0) {
      const allEvents = await eventsApi.getAll();
      const extraEvents = allEvents.filter(
        (e) =>
          missingEventIds.includes(e.id) &&
          !apiEvents.some((existing) => existing.id === e.id)
      );
      apiEvents = [...apiEvents, ...extraEvents];
    }

    saveStoredFavoriteEventIds(apiEvents.map((e) => e.id));
    return apiEvents;
  },

  async addFavoriteEvent(eventId: number): Promise<boolean> {
    if (USE_MOCK_DATA) {
      const ids = getStoredFavoriteEventIds();
      if (!ids.includes(eventId)) {
        saveStoredFavoriteEventIds([...ids, eventId]);
      }
      return simulateNetworkDelay(true, 50);
    }

    const token = getAuthToken();
    if (!token) {
      const ids = getStoredFavoriteEventIds();
      if (!ids.includes(eventId)) {
        saveStoredFavoriteEventIds([...ids, eventId]);
      }
      return true;
    }

    try {
      await apiClient('/favorites', {
        method: 'POST',
        body: JSON.stringify({
          event_id: eventId,
        }),
      });
      const ids = getStoredFavoriteEventIds();
      if (!ids.includes(eventId)) {
        saveStoredFavoriteEventIds([...ids, eventId]);
      }
      return true;
    } catch (err: unknown) {
      console.warn('Erro ao sincronizar adição de evento favorito na API:', err);
      return false;
    }
  },

  async removeFavoriteEvent(eventId: number): Promise<boolean> {
    if (USE_MOCK_DATA) {
      const ids = getStoredFavoriteEventIds().filter((id) => id !== eventId);
      saveStoredFavoriteEventIds(ids);
      return simulateNetworkDelay(true, 50);
    }

    const token = getAuthToken();
    if (!token) {
      const ids = getStoredFavoriteEventIds().filter((id) => id !== eventId);
      saveStoredFavoriteEventIds(ids);
      return true;
    }

    try {
      const favoriteId = await findEventFavoriteId(eventId);
      if (favoriteId) {
        await apiClient(`/favorites/${favoriteId}`, {
          method: 'DELETE',
        });
      }
      const ids = getStoredFavoriteEventIds().filter((id) => id !== eventId);
      saveStoredFavoriteEventIds(ids);
      return true;
    } catch (err: unknown) {
      console.warn('Erro ao sincronizar remoção de evento favorito na API:', err);
      return false;
    }
  },
};
