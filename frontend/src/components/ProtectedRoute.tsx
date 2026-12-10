import React from 'react';
import { Navigate } from 'react-router-dom';
import { PageLoader } from './Loader';
import { getHomePathForRole, useAuth } from '../context/AuthContext';
import { Role } from '../types';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: Role[];
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <PageLoader fullScreen label="Loading workspace..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  return <>{children}</>;
}
