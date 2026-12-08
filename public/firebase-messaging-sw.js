/* eslint-disable no-undef */
/**
 * SyncLife — Firebase Cloud Messaging (FCM) Service Worker
 * Obsługuje powiadomienia Push w tle dla PWA (iOS 16.4+, Android Chrome, Desktop).
 */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAbpERh77BnBbqpfsbTI8DUv6yFxwdyWwg',
  authDomain: 'operating-platform-jk4jk.firebaseapp.com',
  projectId: 'operating-platform-jk4jk',
  storageBucket: 'operating-platform-jk4jk.firebasestorage.app',
  messagingSenderId: '553286567494',
  appId: '1:553286567494:web:b487ce0293f59c4d04ac47',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title =
    (payload && payload.notification && payload.notification.title) ||
    (payload && payload.data && payload.data.title) ||
    'SyncLife · Nowe powiadomienie';

  const body =
    (payload && payload.notification && payload.notification.body) ||
    (payload && payload.data && payload.data.body) ||
    'Sprawdź nową wiadomość od partnera w SyncLife.';

  const type = (payload && payload.data && payload.data.type) || 'general';
  const targetUrl = (payload && payload.data && payload.data.url) || '/';

  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: `synclife-${type}`,
    renotify: true,
    data: {
      url: targetUrl,
      type,
    },
  };

  self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification &&
      event.notification.data &&
      event.notification.data.url) ||
    '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
