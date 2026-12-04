import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Place, EventItem } from '../types';
import { favoritesApi } from '../services/api/favorites';
import { useFavorites } from '../context/FavoritesContext';
import { PlaceCard } from '../components/cards/PlaceCard';
import { EventCard } from '../components/cards/EventCard';
import { EmptyState } from '../components/common/EmptyState';
import { LoadingState } from '../components/common/LoadingState';
import { ErrorState } from '../components/common/ErrorState';
import { ApiDiagnosticReport } from '../services/api/diagnostics';
import { ApiError } from '../services/api/config';
import { setPageMeta } from '../utils/seo';
import { Heart, Calendar, Building2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { EmailVerificationBanner } from '../components/common/EmailVerificationBanner';

export const FavoritesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { favoriteIds, favoriteEventIds } = useFavorites();
  const [activeTab, setActiveTab] = useState<'places' | 'events'>('places');
  const [loadedPlaces, setLoadedPlaces] = useState<Place[]>([]);
  const [loadedEvents, setLoadedEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [diagnostic, setDiagnostic] = useState<ApiDiagnosticReport | undefined>();

  useEffect(() => {
    setPageMeta({
      title: 'Meus Favoritos no Cariri',
      description: 'Lugares e eventos favoritos salvos para sua jornada no Cariri cearense.',
    });
  }, []);

  const loadFavorites = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    setDiagnostic(undefined);

    try {
      const [placesData, eventsData] = await Promise.all([
        favoritesApi.getFavorites(),
        favoritesApi.getFavoriteEvents(),
      ]);
      setLoadedPlaces(placesData);
      setLoadedEvents(eventsData);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(err.userFriendlyMessage);
        setDiagnostic(err.diagnostic);
      } else if (err && typeof err === 'object' && 'userFriendlyMessage' in err) {
        setErrorMessage((err as { userFriendlyMessage: string }).userFriendlyMessage);
        setDiagnostic((err as { diagnostic?: ApiDiagnosticReport }).diagnostic);
      } else {
        setErrorMessage('Não foi possível carregar seus itens salvos.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites, isAuthenticated, user?.id]);

  // Reflete remoções imediatas feitas pelo botão de favorito na própria tela
  const favoritePlaces = useMemo(
    () => loadedPlaces.filter((p) => favoriteIds.includes(p.id)),
    [loadedPlaces, favoriteIds]
  );

  const favoriteEvents = useMemo(
    () => loadedEvents.filter((e) => favoriteEventIds.includes(e.id)),
    [loadedEvents, favoriteEventIds]
  );

  const totalCount = favoritePlaces.length + favoriteEvents.length;

  return (
    <div className="px-4 py-4 max-w-7xl mx-auto space-y-4">
      {/* Header */}
      <div className="border-b border-gray-100 pb-3">
        <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
          Salvos
        </h1>
        <p className="text-xs text-gray-500 mt-0.5">
          {totalCount} {totalCount === 1 ? 'experiência guardada' : 'experiências guardadas na sua lista pessoal'}
        </p>

        <EmailVerificationBanner
          actionLabel="sincronizar seus salvos na nuvem"
          variant="inline"
          className="mt-3"
          dismissible
        />

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 mt-3" role="tablist" aria-label="Categorias de salvos">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'places'}
            onClick={() => setActiveTab('places')}
            className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 focus-visible:ring-2 focus-visible:ring-[#DE1F2A] outline-none ${
              activeTab === 'places'
                ? 'bg-[#1F2024] text-white shadow-xs'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Locais Salvos ({favoritePlaces.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'events'}
            onClick={() => setActiveTab('events')}
            className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 focus-visible:ring-2 focus-visible:ring-[#DE1F2A] outline-none ${
              activeTab === 'events'
                ? 'bg-[#DE1F2A] text-white shadow-xs'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Eventos Salvos ({favoriteEvents.length})</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <LoadingState count={3} />
      ) : errorMessage ? (
        <ErrorState
          title="Erro ao carregar salvos"
          message={errorMessage}
          diagnostic={diagnostic}
          onRetry={loadFavorites}
        />
      ) : activeTab === 'places' ? (
        favoritePlaces.length === 0 ? (
          <EmptyState
            icon={<Heart className="w-8 h-8 text-[#DE1F2A]" />}
            title="Nenhum local salvo ainda"
            description="Toque no coração dos locais que você mais gostar para salvar sua lista personalizada de experiências no Cariri."
            actionText="Explorar Locais"
            onAction={() => navigate('/explorar')}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {favoritePlaces.map((place) => (
              <PlaceCard key={place.id} place={place} variant="grid" />
            ))}
          </div>
        )
      ) : favoriteEvents.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-8 h-8 text-[#DE1F2A]" />}
          title="Nenhum evento salvo ainda"
          description="Navegue pela agenda cultural e salve os shows, festivais e romarias que você quer acompanhar."
          actionText="Ver Agenda Cultural"
          onAction={() => navigate('/explorar')}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {favoriteEvents.map((event) => (
            <EventCard key={event.id} event={event} variant="standard" />
          ))}
        </div>
      )}
    </div>
  );
};
