import apiClient from './apiClient';

export async function listAuthorizedIssuers(params = {}) {
  const { data } = await apiClient.get('/document-requests/issuers', { params });
  return {
    issuers: data.data.issuers,
    pagination: data.meta?.pagination,
  };
}

export async function getRequestStats() {
  const { data } = await apiClient.get('/document-requests/stats');
  return data.data.stats;
}

export async function createDocumentRequest(payload) {
  const { data } = await apiClient.post('/document-requests', payload);
  return data.data.request;
}

export async function listDocumentRequests(params = {}) {
  const { data } = await apiClient.get('/document-requests', { params });
  return {
    requests: data.data.requests,
    pagination: data.meta?.pagination,
  };
}

export async function getDocumentRequest(id) {
  const { data } = await apiClient.get(`/document-requests/${id}`);
  return data.data.request;
}

export async function cancelDocumentRequest(id, payload = {}) {
  const { data } = await apiClient.patch(`/document-requests/${id}/cancel`, payload);
  return data.data.request;
}

export async function respondToAdditionalInfo(id, payload) {
  const { data } = await apiClient.patch(`/document-requests/${id}/respond`, payload);
  return data.data.request;
}

export async function assignPersonnel(id, payload) {
  const { data } = await apiClient.patch(`/document-requests/${id}/assign`, payload);
  return data.data.request;
}

export async function reviewDocumentRequest(id, payload) {
  const { data } = await apiClient.patch(`/document-requests/${id}/review`, payload);
  return data.data.request;
}

export async function prepareRequestIssuance(id, payload) {
  const { data } = await apiClient.post(`/document-requests/${id}/prepare-issuance`, payload);
  return data.data.prepared;
}

export async function finalizeRequestIssuance(id, payload, file = null) {
  if (file) {
    const formData = new FormData();
    formData.append('title', payload.title);
    formData.append('attributes', JSON.stringify(payload.attributes));
    formData.append('salt', payload.salt);
    formData.append('commitment', payload.commitment);
    formData.append('subjectHash', payload.subjectHash);
    formData.append('schemaHash', payload.schemaHash);
    formData.append('txHash', payload.txHash);
    formData.append('issuerSignature', payload.issuerSignature);
    if (payload.expiresAt) {
      formData.append('expiresAt', payload.expiresAt);
    }
    formData.append('file', file);

    const { data } = await apiClient.post(`/document-requests/${id}/finalize-issuance`, formData, {
      headers: { 'Content-Type': undefined },
    });
    return data.data;
  }

  const { data } = await apiClient.post(`/document-requests/${id}/finalize-issuance`, payload);
  return data.data;
}
