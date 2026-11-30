import apiClient from './apiClient';

export async function getAnalytics() {
  const { data } = await apiClient.get('/admin/analytics');
  return data.data.analytics;
}

export async function listUsers(params = {}) {
  const { data } = await apiClient.get('/admin/users', { params });
  return {
    users: data.data.users,
    pagination: data.meta?.pagination,
  };
}

export async function updateUserStatus(userId, isActive) {
  const { data } = await apiClient.patch(`/admin/users/${userId}/status`, { isActive });
  return data.data.user;
}

export async function listIssuers(params = {}) {
  const { data } = await apiClient.get('/admin/issuers', { params });
  return {
    issuers: data.data.issuers,
    pagination: data.meta?.pagination,
  };
}

export async function updateIssuerApproval(issuerId, { status, note }) {
  const { data } = await apiClient.patch(`/admin/issuers/${issuerId}/approval`, { status, note });
  return data.data.issuer;
}

export async function listCredentials(params = {}) {
  const { data } = await apiClient.get('/admin/credentials', { params });
  return {
    credentials: data.data.credentials,
    pagination: data.meta?.pagination,
  };
}

export async function listTransactions(params = {}) {
  const { data } = await apiClient.get('/admin/transactions', { params });
  return {
    transactions: data.data.transactions,
    pagination: data.meta?.pagination,
  };
}

export async function listSuspiciousActivity(params = {}) {
  const { data } = await apiClient.get('/admin/suspicious-activity', { params });
  return {
    events: data.data.events,
    pagination: data.meta?.pagination,
  };
}

export async function getSystemConfig() {
  const { data } = await apiClient.get('/admin/system-config');
  return data.data.config;
}
