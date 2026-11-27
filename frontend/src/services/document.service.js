import apiClient from './apiClient';

export async function uploadDocument(formData) {
  const { data } = await apiClient.post('/documents', formData, {
    headers: {
      'Content-Type': undefined,
    },
  });
  return data.data.document;
}

export async function listDocuments(params = {}) {
  const { data } = await apiClient.get('/documents', { params });
  return {
    documents: data.data.documents,
    pagination: data.meta?.pagination,
  };
}

export async function getDocument(documentId) {
  const { data } = await apiClient.get(`/documents/${documentId}`);
  return data.data.document;
}

function parseFilename(contentDisposition, fallback) {
  if (!contentDisposition) {
    return fallback || 'document';
  }
  const match = /filename="([^"]+)"/i.exec(contentDisposition);
  return match?.[1] || fallback || 'document';
}

export async function downloadDocument(documentId, fallbackFilename = 'document') {
  const response = await apiClient.get(`/documents/${documentId}/download`, {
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

export async function archiveDocument(documentId) {
  const { data } = await apiClient.delete(`/documents/${documentId}`);
  return data.data.document;
}
