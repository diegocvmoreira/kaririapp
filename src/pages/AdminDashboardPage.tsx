import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Place, EventItem, BusinessClaim, User, City, Category, EntityStatus, UserRole } from '../types';
import { placesApi } from '../services/api/places';
import { eventsApi } from '../services/api/events';
import { businessClaimsApi } from '../services/api/businessClaims';
import { usersApi } from '../services/api/users';
import { citiesApi } from '../services/api/cities';
import { categoriesApi } from '../services/api/categories';
import {
  reviewsApi,
  AdminReviewItem,
  AdminReviewDecisionStatus,
  ReviewModerationStatus,
  LaravelPaginationMeta,
} from '../services/api/reviews';
import {
  runPlacesDiagnostics,
  EndpointDiagnosticResult,
  ApiDiagnosticCategory,
} from '../services/api/diagnostics';
import { API_BASE_URL, USE_MOCK_DATA } from '../services/api/config';
import { analytics } from '../services/analyticsService';
import { setPageMeta } from '../utils/seo';
import { BackButton } from '../components/common/BackButton';
import { PlaceFormModal } from '../components/admin/PlaceFormModal';
import { PlaceImportModal } from '../components/admin/PlaceImportModal';
import { EventFormModal } from '../components/admin/EventFormModal';
import { RejectClaimModal } from '../components/admin/RejectClaimModal';
import { ConfirmDeleteModal } from '../components/admin/ConfirmDeleteModal';
import { CityFormModal } from '../components/admin/CityFormModal';
import {
  Building2,
  Calendar,
  Users,
  Star,
  CheckCircle,
  XCircle,
  Clock,
  ShieldAlert,
  ChevronRight,
  ChevronLeft,
  Filter,
  Activity,
  Plus,
  Edit2,
  Trash2,
  Search,
  ExternalLink,
  MessageCircle,
  Phone,
  Tag,
  MapPin,
  Check,
  AlertCircle,
  RefreshCw,
  UploadCloud,
  Archive,
  Loader2,
  X,
} from 'lucide-react';

const AdminThumbnail: React.FC<{
  src?: string;
  alt: string;
  sizeClass: string;
  fallbackIcon: 'place' | 'event' | 'city';
}> = ({ src, alt, sizeClass, fallbackIcon }) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || src.startsWith('/placeholders/') || hasError) {
    return (
      <div
        className={`${sizeClass} bg-gray-100 text-gray-400 flex items-center justify-center shrink-0 border border-gray-100`}
        aria-hidden="true"
        title={hasError ? 'Falha ao carregar imagem' : undefined}
      >
        {fallbackIcon === 'event' ? (
          <Calendar className="w-5 h-5 text-amber-600" />
        ) : fallbackIcon === 'city' ? (
          <MapPin className="w-4 h-4 text-[#DE1F2A]" />
        ) : (
          <Building2 className="w-5 h-5 text-[#DE1F2A]" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setHasError(true)}
      className={`${sizeClass} object-cover shrink-0 border border-gray-100`}
    />
  );
};

const getEntityStatusBadge = (status?: EntityStatus) => {
  switch (status) {
    case 'published':
      return {
        label: 'Publicado',
        className: 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200',
      };
    case 'pending':
      return {
        label: 'Pendente',
        className: 'bg-amber-100 text-amber-800 hover:bg-amber-200',
      };
    case 'draft':
      return {
        label: 'Rascunho',
        className: 'bg-gray-100 text-gray-700 hover:bg-gray-200',
      };
    case 'rejected':
      return {
        label: 'Rejeitado',
        className: 'bg-red-100 text-red-700 hover:bg-red-200',
      };
    case 'archived':
      return {
        label: 'Arquivado',
        className: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
      };
    default:
      return {
        label: 'Pendente',
        className: 'bg-amber-100 text-amber-800 hover:bg-amber-200',
      };
  }
};

const getReviewStatusBadge = (status: ReviewModerationStatus) => {
  switch (status) {
    case 'published':
      return {
        label: 'Publicado',
        className: 'bg-emerald-100 text-emerald-800',
      };
    case 'rejected':
      return {
        label: 'Rejeitado',
        className: 'bg-red-100 text-red-700',
      };
    case 'archived':
      return {
        label: 'Arquivado',
        className: 'bg-slate-100 text-slate-700',
      };
    case 'pending':
    default:
      return {
        label: 'Pendente',
        className: 'bg-amber-100 text-amber-800',
      };
  }
};

const formatReviewDate = (rawDate?: string): string => {
  if (!rawDate) return 'Data indisponível';
  if (/^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(parsed);
    }
  }
  return rawDate;
};

export const AdminDashboardPage: React.FC = () => {
  const [places, setPlaces] = useState<Place[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [claims, setClaims] = useState<BusinessClaim[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [activeTab, setActiveTab] = useState<'places' | 'events' | 'cities' | 'users' | 'claims' | 'reviews' | 'diagnostics'>('places');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Search & Filter states
  const [placeSearch, setPlaceSearch] = useState('');
  const [placeCityFilter, setPlaceCityFilter] = useState('all');
  const [placeStatusFilter, setPlaceStatusFilter] = useState<'all' | EntityStatus>('all');
  const [placePage, setPlacePage] = useState(1);
  const PLACES_PER_PAGE = 8;

  const [eventSearch, setEventSearch] = useState('');
  const [eventCityFilter, setEventCityFilter] = useState('all');
  const [eventStatusFilter, setEventStatusFilter] = useState<'all' | EntityStatus>('all');
  const [eventPage, setEventPage] = useState(1);
  const EVENTS_PER_PAGE = 6;

  const [citySearch, setCitySearch] = useState('');
  const [cityStatusFilter, setCityStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [cityRegionFilter, setCityRegionFilter] = useState<'all' | 'cariri' | 'outside'>('all');
  const [cityPage, setCityPage] = useState(1);
  const CITIES_PER_PAGE = 8;

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [userPage, setUserPage] = useState(1);
  const USERS_PER_PAGE = 5;

  const [claimPage, setClaimPage] = useState(1);
  const CLAIMS_PER_PAGE = 5;

  // Reviews moderation states
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [reviewsMeta, setReviewsMeta] = useState<LaravelPaginationMeta | null>(null);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'all' | ReviewModerationStatus>('pending');
  const [reviewPage, setReviewPage] = useState(1);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [reviewStatusCounts, setReviewStatusCounts] = useState<Record<ReviewModerationStatus, number | null>>({
    pending: null,
    published: null,
    rejected: null,
    archived: null,
  });
  const [updatingReviewId, setUpdatingReviewId] = useState<number | null>(null);
  const [confirmReviewAction, setConfirmReviewAction] = useState<{
    review: AdminReviewItem;
    targetStatus: 'rejected' | 'archived';
  } | null>(null);
  const [reviewActionFeedback, setReviewActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setPlacePage(1);
  }, [placeSearch, placeCityFilter, placeStatusFilter]);

  useEffect(() => {
    setEventPage(1);
  }, [eventSearch, eventCityFilter, eventStatusFilter]);

  useEffect(() => {
    setCityPage(1);
  }, [citySearch, cityStatusFilter, cityRegionFilter]);

  useEffect(() => {
    setUserPage(1);
  }, [userSearch, userRoleFilter, userStatusFilter]);

  // Modals state
  const [isPlaceModalOpen, setIsPlaceModalOpen] = useState(false);
  const [editingPlace, setEditingPlace] = useState<Place | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);

  const [isCityModalOpen, setIsCityModalOpen] = useState(false);
  const [editingCity, setEditingCity] = useState<City | null>(null);

  const [rejectingClaim, setRejectingClaim] = useState<BusinessClaim | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'local' | 'evento' | 'cidade';
    id: number;
    title: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Toast / feedback message
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadSeqRef = useRef(0);
  const reviewLoadSeqRef = useRef(0);

  // Diagnostics runner state
  const [diagResults, setDiagResults] = useState<EndpointDiagnosticResult[]>([]);
  const [isRunningDiag, setIsRunningDiag] = useState(false);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setFeedback({ type, message });
    feedbackTimerRef.current = setTimeout(() => setFeedback(null), 4000);
  };

  const loadReviews = useCallback(
    async (
      statusFilter: 'all' | ReviewModerationStatus = reviewStatusFilter,
      page: number = reviewPage,
      refreshStatusCounts: boolean = false
    ) => {
      const seq = ++reviewLoadSeqRef.current;
      setIsLoadingReviews(true);
      setReviewsError(null);

      try {
        const res = await reviewsApi.getAdminAll(statusFilter, page);
        if (seq !== reviewLoadSeqRef.current) return;

        setReviews(res.data);
        setReviewsMeta(res.meta || null);

        if (statusFilter !== 'all') {
          const totalForStatus = res.meta?.total ?? res.data.length;
          setReviewStatusCounts((prev) => ({
            ...prev,
            [statusFilter]: totalForStatus,
          }));
        }

        if (refreshStatusCounts) {
          const statusesToFetch = (['pending', 'published', 'rejected', 'archived'] as ReviewModerationStatus[]).filter(
            (st) => st !== statusFilter
          );
          const countResults = await Promise.allSettled(
            statusesToFetch.map((st) => reviewsApi.getAdminAll(st, 1))
          );
          if (seq !== reviewLoadSeqRef.current) return;

          setReviewStatusCounts((prev) => {
            const next = { ...prev };
            statusesToFetch.forEach((st, idx) => {
              const outcome = countResults[idx];
              if (outcome.status === 'fulfilled') {
                next[st] = outcome.value.meta?.total ?? outcome.value.data.length;
              }
            });
            return next;
          });
        }
      } catch (err: unknown) {
        if (seq !== reviewLoadSeqRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar as avaliações para moderação.';
        setReviewsError(msg);
      } finally {
        if (seq === reviewLoadSeqRef.current) {
          setIsLoadingReviews(false);
        }
      }
    },
    [reviewStatusFilter, reviewPage]
  );

  const loadAllData = () => {
    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    setLoadError(null);
    Promise.allSettled([
      placesApi.getAdminAll(),
      eventsApi.getAdminAll(),
      businessClaimsApi.getAll(),
      usersApi.getAll(),
      citiesApi.getAll(),
      categoriesApi.getAll(),
      reviewsApi.getAdminAll('pending', 1),
    ]).then(([placesRes, eventsRes, claimsRes, usersRes, citiesRes, categoriesRes, reviewsRes]) => {
      if (seq !== loadSeqRef.current) return;
      const errors: string[] = [];

      if (placesRes.status === 'fulfilled') setPlaces(placesRes.value);
      else errors.push(`Locais: ${placesRes.reason instanceof Error ? placesRes.reason.message : 'erro desconhecido'}`);

      if (eventsRes.status === 'fulfilled') setEvents(eventsRes.value);
      else errors.push(`Eventos: ${eventsRes.reason instanceof Error ? eventsRes.reason.message : 'erro desconhecido'}`);

      if (claimsRes.status === 'fulfilled') setClaims(claimsRes.value);
      else errors.push(`Reivindicações: ${claimsRes.reason instanceof Error ? claimsRes.reason.message : 'erro desconhecido'}`);

      if (usersRes.status === 'fulfilled') setUsers(usersRes.value.users);
      else errors.push(`Usuários: ${usersRes.reason instanceof Error ? usersRes.reason.message : 'erro desconhecido'}`);

      if (citiesRes.status === 'fulfilled') setCities(citiesRes.value);
      else errors.push(`Cidades: ${citiesRes.reason instanceof Error ? citiesRes.reason.message : 'erro desconhecido'}`);

      if (categoriesRes.status === 'fulfilled') setCategories(categoriesRes.value);
      else errors.push(`Categorias: ${categoriesRes.reason instanceof Error ? categoriesRes.reason.message : 'erro desconhecido'}`);

      if (reviewsRes.status === 'fulfilled') {
        const pendingTotal = reviewsRes.value.meta?.total ?? reviewsRes.value.data.length;
        setReviewStatusCounts((prev) => ({ ...prev, pending: pendingTotal }));
        if (reviewStatusFilter === 'pending' && reviewPage === 1) {
          setReviews(reviewsRes.value.data);
          setReviewsMeta(reviewsRes.value.meta || null);
          setReviewsError(null);
        }
      } else {
        const reviewErrMsg =
          reviewsRes.reason instanceof Error ? reviewsRes.reason.message : 'erro desconhecido';
        errors.push(`Avaliações: ${reviewErrMsg}`);
        setReviewsError(reviewErrMsg);
      }

      if (errors.length > 0) {
        setLoadError(errors.join(' | '));
      }
      setIsLoading(false);
    });
  };

  useEffect(() => {
    setPageMeta({
      title: 'Painel Administrativo - Kariri.app',
      description: 'Gestão de locais, eventos, usuários e reivindicações de empresas do Kariri.app.',
    });
    loadAllData();

    const handleUpdate = () => {
      loadAllData();
    };
    window.addEventListener('kariri:places_updated', handleUpdate);
    window.addEventListener('kariri:events_updated', handleUpdate);
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      window.removeEventListener('kariri:places_updated', handleUpdate);
      window.removeEventListener('kariri:events_updated', handleUpdate);
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'reviews') {
      loadReviews(reviewStatusFilter, reviewPage, true);
    }
  }, [activeTab, reviewStatusFilter, reviewPage, loadReviews]);

  useEffect(() => {
    if (!confirmReviewAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && updatingReviewId === null) {
        setConfirmReviewAction(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmReviewAction, updatingReviewId]);

  // Place CRUD handlers
  const handleSavePlace = async (data: Partial<Place>) => {
    try {
      if (editingPlace) {
        const updated = await placesApi.update(editingPlace.id, data);
        setPlaces((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        showFeedback('success', `Local "${updated.name}" atualizado com sucesso!`);
      } else {
        const created = await placesApi.create(data);
        setPlaces((prev) => [created, ...prev]);
        showFeedback('success', `Local "${created.name}" cadastrado com sucesso!`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao processar local.';
      showFeedback('error', msg);
      throw err;
    }
  };

  const handleTogglePlaceStatus = async (place: Place) => {
    const nextStatus: EntityStatus = place.status === 'published' ? 'draft' : 'published';
    try {
      await placesApi.updateStatus(place.id, nextStatus);
      setPlaces((prev) =>
        prev.map((p) => (p.id === place.id ? { ...p, status: nextStatus } : p))
      );
      showFeedback('success', `Status de "${place.name}" alterado para ${nextStatus}.`);
    } catch (err: unknown) {
      showFeedback('error', err instanceof Error ? err.message : 'Falha ao alterar status do local.');
    }
  };

  // Event CRUD handlers
  const handleSaveEvent = async (data: Partial<EventItem>) => {
    try {
      if (editingEvent) {
        const updated = await eventsApi.update(editingEvent.id, data);
        setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
        showFeedback('success', `Evento "${updated.title}" atualizado com sucesso!`);
      } else {
        const created = await eventsApi.create(data);
        setEvents((prev) => [created, ...prev]);
        showFeedback('success', `Evento "${created.title}" cadastrado com sucesso!`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao processar evento.';
      showFeedback('error', msg);
      throw err;
    }
  };

  const handleToggleEventStatus = async (event: EventItem) => {
    const nextStatus: EntityStatus = event.status === 'published' ? 'draft' : 'published';
    try {
      await eventsApi.updateStatus(event.id, nextStatus);
      setEvents((prev) =>
        prev.map((e) => (e.id === event.id ? { ...e, status: nextStatus } : e))
      );
      showFeedback('success', `Status de "${event.title}" alterado para ${nextStatus}.`);
    } catch (err: unknown) {
      showFeedback('error', err instanceof Error ? err.message : 'Falha ao alterar status do evento.');
    }
  };

  // Confirm delete handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.type === 'local') {
        await placesApi.delete(deleteTarget.id);
        setPlaces((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        showFeedback('success', `Local "${deleteTarget.title}" excluído.`);
      } else if (deleteTarget.type === 'evento') {
        await eventsApi.delete(deleteTarget.id);
        setEvents((prev) => prev.filter((e) => e.id !== deleteTarget.id));
        showFeedback('success', `Evento "${deleteTarget.title}" excluído.`);
      } else {
        await citiesApi.delete(deleteTarget.id);
        setCities((prev) => prev.filter((c) => c.id !== deleteTarget.id));
        showFeedback('success', `Cidade "${deleteTarget.title}" excluída com sucesso.`);
      }
      setDeleteTarget(null);
    } catch (err: unknown) {
      showFeedback('error', err instanceof Error ? err.message : 'Falha ao realizar exclusão no backend.');
    } finally {
      setIsDeleting(false);
    }
  };

  // City handlers
  const handleSaveCity = async (data: Partial<City>) => {
    try {
      if (editingCity) {
        const updated = await citiesApi.update(editingCity.id, data);
        setCities((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        showFeedback('success', `Cidade "${updated.name}" atualizada com sucesso!`);
      } else {
        const created = await citiesApi.create(data);
        setCities((prev) => [created, ...prev]);
        showFeedback('success', `Cidade "${created.name}" cadastrada com sucesso!`);
      }
      setIsCityModalOpen(false);
      setEditingCity(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao salvar cidade.';
      showFeedback('error', msg);
      throw err;
    }
  };

  const handleToggleCityStatus = async (cityItem: City) => {
    try {
      const nextStatus = cityItem.is_active ? 'inactive' : 'active';
      const updated = await citiesApi.update(cityItem.id, {
        is_active: !cityItem.is_active,
        status: nextStatus,
      });
      setCities((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      showFeedback(
        'success',
        `Cidade "${cityItem.name}" agora está ${updated.is_active ? 'ativa' : 'inativa'}.`
      );
    } catch (err: unknown) {
      showFeedback('error', err instanceof Error ? err.message : 'Falha ao alterar status da cidade.');
    }
  };

  // Claim handlers
  const handleApproveClaim = async (claim: BusinessClaim) => {
    try {
      await businessClaimsApi.updateStatus(claim.id, 'approved');
      setClaims((prev) =>
        prev.map((c) => (c.id === claim.id ? { ...c, status: 'approved' } : c))
      );

      // Dispara evento claim_approved sem PII
      analytics.track('claim_approved', {
        place_id: claim.place_id,
        place_slug: `place-${claim.place_id}`,
        claim_role_type: 'business_owner',
      });

      showFeedback('success', `Reivindicação de "${claim.place_name}" aprovada.`);
    } catch (err: unknown) {
      showFeedback('error', err instanceof Error ? err.message : 'Falha ao aprovar reivindicação.');
    }
  };

  const handleConfirmRejectClaim = async (reason: string) => {
    if (!rejectingClaim) return;
    try {
      await businessClaimsApi.updateStatus(rejectingClaim.id, 'rejected', reason);
      setClaims((prev) =>
        prev.map((c) =>
          c.id === rejectingClaim.id ? { ...c, status: 'rejected', message: `${c.message} [Rejeitado: ${reason}]` } : c
        )
      );
      showFeedback('success', `Reivindicação de "${rejectingClaim.place_name}" rejeitada.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao rejeitar reivindicação.';
      showFeedback('error', msg);
      throw err;
    }
  };

  // User handlers
  const handleToggleUserStatus = async (user: User) => {
    const nextStatus = user.status === 'active' ? 'inactive' : 'active';
    try {
      await usersApi.updateStatus(user.id, nextStatus as 'active' | 'inactive');
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, status: nextStatus } : u))
      );
      showFeedback('success', `Status de ${user.name} alterado para ${nextStatus}.`);
    } catch (err: unknown) {
      showFeedback('error', err instanceof Error ? err.message : 'Falha ao alterar status do usuário.');
    }
  };

  const handleChangeUserRole = async (user: User, newRole: UserRole) => {
    try {
      await usersApi.updateRole(user.id, newRole);
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, role: newRole } : u))
      );
      showFeedback('success', `Função de ${user.name} alterada para ${newRole}.`);
    } catch (err: unknown) {
      showFeedback('error', err instanceof Error ? err.message : 'Falha ao alterar função do usuário.');
    }
  };

  // Review moderation handler
  const handleModerateReview = async (
    review: AdminReviewItem,
    targetStatus: AdminReviewDecisionStatus
  ) => {
    setUpdatingReviewId(review.id);
    setReviewActionFeedback(null);
    setReviewsError(null);

    try {
      const updated = await reviewsApi.updateAdminStatus(review.id, targetStatus);
      const actionVerb =
        targetStatus === 'published'
          ? 'aprovada e publicada'
          : targetStatus === 'rejected'
          ? 'rejeitada'
          : 'arquivada';
      const successMessage = `Avaliação #${updated.id} de ${updated.user_name} foi ${actionVerb}.`;

      showFeedback('success', successMessage);
      setReviewActionFeedback({ type: 'success', message: successMessage });
      setConfirmReviewAction(null);

      // Recarrega a página atual (ou volta 1 página se o último item da página filtrada saiu do filtro)
      const shouldStepBack =
        reviewStatusFilter !== 'all' &&
        reviews.length === 1 &&
        reviewPage > 1;
      const nextPage = shouldStepBack ? reviewPage - 1 : reviewPage;
      if (nextPage !== reviewPage) {
        setReviewPage(nextPage);
      }
      await loadReviews(reviewStatusFilter, nextPage, true);
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar o status da avaliação.';
      showFeedback('error', errMsg);
      setReviewActionFeedback({ type: 'error', message: errMsg });
      setReviewsError(errMsg);
    } finally {
      setUpdatingReviewId(null);
    }
  };

  // Diagnostics runner
  const handleRunDiagnostics = async () => {
    setIsRunningDiag(true);
    try {
      const results = await runPlacesDiagnostics();
      setDiagResults(results);
    } finally {
      setIsRunningDiag(false);
    }
  };

  const pendingPlacesCount = places.filter((p) => p.status === 'pending').length;
  const pendingEventsCount = events.filter((e) => e.status === 'pending').length;

  // Filtering places
  const filteredPlaces = places.filter((p) => {
    const matchesSearch =
      !placeSearch ||
      p.name.toLowerCase().includes(placeSearch.toLowerCase()) ||
      p.category_name.toLowerCase().includes(placeSearch.toLowerCase());
    const matchesCity = placeCityFilter === 'all' || p.city_slug === placeCityFilter;
    const effectiveStatus = p.status || 'pending';
    const matchesStatus = placeStatusFilter === 'all' || effectiveStatus === placeStatusFilter;
    return matchesSearch && matchesCity && matchesStatus;
  });

  // Filtering events
  const filteredEvents = events.filter((e) => {
    const matchesSearch =
      !eventSearch ||
      e.title.toLowerCase().includes(eventSearch.toLowerCase()) ||
      e.category.toLowerCase().includes(eventSearch.toLowerCase());
    const matchesCity = eventCityFilter === 'all' || e.city_slug === eventCityFilter;
    const effectiveStatus = e.status || 'pending';
    const matchesStatus = eventStatusFilter === 'all' || effectiveStatus === eventStatusFilter;
    return matchesSearch && matchesCity && matchesStatus;
  });

  const totalPlacePages = Math.max(1, Math.ceil(filteredPlaces.length / PLACES_PER_PAGE));
  const safePlacePage = Math.min(placePage, totalPlacePages);
  const paginatedPlaces = filteredPlaces.slice(
    (safePlacePage - 1) * PLACES_PER_PAGE,
    safePlacePage * PLACES_PER_PAGE
  );

  const totalEventPages = Math.max(1, Math.ceil(filteredEvents.length / EVENTS_PER_PAGE));
  const safeEventPage = Math.min(eventPage, totalEventPages);
  const paginatedEvents = filteredEvents.slice(
    (safeEventPage - 1) * EVENTS_PER_PAGE,
    safeEventPage * EVENTS_PER_PAGE
  );

  // Filtering cities
  const filteredCities = cities.filter((c) => {
    const q = citySearch.toLowerCase().trim();
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.slug.toLowerCase().includes(q) ||
      c.state.toLowerCase().includes(q) ||
      (c.country || 'Brasil').toLowerCase().includes(q);

    const matchesStatus =
      cityStatusFilter === 'all'
        ? true
        : cityStatusFilter === 'active'
        ? c.is_active
        : !c.is_active;

    const matchesRegion =
      cityRegionFilter === 'all'
        ? true
        : cityRegionFilter === 'cariri'
        ? c.is_cariri_region === true
        : c.is_cariri_region === false;

    return matchesSearch && matchesStatus && matchesRegion;
  });

  const totalCityPages = Math.max(1, Math.ceil(filteredCities.length / CITIES_PER_PAGE));
  const safeCityPage = Math.min(cityPage, totalCityPages);
  const paginatedCities = filteredCities.slice(
    (safeCityPage - 1) * CITIES_PER_PAGE,
    safeCityPage * CITIES_PER_PAGE
  );

  // Filtering users
  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      !userSearch ||
      u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearch.toLowerCase());
    const matchesRole = userRoleFilter === 'all' || u.role === userRoleFilter;
    const matchesStatus = userStatusFilter === 'all' || (u.status || 'active') === userStatusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const safeUserPage = Math.min(userPage, totalUserPages);
  const paginatedUsers = filteredUsers.slice(
    (safeUserPage - 1) * USERS_PER_PAGE,
    safeUserPage * USERS_PER_PAGE
  );

  const totalClaimPages = Math.max(1, Math.ceil(claims.length / CLAIMS_PER_PAGE));
  const safeClaimPage = Math.min(claimPage, totalClaimPages);
  const paginatedClaims = claims.slice(
    (safeClaimPage - 1) * CLAIMS_PER_PAGE,
    safeClaimPage * CLAIMS_PER_PAGE
  );

  const getCategoryBadge = (category?: ApiDiagnosticCategory) => {
    switch (category) {
      case 'CORS':
        return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'CLOUDFLARE':
        return 'bg-orange-100 text-orange-700 border-orange-200';
      case 'ROTA':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'AUTENTICACAO':
        return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'FORMATO_JSON':
        return 'bg-rose-100 text-rose-700 border-rose-200';
      case 'REDE':
        return 'bg-gray-100 text-gray-700 border-gray-200';
      default:
        return 'bg-red-100 text-red-700 border-red-200';
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6 animate-in fade-in pb-16">
      {/* Toast Alert */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          aria-live={feedback.type === 'error' ? 'assertive' : 'polite'}
          className={`fixed top-4 right-4 z-50 p-4 rounded-2xl shadow-xl border flex items-center gap-3 animate-in slide-in-from-top duration-200 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-red-50 text-red-900 border-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span className="text-xs sm:text-sm font-bold">{feedback.message}</span>
        </div>
      )}

      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BackButton fallbackTo="/perfil" />
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
              Painel Administrativo
            </h1>
            <p className="text-xs text-gray-500">
              Gestão completa de locais, eventos, usuários e empresas do Kariri.app
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAllData}
            title="Recarregar dados"
            className="p-2 rounded-xl bg-white border border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50 transition"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <span className="px-3 py-1.5 bg-black text-white text-[11px] font-bold rounded-xl shadow-xs">
            Modo Administrador
          </span>
        </div>
      </div>

      {/* Erro de carregamento administrativo (ex.: 401/403/500) */}
      {loadError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Falha ao carregar alguns recursos administrativos</p>
              <p className="text-[11px] text-red-700 mt-0.5 break-all">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadAllData}
            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shrink-0 self-start sm:self-center transition"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* 1. Indicadores Chave */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#FDE8E9] text-[#DE1F2A] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xl font-black text-gray-900">{places.length}</span>
            <p className="text-[11px] text-gray-500">Locais no Guia</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xl font-black text-gray-900">{events.length}</span>
            <p className="text-[11px] text-gray-500">Eventos na Agenda</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xl font-black text-gray-900">{claims.length}</span>
            <p className="text-[11px] text-gray-500">Reivindicações</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xl font-black text-gray-900">{users.length}</span>
            <p className="text-[11px] text-gray-500">Usuários Ativos</p>
          </div>
        </div>
      </div>

      {/* 2. Abas de Navegação */}
      <div className="flex gap-2 border-b border-gray-200 pb-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('places')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'places'
              ? 'bg-black text-white shadow-xs'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Gestão de Locais ({places.length})</span>
          {pendingPlacesCount > 0 && (
            <span className="w-2 h-2 rounded-full bg-amber-500" title={`${pendingPlacesCount} pendente(s)`} />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('events')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'events'
              ? 'bg-black text-white shadow-xs'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Gestão de Eventos ({events.length})</span>
          {pendingEventsCount > 0 && (
            <span className="w-2 h-2 rounded-full bg-amber-500" title={`${pendingEventsCount} pendente(s)`} />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cities')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'cities'
              ? 'bg-black text-white shadow-xs'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Gestão de Cidades ({cities.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'users'
              ? 'bg-black text-white shadow-xs'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Usuários ({users.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('claims')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === 'claims'
              ? 'bg-black text-white shadow-xs'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Reivindicações ({claims.length})</span>
          {claims.some((c) => c.status === 'pending') && (
            <span className="w-2 h-2 rounded-full bg-[#DE1F2A]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === 'reviews'
              ? 'bg-black text-white shadow-xs'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Star className="w-3.5 h-3.5 text-amber-500" />
          <span>
            Avaliações
            {reviewStatusCounts.pending !== null ? ` (${reviewStatusCounts.pending} pendentes)` : ''}
          </span>
          {(reviewStatusCounts.pending ?? 0) > 0 && (
            <span
              className="w-2 h-2 rounded-full bg-amber-500"
              title={`${reviewStatusCounts.pending} avaliação(ões) pendente(s)`}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('diagnostics')}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'diagnostics'
              ? 'bg-[#DE1F2A] text-white shadow-xs'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Diagnóstico da API</span>
        </button>
      </div>

      {/* 3. CONTEÚDO DAS ABAS */}

      {/* ABA: GESTÃO DE LOCAIS (4.1) */}
      {activeTab === 'places' && (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-gray-900">Locais e Estabelecimentos Cadastrados</h2>
              <p className="text-xs text-gray-500">Criação, edição, exclusão e alteração de status em tempo real</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="px-4 py-2.5 bg-gray-900 hover:bg-black text-white text-xs font-bold rounded-2xl flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition"
              >
                <UploadCloud className="w-4 h-4 text-amber-400" />
                <span>Importar locais JSON</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingPlace(null);
                  setIsPlaceModalOpen(true);
                }}
                className="px-4 py-2.5 bg-[#DE1F2A] hover:bg-[#C51620] text-white text-xs font-bold rounded-2xl flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Local</span>
              </button>
            </div>
          </div>

          {/* Filtros e Busca */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={placeSearch}
                onChange={(e) => setPlaceSearch(e.target.value)}
                placeholder="Buscar por nome ou categoria..."
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
              />
            </div>
            <select
              value={placeStatusFilter}
              onChange={(e) => setPlaceStatusFilter(e.target.value as 'all' | EntityStatus)}
              aria-label="Filtrar locais por status"
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
            >
              <option value="all">Todos os Status ({places.length})</option>
              <option value="pending">Pendentes ({pendingPlacesCount})</option>
              <option value="published">Publicados</option>
              <option value="draft">Rascunhos</option>
              <option value="rejected">Rejeitados</option>
              <option value="archived">Arquivados</option>
            </select>
            <select
              value={placeCityFilter}
              onChange={(e) => setPlaceCityFilter(e.target.value)}
              aria-label="Filtrar locais por cidade"
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
            >
              <option value="all">Todas as Cidades</option>
              {cities.map((city) => (
                <option key={city.id} value={city.slug}>
                  {city.name}
                </option>
              ))}
            </select>
          </div>

          {/* Lista de Locais */}
          {filteredPlaces.length === 0 ? (
            <div className="text-center py-12 text-gray-400 text-xs">
              Nenhum local encontrado para os filtros selecionados.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="divide-y divide-gray-100">
                {paginatedPlaces.map((place) => {
                  const statusBadge = getEntityStatusBadge(place.status);
                  return (
                  <div
                    key={place.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group hover:bg-gray-50/50 p-2 rounded-2xl transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AdminThumbnail
                        src={place.cover_image}
                        alt={place.name}
                        sizeClass="w-14 h-14 rounded-2xl"
                        fallbackIcon="place"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-gray-900 truncate">{place.name}</h4>
                          {place.is_featured && (
                            <span className="px-1.5 py-0.5 bg-[#FDE8E9] text-[#DE1F2A] font-bold text-[9px] rounded-md">
                              Destaque
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5 truncate">
                          {place.category_name} • {place.city_name} • {place.rating} ★ ({place.reviews_count} avaliações)
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                          {place.address} {place.phone ? `• ${place.phone}` : ''}
                        </p>
                      </div>
                    </div>

                    {/* Ações */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {/* Botão de Status */}
                      <button
                        type="button"
                        onClick={() => handleTogglePlaceStatus(place)}
                        title="Clique para alternar entre Publicado e Rascunho (ou edite para outros status)"
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition flex items-center gap-1 ${statusBadge.className}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        <span>{statusBadge.label}</span>
                      </button>

                      {/* Editar */}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPlace(place);
                          setIsPlaceModalOpen(true);
                        }}
                        className="p-2 rounded-xl bg-gray-100 text-gray-700 hover:bg-gray-200 transition"
                        title="Editar dados do local"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Excluir */}
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'local',
                            id: place.id,
                            title: place.name,
                          })
                        }
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition"
                        title="Excluir local"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>

              {/* Controles de Paginação (Locais) */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100 px-2">
                <span className="text-xs text-gray-500">
                  Mostrando{' '}
                  <strong className="text-gray-900">
                    {(safePlacePage - 1) * PLACES_PER_PAGE + 1}
                  </strong>{' '}
                  a{' '}
                  <strong className="text-gray-900">
                    {Math.min(safePlacePage * PLACES_PER_PAGE, filteredPlaces.length)}
                  </strong>{' '}
                  de <strong className="text-gray-900">{filteredPlaces.length}</strong> locais
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPlacePage(Math.max(1, safePlacePage - 1))}
                    disabled={safePlacePage <= 1}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Anterior</span>
                  </button>

                  <span className="text-xs font-bold text-gray-700 px-2">
                    {safePlacePage} / {totalPlacePages}
                  </span>

                  <button
                    type="button"
                    onClick={() => setPlacePage(Math.min(totalPlacePages, safePlacePage + 1))}
                    disabled={safePlacePage >= totalPlacePages}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA: GESTÃO DE EVENTOS (4.2) */}
      {activeTab === 'events' && (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-gray-900">Programação & Agenda de Eventos</h2>
              <p className="text-xs text-gray-500">Criação, edição, exclusão e gestão de ingressos</p>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingEvent(null);
                setIsEventModalOpen(true);
              }}
              className="px-4 py-2.5 bg-[#DE1F2A] hover:bg-[#C51620] text-white text-xs font-bold rounded-2xl flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Evento</span>
            </button>
          </div>

          {/* Filtros e Busca */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="Buscar por título ou atração..."
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
              />
            </div>
            <select
              value={eventStatusFilter}
              onChange={(e) => setEventStatusFilter(e.target.value as 'all' | EntityStatus)}
              aria-label="Filtrar eventos por status"
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
            >
              <option value="all">Todos os Status ({events.length})</option>
              <option value="pending">Pendentes ({pendingEventsCount})</option>
              <option value="published">Publicados</option>
              <option value="draft">Rascunhos</option>
              <option value="rejected">Rejeitados</option>
              <option value="archived">Arquivados</option>
            </select>
            <select
              value={eventCityFilter}
              onChange={(e) => setEventCityFilter(e.target.value)}
              aria-label="Filtrar eventos por cidade"
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
            >
              <option value="all">Todas as Cidades</option>
              {cities.map((city) => (
                <option key={city.id} value={city.slug}>
                  {city.name}
                </option>
              ))}
            </select>
          </div>

          {/* Lista de Eventos */}
          {filteredEvents.length === 0 ? (
            <div className="text-center py-12 text-gray-400 text-xs">
              Nenhum evento encontrado para os filtros selecionados.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="divide-y divide-gray-100">
                {paginatedEvents.map((event) => {
                  const statusBadge = getEntityStatusBadge(event.status);
                  return (
                  <div
                    key={event.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group hover:bg-gray-50/50 p-2 rounded-2xl transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AdminThumbnail
                        src={event.cover_image}
                        alt={event.title}
                        sizeClass="w-14 h-14 rounded-2xl"
                        fallbackIcon="event"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-gray-900 truncate">{event.title}</h4>
                          {event.is_free && (
                            <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[9px] rounded-md">
                              Gratuito
                            </span>
                          )}
                          {event.is_featured && (
                            <span className="px-1.5 py-0.5 bg-[#FDE8E9] text-[#DE1F2A] font-bold text-[9px] rounded-md">
                              Destaque
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5 truncate">
                          {event.display_date} às {event.start_time} • {event.place_name}, {event.city_name}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                          {event.category} • {event.price_text} {event.ticket_url ? '• Com Link Oficial' : ''}
                        </p>
                      </div>
                    </div>

                    {/* Ações */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleToggleEventStatus(event)}
                        title="Clique para alternar entre Publicado e Rascunho (ou edite para outros status)"
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition flex items-center gap-1 ${statusBadge.className}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        <span>{statusBadge.label}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingEvent(event);
                          setIsEventModalOpen(true);
                        }}
                        className="p-2 rounded-xl bg-gray-100 text-gray-700 hover:bg-gray-200 transition"
                        title="Editar evento"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'evento',
                            id: event.id,
                            title: event.title,
                          })
                        }
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition"
                        title="Excluir evento"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>

              {/* Controles de Paginação (Eventos) */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100 px-2">
                <span className="text-xs text-gray-500">
                  Mostrando{' '}
                  <strong className="text-gray-900">
                    {(safeEventPage - 1) * EVENTS_PER_PAGE + 1}
                  </strong>{' '}
                  a{' '}
                  <strong className="text-gray-900">
                    {Math.min(safeEventPage * EVENTS_PER_PAGE, filteredEvents.length)}
                  </strong>{' '}
                  de <strong className="text-gray-900">{filteredEvents.length}</strong> eventos
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEventPage(Math.max(1, safeEventPage - 1))}
                    disabled={safeEventPage <= 1}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Anterior</span>
                  </button>

                  <span className="text-xs font-bold text-gray-700 px-2">
                    {safeEventPage} / {totalEventPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => setEventPage(Math.min(totalEventPages, safeEventPage + 1))}
                    disabled={safeEventPage >= totalEventPages}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA: GESTÃO DE CIDADES */}
      {activeTab === 'cities' && (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Gestão Territorial de Cidades
              </h2>
              <p className="text-xs text-gray-500">
                Administre os municípios atendidos pelo catálogo do Cariri e cidades de referência para cadastro
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCity(null);
                setIsCityModalOpen(true);
              }}
              className="px-4 py-2 bg-[#DE1F2A] hover:bg-[#C51620] text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-xs w-fit"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Cidade</span>
            </button>
          </div>

          {/* Filtros de Cidades */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={citySearch}
                onChange={(e) => setCitySearch(e.target.value)}
                placeholder="Buscar por nome, estado ou país..."
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
              />
            </div>

            <select
              value={cityStatusFilter}
              onChange={(e) => setCityStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
            >
              <option value="all">Todos os Status</option>
              <option value="active">Apenas Ativas</option>
              <option value="inactive">Apenas Inativas</option>
            </select>

            <select
              value={cityRegionFilter}
              onChange={(e) => setCityRegionFilter(e.target.value as 'all' | 'cariri' | 'outside')}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
            >
              <option value="all">Todas as Regiões</option>
              <option value="cariri">Catálogo Cariri Cearense</option>
              <option value="outside">Referência Fora do Cariri</option>
            </select>
          </div>

          {/* Tabela de Cidades */}
          {filteredCities.length === 0 ? (
            <div className="text-center py-12 text-gray-400 text-xs">
              Nenhuma cidade encontrada com os filtros aplicados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-400 uppercase text-[10px] tracking-wider">
                    <th className="py-2.5 px-3">Cidade / Território</th>
                    <th className="py-2.5 px-3">Estado & País</th>
                    <th className="py-2.5 px-3">Coordenadas</th>
                    <th className="py-2.5 px-3">Abrangência</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-700">
                  {paginatedCities.map((c) => (
                    <tr key={c.id} className="hover:bg-gray-50/60 transition">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <AdminThumbnail
                            src={c.image}
                            alt={c.name}
                            sizeClass="w-8 h-8 rounded-xl"
                            fallbackIcon="city"
                          />
                          <div>
                            <p className="font-bold text-gray-900">{c.name}</p>
                            <p className="text-[10px] text-gray-400">slug: {c.slug}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-semibold text-gray-800">
                          {c.state} — {c.country || 'Brasil'}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        {c.latitude !== null && c.longitude !== null && Number.isFinite(c.latitude) && Number.isFinite(c.longitude) ? (
                          <span className="text-[11px] font-mono text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
                            {c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}
                          </span>
                        ) : (
                          <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded font-medium">
                            Coordenadas ausentes
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        {c.is_cariri_region ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Catálogo do Cariri
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-600">
                            Referência Cadastral
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleToggleCityStatus(c)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition ${
                            c.is_active
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-red-50 text-red-600 hover:bg-red-100'
                          }`}
                        >
                          {c.is_active ? 'Ativa' : 'Inativa'}
                        </button>
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCity(c);
                              setIsCityModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition"
                            title="Editar cidade"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget({
                                type: 'cidade',
                                id: c.id,
                                title: c.name,
                              });
                            }}
                            className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 transition"
                            title="Excluir cidade"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Paginação de Cidades */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100 px-3">
                <span className="text-xs text-gray-500">
                  Mostrando{' '}
                  <strong className="text-gray-900">
                    {(safeCityPage - 1) * CITIES_PER_PAGE + 1}
                  </strong>{' '}
                  a{' '}
                  <strong className="text-gray-900">
                    {Math.min(safeCityPage * CITIES_PER_PAGE, filteredCities.length)}
                  </strong>{' '}
                  de <strong className="text-gray-900">{filteredCities.length}</strong> cidades
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCityPage(Math.max(1, safeCityPage - 1))}
                    disabled={safeCityPage <= 1}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Anterior</span>
                  </button>

                  <span className="text-xs font-bold text-gray-700 px-2">
                    {safeCityPage} / {totalCityPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => setCityPage(Math.min(totalCityPages, safeCityPage + 1))}
                    disabled={safeCityPage >= totalCityPages}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA: GESTÃO DE USUÁRIOS (4.3) */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-gray-900">Usuários Cadastrados na Plataforma</h2>
              <p className="text-xs text-gray-500">Gestão de permissões, papéis administrativos e status</p>
            </div>
          </div>

          {/* Filtros de Usuários */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Buscar por nome ou e-mail..."
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
              />
            </div>

            <select
              value={userRoleFilter}
              onChange={(e) => setUserRoleFilter(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
            >
              <option value="all">Todas as Funções</option>
              <option value="admin">Administrador (admin)</option>
              <option value="business">Comercial / Empresa (business)</option>
              <option value="user">Usuário Comum (user)</option>
              <option value="visitor">Visitante (visitor)</option>
            </select>

            <select
              value={userStatusFilter}
              onChange={(e) => setUserStatusFilter(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#DE1F2A]"
            >
              <option value="all">Todos os Status</option>
              <option value="active">Ativo</option>
              <option value="inactive">Inativo / Bloqueado</option>
            </select>
          </div>

          {/* Tabela de Usuários */}
          {filteredUsers.length === 0 ? (
            <div className="text-center py-12 text-gray-400 text-xs">
              Nenhum usuário encontrado.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-400 uppercase text-[10px] tracking-wider">
                    <th className="py-2.5 px-3">Usuário</th>
                    <th className="py-2.5 px-3">Função</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Cadastro</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-700">
                  {paginatedUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-gray-50/60 transition">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center font-bold text-gray-700 text-xs shrink-0">
                            {(u.name || u.email || '?').trim().charAt(0).toUpperCase() || '?'}
                          </div>
                          <div>
                            <p className="font-bold text-gray-900">{u.name}</p>
                            <p className="text-[11px] text-gray-400">{u.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <select
                          value={u.role}
                          onChange={(e) => handleChangeUserRole(u, e.target.value as UserRole)}
                          className="px-2 py-1 rounded-lg border border-gray-200 bg-white text-xs font-semibold focus:outline-none focus:border-[#DE1F2A]"
                        >
                          {!['visitor', 'user', 'business', 'admin'].includes(u.role) && (
                            <option value={u.role} disabled>
                              {u.role} (legado)
                            </option>
                          )}
                          <option value="visitor">Visitante (visitor)</option>
                          <option value="user">Usuário (user)</option>
                          <option value="business">Empresa (business)</option>
                          <option value="admin">Admin (admin)</option>
                        </select>
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            (u.status || 'active') === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {(u.status || 'active') === 'active' ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-gray-400 text-[11px]">
                        {u.created_at || '2026-03-01'}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(u)}
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition ${
                            (u.status || 'active') === 'active'
                              ? 'bg-red-50 text-red-600 hover:bg-red-100'
                              : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                          }`}
                        >
                          {(u.status || 'active') === 'active' ? 'Bloquear' : 'Ativar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Controles de Paginação (4.3) */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100 px-3">
                <span className="text-xs text-gray-500">
                  Mostrando{' '}
                  <strong className="text-gray-900">
                    {(safeUserPage - 1) * USERS_PER_PAGE + 1}
                  </strong>{' '}
                  a{' '}
                  <strong className="text-gray-900">
                    {Math.min(safeUserPage * USERS_PER_PAGE, filteredUsers.length)}
                  </strong>{' '}
                  de <strong className="text-gray-900">{filteredUsers.length}</strong> usuários
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setUserPage(Math.max(1, safeUserPage - 1))}
                    disabled={safeUserPage <= 1}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Anterior</span>
                  </button>

                  <span className="text-xs font-bold text-gray-700 px-2">
                    {safeUserPage} / {totalUserPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => setUserPage(Math.min(totalUserPages, safeUserPage + 1))}
                    disabled={safeUserPage >= totalUserPages}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA: REIVINDICAÇÕES DE EMPRESAS (4.4) */}
      {activeTab === 'claims' && (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Solicitações de Reivindicação ("Este local é meu")
              </h2>
              <p className="text-xs text-gray-500">
                Aprove ou rejeite gestores comerciais antes de conceder acesso de edição
              </p>
            </div>
          </div>

          {claims.length === 0 ? (
            <p className="text-xs text-gray-500 text-center py-12">
              Nenhuma solicitação de empresa pendente no momento.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="space-y-3">
                {paginatedClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className="p-4 rounded-2xl border border-gray-100 bg-gray-50/50 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-[#DE1F2A] uppercase">
                          {claim.place_name}
                        </span>
                        <h4 className="text-sm font-bold text-gray-900">
                          {claim.user_name} ({claim.user_email})
                        </h4>
                        {claim.phone && (
                          <p className="text-xs text-gray-500 font-medium flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-emerald-600" />
                            <span>WhatsApp: {claim.phone}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            claim.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-700'
                              : claim.status === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {claim.status === 'approved'
                            ? 'Aprovado'
                            : claim.status === 'rejected'
                            ? 'Rejeitado'
                            : 'Pendente de Análise'}
                        </span>
                        <span className="text-[10px] text-gray-400">{claim.created_at}</span>
                      </div>
                    </div>

                    <p className="text-xs text-gray-700 bg-white p-3 rounded-xl border border-gray-100 leading-relaxed">
                      "{claim.message}"
                    </p>

                    {claim.proof && (
                      <p className="text-[11px] text-gray-500">
                        <strong>Comprovante / CNPJ:</strong> {claim.proof}
                      </p>
                    )}

                    {claim.status === 'pending' && (
                      <div className="pt-1 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setRejectingClaim(claim)}
                          className="px-3 py-1.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Rejeitar</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleApproveClaim(claim)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1 shadow-2xs"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Aprovar Gestor</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Controles de Paginação (Reivindicações) */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100 px-2">
                <span className="text-xs text-gray-500">
                  Mostrando{' '}
                  <strong className="text-gray-900">
                    {(safeClaimPage - 1) * CLAIMS_PER_PAGE + 1}
                  </strong>{' '}
                  a{' '}
                  <strong className="text-gray-900">
                    {Math.min(safeClaimPage * CLAIMS_PER_PAGE, claims.length)}
                  </strong>{' '}
                  de <strong className="text-gray-900">{claims.length}</strong> solicitações
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setClaimPage(Math.max(1, safeClaimPage - 1))}
                    disabled={safeClaimPage <= 1}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Anterior</span>
                  </button>

                  <span className="text-xs font-bold text-gray-700 px-2">
                    {safeClaimPage} / {totalClaimPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => setClaimPage(Math.min(totalClaimPages, safeClaimPage + 1))}
                    disabled={safeClaimPage >= totalClaimPages}
                    className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA: MODERAÇÃO DE AVALIAÇÕES */}
      {activeTab === 'reviews' && (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-gray-900">Moderação de Avaliações</h2>
              <p className="text-xs text-gray-500">
                Aprove, rejeite ou arquive avaliações enviadas pelos usuários antes da exibição pública
              </p>
            </div>

            <button
              type="button"
              onClick={() => loadReviews(reviewStatusFilter, reviewPage, true)}
              disabled={isLoadingReviews}
              className="px-3.5 py-2 rounded-2xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 flex items-center justify-center gap-1.5 transition disabled:opacity-50 self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingReviews ? 'animate-spin' : ''}`} />
              <span>Atualizar Lista</span>
            </button>
          </div>

          {/* Filtros por Status */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filtrar avaliações por status"
          >
            {(
              [
                { key: 'pending', label: 'Pendentes', count: reviewStatusCounts.pending },
                { key: 'published', label: 'Publicadas', count: reviewStatusCounts.published },
                { key: 'rejected', label: 'Rejeitadas', count: reviewStatusCounts.rejected },
                { key: 'archived', label: 'Arquivadas', count: reviewStatusCounts.archived },
                { key: 'all', label: 'Todas', count: null },
              ] as const
            ).map((filterOption) => {
              const isSelected = reviewStatusFilter === filterOption.key;
              return (
                <button
                  key={filterOption.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setReviewStatusFilter(filterOption.key);
                    setReviewPage(1);
                    setReviewActionFeedback(null);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
                    isSelected
                      ? 'bg-black text-white border-black shadow-2xs'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  <span>{filterOption.label}</span>
                  {filterOption.count !== null && (
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-gray-600 border border-gray-200'
                      }`}
                    >
                      {filterOption.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Mensagens acessíveis de sucesso / erro da moderação */}
          {reviewActionFeedback && (
            <div
              role={reviewActionFeedback.type === 'error' ? 'alert' : 'status'}
              aria-live={reviewActionFeedback.type === 'error' ? 'assertive' : 'polite'}
              className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold ${
                reviewActionFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {reviewActionFeedback.type === 'success' ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span>{reviewActionFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setReviewActionFeedback(null)}
                className="text-[11px] font-bold underline shrink-0"
              >
                Fechar
              </button>
            </div>
          )}

          {reviewsError && (
            <div
              role="alert"
              aria-live="assertive"
              className="p-4 bg-red-50 border border-red-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-800"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Erro ao carregar ou moderar avaliações</p>
                  <p className="text-[11px] text-red-700 mt-0.5">{reviewsError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadReviews(reviewStatusFilter, reviewPage, true)}
                className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shrink-0 self-start sm:self-center transition"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {/* Lista de Avaliações */}
          <div aria-busy={isLoadingReviews} className="space-y-3">
            {isLoadingReviews ? (
              <div
                role="status"
                aria-live="polite"
                className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-gray-500"
              >
                <Loader2 className="w-6 h-6 animate-spin text-[#DE1F2A]" />
                <span className="font-semibold">Carregando avaliações...</span>
              </div>
            ) : reviews.length === 0 ? (
              <div className="text-center py-12 text-gray-400 text-xs">
                Nenhuma avaliação encontrada para o filtro selecionado.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-3">
                  {reviews.map((review) => {
                    const statusBadge = getReviewStatusBadge(review.status);
                    const isUpdatingThis = updatingReviewId === review.id;
                    const roundedRating = Math.max(0, Math.min(5, Math.round(review.rating)));

                    return (
                      <article
                        key={review.id}
                        className="p-4 rounded-2xl border border-gray-100 bg-gray-50/60 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-gray-900">
                                {review.user_name}
                              </span>
                              {review.user_email && (
                                <span className="text-[11px] text-gray-400">
                                  ({review.user_email})
                                </span>
                              )}
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusBadge.className}`}
                              >
                                {statusBadge.label}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
                              <span className="font-semibold text-[#DE1F2A]">
                                {review.place_slug ? (
                                  <Link
                                    to={`/local/${review.place_slug}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 hover:underline"
                                  >
                                    <span>{review.place_name}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </Link>
                                ) : (
                                  review.place_name
                                )}
                              </span>
                              <span aria-hidden="true">•</span>
                              <span
                                className="inline-flex items-center gap-0.5 text-amber-500 font-bold"
                                aria-label={`Nota ${review.rating} de 5`}
                              >
                                {Array.from({ length: 5 }).map((_, starIdx) => (
                                  <Star
                                    key={starIdx}
                                    className={`w-3.5 h-3.5 ${
                                      starIdx < roundedRating
                                        ? 'fill-amber-400 text-amber-500'
                                        : 'text-gray-300'
                                    }`}
                                  />
                                ))}
                                <span className="ml-1 text-gray-700 text-[11px]">
                                  {review.rating}/5
                                </span>
                              </span>
                              <span aria-hidden="true">•</span>
                              <span className="inline-flex items-center gap-1 text-[11px] text-gray-400">
                                <Clock className="w-3 h-3" />
                                <span>{formatReviewDate(review.created_at)}</span>
                              </span>
                            </div>
                          </div>

                          {/* Ações de Moderação */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isUpdatingThis || review.status === 'published'}
                              onClick={() => handleModerateReview(review, 'published')}
                              aria-label={`Aprovar avaliação de ${review.user_name}`}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-2xs disabled:opacity-45 disabled:pointer-events-none"
                            >
                              {isUpdatingThis ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle className="w-3.5 h-3.5" />
                              )}
                              <span>Aprovar</span>
                            </button>

                            <button
                              type="button"
                              disabled={isUpdatingThis || review.status === 'rejected'}
                              onClick={() =>
                                setConfirmReviewAction({ review, targetStatus: 'rejected' })
                              }
                              aria-label={`Rejeitar avaliação de ${review.user_name}`}
                              className="px-3 py-1.5 rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50 text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-45 disabled:pointer-events-none"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rejeitar</span>
                            </button>

                            <button
                              type="button"
                              disabled={isUpdatingThis || review.status === 'archived'}
                              onClick={() =>
                                setConfirmReviewAction({ review, targetStatus: 'archived' })
                              }
                              aria-label={`Arquivar avaliação de ${review.user_name}`}
                              className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-100 text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-45 disabled:pointer-events-none"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>Arquivar</span>
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-gray-700 bg-white p-3 rounded-xl border border-gray-100 leading-relaxed whitespace-pre-wrap">
                          {review.comment || '(Sem comentário)'}
                        </p>
                      </article>
                    );
                  })}
                </div>

                {/* Paginação Laravel */}
                {reviewsMeta && reviewsMeta.last_page > 1 && (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100 px-2">
                    <span className="text-xs text-gray-500">
                      Mostrando{' '}
                      <strong className="text-gray-900">{reviewsMeta.from ?? 1}</strong> a{' '}
                      <strong className="text-gray-900">
                        {reviewsMeta.to ?? reviews.length}
                      </strong>{' '}
                      de <strong className="text-gray-900">{reviewsMeta.total}</strong> avaliações
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
                        disabled={reviewsMeta.current_page <= 1 || isLoadingReviews}
                        className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Anterior</span>
                      </button>

                      <span className="text-xs font-bold text-gray-700 px-2">
                        {reviewsMeta.current_page} / {reviewsMeta.last_page}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setReviewPage((p) => Math.min(reviewsMeta.last_page, p + 1))
                        }
                        disabled={
                          reviewsMeta.current_page >= reviewsMeta.last_page || isLoadingReviews
                        }
                        className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none transition flex items-center gap-1 text-xs font-semibold px-2"
                      >
                        <span>Próxima</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA: DIAGNÓSTICO DA API */}
      {activeTab === 'diagnostics' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold text-[#DE1F2A] uppercase tracking-wider block">
                  Auditoria de Conectividade & Endpoints
                </span>
                <h2 className="text-base sm:text-lg font-black text-gray-900 mt-0.5">
                  Diagnóstico Técnico da Integração de Locais (placesApi)
                </h2>
                <p className="text-xs text-gray-500 mt-1 max-w-xl">
                  Diferencia falhas de CORS, interferência do Cloudflare, rotas não implementadas (404),
                  autenticação (401/403) e formato de resposta/validação JSON (422) no backend Laravel.
                </p>
              </div>

              <button
                type="button"
                onClick={handleRunDiagnostics}
                disabled={isRunningDiag}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#DE1F2A] text-white text-xs font-bold rounded-2xl hover:bg-[#C51620] transition shadow-xs disabled:opacity-50 shrink-0"
              >
                {isRunningDiag ? (
                  <>
                    <Activity className="w-4 h-4 animate-spin" />
                    <span>Testando chamadas...</span>
                  </>
                ) : (
                  <>
                    <Activity className="w-4 h-4" />
                    <span>Executar Diagnóstico Agora</span>
                  </>
                )}
              </button>
            </div>

            {/* Informações da Configuração */}
            <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100 text-xs flex flex-wrap gap-4 text-gray-600 font-mono">
              <div>
                <span className="text-gray-400">API URL:</span> {API_BASE_URL}
              </div>
              <div>
                <span className="text-gray-400">Mock Mode:</span> {USE_MOCK_DATA ? 'true (Mocks Ativos)' : 'false (API Real)'}
              </div>
            </div>

            {/* Resultados dos Testes */}
            {diagResults.length > 0 && (
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Resultados das 5 Operações do placesApi:
                </h3>
                <div className="grid grid-cols-1 gap-2.5">
                  {diagResults.map((res, i) => {
                    const isOk = res.status === 'ok';
                    return (
                      <div
                        key={i}
                        className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          isOk ? 'bg-emerald-50/60 border-emerald-200' : 'bg-red-50/60 border-red-200'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-gray-900 text-xs font-mono">{res.methodName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getCategoryBadge(
                                res.category
                              )}`}
                            >
                              {res.category || (isOk ? 'SUCESSO' : 'ERRO')}
                            </span>
                          </div>
                          <p className="text-xs text-gray-600 mt-1">{res.message}</p>
                          {res.technicalDetails && (
                            <p className="text-[11px] text-gray-400 mt-0.5">{res.technicalDetails}</p>
                          )}
                        </div>

                        <div className="text-[11px] text-gray-400 font-mono shrink-0">
                          {res.endpoint} {res.httpStatus ? `• HTTP ${res.httpStatus}` : ''} • {res.durationMs}ms
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAIS */}
      <PlaceFormModal
        isOpen={isPlaceModalOpen}
        onClose={() => {
          setIsPlaceModalOpen(false);
          setEditingPlace(null);
        }}
        onSave={handleSavePlace}
        place={editingPlace}
        cities={cities}
        categories={categories}
      />

      <EventFormModal
        isOpen={isEventModalOpen}
        onClose={() => {
          setIsEventModalOpen(false);
          setEditingEvent(null);
        }}
        onSave={handleSaveEvent}
        event={editingEvent}
        cities={cities}
        categories={categories}
        places={places}
      />

      <CityFormModal
        isOpen={isCityModalOpen}
        onClose={() => {
          setIsCityModalOpen(false);
          setEditingCity(null);
        }}
        onSubmit={handleSaveCity}
        city={editingCity}
      />

      <PlaceImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => {
          showFeedback('success', 'Locais importados com sucesso! Status pendente atribuído.');
          loadAllData();
        }}
      />

      <RejectClaimModal
        isOpen={!!rejectingClaim}
        onClose={() => setRejectingClaim(null)}
        onConfirm={handleConfirmRejectClaim}
        placeName={rejectingClaim?.place_name}
        userName={rejectingClaim?.user_name}
      />

      <ConfirmDeleteModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={deleteTarget?.title || ''}
        itemType={deleteTarget?.type || 'local'}
        isDeleting={isDeleting}
      />

      {/* Modal de confirmação antes de rejeitar ou arquivar avaliação */}
      {confirmReviewAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-review-moderation-title"
          onClick={() => {
            if (updatingReviewId === null) setConfirmReviewAction(null);
          }}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div
                className={`flex items-center gap-2 ${
                  confirmReviewAction.targetStatus === 'rejected'
                    ? 'text-red-600'
                    : 'text-slate-700'
                }`}
              >
                {confirmReviewAction.targetStatus === 'rejected' ? (
                  <XCircle className="w-5 h-5 shrink-0" />
                ) : (
                  <Archive className="w-5 h-5 shrink-0" />
                )}
                <h3
                  id="confirm-review-moderation-title"
                  className="font-bold text-gray-900 text-sm sm:text-base"
                >
                  {confirmReviewAction.targetStatus === 'rejected'
                    ? 'Confirmar Rejeição da Avaliação'
                    : 'Confirmar Arquivamento da Avaliação'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar confirmação"
                disabled={updatingReviewId !== null}
                onClick={() => setConfirmReviewAction(null)}
                className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-gray-600 leading-relaxed">
              <p>
                {confirmReviewAction.targetStatus === 'rejected' ? (
                  <>
                    Tem certeza de que deseja <strong className="text-red-700">rejeitar</strong> a avaliação de{' '}
                    <strong className="text-gray-900">{confirmReviewAction.review.user_name}</strong> para{' '}
                    <strong className="text-gray-900">{confirmReviewAction.review.place_name}</strong>?
                  </>
                ) : (
                  <>
                    Tem certeza de que deseja <strong className="text-slate-900">arquivar</strong> a avaliação de{' '}
                    <strong className="text-gray-900">{confirmReviewAction.review.user_name}</strong> para{' '}
                    <strong className="text-gray-900">{confirmReviewAction.review.place_name}</strong>?
                  </>
                )}
              </p>

              <p className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 italic">
                "{confirmReviewAction.review.comment}"
              </p>

              <p className="text-[11px] text-gray-500">
                Avaliações rejeitadas ou arquivadas não são exibidas na área pública nem entram no cálculo da média do local.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmReviewAction(null)}
                disabled={updatingReviewId !== null}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 text-xs font-bold hover:bg-gray-100 transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={updatingReviewId !== null}
                onClick={() =>
                  handleModerateReview(
                    confirmReviewAction.review,
                    confirmReviewAction.targetStatus
                  )
                }
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs disabled:opacity-50 ${
                  confirmReviewAction.targetStatus === 'rejected'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-slate-800 hover:bg-slate-900'
                }`}
              >
                {updatingReviewId === confirmReviewAction.review.id && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>
                  {confirmReviewAction.targetStatus === 'rejected'
                    ? updatingReviewId === confirmReviewAction.review.id
                      ? 'Rejeitando...'
                      : 'Sim, Rejeitar'
                    : updatingReviewId === confirmReviewAction.review.id
                    ? 'Arquivando...'
                    : 'Sim, Arquivar'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
