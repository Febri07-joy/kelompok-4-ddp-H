self.addEventListener('notificationclick',event=>{event.notification.close();const target=new URL(event.notification.data?.url||'/',self.location.origin).href;event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{for(const client of list){if('focus'in client){client.navigate(target);return client.focus()}}return clients.openWindow(target)}))});
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js','https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:'AIzaSyBjEqBHegJIVZxfmz1yJB-ioInGvyCVg7s',authDomain:'pacil-food.firebaseapp.com',projectId:'pacil-food',storageBucket:'pacil-food.firebasestorage.app',messagingSenderId:'895190287012',appId:'1:895190287012:web:38f8ed72049142c605dc31'});
const messaging=firebase.messaging();
messaging.onBackgroundMessage(payload=>{const d=payload.data||{};self.registration.showNotification(d.title||'Pacil Food',{body:d.body||'Ada pembaruan pesanan.',icon:'/icon-192.png',badge:'/icon-192.png',data:{url:d.url||'/'}})});
const CACHE = 'pacils-food-v12';
const FILES = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/firebase-auth.js', '/firebase-config.js', '/firebase-store.js', '/pacils-food-logo.jpg'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok) caches.open(CACHE).then(cache => cache.put(event.request, response.clone()));
    return response;
  })));
});
