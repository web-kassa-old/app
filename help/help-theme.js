/* Trade Control — Синхронизация темы справочника (выполняется в <head> без мигания) */
(function () {
    "use strict";

    var STORAGE_KEY = "pos_theme";
    var THEME_DARK = "dark";
    var THEME_LIGHT = "light";

    function normalizeTheme(val) {
        if (typeof val !== "string") return "";
        var clean = val.trim().toLowerCase();
        return clean === THEME_LIGHT || clean === THEME_DARK ? clean : "";
    }

    function readUrlTheme() {
        try {
            var params = new URLSearchParams(window.location.search || "");
            return normalizeTheme(params.get("theme"));
        } catch (e) {
            return "";
        }
    }

    function readStoredTheme() {
        try {
            return normalizeTheme(window.localStorage.getItem(STORAGE_KEY));
        } catch (e) {
            return "";
        }
    }

    function saveStoredTheme(theme) {
        try {
            window.localStorage.setItem(STORAGE_KEY, theme);
        } catch (e) {}
    }

    function updateMetaTags(isLight) {
        var colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
        if (colorSchemeMeta) {
            colorSchemeMeta.setAttribute("content", isLight ? "light" : "dark");
        }
        var themeColorMeta = document.querySelector('meta[name="theme-color"]');
        if (themeColorMeta) {
            themeColorMeta.setAttribute("content", isLight ? "#f2f2f7" : "#121212");
        }
    }

    function applyTheme(theme) {
        var resolved = normalizeTheme(theme) || THEME_DARK;
        var isLight = resolved === THEME_LIGHT;

        document.documentElement.classList.toggle("light-theme", isLight);
        document.documentElement.setAttribute("data-theme", resolved);

        if (document.body) {
            document.body.classList.toggle("light-theme", isLight);
        }

        updateMetaTags(isLight);
        return resolved;
    }

    function isInternalHelpLink(anchor) {
        if (!anchor || anchor.tagName !== "A") return false;
        var rawHref = (anchor.getAttribute("href") || "").trim();
        if (
            !rawHref ||
            rawHref.charAt(0) === "#" ||
            /^(mailto:|tel:|javascript:)/i.test(rawHref)
        ) {
            return false;
        }
        if ((anchor.getAttribute("target") || "").toLowerCase() === "_blank") {
            return false;
        }

        try {
            var resolved = new URL(rawHref, window.location.href);
            var isHtmlFile = /\.html?$/i.test(resolved.pathname);
            if (!isHtmlFile) return false;

            if (window.location.protocol === "file:") {
                return resolved.protocol === "file:";
            }
            return resolved.origin === window.location.origin;
        } catch (e) {
            return false;
        }
    }

    function syncInternalLinks(theme) {
        var anchors = document.querySelectorAll("a[href]");
        for (var i = 0; i < anchors.length; i++) {
            var a = anchors[i];
            if (!isInternalHelpLink(a)) continue;
            try {
                var rawHref = a.getAttribute("href") || "";
                var u = new URL(rawHref, window.location.href);
                u.searchParams.set("theme", theme);
                if (rawHref.indexOf("://") === -1) {
                    var basePath = rawHref.split("?")[0].split("#")[0];
                    a.setAttribute("href", basePath + u.search + u.hash);
                } else {
                    a.setAttribute("href", u.toString());
                }
            } catch (e) {}
        }
    }

    function detectPageLang() {
        var htmlLang = (document.documentElement.getAttribute("lang") || "")
            .trim()
            .toLowerCase();
        if (htmlLang === "kk" || htmlLang === "kz" || htmlLang.indexOf("kk-") === 0 || htmlLang.indexOf("kz-") === 0) {
            return "kz";
        }
        if (htmlLang === "ru" || htmlLang.indexOf("ru-") === 0) {
            return "ru";
        }
        var pathname = (window.location.pathname || "").toLowerCase();
        if (/-kz\.html?$/.test(pathname)) return "kz";
        if (/-ru\.html?$/.test(pathname)) return "ru";
        return "";
    }

    function detectPageFile() {
        var pathname = String(window.location.pathname || "");
        var parts = pathname.split("/");
        var file = (parts[parts.length - 1] || "").trim();
        return /\.html?$/i.test(file) ? file : "";
    }

    function notifyParentLang() {
        if (!window.parent || window.parent === window) return;
        var pageLang = detectPageLang();
        if (!pageLang) return;
        try {
            window.parent.postMessage(
                { type: "tc-help-lang", lang: pageLang },
                "*"
            );
        } catch (e) {}
    }

    function notifyParentNav() {
        if (!window.parent || window.parent === window) return;
        var pageFile = detectPageFile();
        if (!pageFile) return;
        try {
            window.parent.postMessage(
                { type: "tc-help-nav", file: pageFile },
                "*"
            );
        } catch (e) {}
    }

    // 1. Синхронное определение и применение темы ДО отрисовки <body>
    var urlTheme = readUrlTheme();
    var activeTheme = urlTheme || readStoredTheme() || THEME_DARK;
    if (urlTheme) {
        saveStoredTheme(urlTheme);
    }
    activeTheme = applyTheme(activeTheme);
    notifyParentLang();
    notifyParentNav();

    // 2. Дублируем класс на <body> и пробрасываем ?theme= во внутренние ссылки
    function onReady() {
        applyTheme(activeTheme);
        syncInternalLinks(activeTheme);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", onReady);
    } else {
        onReady();
    }

    // 3. Живая синхронизация, если тема изменилась в основном приложении
    window.addEventListener("storage", function (e) {
        if (e && e.key === STORAGE_KEY) {
            var next = normalizeTheme(e.newValue) || THEME_DARK;
            activeTheme = applyTheme(next);
            syncInternalLinks(activeTheme);
        }
    });

    window.addEventListener("message", function (e) {
        if (e && e.data && e.data.type === "tc-help-theme") {
            var next = normalizeTheme(e.data.theme);
            if (next) {
                saveStoredTheme(next);
                activeTheme = applyTheme(next);
                syncInternalLinks(activeTheme);
            }
        }
    });
})();
