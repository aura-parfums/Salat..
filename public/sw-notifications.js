// Custom Service Worker handlers for Adhan notifications & focus activation
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const action = event.action || 'open';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'ADHAN_NOTIFICATION_ACTION',
            action,
            prayer: data,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        const query = data.prayerId
          ? `/?adhan=${encodeURIComponent(data.prayerId)}&action=${encodeURIComponent(action)}&dateKey=${encodeURIComponent(data.dateKey || '')}`
          : '/';
        return self.clients.openWindow(query);
      }
    })
  );
});
