import apiClient from './apiClient';

export async function register(payload) {
  const { data } = await apiClient.post('/auth/register', payload);
  return data.data;
}

export async function login(payload) {
  const { data } = await apiClient.post('/auth/login', payload);
  return data.data;
}

export async function getMe() {
  const { data } = await apiClient.get('/auth/me');
  return data.data.user;
}

export async function updateProfile(payload) {
  const { data } = await apiClient.patch('/auth/profile', payload);
  return data.data.user;
}

export async function changePassword(payload) {
  const { data } = await apiClient.post('/auth/change-password', payload);
  return data.data;
}

export async function requestWalletChallenge() {
  const { data } = await apiClient.post('/auth/wallet/challenge');
  return data.data;
}

export async function linkWallet(payload) {
  const { data } = await apiClient.post('/auth/wallet', payload);
  return data.data.user;
}
