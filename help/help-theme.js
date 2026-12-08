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

    var pendingRestoreScrollY = null;
    var userInteractedScroll = false;

    function getCurrentScrollY() {
        var y =
            window.scrollY !== undefined
                ? window.scrollY
                : window.pageYOffset !== undefined
                  ? window.pageYOffset
                  : (document.documentElement && document.documentElement.scrollTop) || 0;
        return Math.max(0, Math.round(Number(y) || 0));
    }

    function applyInstantScroll(y) {
        var targetY = Math.max(0, Math.round(Number(y) || 0));
        var root = document.documentElement;
        var prevBehavior = root ? root.style.scrollBehavior : "";
        if (root) {
            root.style.scrollBehavior = "auto";
        }
        try {
            window.scrollTo({ top: targetY, left: 0, behavior: "instant" });
        } catch (err) {
            window.scrollTo(0, targetY);
        }
        if (root) {
            root.style.scrollBehavior = prevBehavior;
        }
    }

    function restoreScrollPosition(y) {
        if (userInteractedScroll) return;
        var targetY = Math.max(0, Math.round(Number(y) || 0));
        pendingRestoreScrollY = targetY;
        if (document.body) {
            applyInstantScroll(targetY);
            if (typeof window.requestAnimationFrame === "function") {
                window.requestAnimationFrame(function () {
                    if (!userInteractedScroll && pendingRestoreScrollY !== null) {
                        applyInstantScroll(pendingRestoreScrollY);
                    }
                });
            }
        }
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

    function notifyParentLeave() {
        if (!window.parent || window.parent === window) return;
        var pageFile = detectPageFile();
        if (!pageFile) return;
        try {
            window.parent.postMessage(
                { type: "tc-help-leave", file: pageFile, scrollY: getCurrentScrollY() },
                "*"
            );
        } catch (e) {}
    }

    function findAnchorTarget(rawHref) {
        if (!rawHref || rawHref.charAt(0) !== "#" || rawHref.length < 2) return null;
        var rawId = rawHref.slice(1);
        var target = document.getElementById(rawId);
        if (target) return target;
        try {
            var decoded = decodeURIComponent(rawId);
            if (decoded && decoded !== rawId) {
                target = document.getElementById(decoded);
                if (target) return target;
            }
        } catch (e) {}
        return null;
    }

    function notifyParentAnchor(hash) {
        if (!window.parent || window.parent === window) return;
        var pageFile = detectPageFile();
        if (!pageFile) return;
        try {
            window.parent.postMessage(
                {
                    type: "tc-help-anchor",
                    file: pageFile,
                    fromScrollY: getCurrentScrollY(),
                    hash: hash || ""
                },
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

    // 2. Подписываемся на сообщения родителя ДО отправки tc-help-nav
    window.addEventListener("message", function (e) {
        if (!e || !e.data || typeof e.data !== "object") return;
        if (e.data.type === "tc-help-theme") {
            var next = normalizeTheme(e.data.theme);
            if (next) {
                saveStoredTheme(next);
                activeTheme = applyTheme(next);
                syncInternalLinks(activeTheme);
            }
        } else if (e.data.type === "tc-help-restore-scroll") {
            var scrollY = Number(e.data.scrollY);
            if (isFinite(scrollY) && scrollY >= 0) {
                if (e.data.samePage) {
                    pendingRestoreScrollY = null;
                    try {
                        if (
                            window.location.hash &&
                            window.history &&
                            typeof window.history.replaceState === "function"
                        ) {
                            window.history.replaceState(
                                null,
                                "",
                                window.location.pathname + window.location.search
                            );
                        }
                    } catch (err) {}
                    applyInstantScroll(scrollY);
                } else {
                    restoreScrollPosition(scrollY);
                }
            }
        }
    });

    notifyParentLang();
    notifyParentNav();

    // 3. Дублируем класс на <body>, пробрасываем ?theme= и фиксируем scrollY при уходе со страницы
    function onReady() {
        applyTheme(activeTheme);
        syncInternalLinks(activeTheme);
        if (!userInteractedScroll && pendingRestoreScrollY !== null) {
            restoreScrollPosition(pendingRestoreScrollY);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", onReady);
    } else {
        onReady();
    }

    window.addEventListener("load", function () {
        if (!userInteractedScroll && pendingRestoreScrollY !== null) {
            applyInstantScroll(pendingRestoreScrollY);
            pendingRestoreScrollY = null;
        }
    });

    function markUserScroll() {
        userInteractedScroll = true;
        pendingRestoreScrollY = null;
    }
    window.addEventListener("touchstart", markUserScroll, { passive: true, once: true });
    window.addEventListener("wheel", markUserScroll, { passive: true, once: true });

    document.addEventListener(
        "click",
        function (e) {
            if (!e || !e.target || typeof e.target.closest !== "function") return;
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
                return;
            }
            var a = e.target.closest("a[href]");
            if (!a) return;
            var rawHref = (a.getAttribute("href") || "").trim();
            if (rawHref.charAt(0) === "#") {
                if (findAnchorTarget(rawHref)) {
                    notifyParentAnchor(rawHref);
                }
                return;
            }
            if (isInternalHelpLink(a)) {
                notifyParentLeave();
            }
        },
        true
    );
    window.addEventListener("pagehide", notifyParentLeave);

    // 4. Живая синхронизация, если тема изменилась в основном приложении
    window.addEventListener("storage", function (e) {
        if (e && e.key === STORAGE_KEY) {
            var next = normalizeTheme(e.newValue) || THEME_DARK;
            activeTheme = applyTheme(next);
            syncInternalLinks(activeTheme);
        }
    });
})();
