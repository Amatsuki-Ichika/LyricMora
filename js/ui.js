/* =========================================================
   LyricFlow · 轻量界面基础件
   自定义 tooltip（视口内定位，避免被容器裁切）、滑块进度填充。
   不依赖任何第三方库，保持零构建与 file:// 可用。
   ========================================================= */
(function () {
  "use strict";

  var tipEl = null;
  var activeTarget = null;
  var showTimer = 0;
  var hideTimer = 0;
  var lastTipHide = 0;
  var observer = null;
  var EXCLUDE = ".word, .line-chip, .line-divider, .line-preview, .corr-diff, .lh-line, .ui-tooltip";

  function canEnhance(el) {
    if (!el || el.nodeType !== 1 || !el.getAttribute) return false;
    if (el.closest && el.closest(EXCLUDE)) return false;
    return true;
  }

  function setTip(el, text) {
    if (!el || !el.setAttribute) return;
    text = text == null ? "" : String(text);
    if (!text) {
      el.removeAttribute("data-tip");
      return;
    }
    el.setAttribute("data-tip", text);
    var labelable = el.matches && el.matches('button, a[href], input, select, textarea, [role="button"], [role="slider"], [tabindex]');
    if (labelable && (!el.getAttribute("aria-label") || el.getAttribute("data-tip-aria") === "1")) {
      var visible = String(el.textContent || "").replace(/\s+/g, " ").trim();
      var label = visible && text.indexOf(visible) === -1 ? visible + "：" + text : text;
      el.setAttribute("aria-label", label);
      el.setAttribute("data-tip-aria", "1");
    }
    if (el.hasAttribute("title")) el.removeAttribute("title");
  }

  function absorbTitle(el) {
    if (!canEnhance(el) || !el.hasAttribute("title")) return;
    var text = el.getAttribute("title");
    if (!text || !text.trim()) {
      el.removeAttribute("title");
      return;
    }
    setTip(el, text);
  }

  function absorbTree(root) {
    if (!root || root.nodeType !== 1) return;
    absorbTitle(root);
    if (root.querySelectorAll) {
      root.querySelectorAll("[title]").forEach(absorbTitle);
    }
  }

  function startObserver() {
    if (!window.MutationObserver || observer) return;
    observer = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === "attributes") {
          if (r.attributeName === "title") absorbTitle(r.target);
        } else if (r.type === "childList") {
          for (var j = 0; j < r.addedNodes.length; j++) absorbTree(r.addedNodes[j]);
        }
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["title"]
    });
  }

  function ensureTip() {
    if (tipEl) return tipEl;
    tipEl = document.createElement("div");
    tipEl.className = "ui-tooltip";
    tipEl.id = "ui-tooltip";
    tipEl.setAttribute("role", "tooltip");
    tipEl.setAttribute("aria-hidden", "true");
    document.body.appendChild(tipEl);
    return tipEl;
  }

  function placeTip(target, instant) {
    var text = target && target.getAttribute("data-tip");
    if (!text) {
      hideTip(true);
      return;
    }
    var el = ensureTip();
    el.textContent = text;
    el.setAttribute("data-instant", instant ? "true" : "false");
    el.style.left = "-9999px";
    el.style.top = "0px";
    el.classList.add("show");
    el.setAttribute("aria-hidden", "false");

    var w = el.offsetWidth;
    var h = el.offsetHeight;
    var vw = document.documentElement.clientWidth || window.innerWidth || 1024;
    var vh = document.documentElement.clientHeight || window.innerHeight || 768;
    var rect = target.getBoundingClientRect();
    var place = "top";
    var top = rect.top - h - 9;
    if (top < 6) {
      place = "bottom";
      top = rect.bottom + 9;
    }
    if (top + h > vh - 6) top = Math.max(6, vh - h - 6);
    var cx = rect.left + rect.width / 2;
    var left = Math.max(8, Math.min(vw - w - 8, cx - w / 2));
    el.style.left = Math.round(left) + "px";
    el.style.top = Math.round(top) + "px";
    el.setAttribute("data-place", place);
    el.style.setProperty("--arrow-x", Math.round(Math.max(12, Math.min(w - 12, cx - left))) + "px");
  }

  function scheduleShow(target, delay, instant) {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    activeTarget = target;
    var wait = instant ? 0 : delay;
    showTimer = setTimeout(function () {
      if (activeTarget === target && target.isConnected) placeTip(target, !!instant);
    }, wait);
  }

  function hideTip(immediate) {
    clearTimeout(showTimer);
    activeTarget = null;
    if (!tipEl) return;
    if (immediate) {
      clearTimeout(hideTimer);
      if (tipEl.classList.contains("show")) lastTipHide = Date.now();
      tipEl.classList.remove("show");
      tipEl.setAttribute("aria-hidden", "true");
      return;
    }
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (tipEl.classList.contains("show")) lastTipHide = Date.now();
      tipEl.classList.remove("show");
      tipEl.setAttribute("aria-hidden", "true");
    }, 60);
  }

  function bindTooltips() {
    document.addEventListener("pointerover", function (e) {
      if (e.pointerType === "touch") return;
      var t = e.target && e.target.closest ? e.target.closest("[data-tip]") : null;
      if (!t || t.disabled) return;
      var warm = (tipEl && tipEl.classList.contains("show")) || (Date.now() - lastTipHide < 450);
      scheduleShow(t, 380, warm);
    });
    document.addEventListener("pointerout", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-tip]") : null;
      if (!t) return;
      if (e.relatedTarget && t.contains(e.relatedTarget)) return;
      hideTip();
    });
    document.addEventListener("focusin", function (e) {
      var tag = e.target && e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      var t = e.target && e.target.closest ? e.target.closest("[data-tip]") : null;
      if (!t || t.disabled) return;
      scheduleShow(t, 0, true);
    });
    document.addEventListener("focusout", function (e) {
      if (e.target && e.target.closest && e.target.closest("[data-tip]")) hideTip();
    });
    document.addEventListener("pointerdown", function () { hideTip(true); }, true);
    document.addEventListener("keydown", function () {
      hideTip(true);
    });
    window.addEventListener("scroll", function () { hideTip(true); }, true);
    window.addEventListener("resize", function () { hideTip(true); });
  }

  function paintRange(input) {
    if (!input) return;
    var min = Number(input.min);
    var max = Number(input.max);
    var val = Number(input.value);
    if (!isFinite(min)) min = 0;
    if (!isFinite(max) || max <= min) max = 100;
    if (!isFinite(val)) val = min;
    var pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    input.style.setProperty("--fill", pct.toFixed(2) + "%");
  }

  function paintAllRanges() {
    document.querySelectorAll('input[type="range"]').forEach(paintRange);
  }

  function bindSkipLink() {
    var link = document.querySelector(".skip-link");
    if (!link) return;
    link.addEventListener("click", function (e) {
      var target = document.querySelector(link.getAttribute("href"));
      if (!target) return;
      e.preventDefault();
      target.focus({ preventScroll: true });
      if (target.scrollIntoView) target.scrollIntoView({ block: "nearest" });
      if (window.history && history.replaceState) history.replaceState(null, "", link.getAttribute("href"));
    });
  }

  function init() {
    document.querySelectorAll("svg").forEach(function (icon) {
      if (!icon.hasAttribute("aria-hidden")) icon.setAttribute("aria-hidden", "true");
      icon.setAttribute("focusable", "false");
    });
    absorbTree(document.body);
    startObserver();
    bindTooltips();
    bindSkipLink();
    paintAllRanges();
  }

  window.LyricUI = {
    init: init,
    setTip: setTip,
    paintRange: paintRange,
    paintAllRanges: paintAllRanges,
    hideTooltip: hideTip
  };
})();
