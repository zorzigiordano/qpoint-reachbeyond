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

    var player = {
      card: card,
      audio: audio,
    };
    players.push(player);

    function updateProgressVisual(ratio) {
      var clamped = Math.max(0, Math.min(1, ratio || 0));
      seekEl.style.setProperty("--progress", clamped * 100 + "%");
    }

    function updateTimeDisplay() {
      var cur = formatTime(audio.currentTime);
      var dur = Number.isFinite(audio.duration)
        ? formatTime(audio.duration)
        : fallbackDuration;
      timeEl.textContent = cur + " / " + dur;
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
      audio.currentTime = 0;
      seekEl.value = "0";
      updateProgressVisual(0);
      updateTimeDisplay();
      syncPlayUI();
    });

    audio.addEventListener("loadedmetadata", function () {
      updateTimeDisplay();
    });

    audio.addEventListener("timeupdate", function () {
      if (isSeeking) return;
      var duration = audio.duration;
      if (Number.isFinite(duration) && duration > 0) {
        var ratio = audio.currentTime / duration;
        seekEl.value = String(Math.round(ratio * 1000));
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

    // Seek interattivo
    seekEl.addEventListener("pointerdown", function () {
      isSeeking = true;
    });

    seekEl.addEventListener("input", function () {
      var ratio = Number(seekEl.value) / 1000;
      updateProgressVisual(ratio);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        timeEl.textContent =
          formatTime(ratio * audio.duration) + " / " + formatTime(audio.duration);
      }
    });

    seekEl.addEventListener("change", function () {
      var ratio = Number(seekEl.value) / 1000;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = ratio * audio.duration;
      }
      isSeeking = false;
    });

    seekEl.addEventListener("pointerup", function () {
      isSeeking = false;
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
