import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { analytics, sanitizeAnalyticsPath } from '../../services/analyticsService';

export const AnalyticsRouteTracker: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    // Captura o título atual do documento e envia apenas o pathname sanitizado
    const title = document.title || 'KARIRI – Guia Digital do Cariri Cearense';
    analytics.trackPageView(sanitizeAnalyticsPath(location.pathname), title);
  }, [location.pathname]);

  return null;
};
