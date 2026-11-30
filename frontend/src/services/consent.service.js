import apiClient from './apiClient';

export async function createConsent(payload) {
  const { data } = await apiClient.post('/consents', payload);
  return data.data.consent;
}

export async function listConsents(params = {}) {
  const { data } = await apiClient.get('/consents', { params });
  return {
    consents: data.data.consents,
    pagination: data.meta?.pagination,
  };
}

export async function revokeConsent(consentId) {
  const { data } = await apiClient.delete(`/consents/${consentId}`);
  return data.data.consent;
}

function parseFilename(contentDisposition, fallback) {
  if (!contentDisposition) return fallback || 'shared-document';
  const match = /filename="([^"]+)"/i.exec(contentDisposition);
  return match?.[1] || fallback || 'shared-document';
}

export async function downloadSharedDocument(consentId, fallbackFilename = 'shared-document') {
  const response = await apiClient.get(`/consents/${consentId}/document`, {
    responseType: 'blob',
  });

  const filename = parseFilename(response.headers['content-disposition'], fallbackFilename);
  const sha256 = response.headers['x-document-sha256'] || null;
  const ipfsCid = response.headers['x-ipfs-cid'] || null;

  const blobUrl = window.URL.createObjectURL(response.data);
  try {
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.URL.revokeObjectURL(blobUrl);
  }

  return { filename, sha256, ipfsCid };
}

export async function getSharedCredential(consentId) {
  const { data } = await apiClient.get(`/consents/${consentId}/credential`);
  return data.data;
}
