/**
 * Pagina Album — "Reach Beyond / Beyond Reach" (qPoint)
 *
 * Funzionalità:
 * - Controllo audio del reel (muted di default per autoplay; toggle attivo/muto).
 * - Tre player audio custom con preload="none":
 *   - Si ascolta una sola traccia alla volta (l'avvio di una mette in pausa le altre).
 *   - Quando parte una traccia, l'audio del reel si silenzia automaticamente.
 *   - Quando si riattiva l'audio del reel, l'eventuale traccia attiva va in pausa.
 * - Gestione pulita dei link segnaposto (#) finché non vengono inseriti gli URL reali.
 */
(function () {
  "use strict";

  var reelVideo = document.getElementById("reel-video");
  var reelAudioBtn = document.getElementById("reel-audio-btn");
  var trackCards = Array.prototype.slice.call(
    document.querySelectorAll("[data-track-card]")
  );

  var players = [];

  /**
   * Formatta i secondi in m:ss.
   */
  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "--:--";
    var total = Math.floor(seconds);
    var mins = Math.floor(total / 60);
    var secs = total % 60;
    return mins + ":" + (secs < 10 ? "0" : "") + secs;
  }

  function setSvgHidden(el, isHidden) {
    if (!el) return;
    if (isHidden) {
      el.setAttribute("hidden", "");
    } else {
      el.removeAttribute("hidden");
    }
  }

  /**
   * Sincronizza UI e attributi ARIA del pulsante audio del reel.
   */
  function syncReelAudioUI() {
    if (!reelVideo || !reelAudioBtn) return;

    var isUnmuted = !reelVideo.muted;
    var mutedIcon = reelAudioBtn.querySelector(".icon-muted");
    var unmutedIcon = reelAudioBtn.querySelector(".icon-unmuted");
    var labelEl = reelAudioBtn.querySelector(".reel-audio-label");

    reelAudioBtn.setAttribute("aria-pressed", isUnmuted ? "true" : "false");
    reelAudioBtn.setAttribute(
      "aria-label",
      isUnmuted ? "Mute reel audio" : "Unmute reel audio"
    );

    setSvgHidden(mutedIcon, isUnmuted);
    setSvgHidden(unmutedIcon, !isUnmuted);
    if (labelEl) labelEl.textContent = isUnmuted ? "Audio on" : "Audio";
  }

  function muteReel() {
    if (!reelVideo) return;
    if (!reelVideo.muted) {
      reelVideo.muted = true;
      syncReelAudioUI();
    }
  }

  function pauseAllTracks(exceptAudio) {
    players.forEach(function (player) {
      if (player.audio !== exceptAudio && !player.audio.paused) {
        player.audio.pause();
      }
    });
  }

  // Toggle audio sul reel
  if (reelVideo && reelAudioBtn) {
    syncReelAudioUI();

    reelAudioBtn.addEventListener("click", function () {
      var willUnmute = reelVideo.muted;
      reelVideo.muted = !willUnmute;

      if (willUnmute) {
        // Evita sovrapposizioni tra audio del reel e tracce
        pauseAllTracks(null);
        if (reelVideo.paused) {
          reelVideo.play().catch(function () {});
        }
      }

      syncReelAudioUI();
    });
  }

  // Inizializzazione dei 3 player audio
  trackCards.forEach(function (card) {
    var audio = card.querySelector("audio");
    var playBtn = card.querySelector("[data-play-btn]");
    var seekEl = card.querySelector("[data-track-seek]");
    var timeEl = card.querySelector("[data-track-time]");
    var statusEl = card.querySelector("[data-track-status]");
    var titleEl = card.querySelector(".track-title");

    if (!audio || !playBtn || !seekEl || !timeEl) return;

    var title = titleEl ? titleEl.textContent.trim() : "track";
    var fallbackDuration = card.dataset.duration || "--:--";
    var playIcon = playBtn.querySelector(".icon-play");
    var pauseIcon = playBtn.querySelector(".icon-pause");
    var isSeeking = false;
    var activePointerId = null;
    var pendingSeekRatio = null;
    var dragRatio = 0;

    var player = {
      card: card,
      audio: audio,
    };
    players.push(player);

    function parseFallbackSeconds(str) {
      var parts = String(str).split(":");
      if (parts.length !== 2) return 0;
      var m = Number(parts[0]);
      var s = Number(parts[1]);
      return Number.isFinite(m) && Number.isFinite(s) ? m * 60 + s : 0;
    }

    function getKnownDuration() {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        return audio.duration;
      }
      return parseFallbackSeconds(fallbackDuration);
    }

    function updateProgressVisual(ratio) {
      var clamped = Math.max(0, Math.min(1, ratio || 0));
      var pct = Math.round(clamped * 100);
      seekEl.style.setProperty("--progress", clamped * 100 + "%");
      seekEl.setAttribute("aria-valuenow", String(pct));
    }

    function updateTimeDisplay(overrideSeconds) {
      var curSeconds =
        typeof overrideSeconds === "number" ? overrideSeconds : audio.currentTime;
      var cur = formatTime(curSeconds);
      var dur = Number.isFinite(audio.duration)
        ? formatTime(audio.duration)
        : fallbackDuration;
      timeEl.textContent = cur + " / " + dur;
      seekEl.setAttribute("aria-valuetext", cur);
    }

    function syncPlayUI() {
      var playing = !audio.paused && !audio.ended;
      card.classList.toggle("is-playing", playing);
      playBtn.setAttribute("aria-pressed", playing ? "true" : "false");
      playBtn.setAttribute(
        "aria-label",
        (playing ? "Pause " : "Play ") + title
      );
      setSvgHidden(playIcon, playing);
      setSvgHidden(pauseIcon, !playing);
    }

    playBtn.addEventListener("click", function () {
      if (audio.paused) {
        // Regola: una sola traccia alla volta e reel silenziato
        pauseAllTracks(audio);
        muteReel();

        if (statusEl) statusEl.hidden = true;
        audio.play().catch(function () {
          if (statusEl) {
            statusEl.textContent = "Unable to play track.";
            statusEl.hidden = false;
          }
          syncPlayUI();
        });
      } else {
        audio.pause();
      }
    });

    audio.addEventListener("play", function () {
      pauseAllTracks(audio);
      muteReel();
      syncPlayUI();
    });

    audio.addEventListener("pause", syncPlayUI);

    audio.addEventListener("ended", function () {
      pendingSeekRatio = null;
      audio.currentTime = 0;
      updateProgressVisual(0);
      updateTimeDisplay(0);
      syncPlayUI();
    });

    function applyPendingSeek() {
      if (
        pendingSeekRatio !== null &&
        Number.isFinite(audio.duration) &&
        audio.duration > 0
      ) {
        var targetTime = pendingSeekRatio * audio.duration;
        pendingSeekRatio = null;
        audio.currentTime = targetTime;
        updateProgressVisual(targetTime / audio.duration);
        updateTimeDisplay(targetTime);
      }
    }

    audio.addEventListener("loadedmetadata", function () {
      applyPendingSeek();
      if (!isSeeking && pendingSeekRatio === null) {
        updateTimeDisplay();
      }
    });

    audio.addEventListener("canplay", applyPendingSeek);

    audio.addEventListener("timeupdate", function () {
      if (isSeeking || pendingSeekRatio !== null) return;
      var duration = audio.duration;
      if (Number.isFinite(duration) && duration > 0) {
        var ratio = audio.currentTime / duration;
        updateProgressVisual(ratio);
      }
      updateTimeDisplay();
    });

    audio.addEventListener("error", function () {
      if (statusEl) {
        statusEl.textContent = "Audio file not available yet.";
        statusEl.hidden = false;
      }
      syncPlayUI();
    });

    function getRatioFromClientX(clientX) {
      var rect = seekEl.getBoundingClientRect();
      if (!rect.width) return 0;
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    }

    function previewSeek(ratio) {
      dragRatio = ratio;
      updateProgressVisual(ratio);
      var knownDur = getKnownDuration();
      if (knownDur > 0) {
        updateTimeDisplay(ratio * knownDur);
      }
    }

    function commitSeek(ratio) {
      var clamped = Math.max(0, Math.min(1, ratio));
      updateProgressVisual(clamped);

      if (Number.isFinite(audio.duration) && audio.duration > 0 && audio.readyState >= 1) {
        pendingSeekRatio = null;
        var target = clamped * audio.duration;
        audio.currentTime = target;
        updateTimeDisplay(target);
      } else {
        // preload="none": salva il punto scelto e carica i metadati su richiesta
        pendingSeekRatio = clamped;
        var knownDur = getKnownDuration();
        if (knownDur > 0) {
          updateTimeDisplay(clamped * knownDur);
        }
        if (audio.readyState === 0) {
          audio.load();
        }
      }
    }

    // Seek interattivo touch/mouse compatibile con smartphone (tap diretto + drag)
    seekEl.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      activePointerId = e.pointerId;
      isSeeking = true;
      seekEl.classList.add("is-dragging");
      if (seekEl.setPointerCapture) {
        try {
          seekEl.setPointerCapture(e.pointerId);
        } catch (err) {}
      }
      previewSeek(getRatioFromClientX(e.clientX));
    });

    seekEl.addEventListener("pointermove", function (e) {
      if (!isSeeking || e.pointerId !== activePointerId) return;
      previewSeek(getRatioFromClientX(e.clientX));
    });

    function endSeek(e) {
      if (!isSeeking || e.pointerId !== activePointerId) return;
      var finalRatio = getRatioFromClientX(e.clientX);
      isSeeking = false;
      activePointerId = null;
      seekEl.classList.remove("is-dragging");
      if (seekEl.releasePointerCapture) {
        try {
          seekEl.releasePointerCapture(e.pointerId);
        } catch (err) {}
      }
      commitSeek(finalRatio);
    }

    seekEl.addEventListener("pointerup", endSeek);
    seekEl.addEventListener("pointercancel", function (e) {
      if (!isSeeking || e.pointerId !== activePointerId) return;
      isSeeking = false;
      activePointerId = null;
      seekEl.classList.remove("is-dragging");
      commitSeek(dragRatio);
    });

    // Supporto tastiera per accessibilità (role="slider")
    seekEl.addEventListener("keydown", function (e) {
      var dur = getKnownDuration();
      if (!dur) return;
      var curRatio =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.currentTime / audio.duration
          : pendingSeekRatio !== null
          ? pendingSeekRatio
          : 0;
      var step = 5 / dur;
      var nextRatio = null;

      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        nextRatio = Math.min(1, curRatio + step);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        nextRatio = Math.max(0, curRatio - step);
      } else if (e.key === "Home") {
        nextRatio = 0;
      } else if (e.key === "End") {
        nextRatio = 1;
      }

      if (nextRatio !== null) {
        e.preventDefault();
        commitSeek(nextRatio);
      }
    });

    updateProgressVisual(0);
    updateTimeDisplay();
    syncPlayUI();
  });

  // Evita scroll in alto sui link social finché hanno href="#"
  var socialLinks = document.querySelectorAll(".social-link");
  Array.prototype.forEach.call(socialLinks, function (link) {
    link.addEventListener("click", function (e) {
      if (link.getAttribute("href") === "#") {
        e.preventDefault();
      }
    });
  });
})();
