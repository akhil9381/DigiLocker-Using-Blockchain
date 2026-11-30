import apiClient from './apiClient';

export async function listNotifications(params = {}) {
  const { data } = await apiClient.get('/notifications', { params });
  return {
    notifications: data.data.notifications,
    unreadCount: data.data.unreadCount || 0,
    pagination: data.meta?.pagination,
  };
}

export async function markNotificationRead(id) {
  const { data } = await apiClient.patch(`/notifications/${id}/read`);
  return data.data.notification;
}

export async function markAllNotificationsRead() {
  const { data } = await apiClient.patch('/notifications/read-all');
  return data.data;
}
