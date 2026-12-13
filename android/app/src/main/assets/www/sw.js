/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-5d155c7a'], (function (workbox) { 'use strict';

  importScripts("/sw-notifications.js");
  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "sw-notifications.js",
    "revision": "4010a8cb27060362c3873467d912b3c1"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "0b2165d0667be85981a9e3a64dae93cb"
  }, {
    "url": "pwa-512x512.png",
    "revision": "ed516985899eea579004ca810e7294b4"
  }, {
    "url": "pwa-192x192.png",
    "revision": "52d4e07c1ee8acc1093925bfa4683238"
  }, {
    "url": "notif-badge.svg",
    "revision": "a5526d7a2fcb3723c5be709f35763884"
  }, {
    "url": "index.html",
    "revision": "516a7f75a543b9afd46139c2afb1236e"
  }, {
    "url": "icon.svg",
    "revision": "a30a270403750b64e1422bac8936c1c5"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "005d3649a0139b9725224094e36487ca"
  }, {
    "url": "src/assets/images/website_hero_sanctuary_v2_1797088716140.jpg",
    "revision": "fdcaf20c5a72a0cfbbf9fac6995fdf3c"
  }, {
    "url": "src/assets/images/salat_sanctuary_icon_1796994107787.jpg",
    "revision": "c40cc87e40f5e52609842736ab6ddde0"
  }, {
    "url": "src/assets/images/salat_luxury_icon_1796991616696.jpg",
    "revision": "3f3b3ac4e2a247798000aee78038d055"
  }, {
    "url": "src/assets/images/salat_luxury_crest_icon_1797008961857.jpg",
    "revision": "736b006df8d369595dc3810284aacc0a"
  }, {
    "url": "src/assets/images/salat_app_icon_v2_1797088717521.jpg",
    "revision": "f5ce04b9f61dd491f8d48239870be390"
  }, {
    "url": "src/assets/images/mosque_sunset_hero_1796942301475.jpg",
    "revision": "b66bc106c8bc70c6e669a17f3a3d4a71"
  }, {
    "url": "src/assets/images/mosque_isha_night_1796943976480.jpg",
    "revision": "032dcf05282444a861dceb349acf1f17"
  }, {
    "url": "src/assets/images/mosque_horizon_dusk_v2_1797088718285.jpg",
    "revision": "e06bed1ef07a968f288a21457cb6f080"
  }, {
    "url": "src/assets/images/mosque_fajr_dawn_1796943976518.jpg",
    "revision": "ee5d8a9be00d1b2621b0ffe9898d0918"
  }, {
    "url": "src/assets/images/mosque_dhuhr_noon_1796943976038.jpg",
    "revision": "e074630a659f8425d19e9085264290f7"
  }, {
    "url": "src/assets/images/mosque_asr_afternoon_1796943976038.jpg",
    "revision": "b1642567e1904049bc994a599ff3ae1a"
  }, {
    "url": "src/assets/images/minaret_sound_waves_1796942301045.jpg",
    "revision": "6dfd3d1a828d28190bb51a7e8f7c293c"
  }, {
    "url": "src/assets/images/minaret_clean_1796944876471.jpg",
    "revision": "e79036978fdff486d3f2d57fcce1c0e2"
  }, {
    "url": "src/assets/images/adhan_minaret_night_v2_1797088717267.jpg",
    "revision": "f9198a49b6b2b6f1f1acc615bee227c1"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/website_hero_sanctuary_v2_1797088716140-mOsmd2Ia.jpg",
    "revision": null
  }, {
    "url": "assets/salat_app_icon_v2_1797088717521-BUwlr9d9.jpg",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-Dl_DZoUm.js",
    "revision": null
  }, {
    "url": "assets/react-vendor-CeU76Bxu.js",
    "revision": null
  }, {
    "url": "assets/mosque_sunset_hero_1796942301475-Bksmsn1I.jpg",
    "revision": null
  }, {
    "url": "assets/mosque_isha_night_1796943976480-GjT_BMro.jpg",
    "revision": null
  }, {
    "url": "assets/mosque_horizon_dusk_v2_1797088718285-CACxEEF5.jpg",
    "revision": null
  }, {
    "url": "assets/mosque_fajr_dawn_1796943976518-Cst-a5Bi.jpg",
    "revision": null
  }, {
    "url": "assets/mosque_dhuhr_noon_1796943976038-DDz27rEW.jpg",
    "revision": null
  }, {
    "url": "assets/mosque_asr_afternoon_1796943976038-2XmpqfHh.jpg",
    "revision": null
  }, {
    "url": "assets/index-CGhOpEj8.css",
    "revision": null
  }, {
    "url": "assets/index-BTPNzTwK.js",
    "revision": null
  }, {
    "url": "assets/icons-vendor-D-3gFgDp.js",
    "revision": null
  }, {
    "url": "assets/bugReports-DoWJg-ou.js",
    "revision": null
  }, {
    "url": "assets/adminAuth-Bd9i1LsW.js",
    "revision": null
  }, {
    "url": "assets/adhan_minaret_night_v2_1797088717267-ClkSP6wd.jpg",
    "revision": null
  }, {
    "url": "assets/adhan-vendor-BfJnNSN6.js",
    "revision": null
  }, {
    "url": "assets/WebsitePortal-D2XBUwa-.js",
    "revision": null
  }, {
    "url": "assets/SettingsScreen-BrVZb1GC.js",
    "revision": null
  }, {
    "url": "assets/ReportBugModal-Dag8lsYz.js",
    "revision": null
  }, {
    "url": "assets/QuranScreen-CkZAzJQF.js",
    "revision": null
  }, {
    "url": "assets/QuranRewardModal-dZMyfgIj.js",
    "revision": null
  }, {
    "url": "assets/PromoVideoStudio-DhR6kt6L.js",
    "revision": null
  }, {
    "url": "assets/PrayerRewardModal-CQrF9dSh.js",
    "revision": null
  }, {
    "url": "assets/OnboardingScreen-LBUQMEFc.js",
    "revision": null
  }, {
    "url": "assets/HadithModal-BMO7Nz_L.js",
    "revision": null
  }, {
    "url": "assets/DevPreviewModal-5f0Sy6rz.js",
    "revision": null
  }, {
    "url": "assets/CitySelectorModal-BREQIaog.js",
    "revision": null
  }, {
    "url": "assets/AppScreenshotsGallery-eXAbHwFq.js",
    "revision": null
  }, {
    "url": "assets/AdminPortal-Cj1c3O5O.js",
    "revision": null
  }, {
    "url": "assets/AdhkarScreen-L26pnd1D.js",
    "revision": null
  }, {
    "url": "assets/AchievementsModal-C501-nC9.js",
    "revision": null
  }, {
    "url": "assets/audio/yasser_zumar_53.mp3",
    "revision": null
  }, {
    "url": "assets/audio/yasser_muminun_1.mp3",
    "revision": null
  }, {
    "url": "assets/aistudio/Azan_71f50da5.mp3",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "005d3649a0139b9725224094e36487ca"
  }, {
    "url": "icon.svg",
    "revision": "a30a270403750b64e1422bac8936c1c5"
  }, {
    "url": "pwa-192x192.png",
    "revision": "52d4e07c1ee8acc1093925bfa4683238"
  }, {
    "url": "pwa-512x512.png",
    "revision": "ed516985899eea579004ca810e7294b4"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "0b2165d0667be85981a9e3a64dae93cb"
  }, {
    "url": "sw-notifications.js",
    "revision": "4010a8cb27060362c3873467d912b3c1"
  }, {
    "url": "assets/aistudio/Azan_71f50da5.mp3",
    "revision": "8bccb87a7ee9e0222897af064992e805"
  }, {
    "url": "manifest.webmanifest",
    "revision": "582959777e749312a64759b39557ebd0"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\/api\/v1\/quran\/.*/i, new workbox.CacheFirst({
    "cacheName": "quran-api-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 750,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\/api\/v1\/(prayer-times|available-cities)/i, new workbox.NetworkFirst({
    "cacheName": "prayer-api-cache",
    "networkTimeoutSeconds": 4,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 40,
      maxAgeSeconds: 2592000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\/api\/v1\/adhan-audio\/.*/i, new workbox.CacheFirst({
    "cacheName": "adhan-audio-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^\/src\/assets\/images\/.*/i, new workbox.CacheFirst({
    "cacheName": "local-images-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 30,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
