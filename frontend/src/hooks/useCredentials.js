import { useCallback, useEffect, useState } from 'react';
import * as credentialService from '../services/credential.service';
import { extractApiErrorMessage } from '../services/apiClient';

export function useCredentials(initialParams = {}) {
  const [credentials, setCredentials] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [params, setParams] = useState({ page: 1, limit: 12, ...initialParams });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const cleanParams = { page: params.page, limit: params.limit };
      if (params.status) cleanParams.status = params.status;
      if (params.credentialType) cleanParams.credentialType = params.credentialType;

      const result = await credentialService.listCredentials(cleanParams);
      setCredentials(result.credentials);
      setPagination(result.pagination);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load credentials'));
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    credentials,
    pagination,
    params,
    setParams,
    loading,
    error,
    refresh,
  };
}
