(function () {
  "use strict";

  var MODE_KEY = "jughead-theme-mode";
  var CRT_KEY = "jughead-crt";
  var KONAMI = [
    "ArrowUp",
    "ArrowUp",
    "ArrowDown",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "ArrowLeft",
    "ArrowRight",
    "b",
    "a"
  ];

  var root = document.documentElement;
  var darkQuery =
    window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");

  function readStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {}
  }

  function getEffectiveMode() {
    var attr = root.getAttribute("data-theme") || "synth";
    if (attr === "synth-dark") return "dark";
    if (attr === "synth-light") return "light";
    var saved = readStorage(MODE_KEY);
    if (saved === "dark" || saved === "light") return saved;
    return darkQuery && darkQuery.matches ? "dark" : "light";
  }

  function getEffectiveCrt() {
    var attr = root.getAttribute("data-crt");
    if (attr === "off" || attr === "on") return attr;
    var saved = readStorage(CRT_KEY);
    return saved === "off" ? "off" : "on";
  }

  function updateButtonLabel(btn, text) {
    if (!btn) return;
    var span = btn.querySelector(".synth-btn-label");
    if (span) {
      span.textContent = text;
    } else {
      btn.textContent = text;
    }
  }

  function syncModeButton(btn) {
    if (!btn) return;
    var isDark = getEffectiveMode() === "dark";
    btn.setAttribute("aria-pressed", isDark ? "true" : "false");
    btn.setAttribute(
      "aria-label",
      isDark
        ? "Dark mode active. Switch to light mode."
        : "Light mode active. Switch to dark mode."
    );
    updateButtonLabel(btn, isDark ? "DARK" : "LIGHT");
  }

  function syncCrtButton(btn) {
    if (!btn) return;
    var isOn = getEffectiveCrt() !== "off";
    btn.setAttribute("aria-pressed", isOn ? "true" : "false");
    btn.setAttribute(
      "aria-label",
      isOn
        ? "CRT scanlines on. Click to disable."
        : "CRT scanlines off. Click to enable."
    );
    updateButtonLabel(btn, isOn ? "CRT ON" : "CRT OFF");
  }

  function initControls() {
    var savedMode = readStorage(MODE_KEY);
    if (savedMode === "light" || savedMode === "dark") {
      root.setAttribute("data-theme", "synth-" + savedMode);
    }

    var crtState = getEffectiveCrt();
    root.setAttribute("data-crt", crtState);

    var modeBtn = document.getElementById("synth-mode-toggle");
    var crtBtn = document.getElementById("synth-crt-toggle");

    syncModeButton(modeBtn);
    syncCrtButton(crtBtn);

    if (modeBtn) {
      modeBtn.addEventListener("click", function () {
        var nextMode = getEffectiveMode() === "dark" ? "light" : "dark";
        root.setAttribute("data-theme", "synth-" + nextMode);
        writeStorage(MODE_KEY, nextMode);
        syncModeButton(modeBtn);
      });
    }

    if (crtBtn) {
      crtBtn.addEventListener("click", function () {
        var nextCrt = getEffectiveCrt() === "off" ? "on" : "off";
        root.setAttribute("data-crt", nextCrt);
        writeStorage(CRT_KEY, nextCrt);
        syncCrtButton(crtBtn);
      });
    }

    if (darkQuery) {
      var onMediaChange = function () {
        if ((root.getAttribute("data-theme") || "synth") === "synth") {
          syncModeButton(modeBtn);
        }
      };
      if (darkQuery.addEventListener) {
        darkQuery.addEventListener("change", onMediaChange);
      } else if (darkQuery.addListener) {
        darkQuery.addListener(onMediaChange);
      }
    }
  }

  function initProgress() {
    var bar = document.querySelector(".synth-progress");
    if (!bar) return;

    var ticking = false;
    function update() {
      ticking = false;
      var doc = document.documentElement;
      var maxScroll = doc.scrollHeight - window.innerHeight;
      var pct =
        maxScroll > 0
          ? Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100))
          : 0;
      bar.style.width = pct.toFixed(2) + "%";
    }

    function requestTick() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }

    window.addEventListener("scroll", requestTick, { passive: true });
    window.addEventListener("resize", requestTick, { passive: true });
    update();
  }

  function playSynthArpeggio() {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      var ctx = new AudioCtx();
      if (ctx.state === "suspended" && ctx.resume) {
        ctx.resume().catch(function () {});
      }

      var master = ctx.createGain();
      var filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 3.5;

      var now = ctx.currentTime;
      filter.frequency.setValueAtTime(2800, now);
      filter.frequency.exponentialRampToValueAtTime(650, now + 0.9);

      master.gain.setValueAtTime(0.07, now);
      master.connect(filter);
      filter.connect(ctx.destination);

      var notes = [220.0, 261.63, 329.63, 392.0, 440.0, 523.25, 659.25, 880.0];
      var step = 0.075;

      for (var i = 0; i < notes.length; i++) {
        var t0 = now + i * step;
        var dur = i === notes.length - 1 ? 0.42 : 0.16;

        var oscA = ctx.createOscillator();
        var oscB = ctx.createOscillator();
        var env = ctx.createGain();

        oscA.type = "sawtooth";
        oscB.type = "triangle";
        oscA.frequency.setValueAtTime(notes[i], t0);
        oscB.frequency.setValueAtTime(notes[i] * 1.005, t0);

        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(0.85, t0 + 0.015);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        oscA.connect(env);
        oscB.connect(env);
        env.connect(master);

        oscA.start(t0);
        oscB.start(t0);
        oscA.stop(t0 + dur + 0.02);
        oscB.stop(t0 + dur + 0.02);
      }

      window.setTimeout(function () {
        if (ctx.close) {
          ctx.close().catch(function () {});
        }
      }, 1300);
    } catch (_) {}
  }

  function initKonami() {
    var buffer = [];
    var banner = null;

    function removeBanner() {
      if (banner && banner.parentNode) {
        banner.parentNode.removeChild(banner);
      }
      banner = null;
    }

    function showBanner() {
      if (banner) return;
      banner = document.createElement("button");
      banner.type = "button";
      banner.className = "synth-overdrive-banner";
      banner.textContent = "★ TURBO OVERDRIVE UNLOCKED — 1986 EDITION ★";
      banner.setAttribute(
        "aria-label",
        "Turbo Overdrive unlocked, 1986 Edition. Click or press Escape to exit."
      );
      banner.title = "Click or press Escape to exit Overdrive";
      banner.addEventListener("click", function () {
        setOverdrive(false);
      });
      document.body.appendChild(banner);
    }

    function setOverdrive(enabled) {
      if (enabled) {
        root.setAttribute("data-overdrive", "on");
        showBanner();
        playSynthArpeggio();
      } else {
        root.removeAttribute("data-overdrive");
        removeBanner();
      }
    }

    document.addEventListener("keydown", function (e) {
      if (
        e.key === "Escape" &&
        root.getAttribute("data-overdrive") === "on"
      ) {
        setOverdrive(false);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var target = e.target;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      var key = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
      buffer.push(key);
      if (buffer.length > KONAMI.length) {
        buffer.shift();
      }

      if (buffer.length === KONAMI.length) {
        var matched = true;
        for (var i = 0; i < KONAMI.length; i++) {
          if (buffer[i] !== KONAMI[i]) {
            matched = false;
            break;
          }
        }
        if (matched) {
          buffer = [];
          var isAlreadyOn = root.getAttribute("data-overdrive") === "on";
          setOverdrive(!isAlreadyOn);
        }
      }
    });
  }

  function init() {
    initControls();
    initProgress();
    initKonami();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
