import apiClient from './apiClient';

export async function getBlockchainConfig() {
  const { data } = await apiClient.get('/credentials/blockchain-config');
  return data.data;
}

export async function getIssuerStatus() {
  const { data } = await apiClient.get('/credentials/issuer-status');
  return data.data;
}

export async function searchStudents(params = {}) {
  const { data } = await apiClient.get('/credentials/students', { params });
  return {
    students: data.data.students,
    pagination: data.meta?.pagination,
  };
}

export async function getIssuerAnalytics() {
  const { data } = await apiClient.get('/credentials/analytics');
  return data.data;
}

export async function prepareCredential(payload) {
  const { data } = await apiClient.post('/credentials/prepare', payload);
  return data.data.prepared;
}

export async function prepareBulkCredentials(items) {
  const { data } = await apiClient.post('/credentials/bulk/prepare', { items });
  return data.data.items;
}

export async function issueCredential(payload) {
  const { data } = await apiClient.post('/credentials', payload);
  return data.data.credential;
}

export async function issueBulkCredentials({ txHash, items }) {
  const { data } = await apiClient.post('/credentials/bulk', { txHash, items });
  return data.data.credentials;
}

export async function uploadCredentialAttachment(credentialId, formData) {
  const { data } = await apiClient.post(`/credentials/${credentialId}/attachment`, formData, {
    headers: { 'Content-Type': undefined },
  });
  return data.data.credential;
}

export async function downloadCredentialAttachment(credentialId, fallbackFilename = 'certificate') {
  const response = await apiClient.get(`/credentials/${credentialId}/attachment`, {
    responseType: 'blob',
  });
  const cd = response.headers['content-disposition'] || '';
  const match = /filename="([^"]+)"/i.exec(cd);
  const filename = match?.[1] || fallbackFilename;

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
  return { filename };
}

export async function listCredentials(params = {}) {
  const { data } = await apiClient.get('/credentials', { params });
  return {
    credentials: data.data.credentials,
    pagination: data.meta?.pagination,
  };
}

export async function getCredential(credentialId) {
  const { data } = await apiClient.get(`/credentials/${credentialId}`);
  return data.data;
}

export async function revokeCredential(credentialId, payload) {
  const { data } = await apiClient.patch(`/credentials/${credentialId}/revoke`, payload);
  return data.data.credential;
}

export async function getCredentialStatus(credentialId) {
  const { data } = await apiClient.get(`/credentials/${credentialId}/status`);
  return data.data;
}

export async function verifyByCommitment(commitment) {
  const { data } = await apiClient.get(`/credentials/verify/${commitment}`);
  return data.data;
}

export async function verifyByQrRef(verificationRef) {
  const { data } = await apiClient.get(`/credentials/qr/${verificationRef}`);
  return data.data;
}
