import apiClient from './apiClient';

export async function createVerificationRequest(payload) {
  const { data } = await apiClient.post('/verification-requests', payload);
  return data.data.request;
}

export async function listVerificationRequests(params = {}) {
  const { data } = await apiClient.get('/verification-requests', { params });
  return {
    requests: data.data.requests,
    pagination: data.meta?.pagination,
  };
}

export async function approveVerificationRequest(requestId, payload) {
  const { data } = await apiClient.post(`/verification-requests/${requestId}/approve`, payload);
  return data.data.request;
}

export async function rejectVerificationRequest(requestId, reason) {
  const { data } = await apiClient.post(`/verification-requests/${requestId}/reject`, { reason });
  return data.data.request;
}
