/* App không còn dùng service worker. File này chỉ để máy còn giữ bản cũ
   tự gỡ service worker và xoá mọi cache cũ của app. */
"use strict";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.registration.unregister();
  })());
});
