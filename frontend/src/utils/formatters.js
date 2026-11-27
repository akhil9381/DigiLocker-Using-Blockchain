export function truncateAddress(address, start = 6, end = 4) {
  if (!address || typeof address !== 'string') {
    return 'Not linked';
  }
  if (address.length <= start + end + 2) {
    return address;
  }
  return `${address.slice(0, start)}...${address.slice(-end)}`;
}

export function formatDateTime(isoString) {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFileSize(bytes) {
  if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes < 0) {
    return '—';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function truncateCid(cid, start = 10, end = 6) {
  if (!cid || typeof cid !== 'string') {
    return '—';
  }
  if (cid.length <= start + end + 3) {
    return cid;
  }
  return `${cid.slice(0, start)}...${cid.slice(-end)}`;
}
