// Night Rift 0.1.55 CANDIDATE — screen lifecycle for an ACTIVE hunt or fight frame (not deployed, not run by the author).
// Pure browser glue, no network, no storage, no logging. Everything is injected so tests can drive it deterministically.
//
// What it does:
//  - paused(): true while the page is hidden (visibilitychange), blurred (blur/focus events), frozen (freeze/resume) or gone
//    (pagehide; pageshow re-arms). Every handler RE-DERIVES the whole state, so duplicated / reordered events (e.g. a native
//    focus change and a browser visibility change arriving in any order) are idempotent: onChange fires only on an edge.
//  - epoch(): increments on EVERY transition into paused. A consumer that polls once per frame (the native jslib) uses it as a
//    latch, so a hide that happened entirely between two frames (rAF stops while hidden) is still observed once.
//  - Screen Wake Lock: requested only while setActive(true) AND visible AND not gone; feature-detected (no API / insecure
//    context / permission policy / NotAllowedError all mean "no lock", never an exception); re-requested after the page is
//    visible again (the UA drops the lock on hide); released on setActive(false), pagehide and dispose(). A request that
//    resolves after the lock is no longer wanted is released immediately (generation check), so there is never a leaked lock.
// Initial focus is assumed TRUE (same as Unity's own `focused` default): an iframe that merely has not been tapped yet is not
// "paused"; only an observed blur event pauses.

export const LIFECYCLE_VERSION = 1;

export function createScreenLifecycle({doc = globalThis.document, win = globalThis, nav = globalThis.navigator, onChange = () => {}} = {}) {
  let want = false, disposed = false;
  let hidden = readHidden(), focused = true, frozen = false, gone = false;
  let sentinel = null, requesting = false, gen = 0, epoch = 0, last = null;
  let requests = 0, grants = 0, failures = 0;

  function readHidden() {
    try { return doc?.hidden === true || doc?.visibilityState === 'hidden'; } catch { return false; }
  }
  function supported() {
    try { return !!nav && !!nav.wakeLock && typeof nav.wakeLock.request === 'function' && win?.isSecureContext !== false; } catch { return false; }
  }
  const paused = () => hidden || !focused || frozen || gone;
  function lockState() {
    if (sentinel) return 'held';
    if (requesting) return 'pending';
    return supported() ? 'off' : 'unsupported';
  }
  function state() {
    return Object.freeze({hidden, focused, frozen, gone, paused: paused(), active: want, lock: lockState(), epoch, requests, grants, failures});
  }
  // onChange fires on ANY flag edge (e.g. blurred -> blurred+hidden), never on a duplicate event; epoch counts pause edges.
  let lastKey = null;
  const key = () => `${hidden}|${focused}|${frozen}|${gone}`;
  function emit() {
    const k = key();
    if (k === lastKey) return;
    lastKey = k;
    const p = paused();
    if (p && !last) epoch++;
    last = p;
    try { onChange(p, state()); } catch {}
  }

  /** Drop the held lock AND forget any in-flight request (its late grant is released on arrival: generation mismatch). */
  function releaseLock() {
    gen++;
    requesting = false;
    const s = sentinel;
    sentinel = null;
    if (!s) return;
    try { const r = s.release?.(); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch {}
  }
  function acquire() {
    if (!want || disposed || hidden || gone || frozen || sentinel || requesting || !supported()) return;
    const my = ++gen;
    requesting = true;
    requests++;
    let p;
    try { p = Promise.resolve(nav.wakeLock.request('screen')); } catch (e) { p = Promise.reject(e); }
    p.then(s => {
      const current = my === gen;
      if (current) requesting = false;                               // a stale request never clears a newer one's flag
      if (!s || typeof s !== 'object') { if (current) failures++; return; }
      if (!current || !want || disposed || hidden || gone || frozen) {         // late grant after hide / pagehide / inactive: release
        try { const r = s.release?.(); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch {}
        return;
      }
      grants++;
      sentinel = s;
      try { s.addEventListener?.('release', () => { if (sentinel === s) sentinel = null; }, {once: true}); } catch {}
    }, () => { if (my === gen) { requesting = false; failures++; } });
  }

  // ---- event handlers: each one re-derives, then emits on an edge only ----
  function onVisibility() {
    hidden = readHidden();
    // Hide: release ours explicitly (the UA also drops it) and forget a pending request, so a reshow requests afresh instead
    // of waiting on a request the UA will reject or grant late.
    if (hidden) releaseLock();
    else acquire();
    emit();
  }
  function onBlur() { focused = false; emit(); }
  function onFocus() { focused = true; hidden = readHidden(); if (!hidden) acquire(); emit(); }
  function onPageHide() { gone = true; releaseLock(); emit(); }
  function onPageShow() { gone = false; hidden = readHidden(); if (!hidden) acquire(); emit(); }
  function onFreeze() { frozen = true; releaseLock(); emit(); }
  function onResume() { frozen = false; hidden = readHidden(); if (!hidden) acquire(); emit(); }

  const listen = (target, type, fn) => { try { target?.addEventListener?.(type, fn); } catch {} };
  const unlisten = (target, type, fn) => { try { target?.removeEventListener?.(type, fn); } catch {} };
  listen(doc, 'visibilitychange', onVisibility);
  listen(doc, 'freeze', onFreeze);
  listen(doc, 'resume', onResume);
  listen(win, 'blur', onBlur);
  listen(win, 'focus', onFocus);
  listen(win, 'pagehide', onPageHide);
  listen(win, 'pageshow', onPageShow);
  last = paused();
  lastKey = key();

  return Object.freeze({
    /** Active hunt / fight = true (lock wanted). Menus, results, lobby = false (lock released). Idempotent. */
    setActive(on) {
      if (disposed) return;
      const next = on === true;
      if (next === want) { if (want) acquire(); return; }
      want = next;
      if (want) acquire(); else releaseLock();
    },
    paused,
    epoch: () => epoch,
    state,
    dispose() {
      if (disposed) return;
      want = false;
      releaseLock();
      disposed = true;
      unlisten(doc, 'visibilitychange', onVisibility);
      unlisten(doc, 'freeze', onFreeze);
      unlisten(doc, 'resume', onResume);
      unlisten(win, 'blur', onBlur);
      unlisten(win, 'focus', onFocus);
      unlisten(win, 'pagehide', onPageHide);
      unlisten(win, 'pageshow', onPageShow);
    },
  });
}

/**
 * Per-frame poll adapter for the native jslib (ForestHostPaused): 1 while paused, and 1 exactly once for a pause epoch that
 * started and ended between two polls (the hidden frame never ran), else 0. Pure apart from the lifecycle it reads.
 */
export function pausePoller(lc) {
  let seen = lc.epoch();
  return () => {
    const e = lc.epoch(), latched = e !== seen;
    seen = e;
    return lc.paused() || latched ? 1 : 0;
  };
}
