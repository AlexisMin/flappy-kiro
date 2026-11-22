/**
 * i18n.js - pure language helpers: text lookup with fallback, font strings,
 * native names and start-up language choice. Reads constants only from the
 * `cfg` argument. All functions run at setup time or on a language switch,
 * never inside a // @hot frame function.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  var has = Object.prototype.hasOwnProperty;

  function ownString(obj, key) {
    if (obj !== null && typeof obj === "object" && has.call(obj, key)) {
      var v = obj[key];
      if (typeof v === "string" && v.length > 0) {
        return v;
      }
    }
    return "";
  }

  // True only for one of cfg.i18n.languages, exact and case-sensitive.
  function isLanguage(cfg, code) {
    return typeof code === "string" && cfg.i18n.languages.indexOf(code) !== -1;
  }

  // Table value when a non-empty string, else the fallback language value, else "".
  function text(cfg, lang, key) {
    var table = cfg.i18n.table;
    var own = has.call(table, lang) ? ownString(table[lang], key) : "";
    if (own !== "") {
      return own;
    }
    var fb = cfg.i18n.fallback;
    return has.call(table, fb) ? ownString(table[fb], key) : "";
  }

  // `${weight} ${size}px ${family}`; an empty weight is omitted. Setup-time only.
  function fontFor(cfg, lang, role, sizePx) {
    var i18n = cfg.i18n;
    var spec = i18n.fontRoles[role];
    var size = typeof sizePx === "number" && isFinite(sizePx) ? sizePx : spec.size;
    var family = has.call(i18n.families, lang) ? i18n.families[lang] : i18n.families[i18n.fallback];
    var weight = spec.weight.length > 0 ? spec.weight + " " : "";
    return weight + size + "px " + family;
  }

  function nativeName(cfg, lang) {
    var names = cfg.i18n.nativeNames;
    return has.call(names, lang) ? names[lang] : names[cfg.i18n.fallback];
  }

  // Stored code, else first browser entry whose primary subtag is a code, else fallback.
  function chooseLanguage(cfg, stored, browserList) {
    if (isLanguage(cfg, stored)) {
      return stored;
    }
    if (Array.isArray(browserList)) {
      for (var i = 0; i < browserList.length; i += 1) {
        var entry = browserList[i];
        if (typeof entry === "string") {
          var primary = entry.split("-")[0].toLowerCase();
          if (isLanguage(cfg, primary)) {
            return primary;
          }
        }
      }
    }
    return cfg.i18n.fallback;
  }

  var api = {
    text: text,
    fontFor: fontFor,
    nativeName: nativeName,
    isLanguage: isLanguage,
    chooseLanguage: chooseLanguage
  };

  FlappyKiro.i18n = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
