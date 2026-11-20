/**
 * audio.js - AudioPlayer: plays the jump and game-over sounds. Each sound reuses
 * one element, restarted from 0, so at most one instance is audible. A null
 * element (failed load) is a no-op. Playback errors never reach the game loop.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  // Swallows a rejected play() promise (e.g. autoplay policy).
  function ignore() {}

  // Restart the element from 0 and play it; never throws.
  function restart(el) {
    if (!el) {
      return;
    }
    try {
      el.currentTime = 0;
      var result = el.play();
      if (result && typeof result.catch === "function") {
        result.catch(ignore);
      }
    } catch (e) {
      // Ignored: sound is optional.
    }
  }

  function AudioPlayer(jumpEl, overEl) {
    this.jumpEl = jumpEl || null;
    this.overEl = overEl || null;
  }

  AudioPlayer.prototype.playJump = function () {
    restart(this.jumpEl);
  };

  AudioPlayer.prototype.playGameOver = function () {
    restart(this.overEl);
  };

  FlappyKiro.AudioPlayer = AudioPlayer;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { AudioPlayer: AudioPlayer };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
