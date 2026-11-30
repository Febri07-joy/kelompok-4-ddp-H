self.addEventListener('notificationclick',event=>{event.notification.close();const target=new URL(event.notification.data?.url||'/',self.location.origin).href;event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{for(const client of list){if('focus'in client){client.navigate(target);return client.focus()}}return clients.openWindow(target)}))});
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js','https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:'AIzaSyBjEqBHegJIVZxfmz1yJB-ioInGvyCVg7s',authDomain:'pacil-food.firebaseapp.com',projectId:'pacil-food',storageBucket:'pacil-food.firebasestorage.app',messagingSenderId:'895190287012',appId:'1:895190287012:web:38f8ed72049142c605dc31'});
const messaging=firebase.messaging();
messaging.onBackgroundMessage(payload=>{const d=payload.data||{};self.registration.showNotification(d.title||'Pacil Food',{body:d.body||'Ada pembaruan pesanan.',icon:'/icon-192.png',badge:'/icon-192.png',vibrate:[180,80,180],tag:d.tag||d.orderId||'pacil-food',renotify:true,data:{url:d.url||'/',orderId:d.orderId||''}})});
const CACHE = 'pacils-food-v14';
const FILES = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/firebase-auth.js', '/firebase-config.js', '/firebase-store.js', '/pacils-food-logo.jpg'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
function cacheResponse(request, response) {
  if (!response || !response.ok) return Promise.resolve();
  const copy = response.clone(); // Clone synchronously before the browser consumes the original.
  return caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
}
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  const path = new URL(event.request.url).pathname;
  const liveFile = path === '/' || /\/(?:index\.html|firebase-config\.js|firebase-store\.js|firebase-auth\.js)$/.test(path);
  if (liveFile) {
    event.respondWith(fetch(event.request).then(response => {
      return cacheResponse(event.request, response).then(() => response);
    }).catch(() => caches.match(event.request)));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    return cacheResponse(event.request, response).then(() => response);
  })));
});
