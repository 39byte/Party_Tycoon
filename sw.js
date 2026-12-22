// 오프라인 실행용: 네트워크 우선(배포하면 바로 새 버전), 끊기면 캐시
const C = 'party-tycoon';
const FILES = ['./', 'index.html', 'style.css', 'js/core.js', 'js/people.js', 'js/rival-politics.js', 'js/state.js', 'js/world.js', 'js/presidency.js', 'js/turn.js', 'js/press-court.js', 'js/assembly.js', 'js/local-gov.js', 'js/negotiation.js', 'js/roster.js', 'js/byelection.js', 'js/actions.js', 'js/events.js', 'js/regional.js', 'js/save-register.js', 'js/save.js', 'js/modal.js', 'js/render-shell.js', 'js/tabs-home.js', 'js/tabs-people.js', 'js/tabs-state.js', 'js/admin.js', 'js/guide.js', 'js/settings.js', 'js/tutorial.js', 'js/main.js', 'js/logic.js', 'js/data.js', 'js/savefmt.js', 'js/legacy.js', 'js/art.js', 'js/election.js', 'js/election-ui.js', 'asset/font/PretendardVariable.woff2', 'manifest.webmanifest', 'asset/icon/icon-192.png', 'asset/icon/icon-512.png', 'asset/icon/icon-180.png', 'asset/icon/icon-maskable.png', 'asset/bgm/shadow.mp3', 'asset/popup/assembly_session.jpg', 'asset/popup/candlelight_rally.jpg', 'asset/popup/coalition_handshake.jpg', 'asset/popup/court_verdict.jpg', 'asset/popup/disaster_scene.jpg', 'asset/popup/economic_crisis.jpg', 'asset/popup/ending_victory.jpg', 'asset/popup/game_over.jpg', 'asset/popup/health_crisis.jpg', 'asset/popup/impeachment_court.jpg', 'asset/popup/inter_korean_summit.jpg', 'asset/popup/leader_attack.jpg', 'asset/popup/martial_law.jpg', 'asset/popup/party_turmoil.jpg', 'asset/popup/pres_debate.jpg', 'asset/popup/presidential_briefing.jpg', 'asset/popup/press_scandal.jpg', 'asset/popup/prosecution.jpg'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
