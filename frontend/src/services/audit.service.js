import apiClient from './apiClient';

export async function getAuditLogs(params = {}) {
  const { data } = await apiClient.get('/audit/logs', { params });
  return {
    logs: data.data.logs,
    pagination: data.meta?.pagination,
  };
}

export async function getPlatformAuditLogs(params = {}) {
  const { data } = await apiClient.get('/audit/platform', { params });
  return {
    logs: data.data.logs,
    pagination: data.meta?.pagination,
  };
}
