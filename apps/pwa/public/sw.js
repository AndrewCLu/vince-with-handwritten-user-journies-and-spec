if (!self.define) {
  let e,
    a = {};
  const s = (s, c) => (
    (s = new URL(s + '.js', c).href),
    a[s] ||
      new Promise((a) => {
        if ('document' in self) {
          const e = document.createElement('script');
          ((e.src = s), (e.onload = a), document.head.appendChild(e));
        } else ((e = s), importScripts(s), a());
      }).then(() => {
        let e = a[s];
        if (!e) throw new Error(`Module ${s} didn’t register its module`);
        return e;
      })
  );
  self.define = (c, n) => {
    const t = e || ('document' in self ? document.currentScript.src : '') || location.href;
    if (a[t]) return;
    let i = {};
    const r = (e) => s(e, t),
      p = { module: { uri: t }, exports: i, require: r };
    a[t] = Promise.all(c.map((e) => p[e] || r(e))).then((e) => (n(...e), i));
  };
}
define(['./workbox-5194662c'], function (e) {
  'use strict';
  (importScripts(),
    self.skipWaiting(),
    e.clientsClaim(),
    e.precacheAndRoute(
      [
        {
          url: '/_next/static/CM6a1sLGVzj9A0Y5svMgN/_buildManifest.js',
          revision: 'a8a0d65147c1fbc0b087310382b60ccd',
        },
        {
          url: '/_next/static/CM6a1sLGVzj9A0Y5svMgN/_ssgManifest.js',
          revision: 'b6652df95db52feb4daf4eca35380933',
        },
        { url: '/_next/static/chunks/0-a926ac96d8bd2851.js', revision: 'a926ac96d8bd2851' },
        { url: '/_next/static/chunks/245-e4312e14a93a8032.js', revision: 'e4312e14a93a8032' },
        { url: '/_next/static/chunks/48-c59342dbc10c8609.js', revision: 'c59342dbc10c8609' },
        { url: '/_next/static/chunks/505-64e600b7b88325cd.js', revision: '64e600b7b88325cd' },
        { url: '/_next/static/chunks/895-791a38c02bc105e8.js', revision: '791a38c02bc105e8' },
        { url: '/_next/static/chunks/9-4e7a874893e5cf02.js', revision: '4e7a874893e5cf02' },
        { url: '/_next/static/chunks/91-e1e5f9bdc5814149.js', revision: 'e1e5f9bdc5814149' },
        { url: '/_next/static/chunks/973-04ce850d50a2251a.js', revision: '04ce850d50a2251a' },
        { url: '/_next/static/chunks/a51c26f2-8567d4da46a8ed56.js', revision: '8567d4da46a8ed56' },
        {
          url: '/_next/static/chunks/app/(app)/alerts/page-99ac399b48b1a0fc.js',
          revision: '99ac399b48b1a0fc',
        },
        {
          url: '/_next/static/chunks/app/(app)/approvals/page-54bef9741ae77a9b.js',
          revision: '54bef9741ae77a9b',
        },
        {
          url: '/_next/static/chunks/app/(app)/approvals/time-sheet/%5Bid%5D/page-cadc634b91acf763.js',
          revision: 'cadc634b91acf763',
        },
        {
          url: '/_next/static/chunks/app/(app)/calendar/%5Bid%5D/page-87e3672788c4ddb6.js',
          revision: '87e3672788c4ddb6',
        },
        {
          url: '/_next/static/chunks/app/(app)/calendar/new/page-b08eaac95a34f67b.js',
          revision: 'b08eaac95a34f67b',
        },
        {
          url: '/_next/static/chunks/app/(app)/calendar/page-87df4eac0de13a82.js',
          revision: '87df4eac0de13a82',
        },
        {
          url: '/_next/static/chunks/app/(app)/daily-logs/%5Bid%5D/page-8dba8576b1429049.js',
          revision: '8dba8576b1429049',
        },
        {
          url: '/_next/static/chunks/app/(app)/daily-logs/new/page-799c3d7a78503c0a.js',
          revision: '799c3d7a78503c0a',
        },
        {
          url: '/_next/static/chunks/app/(app)/daily-logs/page-e79f4a16328fea89.js',
          revision: 'e79f4a16328fea89',
        },
        {
          url: '/_next/static/chunks/app/(app)/expenses/%5Bid%5D/page-d8069c49c02ee836.js',
          revision: 'd8069c49c02ee836',
        },
        {
          url: '/_next/static/chunks/app/(app)/expenses/new/page-1512c9958e8bd3b1.js',
          revision: '1512c9958e8bd3b1',
        },
        {
          url: '/_next/static/chunks/app/(app)/expenses/page-080b43f60c22b602.js',
          revision: '080b43f60c22b602',
        },
        {
          url: '/_next/static/chunks/app/(app)/layout-5ca22d6311e98aa8.js',
          revision: '5ca22d6311e98aa8',
        },
        {
          url: '/_next/static/chunks/app/(app)/page-fe4d53e8c39c8c2f.js',
          revision: 'fe4d53e8c39c8c2f',
        },
        {
          url: '/_next/static/chunks/app/(app)/settings/page-8c581b39b632c6bb.js',
          revision: '8c581b39b632c6bb',
        },
        {
          url: '/_next/static/chunks/app/(app)/time-sheet/%5Bid%5D/page-e354c8af61e8b8e6.js',
          revision: 'e354c8af61e8b8e6',
        },
        {
          url: '/_next/static/chunks/app/(app)/time-sheet/page-92e25f5ca2529dbb.js',
          revision: '92e25f5ca2529dbb',
        },
        {
          url: '/_next/static/chunks/app/(app)/tm/%5Bid%5D/page-482bae8587c7b683.js',
          revision: '482bae8587c7b683',
        },
        {
          url: '/_next/static/chunks/app/(app)/tm/new/page-d91e85454c4c9e0b.js',
          revision: 'd91e85454c4c9e0b',
        },
        {
          url: '/_next/static/chunks/app/(app)/tm/page-f7fe07d734ff08f8.js',
          revision: 'f7fe07d734ff08f8',
        },
        {
          url: '/_next/static/chunks/app/(auth)/forgot-password/page-e77dfae05054e3c3.js',
          revision: 'e77dfae05054e3c3',
        },
        {
          url: '/_next/static/chunks/app/(auth)/layout-3b4824e007b0c453.js',
          revision: '3b4824e007b0c453',
        },
        {
          url: '/_next/static/chunks/app/(auth)/login/page-0dc82a3319b7ad7a.js',
          revision: '0dc82a3319b7ad7a',
        },
        {
          url: '/_next/static/chunks/app/(auth)/signup/page-781a499d5524ab26.js',
          revision: '781a499d5524ab26',
        },
        {
          url: '/_next/static/chunks/app/_not-found/page-ce8e8da3a428fe55.js',
          revision: 'ce8e8da3a428fe55',
        },
        {
          url: '/_next/static/chunks/app/layout-079d64e51ffe87e5.js',
          revision: '079d64e51ffe87e5',
        },
        { url: '/_next/static/chunks/d2a96897-a820fa81acfb786b.js', revision: 'a820fa81acfb786b' },
        { url: '/_next/static/chunks/framework-f1c4413df0eb5531.js', revision: 'f1c4413df0eb5531' },
        { url: '/_next/static/chunks/main-398470b12cc57ea3.js', revision: '398470b12cc57ea3' },
        { url: '/_next/static/chunks/main-app-50a9e257312a8eb4.js', revision: '50a9e257312a8eb4' },
        {
          url: '/_next/static/chunks/pages/_app-cbca4c5e73429fb7.js',
          revision: 'cbca4c5e73429fb7',
        },
        {
          url: '/_next/static/chunks/pages/_error-b3f1a96c07a42193.js',
          revision: 'b3f1a96c07a42193',
        },
        {
          url: '/_next/static/chunks/polyfills-42372ed130431b0a.js',
          revision: '846118c33b2c0e922d7b3a7676f81f6f',
        },
        { url: '/_next/static/chunks/webpack-1f3418f1c4f91b8d.js', revision: '1f3418f1c4f91b8d' },
        { url: '/_next/static/css/d28d8d234892656a.css', revision: 'd28d8d234892656a' },
        {
          url: '/_next/static/media/19cfc7226ec3afaa-s.woff2',
          revision: '9dda5cfc9a46f256d0e131bb535e46f8',
        },
        {
          url: '/_next/static/media/21350d82a1f187e9-s.woff2',
          revision: '4e2553027f1d60eff32898367dd4d541',
        },
        {
          url: '/_next/static/media/8e9860b6e62d6359-s.woff2',
          revision: '01ba6c2a184b8cba08b0d57167664d75',
        },
        {
          url: '/_next/static/media/ba9851c3c22cd980-s.woff2',
          revision: '9e494903d6b0ffec1a1e14d34427d44d',
        },
        {
          url: '/_next/static/media/c5fe6dc8356a8c31-s.woff2',
          revision: '027a89e9ab733a145db70f09b8a18b42',
        },
        {
          url: '/_next/static/media/df0a9ae256c0569c-s.woff2',
          revision: 'd54db44de5ccb18886ece2fda72bdfe0',
        },
        {
          url: '/_next/static/media/e4af272ccee01ff0-s.p.woff2',
          revision: '65850a373e258f1c897a2b3d75eb74de',
        },
        { url: '/icon-192x192.png', revision: 'aaa7906a533e09b7340242b0f05dc020' },
        { url: '/icon-512x512.png', revision: '9360b1e161feb8ce1cad1de1a53a090b' },
        { url: '/manifest.json', revision: '5bfa9bdfdb1578bd91b4cd496d8ab83f' },
      ],
      { ignoreURLParametersMatching: [/^utm_/, /^fbclid$/] },
    ),
    e.cleanupOutdatedCaches(),
    e.registerRoute(
      '/',
      new e.NetworkFirst({
        cacheName: 'start-url',
        plugins: [
          {
            cacheWillUpdate: function (e) {
              var a = e.response;
              return _async_to_generator(function () {
                return _ts_generator(this, function (e) {
                  return [
                    2,
                    a && 'opaqueredirect' === a.type
                      ? new Response(a.body, { status: 200, statusText: 'OK', headers: a.headers })
                      : a,
                  ];
                });
              })();
            },
          },
        ],
      }),
      'GET',
    ),
    e.registerRoute(
      /^https:\/\/fonts\.(?:gstatic)\.com\/.*/i,
      new e.CacheFirst({
        cacheName: 'google-fonts-webfonts',
        plugins: [new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 31536e3 })],
      }),
      'GET',
    ),
    e.registerRoute(
      /^https:\/\/fonts\.(?:googleapis)\.com\/.*/i,
      new e.StaleWhileRevalidate({
        cacheName: 'google-fonts-stylesheets',
        plugins: [new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 604800 })],
      }),
      'GET',
    ),
    e.registerRoute(
      /\.(?:eot|otf|ttc|ttf|woff|woff2|font.css)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-font-assets',
        plugins: [new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 604800 })],
      }),
      'GET',
    ),
    e.registerRoute(
      /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-image-assets',
        plugins: [new e.ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 2592e3 })],
      }),
      'GET',
    ),
    e.registerRoute(
      /\/_next\/static.+\.js$/i,
      new e.CacheFirst({
        cacheName: 'next-static-js-assets',
        plugins: [new e.ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      /\/_next\/image\?url=.+$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'next-image',
        plugins: [new e.ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      /\.(?:mp3|wav|ogg)$/i,
      new e.CacheFirst({
        cacheName: 'static-audio-assets',
        plugins: [
          new e.RangeRequestsPlugin(),
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET',
    ),
    e.registerRoute(
      /\.(?:mp4|webm)$/i,
      new e.CacheFirst({
        cacheName: 'static-video-assets',
        plugins: [
          new e.RangeRequestsPlugin(),
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET',
    ),
    e.registerRoute(
      /\.(?:js)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-js-assets',
        plugins: [new e.ExpirationPlugin({ maxEntries: 48, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      /\.(?:css|less)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-style-assets',
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      /\/_next\/data\/.+\/.+\.json$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'next-data',
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      /\.(?:json|xml|csv)$/i,
      new e.NetworkFirst({
        cacheName: 'static-data-assets',
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      function (e) {
        var a = e.sameOrigin,
          s = e.url.pathname;
        return !(!a || s.startsWith('/api/auth/callback') || !s.startsWith('/api/'));
      },
      new e.NetworkFirst({
        cacheName: 'apis',
        networkTimeoutSeconds: 10,
        plugins: [new e.ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      function (e) {
        var a = e.request,
          s = e.url.pathname,
          c = e.sameOrigin;
        return (
          '1' === a.headers.get('RSC') &&
          '1' === a.headers.get('Next-Router-Prefetch') &&
          c &&
          !s.startsWith('/api/')
        );
      },
      new e.NetworkFirst({
        cacheName: 'pages-rsc-prefetch',
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      function (e) {
        var a = e.request,
          s = e.url.pathname,
          c = e.sameOrigin;
        return '1' === a.headers.get('RSC') && c && !s.startsWith('/api/');
      },
      new e.NetworkFirst({
        cacheName: 'pages-rsc',
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      function (e) {
        var a = e.url.pathname;
        return e.sameOrigin && !a.startsWith('/api/');
      },
      new e.NetworkFirst({
        cacheName: 'pages',
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 })],
      }),
      'GET',
    ),
    e.registerRoute(
      function (e) {
        return !e.sameOrigin;
      },
      new e.NetworkFirst({
        cacheName: 'cross-origin',
        networkTimeoutSeconds: 10,
        plugins: [new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 3600 })],
      }),
      'GET',
    ));
});
