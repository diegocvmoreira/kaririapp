import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { favoritesApi } from '../services/api/favorites';
import { analytics } from '../services/analyticsService';
import { useAuth } from './AuthContext';

interface FavoritesContextType {
  favoriteIds: number[];
  favoriteEventIds: number[];
  isFavorite: (placeId: number) => boolean;
  toggleFavorite: (placeId: number, slug?: string) => Promise<void>;
  isEventFavorite: (eventId: number) => boolean;
  toggleEventFavorite: (eventId: number, slug?: string) => Promise<void>;
  loading: boolean;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

export const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [favoriteIds, setFavoriteIds] = useState<number[]>(() => favoritesApi.getInitialIds());
  const [favoriteEventIds, setFavoriteEventIds] = useState<number[]>(() =>
    favoritesApi.getInitialEventIds()
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    Promise.all([
      favoritesApi.getFavorites(),
      favoritesApi.getFavoriteEvents(),
    ])
      .then(([favs, favEvents]) => {
        if (cancelled) return;
        setFavoriteIds(favs.map((p) => p.id));
        setFavoriteEventIds(favEvents.map((e) => e.id));
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('Não foi possível sincronizar favoritos:', err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  const isFavorite = useCallback(
    (placeId: number) => favoriteIds.includes(placeId),
    [favoriteIds]
  );

  const toggleFavorite = useCallback(
    async (placeId: number, slug?: string) => {
      const wasFav = favoriteIds.includes(placeId);
      if (wasFav) {
        setFavoriteIds((prev) => prev.filter((id) => id !== placeId));
        analytics.track('favorite_remove', {
          item_id: placeId,
          item_type: 'place',
          item_slug: slug || `place-${placeId}`,
        });
        const ok = await favoritesApi.removeFavorite(placeId);
        if (!ok) {
          setFavoriteIds((prev) => (prev.includes(placeId) ? prev : [...prev, placeId]));
        }
      } else {
        setFavoriteIds((prev) => (prev.includes(placeId) ? prev : [...prev, placeId]));
        analytics.track('favorite_add', {
          item_id: placeId,
          item_type: 'place',
          item_slug: slug || `place-${placeId}`,
        });
        const ok = await favoritesApi.addFavorite(placeId);
        if (!ok) {
          setFavoriteIds((prev) => prev.filter((id) => id !== placeId));
        }
      }
    },
    [favoriteIds]
  );

  const isEventFavorite = useCallback(
    (eventId: number) => favoriteEventIds.includes(eventId),
    [favoriteEventIds]
  );

  const toggleEventFavorite = useCallback(
    async (eventId: number, slug?: string) => {
      const wasFav = favoriteEventIds.includes(eventId);
      if (wasFav) {
        setFavoriteEventIds((prev) => prev.filter((id) => id !== eventId));
        analytics.track('favorite_remove', {
          item_id: eventId,
          item_type: 'event',
          item_slug: slug || `event-${eventId}`,
        });
        const ok = await favoritesApi.removeFavoriteEvent(eventId);
        if (!ok) {
          setFavoriteEventIds((prev) => (prev.includes(eventId) ? prev : [...prev, eventId]));
        }
      } else {
        setFavoriteEventIds((prev) => (prev.includes(eventId) ? prev : [...prev, eventId]));
        analytics.track('favorite_add', {
          item_id: eventId,
          item_type: 'event',
          item_slug: slug || `event-${eventId}`,
        });
        const ok = await favoritesApi.addFavoriteEvent(eventId);
        if (!ok) {
          setFavoriteEventIds((prev) => prev.filter((id) => id !== eventId));
        }
      }
    },
    [favoriteEventIds]
  );

  return (
    <FavoritesContext.Provider
      value={{
        favoriteIds,
        favoriteEventIds,
        isFavorite,
        toggleFavorite,
        isEventFavorite,
        toggleEventFavorite,
        loading,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
};

export function useFavorites() {
  const context = useContext(FavoritesContext);
  if (!context) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return context;
}
