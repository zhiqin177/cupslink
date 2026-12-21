// 一线之间 · 04. No private responses, API requests, or pages are cached on the device.
self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
  if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>传声筒</title><h2>暂时连不上传声筒</h2><p>请检查连接，稍后重试。</p><a href="/">重试</a>',{headers:{'Content-Type':'text/html; charset=utf-8'}})))
})
