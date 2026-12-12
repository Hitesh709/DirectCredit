/* DirectCredit premium dark — runtime contrast guard.
 * Some legacy pages inject their own <style> blocks (dashboard, reports, drill
 * modals) after the static stylesheets, and a few rules hard-code dark text on
 * surfaces that the theme has already darkened. This guard only touches text
 * that would otherwise be unreadable, so intentional accent colours stay.
 */
(function () {
  'use strict';
  var TEXT = '#e9f0fb';
  var ACCENT = '#a9c8ff';
  var XHTML = 'http://www.w3.org/1999/xhtml';

  function parse(c) {
    if (!c) return null;
    var m = c.match(/[0-9.]+/g);
    if (!m || m.length < 3) return null;
    var a = m.length > 3 ? Number(m[3]) : 1;
    return { r: +m[0], g: +m[1], b: +m[2], a: a };
  }
  function lum(c) {
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function chroma(c) { return Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b); }
  function backgroundOf(el) {
    var e = el;
    while (e && e !== document.documentElement) {
      var cs = getComputedStyle(e);
      var c = parse(cs.backgroundColor);
      if (c && c.a > 0.55) return c;
      e = e.parentElement;
    }
    return parse(getComputedStyle(document.body).backgroundColor) || { r: 6, g: 13, b: 26 };
  }
  function ratio(a, b) {
    var l1 = lum(a), l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function run() {
    if (!document.body) return;
    // Modals are sometimes appended straight to <html>, so scan the whole document.
    var nodes = document.documentElement.querySelectorAll('*');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.namespaceURI !== XHTML) continue;
      if (el === document.body || el === document.documentElement) continue;
      var hasText = false;
      for (var j = 0; j < el.childNodes.length; j++) {
        var n = el.childNodes[j];
        if (n.nodeType === 3 && n.textContent.trim().length > 1) { hasText = true; break; }
      }
      if (!hasText) continue;
      if (el.hasAttribute('data-dc-contrast')) continue;

      var cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.3) continue;
      var rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;

      var fg = parse(cs.color);
      if (!fg || fg.a < 0.35) continue;
      var bg = backgroundOf(el);
      if (ratio(fg, bg) >= 3) continue;

      var tint = chroma(fg) > 34 ? ACCENT : TEXT;
      el.style.setProperty('color', tint, 'important');
      el.setAttribute('data-dc-contrast', '1');
    }
  }

  function schedule() {
    if (schedule.t) return;
    schedule.t = setTimeout(function () { schedule.t = null; try { run(); } catch (e) {} }, 120);
  }

  function boot() {
    run();
    setTimeout(run, 250);
    setTimeout(run, 900);
    try {
      new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
