/* Trade Control — Синхронизация темы справочника (выполняется в <head> без мигания) */
(function () {
    "use strict";

    var HELP_STORAGE_KEY = "tc_help_theme";
    var POS_STORAGE_KEY = "pos_theme";
    var THEME_DARK = "dark";
    var THEME_LIGHT = "light";

    var isEmbeddedInModal = false;
    try {
        isEmbeddedInModal = window.self !== window.top;
    } catch (e) {
        isEmbeddedInModal = true;
    }
    if (isEmbeddedInModal && document.documentElement) {
        document.documentElement.classList.add("is-help-embedded");
        document.documentElement.setAttribute("data-embedded", "true");
    }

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

    function readStoredTheme(key) {
        try {
            return normalizeTheme(window.localStorage.getItem(key || HELP_STORAGE_KEY));
        } catch (e) {
            return "";
        }
    }

    function saveStoredTheme(theme) {
        try {
            window.localStorage.setItem(HELP_STORAGE_KEY, theme);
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
            document.body.setAttribute("data-theme", resolved);
        }

        updateMetaTags(isLight);
        return resolved;
    }

    function normalizeHelpFileName(rawSegment) {
        var seg = String(rawSegment || "").trim();
        if (!seg) return "";
        if (/^[a-z0-9._-]+\.html?$/i.test(seg)) return seg;
        if (/^[a-z0-9._-]+-(ru|kz)$/i.test(seg)) return seg + ".html";
        if (/^(setup|pos|income|kaspi|reports|database|faq)$/i.test(seg)) {
            return seg.toLowerCase() + "-" + (detectPageLang() || "ru") + ".html";
        }
        if (/^index$/i.test(seg)) return "index.html";
        return "";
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
            var parts = String(resolved.pathname || "").replace(/\/+$/, "").split("/");
            var lastSeg = parts[parts.length - 1] || "";
            if (!normalizeHelpFileName(lastSeg)) return false;

            if (window.location.protocol === "file:") {
                return resolved.protocol === "file:";
            }
            return resolved.origin === window.location.origin;
        } catch (e) {
            return false;
        }
    }

    function syncCtaLinks(theme) {
        var pageLang = detectPageLang() || "ru";
        var ctaAnchors = document.querySelectorAll("a.cta-btn[href]");
        for (var i = 0; i < ctaAnchors.length; i++) {
            var a = ctaAnchors[i];
            var rawHref = (a.getAttribute("href") || "").trim();
            if (!rawHref) continue;
            try {
                var u = new URL(rawHref, window.location.href);
                if (u.hostname === "tc-hub.cc") {
                    u.searchParams.set("lang", pageLang);
                    u.searchParams.set("theme", theme);
                    a.setAttribute("href", u.toString());
                }
            } catch (e) {}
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
        syncCtaLinks(theme);
    }

    function getHelpDirPrefix(pathname) {
        var p = String(pathname || "/");
        var slash = p.lastIndexOf("/");
        return slash >= 0 ? p.slice(0, slash + 1) : "/";
    }

    function isSameHelpDirectoryUrl(resolvedUrl) {
        if (!resolvedUrl) return false;
        if (window.location.protocol === "file:") {
            if (resolvedUrl.protocol !== "file:") return false;
        } else if (resolvedUrl.origin !== window.location.origin) {
            return false;
        }
        var dirPrefix = getHelpDirPrefix(window.location.pathname);
        var targetPath = String(resolvedUrl.pathname || "");
        if (targetPath.indexOf(dirPrefix) !== 0) return false;
        var rest = targetPath.slice(dirPrefix.length).replace(/\/+$/, "");
        return Boolean(rest) && rest.indexOf("/") === -1 && Boolean(normalizeHelpFileName(rest));
    }

    function isSameHelpDirectoryLink(anchor) {
        if (!isInternalHelpLink(anchor)) return false;
        try {
            var rawHref = (anchor.getAttribute("href") || "").trim();
            var resolved = new URL(rawHref, window.location.href);
            return isSameHelpDirectoryUrl(resolved);
        } catch (e) {
            return false;
        }
    }

    function extractFileFromUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== "string") return "";
        try {
            var u = new URL(rawUrl, window.location.href);
            var parts = String(u.pathname || "").replace(/\/+$/, "").split("/");
            var file = (parts[parts.length - 1] || "").trim();
            return normalizeHelpFileName(file);
        } catch (e) {
            return "";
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
        var pathname = (window.location.pathname || "").replace(/\/+$/, "").toLowerCase();
        if (/-kz(\.html?)?$/.test(pathname)) return "kz";
        if (/-ru(\.html?)?$/.test(pathname)) return "ru";
        return "";
    }

    function detectPageFile() {
        var pathname = String(window.location.pathname || "").replace(/\/+$/, "");
        var parts = pathname.split("/");
        var file = (parts[parts.length - 1] || "").trim();
        var normalized = normalizeHelpFileName(file);
        if (normalized) return normalized;

        var attrBase = (document.documentElement.getAttribute("data-help-page") || "").trim().toLowerCase();
        var lang = detectPageLang() || "ru";
        if (attrBase && /^[a-z0-9._-]+$/i.test(attrBase)) {
            return attrBase + "-" + lang + ".html";
        }

        try {
            var altLangLink = document.querySelector("a.lang-link[href]");
            if (altLangLink) {
                var altFile = extractFileFromUrl(altLangLink.getAttribute("href") || "");
                if (altFile) {
                    var altBase = altFile.replace(/-(ru|kz)\.html?$/i, "").replace(/\.html?$/i, "");
                    if (altBase) return altBase + "-" + lang + ".html";
                }
            }
        } catch (e) {}

        return "";
    }

    var pendingRestoreScrollY = null;
    var pendingRestoreDetails = null;
    var userInteractedScroll = false;
    var pageLoaded = document.readyState === "complete";
    var fontsReady = !(
        document.fonts &&
        document.fonts.ready &&
        typeof document.fonts.ready.then === "function"
    );
    var leaveSentOnClick = false;
    var leaveClickResetTimer = null;

    function getCurrentScrollY() {
        var y =
            window.scrollY !== undefined
                ? window.scrollY
                : window.pageYOffset !== undefined
                  ? window.pageYOffset
                  : (document.documentElement && document.documentElement.scrollTop) || 0;
        return Math.max(0, Math.round(Number(y) || 0));
    }

    function collectOpenDetails() {
        var result = [];
        if (!document || typeof document.querySelectorAll !== "function") return result;
        var list = document.querySelectorAll("details");
        for (var i = 0; i < list.length; i++) {
            if (list[i] && list[i].open) {
                result.push(i);
            }
        }
        return result;
    }

    function normalizeOpenDetails(raw) {
        if (!Array.isArray(raw)) return null;
        var out = [];
        for (var i = 0; i < raw.length; i++) {
            var idx = Number(raw[i]);
            if (isFinite(idx) && idx >= 0 && Math.floor(idx) === idx) {
                if (out.indexOf(idx) === -1) out.push(idx);
            }
        }
        return out;
    }

    function restoreOpenDetails(indices) {
        var normalized = normalizeOpenDetails(indices);
        if (!normalized || !document || typeof document.querySelectorAll !== "function") return;
        var list = document.querySelectorAll("details");
        for (var i = 0; i < list.length; i++) {
            if (list[i]) {
                list[i].open = normalized.indexOf(i) !== -1;
            }
        }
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

    function scheduleScrollCorrection(targetY, respectUserScroll) {
        applyInstantScroll(targetY);
        if (typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(function () {
                if (respectUserScroll && (userInteractedScroll || pendingRestoreScrollY === null)) {
                    return;
                }
                applyInstantScroll(respectUserScroll ? pendingRestoreScrollY : targetY);
                window.requestAnimationFrame(function () {
                    if (respectUserScroll && (userInteractedScroll || pendingRestoreScrollY === null)) {
                        return;
                    }
                    applyInstantScroll(respectUserScroll ? pendingRestoreScrollY : targetY);
                });
            });
        }
    }

    function maybeFinishPendingRestore() {
        if (pageLoaded && fontsReady) {
            pendingRestoreScrollY = null;
            pendingRestoreDetails = null;
        }
    }

    function applyPendingRestore() {
        if (userInteractedScroll || pendingRestoreScrollY === null) return;
        if (!document.body) return;
        if (pendingRestoreDetails !== null) {
            restoreOpenDetails(pendingRestoreDetails);
        }
        scheduleScrollCorrection(pendingRestoreScrollY, true);
    }

    function restoreScrollPosition(y, openDetails) {
        if (userInteractedScroll) return;
        var targetY = Math.max(0, Math.round(Number(y) || 0));
        pendingRestoreScrollY = targetY;
        var normalizedDetails = normalizeOpenDetails(openDetails);
        if (normalizedDetails !== null) {
            pendingRestoreDetails = normalizedDetails;
        }
        if (document.body) {
            applyPendingRestore();
            if (pageLoaded && fontsReady) {
                if (typeof window.requestAnimationFrame === "function") {
                    window.requestAnimationFrame(function () {
                        window.requestAnimationFrame(maybeFinishPendingRestore);
                    });
                } else {
                    maybeFinishPendingRestore();
                }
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
                {
                    type: "tc-help-nav",
                    file: pageFile,
                    hash: window.location.hash || ""
                },
                "*"
            );
        } catch (e) {}
    }

    function notifyParentHashChange() {
        if (!window.parent || window.parent === window) return;
        var pageFile = detectPageFile();
        try {
            window.parent.postMessage(
                {
                    type: "tc-help-hash",
                    file: pageFile || "",
                    hash: window.location.hash || ""
                },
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
                {
                    type: "tc-help-leave",
                    file: pageFile,
                    scrollY: getCurrentScrollY(),
                    openDetails: collectOpenDetails()
                },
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

    var activeAnchorSession = null;

    function cancelActiveAnchorScroll() {
        if (!activeAnchorSession) return;
        var session = activeAnchorSession;
        activeAnchorSession = null;
        session.cancelled = true;
        if (session.rafId && typeof window.cancelAnimationFrame === "function") {
            window.cancelAnimationFrame(session.rafId);
        }
        if (session.rafId2 && typeof window.cancelAnimationFrame === "function") {
            window.cancelAnimationFrame(session.rafId2);
        }
        if (session.imgRafId && typeof window.cancelAnimationFrame === "function") {
            window.cancelAnimationFrame(session.imgRafId);
        }
        if (session.timeoutId) {
            clearTimeout(session.timeoutId);
        }
        if (session.onUserScroll) {
            window.removeEventListener("wheel", session.onUserScroll, true);
            window.removeEventListener("touchstart", session.onUserScroll, true);
            window.removeEventListener("touchmove", session.onUserScroll, true);
            window.removeEventListener("keydown", session.onUserKeyDown, true);
        }
        if (session.imgCleanups) {
            for (var i = 0; i < session.imgCleanups.length; i++) {
                try {
                    session.imgCleanups[i]();
                } catch (e) {}
            }
        }
    }

    function isInsideClosedDetails(el) {
        var cur = el ? el.parentElement : null;
        while (cur && cur.nodeType === 1) {
            if (cur.tagName === "DETAILS" && !cur.open) {
                return true;
            }
            cur = cur.parentElement;
        }
        return false;
    }

    function scrollElementToStart(target) {
        if (!target || typeof target.scrollIntoView !== "function") return;
        var root = document.documentElement;
        var prevBehavior = root ? root.style.scrollBehavior : "";
        if (root) {
            root.style.scrollBehavior = "auto";
        }
        try {
            target.scrollIntoView({ behavior: "auto", block: "start" });
        } catch (err) {
            target.scrollIntoView(true);
        }
        if (root) {
            root.style.scrollBehavior = prevBehavior;
        }
    }

    function openAncestorDetails(target) {
        var ancestorList = [];
        var el = target;
        while (el && el.nodeType === 1) {
            if (el.tagName === "DETAILS") {
                if (!el.open) {
                    el.open = true;
                }
                ancestorList.push(el);
            }
            el = el.parentElement;
        }
        return ancestorList;
    }

    function collectImagesToWatchForAnchor(target, ancestorDetails) {
        var result = [];
        if (!document || typeof document.querySelectorAll !== "function") return result;
        var allImgs = document.querySelectorAll("img");
        for (var i = 0; i < allImgs.length; i++) {
            var img = allImgs[i];
            if (!img || isInsideClosedDetails(img)) continue;

            var isBeforeTarget = false;
            try {
                isBeforeTarget = Boolean(img.compareDocumentPosition(target) & 4);
            } catch (e) {}

            var isInOpenedDetails = false;
            if (ancestorDetails && ancestorDetails.length > 0) {
                for (var j = 0; j < ancestorDetails.length; j++) {
                    if (ancestorDetails[j].contains(img)) {
                        isInOpenedDetails = true;
                        break;
                    }
                }
            }

            var isInTarget =
                typeof target.contains === "function" && target.contains(img);

            if (!isBeforeTarget && !isInOpenedDetails && !isInTarget) {
                continue;
            }

            var isLazy =
                img.loading === "lazy" ||
                (img.getAttribute("loading") || "").toLowerCase() === "lazy";

            if (isLazy && !img.complete) {
                try {
                    img.loading = "eager";
                    img.setAttribute("loading", "eager");
                } catch (e) {}
            }

            if (!img.complete) {
                result.push(img);
            }
        }
        return result;
    }

    function scrollToAnchor(hash) {
        if (!hash || typeof hash !== "string") return false;
        var normalized = hash.charAt(0) === "#" ? hash : "#" + hash;
        var target = findAnchorTarget(normalized);
        if (!target) return false;

        cancelActiveAnchorScroll();

        var ancestorDetails = openAncestorDetails(target);
        var pendingImgs = collectImagesToWatchForAnchor(target, ancestorDetails);

        var session = {
            target: target,
            cancelled: false,
            remainingImgs: pendingImgs.length,
            rafId: 0,
            rafId2: 0,
            imgRafId: 0,
            timeoutId: 0,
            imgCleanups: [],
            onUserScroll: null,
            onUserKeyDown: null
        };
        activeAnchorSession = session;

        var scrollNow = function () {
            if (session.cancelled || activeAnchorSession !== session) return;
            scrollElementToStart(session.target);
        };

        var scheduleImageRecorrect = function () {
            if (session.cancelled || activeAnchorSession !== session) return;
            if (typeof window.requestAnimationFrame === "function") {
                if (session.imgRafId) {
                    window.cancelAnimationFrame(session.imgRafId);
                }
                session.imgRafId = window.requestAnimationFrame(function () {
                    session.imgRafId = 0;
                    scrollNow();
                    if (session.remainingImgs <= 0 && pageLoaded && fontsReady) {
                        cancelActiveAnchorScroll();
                    }
                });
            } else {
                scrollNow();
                if (session.remainingImgs <= 0 && pageLoaded && fontsReady) {
                    cancelActiveAnchorScroll();
                }
            }
        };

        session.onUserScroll = function () {
            cancelActiveAnchorScroll();
        };
        session.onUserKeyDown = function (ev) {
            if (!ev) return;
            var k = ev.key;
            if (
                k === "ArrowDown" ||
                k === "ArrowUp" ||
                k === "PageDown" ||
                k === "PageUp" ||
                k === "Home" ||
                k === "End" ||
                k === " "
            ) {
                cancelActiveAnchorScroll();
            }
        };

        window.addEventListener("wheel", session.onUserScroll, {
            passive: true,
            capture: true
        });
        window.addEventListener("touchstart", session.onUserScroll, {
            passive: true,
            capture: true
        });
        window.addEventListener("touchmove", session.onUserScroll, {
            passive: true,
            capture: true
        });
        window.addEventListener("keydown", session.onUserKeyDown, true);

        for (var i = 0; i < pendingImgs.length; i++) {
            (function (imgEl) {
                var done = false;
                var onSettled = function () {
                    if (done) return;
                    done = true;
                    imgEl.removeEventListener("load", onSettled);
                    imgEl.removeEventListener("error", onSettled);
                    session.remainingImgs = Math.max(0, session.remainingImgs - 1);
                    scheduleImageRecorrect();
                };
                imgEl.addEventListener("load", onSettled);
                imgEl.addEventListener("error", onSettled);
                session.imgCleanups.push(function () {
                    imgEl.removeEventListener("load", onSettled);
                    imgEl.removeEventListener("error", onSettled);
                });
            })(pendingImgs[i]);
        }

        if (typeof window.requestAnimationFrame === "function") {
            session.rafId = window.requestAnimationFrame(function () {
                session.rafId = 0;
                scrollNow();
                session.rafId2 = window.requestAnimationFrame(function () {
                    session.rafId2 = 0;
                    scrollNow();
                    if (session.remainingImgs <= 0 && pageLoaded && fontsReady) {
                        cancelActiveAnchorScroll();
                    }
                });
            });
        } else {
            scrollNow();
        }

        session.timeoutId = setTimeout(function () {
            if (activeAnchorSession === session) {
                cancelActiveAnchorScroll();
            }
        }, 5000);

        return true;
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
                    openDetails: collectOpenDetails(),
                    hash: hash || ""
                },
                "*"
            );
        } catch (e) {}
    }

    // 1. Синхронное определение и применение темы ДО отрисовки <body>
    var urlTheme = readUrlTheme();
    var activeTheme =
        urlTheme ||
        readStoredTheme(HELP_STORAGE_KEY) ||
        readStoredTheme(POS_STORAGE_KEY) ||
        THEME_DARK;
    activeTheme = applyTheme(activeTheme);

    // 2. Подписываемся на сообщения родителя ДО отправки tc-help-nav
    window.addEventListener("message", function (e) {
        if (!e || !e.data || typeof e.data !== "object") return;
        if (e.data.type === "tc-help-theme") {
            var next = normalizeTheme(e.data.theme);
            if (next) {
                if (e.data.persist !== false) {
                    saveStoredTheme(next);
                }
                activeTheme = applyTheme(next);
                syncInternalLinks(activeTheme);
            }
        } else if (e.data.type === "tc-help-restore-scroll") {
            cancelActiveAnchorScroll();
            var scrollY = Number(e.data.scrollY);
            if (isFinite(scrollY) && scrollY >= 0) {
                if (e.data.samePage) {
                    pendingRestoreScrollY = null;
                    pendingRestoreDetails = null;
                    restoreOpenDetails(e.data.openDetails);
                    try {
                        if (
                            window.location.hash &&
                            window.history &&
                            typeof window.history.replaceState === "function"
                        ) {
                            window.history.replaceState(
                                window.history.state,
                                "",
                                window.location.pathname + window.location.search
                            );
                        }
                    } catch (err) {}
                    scheduleScrollCorrection(scrollY, false);
                } else {
                    restoreScrollPosition(scrollY, e.data.openDetails);
                }
            }
        } else if (e.data.type === "tc-help-restore-reading") {
            if (e.data.state && typeof e.data.state === "object") {
                restoreLineReadingState(e.data.state, 0);
            }
        } else if (e.data.type === "tc-help-scroll-anchor") {
            var reqHash = typeof e.data.hash === "string" ? e.data.hash.trim() : "";
            var normHash = reqHash && reqHash !== "#" ? (reqHash.charAt(0) === "#" ? reqHash : "#" + reqHash) : "";
            try {
                if (window.history && typeof window.history.replaceState === "function") {
                    window.history.replaceState(
                        window.history.state,
                        "",
                        window.location.pathname + window.location.search + normHash
                    );
                }
            } catch (err) {}
            if (normHash) {
                scrollToAnchor(normHash);
            } else {
                cancelActiveAnchorScroll();
                applyInstantScroll(0);
            }
        }
    });

    notifyParentLang();
    notifyParentNav();

    var STANDALONE_LANG_STATE_KEY = "tc_help_standalone_lang_state";
    var STANDALONE_NAV_STACK_KEY = "tc_help_standalone_nav_stack";
    var STANDALONE_NAV_FROM_KEY = "tc_help_standalone_nav_from";
    var STANDALONE_BACK_RESTORE_KEY = "tc_help_standalone_back_restore";
    var MAX_STANDALONE_NAV_STACK = 50;

    var standaloneNavSessionId = "";
    var standaloneNavStepIndex = 0;

    function readStandaloneNavStore() {
        try {
            var raw = window.sessionStorage.getItem(STANDALONE_NAV_STACK_KEY);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (
                !parsed ||
                typeof parsed !== "object" ||
                typeof parsed.sessionId !== "string" ||
                !parsed.sessionId ||
                !Array.isArray(parsed.stack)
            ) {
                return null;
            }
            return parsed;
        } catch (e) {
            return null;
        }
    }

    function writeStandaloneNavStore(store) {
        try {
            window.sessionStorage.setItem(STANDALONE_NAV_STACK_KEY, JSON.stringify(store));
        } catch (e) {}
    }

    function peekStandaloneLangState() {
        try {
            var raw = window.sessionStorage.getItem(STANDALONE_LANG_STATE_KEY);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== "object") return null;
            if (Date.now() - Number(parsed.ts || 0) > 15000) return null;
            return parsed;
        } catch (e) {
            return null;
        }
    }

    function consumeStandaloneNavFrom() {
        try {
            var raw = window.sessionStorage.getItem(STANDALONE_NAV_FROM_KEY);
            if (!raw) return null;
            window.sessionStorage.removeItem(STANDALONE_NAV_FROM_KEY);
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== "object") return null;
            if (Date.now() - Number(parsed.ts || 0) > 15000) return null;
            return parsed;
        } catch (e) {
            return null;
        }
    }

    function consumeStandaloneBackRestore() {
        try {
            var raw = window.sessionStorage.getItem(STANDALONE_BACK_RESTORE_KEY);
            if (!raw) return null;
            window.sessionStorage.removeItem(STANDALONE_BACK_RESTORE_KEY);
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== "object") return null;
            if (Date.now() - Number(parsed.ts || 0) > 15000) return null;
            return parsed;
        } catch (e) {
            return null;
        }
    }

    function getSafeHelpReferrerFile() {
        try {
            var ref = String(document.referrer || "").trim();
            if (!ref) return "";
            var refUrl = new URL(ref, window.location.href);
            if (!isSameHelpDirectoryUrl(refUrl)) return "";
            var refFile = extractFileFromUrl(refUrl.href);
            if (!refFile || /^index\.html?$/i.test(refFile)) return "";
            return refFile;
        } catch (e) {
            return "";
        }
    }

    function setStandaloneHistoryState(sessionId, stepIndex, pageFile) {
        try {
            if (window.history && typeof window.history.replaceState === "function") {
                window.history.replaceState(
                    {
                        _tcHelpNav: true,
                        sessionId: sessionId,
                        stepIndex: stepIndex,
                        file: pageFile
                    },
                    "",
                    window.location.pathname + window.location.search + window.location.hash
                );
            }
        } catch (e) {}
    }

    function initStandaloneNavSession() {
        if (isEmbeddedInModal) return;
        var pageFile = detectPageFile();
        if (!pageFile) return;
        var pageBase = getStandalonePageBase(pageFile) || "index";

        var store = readStandaloneNavStore();
        var langState = peekStandaloneLangState();
        var navFrom = consumeStandaloneNavFrom();
        var backRestore = consumeStandaloneBackRestore();
        var histState = window.history ? window.history.state : null;

        // 1. Возврат после переключения языка RU | KZ через location.replace (не дублируем шаг)
        if (
            langState &&
            typeof langState.navSessionId === "string" &&
            langState.navSessionId &&
            typeof langState.navStepIndex === "number" &&
            isFinite(langState.navStepIndex) &&
            store &&
            store.sessionId === langState.navSessionId &&
            langState.navStepIndex >= 0 &&
            langState.navStepIndex < store.stack.length
        ) {
            standaloneNavSessionId = store.sessionId;
            standaloneNavStepIndex = langState.navStepIndex;
            store.stack = store.stack.slice(0, standaloneNavStepIndex + 1);
            store.stack[standaloneNavStepIndex].file = pageFile;
            store.stack[standaloneNavStepIndex].base = pageBase;
            writeStandaloneNavStore(store);
            setStandaloneHistoryState(standaloneNavSessionId, standaloneNavStepIndex, pageFile);
            return;
        }

        // 2. Повторная загрузка существующей записи истории (reload или history.back() без bfcache)
        if (
            histState &&
            histState._tcHelpNav === true &&
            typeof histState.sessionId === "string" &&
            store &&
            store.sessionId === histState.sessionId
        ) {
            var existingIdx = Number(histState.stepIndex);
            if (isFinite(existingIdx) && existingIdx >= 0 && existingIdx < store.stack.length) {
                standaloneNavSessionId = store.sessionId;
                standaloneNavStepIndex = existingIdx;
                store.stack = store.stack.slice(0, existingIdx + 1);
                var currentEntry = store.stack[existingIdx];
                currentEntry.file = pageFile;
                currentEntry.base = pageBase;
                writeStandaloneNavStore(store);

                if (
                    backRestore &&
                    backRestore.sessionId === store.sessionId &&
                    Number(backRestore.targetStepIndex) === existingIdx
                ) {
                    restoreScrollPosition(currentEntry.scrollY || 0, currentEntry.openDetails || []);
                }
                return;
            }
        }

        // 3. Переход по внутренней ссылке из другой статьи внутри help/ (через sessionStorage-маркер)
        if (
            navFrom &&
            typeof navFrom.sessionId === "string" &&
            store &&
            store.sessionId === navFrom.sessionId &&
            getStandalonePageBase(navFrom.toFile) === pageBase
        ) {
            var fromIdx = Number(navFrom.fromStepIndex);
            if (!isFinite(fromIdx) || fromIdx < 0 || fromIdx >= store.stack.length) {
                fromIdx = store.stack.length - 1;
            }
            store.stack = store.stack.slice(0, fromIdx + 1);
            if (store.stack[fromIdx]) {
                store.stack[fromIdx].scrollY = Math.max(0, Math.round(Number(navFrom.scrollY) || 0));
                var normFromDetails = normalizeOpenDetails(navFrom.openDetails);
                if (normFromDetails !== null) {
                    store.stack[fromIdx].openDetails = normFromDetails;
                }
            }
            var prevTop = store.stack[store.stack.length - 1];
            if (prevTop && prevTop.base === pageBase) {
                prevTop.file = pageFile;
            } else {
                store.stack.push({ file: pageFile, base: pageBase, scrollY: 0, openDetails: [] });
                if (store.stack.length > MAX_STANDALONE_NAV_STACK) {
                    store.stack.shift();
                }
            }
            standaloneNavSessionId = store.sessionId;
            standaloneNavStepIndex = store.stack.length - 1;
            writeStandaloneNavStore(store);
            setStandaloneHistoryState(standaloneNavSessionId, standaloneNavStepIndex, pageFile);
            return;
        }

        // 4. Fallback по document.referrer (strictly same-origin + та же папка help/)
        var refFile = getSafeHelpReferrerFile();
        if (refFile && getStandalonePageBase(refFile) !== pageBase) {
            var refBase = getStandalonePageBase(refFile) || "index";
            if (store && store.stack.length > 0 && store.stack[store.stack.length - 1].base === refBase) {
                store.stack.push({ file: pageFile, base: pageBase, scrollY: 0, openDetails: [] });
                if (store.stack.length > MAX_STANDALONE_NAV_STACK) {
                    store.stack.shift();
                }
                standaloneNavSessionId = store.sessionId;
                standaloneNavStepIndex = store.stack.length - 1;
                writeStandaloneNavStore(store);
                setStandaloneHistoryState(standaloneNavSessionId, standaloneNavStepIndex, pageFile);
                return;
            }
            var refSessionId = "hs_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
            var refStore = {
                sessionId: refSessionId,
                stack: [
                    { file: refFile, base: refBase, scrollY: 0, openDetails: [] },
                    { file: pageFile, base: pageBase, scrollY: 0, openDetails: [] }
                ]
            };
            standaloneNavSessionId = refSessionId;
            standaloneNavStepIndex = 1;
            writeStandaloneNavStore(refStore);
            setStandaloneHistoryState(standaloneNavSessionId, standaloneNavStepIndex, pageFile);
            return;
        }

        // 5. Прямой вход (закладка, внешняя ссылка, переход с welcome.html) — начинаем чистую сессию без выхода назад за пределы help/
        var freshSessionId = "hs_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
        var freshStore = {
            sessionId: freshSessionId,
            stack: [{ file: pageFile, base: pageBase, scrollY: 0, openDetails: [] }]
        };
        standaloneNavSessionId = freshSessionId;
        standaloneNavStepIndex = 0;
        writeStandaloneNavStore(freshStore);
        setStandaloneHistoryState(standaloneNavSessionId, standaloneNavStepIndex, pageFile);
    }

    function canStandaloneHistoryBack() {
        if (isEmbeddedInModal) return false;
        if (!window.history || window.history.length <= 1) return false;
        var hs = window.history.state;
        if (!hs || hs._tcHelpNav !== true) return false;
        var stepIdx = Number(hs.stepIndex);
        if (!isFinite(stepIdx) || stepIdx <= 0) return false;
        var store = readStandaloneNavStore();
        if (!store || store.sessionId !== hs.sessionId) return false;
        if (!Array.isArray(store.stack) || store.stack.length <= 1 || stepIdx >= store.stack.length) {
            return false;
        }
        var prevEntry = store.stack[stepIdx - 1];
        return Boolean(prevEntry && prevEntry.file);
    }

    function performStandaloneLangSwitch(targetLang) {
        var pageFile = detectPageFile();
        var pageLang = detectPageLang() === "kz" ? "kz" : "ru";
        var safeTarget = targetLang === "kz" ? "kz" : "ru";
        if (safeTarget === pageLang) return;
        var pageBase = getStandalonePageBase(pageFile) || "index";
        var isIndexPage = pageBase === "index";
        try {
            window.localStorage.setItem("pos_lang", safeTarget);
        } catch (e) {}
        var state = captureLineReadingState() || {
            base: pageBase,
            scrollY: getCurrentScrollY(),
            scrollRatio: 0,
            openDetails: collectOpenDetails(),
            openFaqIds: collectOpenFaqIds(),
            ts: Date.now()
        };
        if (standaloneNavSessionId) {
            state.navSessionId = standaloneNavSessionId;
            state.navStepIndex = standaloneNavStepIndex;
        }
        try {
            window.sessionStorage.setItem(STANDALONE_LANG_STATE_KEY, JSON.stringify(state));
        } catch (e) {}
        var targetFile = (isIndexPage ? "index" : pageBase) + "-" + safeTarget + ".html";
        var preserveHash = window.location.hash || "";
        try {
            if (
                window.__TC_HELP_AI_CHAT &&
                typeof window.__TC_HELP_AI_CHAT.prepareForLangReload === "function"
            ) {
                window.__TC_HELP_AI_CHAT.prepareForLangReload(safeTarget);
            }
        } catch (e) {}
        window.location.replace("./" + targetFile + "?theme=" + activeTheme + preserveHash);
    }

    var STANDALONE_TITLES = {
        ru: {
            index: "Справка",
            setup: "Запуск и вход",
            pos: "Главный экран кассы",
            income: "Приёмка товара",
            kaspi: "Kaspi Магазин",
            reports: "Отчёты и синхронизация",
            database: "Google Таблицы и база",
            faq: "Частые вопросы (FAQ)"
        },
        kz: {
            index: "Анықтама",
            setup: "Іске қосу және кіру",
            pos: "Кассаның негізгі экраны",
            income: "Тауар қабылдау",
            kaspi: "Kaspi Дүкен",
            reports: "Есептер және синхрондау",
            database: "Google Кестелер және база",
            faq: "Жиі қойылатын сұрақтар"
        }
    };

    function getStandalonePageBase(fileName) {
        return String(fileName || "")
            .trim()
            .toLowerCase()
            .replace(/-(ru|kz)\.html?$/i, "")
            .replace(/\.html?$/i, "");
    }

    var LINE_ANCHOR_SELECTOR =
        "h1, h2, h3, p, li, tr, summary, .faq-item, .faq-body, .callout-tip, .callout-warn, .callout-danger, .lead-note, .hub-card, .platform-block";
    var SEMANTIC_BLOCK_CLASSES = [
        "faq-body",
        "faq-item",
        "callout-tip",
        "callout-warn",
        "callout-danger",
        "lead-note",
        "hub-card",
        "platform-block"
    ];
    var activeReadingRestoreSession = null;

    function cancelActiveReadingRestore() {
        if (!activeReadingRestoreSession) return;
        var s = activeReadingRestoreSession;
        activeReadingRestoreSession = null;
        s.cancelled = true;
        if (s.raf1 && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(s.raf1);
        if (s.raf2 && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(s.raf2);
        if (s.imgRaf && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(s.imgRaf);
        if (s.timeoutId) clearTimeout(s.timeoutId);
        if (s.onUserScroll) {
            window.removeEventListener("wheel", s.onUserScroll, true);
            window.removeEventListener("touchstart", s.onUserScroll, true);
            window.removeEventListener("touchmove", s.onUserScroll, true);
            window.removeEventListener("keydown", s.onUserKeyDown, true);
        }
        if (s.onWindowLoad) {
            window.removeEventListener("load", s.onWindowLoad);
        }
        if (s.imgCleanups) {
            for (var i = 0; i < s.imgCleanups.length; i++) {
                try {
                    s.imgCleanups[i]();
                } catch (e) {}
            }
        }
    }

    function getReadingTopOffset(overrideTopOffset) {
        if (typeof overrideTopOffset === "number" && isFinite(overrideTopOffset)) {
            return Math.max(0, overrideTopOffset);
        }
        if (isEmbeddedInModal) return 0;
        var topbar = document.getElementById("help-standalone-topbar");
        if (topbar) {
            var r = topbar.getBoundingClientRect();
            if (r && r.height > 0) return Math.max(0, Math.round(r.bottom));
        }
        return document.documentElement.classList.contains("has-standalone-topbar") ? 52 : 0;
    }

    function collectOpenFaqIds() {
        var ids = [];
        if (!document || typeof document.querySelectorAll !== "function") return ids;
        var list = document.querySelectorAll("details[data-faq-id]");
        for (var i = 0; i < list.length; i++) {
            var el = list[i];
            if (el && el.open) {
                var fid = (el.getAttribute("data-faq-id") || "").trim();
                if (fid && ids.indexOf(fid) === -1) ids.push(fid);
            }
        }
        return ids;
    }

    function restoreOpenFaqIds(faqIds) {
        if (!Array.isArray(faqIds) || !document || typeof document.querySelectorAll !== "function") return false;
        var list = document.querySelectorAll("details[data-faq-id]");
        if (!list.length) return false;
        for (var i = 0; i < list.length; i++) {
            var el = list[i];
            var fid = (el.getAttribute("data-faq-id") || "").trim();
            el.open = Boolean(fid && faqIds.indexOf(fid) !== -1);
        }
        return true;
    }

    function findFaqCardById(faqId) {
        if (!faqId || !document || typeof document.querySelectorAll !== "function") return null;
        var list = document.querySelectorAll("details[data-faq-id]");
        for (var i = 0; i < list.length; i++) {
            if ((list[i].getAttribute("data-faq-id") || "").trim() === faqId) {
                return list[i];
            }
        }
        return null;
    }

    function isHiddenInClosedDetailsForAnchor(el) {
        if (!el || el.nodeType !== 1) return true;
        var cur = el.parentElement;
        var directParentIsClosedSummary =
            el.tagName === "SUMMARY" && cur && cur.tagName === "DETAILS" && !cur.open;
        if (directParentIsClosedSummary) {
            cur = cur.parentElement;
        }
        while (cur && cur.nodeType === 1) {
            if (cur.tagName === "DETAILS" && !cur.open) {
                return true;
            }
            cur = cur.parentElement;
        }
        return false;
    }

    function getDomDepth(el) {
        var depth = 0;
        var cur = el;
        while (cur && cur.parentElement) {
            depth++;
            cur = cur.parentElement;
        }
        return depth;
    }

    function getAnchorSelectorKey(el) {
        if (!el || !el.tagName) return "";
        var tag = el.tagName.toUpperCase();
        if (
            tag === "H1" ||
            tag === "H2" ||
            tag === "H3" ||
            tag === "P" ||
            tag === "LI" ||
            tag === "TR" ||
            tag === "SUMMARY"
        ) {
            return tag;
        }
        if (el.classList) {
            for (var i = 0; i < SEMANTIC_BLOCK_CLASSES.length; i++) {
                if (el.classList.contains(SEMANTIC_BLOCK_CLASSES[i])) {
                    return "." + SEMANTIC_BLOCK_CLASSES[i];
                }
            }
        }
        return tag;
    }

    function findAnchorScope(el) {
        var cur = el ? el.parentElement : null;
        while (cur && cur.nodeType === 1) {
            var id = cur.id ? String(cur.id).trim() : "";
            if (id && id.indexOf("help-standalone-") !== 0) {
                return { el: cur, id: id };
            }
            cur = cur.parentElement;
        }
        return { el: document.querySelector("main") || document.body, id: "" };
    }

    function captureFaqFilterState() {
        try {
            if (window.__TC_FAQ_STATE && typeof window.__TC_FAQ_STATE.get === "function") {
                return window.__TC_FAQ_STATE.get();
            }
            var inp = document.getElementById("faq-search-input");
            var activeChip = document.querySelector("#faq-chips .faq-chip.is-active[data-cat]");
            if (inp || activeChip) {
                return {
                    category: activeChip ? activeChip.getAttribute("data-cat") || "all" : "all",
                    query: inp ? inp.value || "" : ""
                };
            }
        } catch (e) {}
        return null;
    }

    function captureLineReadingState(overrideTopOffset) {
        try {
            var topOffset = getReadingTopOffset(overrideTopOffset);
            var scrollY = getCurrentScrollY();
            var maxScroll = Math.max(
                1,
                (document.documentElement.scrollHeight || 0) - (window.innerHeight || 0)
            );
            var scrollRatio = Math.min(1, Math.max(0, scrollY / maxScroll));
            var openDetails = collectOpenDetails();
            var openFaqIds = collectOpenFaqIds();
            var faqState = captureFaqFilterState();

            var result = {
                base: getStandalonePageBase(detectPageFile()),
                scrollY: scrollY,
                scrollRatio: scrollRatio,
                openDetails: openDetails,
                openFaqIds: openFaqIds,
                faqState: faqState,
                faqId: "",
                faqPart: "",
                scopeId: "",
                selectorKey: "",
                indexInScope: -1,
                useInnerRatio: false,
                innerRatio: 0,
                deltaTop: 0,
                ts: Date.now()
            };

            if (scrollY <= 4) {
                return result;
            }

            var lineY = topOffset + 2;
            var candidates = document.querySelectorAll(LINE_ANCHOR_SELECTOR);
            var bestStraddle = null;
            var bestStraddleHeight = Infinity;
            var bestStraddleDepth = -1;
            var bestBelow = null;
            var bestBelowTop = Infinity;
            var bestBelowDepth = -1;

            for (var i = 0; i < candidates.length; i++) {
                var el = candidates[i];
                if (!el || el.closest("#help-standalone-topbar")) continue;
                if (isHiddenInClosedDetailsForAnchor(el)) continue;
                var rect = el.getBoundingClientRect();
                if (!rect || (rect.width === 0 && rect.height === 0) || rect.height <= 0) continue;

                var depth = getDomDepth(el);
                if (rect.top <= lineY && rect.bottom > lineY) {
                    if (
                        rect.height < bestStraddleHeight - 4 ||
                        (Math.abs(rect.height - bestStraddleHeight) <= 4 && depth > bestStraddleDepth)
                    ) {
                        bestStraddle = el;
                        bestStraddleHeight = rect.height;
                        bestStraddleDepth = depth;
                    }
                } else if (rect.top > lineY) {
                    if (
                        rect.top < bestBelowTop - 2 ||
                        (Math.abs(rect.top - bestBelowTop) <= 2 && depth > bestBelowDepth)
                    ) {
                        bestBelow = el;
                        bestBelowTop = rect.top;
                        bestBelowDepth = depth;
                    }
                }
            }

            var chosen = bestStraddle || bestBelow;
            if (!chosen) return result;

            var chosenRect = chosen.getBoundingClientRect();
            var faqCard = typeof chosen.closest === "function" ? chosen.closest("details[data-faq-id]") : null;
            if (faqCard) {
                result.faqId = (faqCard.getAttribute("data-faq-id") || "").trim();
                if (chosen.closest("summary")) {
                    result.faqPart = "summary";
                    var sumEl = faqCard.querySelector("summary");
                    if (sumEl) chosenRect = sumEl.getBoundingClientRect();
                } else if (chosen.closest(".faq-body")) {
                    result.faqPart = "body";
                    var bodyEl = faqCard.querySelector(".faq-body");
                    if (bodyEl) chosenRect = bodyEl.getBoundingClientRect();
                } else {
                    result.faqPart = "item";
                    chosenRect = faqCard.getBoundingClientRect();
                }
            } else {
                var scope = findAnchorScope(chosen);
                var selKey = getAnchorSelectorKey(chosen);
                var inScope = scope.el ? scope.el.querySelectorAll(selKey) : [];
                var idx = -1;
                for (var k = 0; k < inScope.length; k++) {
                    if (inScope[k] === chosen) {
                        idx = k;
                        break;
                    }
                }
                result.scopeId = scope.id;
                result.selectorKey = selKey;
                result.indexInScope = idx;
            }

            if (chosenRect && chosenRect.height > 0 && chosenRect.top < topOffset && chosenRect.bottom > topOffset) {
                result.useInnerRatio = true;
                result.innerRatio = Math.min(0.99, Math.max(0, (topOffset - chosenRect.top) / chosenRect.height));
                result.deltaTop = 0;
            } else if (chosenRect) {
                result.useInnerRatio = false;
                result.innerRatio = 0;
                result.deltaTop = Math.round(chosenRect.top - topOffset);
            }

            return result;
        } catch (e) {
            return null;
        }
    }

    function resolveLineAnchorTarget(state) {
        if (!state || typeof state !== "object") return null;

        if (state.faqId) {
            var faqCard = findFaqCardById(state.faqId);
            if (faqCard) {
                if (state.faqPart === "body" && !faqCard.open) {
                    faqCard.open = true;
                }
                if (state.faqPart === "summary") {
                    return faqCard.querySelector("summary") || faqCard;
                }
                if (state.faqPart === "body") {
                    return faqCard.querySelector(".faq-body") || faqCard;
                }
                return faqCard;
            }
        }

        if (state.selectorKey && typeof state.indexInScope === "number" && state.indexInScope >= 0) {
            var scopeEl = state.scopeId
                ? document.getElementById(state.scopeId)
                : document.querySelector("main") || document.body;
            if (scopeEl) {
                try {
                    var matches = scopeEl.querySelectorAll(state.selectorKey);
                    if (matches && state.indexInScope < matches.length) {
                        return matches[state.indexInScope];
                    }
                } catch (e) {}
            }
        }

        if (state.scopeId) {
            var scopeFallback = document.getElementById(state.scopeId);
            if (scopeFallback) return scopeFallback;
        }

        return null;
    }

    function restoreLineReadingState(state, overrideTopOffset) {
        if (!state || typeof state !== "object" || !document || !document.documentElement) return false;
        cancelActiveAnchorScroll();
        cancelActiveReadingRestore();

        // 1. Восстанавливаем фильтр/поиск FAQ (если контроллер доступен)
        if (state.faqState && window.__TC_FAQ_STATE && typeof window.__TC_FAQ_STATE.apply === "function") {
            try {
                window.__TC_FAQ_STATE.apply(state.faqState.category, state.faqState.query);
            } catch (e) {}
        }

        // 2. Восстанавливаем раскрытые карточки (сначала по стабильным data-faq-id, иначе по индексам)
        var restoredByFaqId = false;
        if (Array.isArray(state.openFaqIds) && document.querySelector("details[data-faq-id]")) {
            restoredByFaqId = restoreOpenFaqIds(state.openFaqIds);
        }
        if (!restoredByFaqId && Array.isArray(state.openDetails)) {
            restoreOpenDetails(state.openDetails);
        }

        // 3. Находим целевой элемент строки/блока и раскрываем предков <details>
        var targetEl = Number(state.scrollY) <= 4 ? null : resolveLineAnchorTarget(state);
        var ancestorDetails = targetEl ? openAncestorDetails(targetEl) : [];
        var pendingImgs = targetEl ? collectImagesToWatchForAnchor(targetEl, ancestorDetails) : [];

        var session = {
            cancelled: false,
            remainingImgs: pendingImgs.length,
            raf1: 0,
            raf2: 0,
            imgRaf: 0,
            timeoutId: 0,
            imgCleanups: [],
            onUserScroll: null,
            onUserKeyDown: null,
            onWindowLoad: null
        };
        activeReadingRestoreSession = session;

        var applyPos = function () {
            if (session.cancelled || activeReadingRestoreSession !== session) return;
            var topOffset = getReadingTopOffset(overrideTopOffset);
            var targetY = null;

            if (Number(state.scrollY) <= 4) {
                targetY = 0;
            } else {
                var liveTarget = targetEl && targetEl.isConnected ? targetEl : resolveLineAnchorTarget(state);
                if (liveTarget) {
                    openAncestorDetails(liveTarget);
                    var rect = liveTarget.getBoundingClientRect();
                    if (rect && (rect.width > 0 || rect.height > 0)) {
                        var elTopInDoc = getCurrentScrollY() + rect.top;
                        if (state.useInnerRatio && rect.height > 0) {
                            targetY = Math.max(
                                0,
                                Math.round(elTopInDoc + Number(state.innerRatio || 0) * rect.height - topOffset)
                            );
                        } else {
                            targetY = Math.max(
                                0,
                                Math.round(elTopInDoc - topOffset - Number(state.deltaTop || 0))
                            );
                        }
                    }
                }
            }

            if (targetY === null) {
                var maxScroll = Math.max(
                    0,
                    (document.documentElement.scrollHeight || 0) - (window.innerHeight || 0)
                );
                targetY = Math.max(0, Math.round(Number(state.scrollRatio || 0) * maxScroll));
            }

            applyInstantScroll(targetY);
        };

        session.onUserScroll = function () {
            cancelActiveReadingRestore();
        };
        session.onUserKeyDown = function (ev) {
            if (!ev) return;
            var k = ev.key;
            if (
                k === "ArrowDown" ||
                k === "ArrowUp" ||
                k === "PageDown" ||
                k === "PageUp" ||
                k === "Home" ||
                k === "End" ||
                k === " "
            ) {
                cancelActiveReadingRestore();
            }
        };

        window.addEventListener("wheel", session.onUserScroll, { passive: true, capture: true });
        window.addEventListener("touchstart", session.onUserScroll, { passive: true, capture: true });
        window.addEventListener("touchmove", session.onUserScroll, { passive: true, capture: true });
        window.addEventListener("keydown", session.onUserKeyDown, true);

        var scheduleRecorrect = function () {
            if (session.cancelled || activeReadingRestoreSession !== session) return;
            if (typeof window.requestAnimationFrame === "function") {
                if (session.imgRaf) window.cancelAnimationFrame(session.imgRaf);
                session.imgRaf = window.requestAnimationFrame(function () {
                    session.imgRaf = 0;
                    applyPos();
                    if (session.remainingImgs <= 0 && pageLoaded && fontsReady) {
                        cancelActiveReadingRestore();
                    }
                });
            } else {
                applyPos();
            }
        };

        for (var i = 0; i < pendingImgs.length; i++) {
            (function (imgEl) {
                var done = false;
                var onSettled = function () {
                    if (done) return;
                    done = true;
                    imgEl.removeEventListener("load", onSettled);
                    imgEl.removeEventListener("error", onSettled);
                    session.remainingImgs = Math.max(0, session.remainingImgs - 1);
                    scheduleRecorrect();
                };
                imgEl.addEventListener("load", onSettled);
                imgEl.addEventListener("error", onSettled);
                session.imgCleanups.push(function () {
                    imgEl.removeEventListener("load", onSettled);
                    imgEl.removeEventListener("error", onSettled);
                });
            })(pendingImgs[i]);
        }

        if (!pageLoaded) {
            session.onWindowLoad = function () {
                scheduleRecorrect();
            };
            window.addEventListener("load", session.onWindowLoad, { once: true });
        }

        applyPos();
        if (typeof window.requestAnimationFrame === "function") {
            session.raf1 = window.requestAnimationFrame(function () {
                session.raf1 = 0;
                applyPos();
                session.raf2 = window.requestAnimationFrame(function () {
                    session.raf2 = 0;
                    applyPos();
                    if (session.remainingImgs <= 0 && pageLoaded && fontsReady) {
                        cancelActiveReadingRestore();
                    }
                });
            });
        }

        if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === "function") {
            document.fonts.ready.then(function () {
                scheduleRecorrect();
            });
        }

        session.timeoutId = setTimeout(function () {
            if (activeReadingRestoreSession === session) {
                cancelActiveReadingRestore();
            }
        }, 5000);

        return true;
    }

    window.__TC_HELP_READING = {
        capture: captureLineReadingState,
        restore: restoreLineReadingState,
        getPageFile: detectPageFile,
        getPageLang: detectPageLang
    };

    function captureStandaloneReadingState() {
        return captureLineReadingState();
    }

    function consumeStandaloneReadingState() {
        if (isEmbeddedInModal) return false;
        try {
            var raw = window.sessionStorage.getItem(STANDALONE_LANG_STATE_KEY);
            if (!raw) return false;
            window.sessionStorage.removeItem(STANDALONE_LANG_STATE_KEY);
            var state = JSON.parse(raw);
            if (!state || typeof state !== "object") return false;
            if (Date.now() - Number(state.ts || 0) > 15000) return false;
            var currentBase = getStandalonePageBase(detectPageFile());
            if (state.base && currentBase && state.base !== currentBase) return false;
            if (Number(state.scrollY || 0) <= 4 && window.location.hash) {
                return false;
            }

            return restoreLineReadingState(state);
        } catch (e) {
            return false;
        }
    }

    function updateStandaloneThemeButton(btn, theme) {
        if (!btn) return;
        var isDark = theme !== THEME_LIGHT;
        var pageLang = detectPageLang();
        var label =
            pageLang === "kz"
                ? isDark
                    ? "Анықтаманың жарық тақырыбы"
                    : "Анықтаманың қараңғы тақырыбы"
                : isDark
                  ? "Светлая тема справки"
                  : "Тёмная тема справки";
        btn.textContent = isDark ? "☀️" : "🌙";
        btn.setAttribute("aria-label", label);
        btn.setAttribute("title", label);
        btn.setAttribute("aria-pressed", isDark ? "true" : "false");
    }

    function mountStandaloneControls() {
        if (isEmbeddedInModal || !document || !document.body) return;
        if (document.getElementById("help-standalone-topbar")) return;

        var pageFile = detectPageFile();
        var pageLang = detectPageLang() === "kz" ? "kz" : "ru";
        var pageBase = getStandalonePageBase(pageFile) || "index";
        var isIndexPage = pageBase === "index";
        var titlePack = STANDALONE_TITLES[pageLang] || STANDALONE_TITLES.ru;
        var sectionTitle = titlePack[pageBase] || titlePack.index;
        if (!titlePack[pageBase]) {
            var h1El = document.querySelector("h1");
            if (h1El && h1El.textContent) {
                var cleanH1 = h1El.textContent.replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\s]+/u, "").trim();
                if (cleanH1) sectionTitle = cleanH1;
            }
        }

        document.documentElement.classList.add("has-standalone-topbar");

        var header = document.createElement("header");
        header.id = "help-standalone-topbar";
        header.className = "help-standalone-topbar";

        var backBtn = document.createElement("button");
        backBtn.type = "button";
        backBtn.id = "help-standalone-back-btn";
        backBtn.className = "help-standalone-back-btn";
        backBtn.textContent = pageLang === "kz" ? "← Артқа" : "← Назад";
        backBtn.addEventListener("click", function () {
            if (isEmbeddedInModal) return;
            // 1. Если предыдущий шаг гарантированно находится внутри справочника help/ — возвращаемся через history.back()
            if (canStandaloneHistoryBack()) {
                var hs = window.history.state;
                try {
                    window.sessionStorage.setItem(
                        STANDALONE_BACK_RESTORE_KEY,
                        JSON.stringify({
                            sessionId: hs.sessionId,
                            targetStepIndex: Number(hs.stepIndex) - 1,
                            ts: Date.now()
                        })
                    );
                } catch (e) {}
                window.history.back();
                return;
            }
            // 2. Прямой вход на статью (без истории внутри help/) — ведём на оглавление Справки в текущем языке
            if (!isIndexPage) {
                window.location.href = "./index.html?lang=" + pageLang + "&theme=" + activeTheme;
                return;
            }
            // 3. Корневое оглавление Справки — сохраняем переход на welcome.html
            window.location.href = "../welcome.html?lang=" + pageLang + "&theme=" + activeTheme;
        });

        var titleEl = document.createElement("div");
        titleEl.className = "help-standalone-title";
        titleEl.textContent = sectionTitle;

        var controls = document.createElement("div");
        controls.className = "help-standalone-controls";

        var langGroup = document.createElement("div");
        langGroup.className = "help-standalone-lang-group";
        langGroup.setAttribute("role", "group");
        langGroup.setAttribute(
            "aria-label",
            pageLang === "kz" ? "Анықтама тілін таңдау" : "Выбор языка справки"
        );

        var switchStandaloneLang = function (targetLang) {
            performStandaloneLangSwitch(targetLang);
        };

        var ruBtn = document.createElement("button");
        ruBtn.type = "button";
        ruBtn.className = "help-standalone-lang-btn" + (pageLang === "ru" ? " active" : "");
        ruBtn.setAttribute("aria-pressed", pageLang === "ru" ? "true" : "false");
        ruBtn.textContent = "RU";
        ruBtn.addEventListener("click", function () {
            switchStandaloneLang("ru");
        });

        var langSep = document.createElement("span");
        langSep.className = "help-standalone-lang-sep";
        langSep.setAttribute("aria-hidden", "true");
        langSep.textContent = "|";

        var kzBtn = document.createElement("button");
        kzBtn.type = "button";
        kzBtn.className = "help-standalone-lang-btn" + (pageLang === "kz" ? " active" : "");
        kzBtn.setAttribute("aria-pressed", pageLang === "kz" ? "true" : "false");
        kzBtn.textContent = "KZ";
        kzBtn.addEventListener("click", function () {
            switchStandaloneLang("kz");
        });

        langGroup.appendChild(ruBtn);
        langGroup.appendChild(langSep);
        langGroup.appendChild(kzBtn);

        var themeBtn = document.createElement("button");
        themeBtn.type = "button";
        themeBtn.id = "help-standalone-theme-btn";
        themeBtn.className = "help-standalone-theme-btn";
        updateStandaloneThemeButton(themeBtn, activeTheme);
        themeBtn.addEventListener("click", function () {
            var nextTheme = activeTheme === THEME_LIGHT ? THEME_DARK : THEME_LIGHT;
            saveStoredTheme(nextTheme);
            activeTheme = applyTheme(nextTheme);
            syncInternalLinks(activeTheme);
            updateStandaloneThemeButton(themeBtn, activeTheme);
        });

        controls.appendChild(langGroup);
        controls.appendChild(themeBtn);

        header.appendChild(backBtn);
        header.appendChild(titleEl);
        header.appendChild(controls);

        document.body.insertBefore(header, document.body.firstChild);
    }

    // 3. Дублируем класс на <body>, пробрасываем ?theme= и фиксируем scrollY при уходе со страницы
    function onReady() {
        applyTheme(activeTheme);
        initStandaloneNavSession();
        mountStandaloneControls();
        syncInternalLinks(activeTheme);
        var restoredStandalone = consumeStandaloneReadingState();
        applyPendingRestore();
        if (!restoredStandalone && pendingRestoreScrollY === null && window.location.hash) {
            scrollToAnchor(window.location.hash);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", onReady);
    } else {
        onReady();
    }

    window.addEventListener("load", function () {
        pageLoaded = true;
        if (activeAnchorSession && !activeAnchorSession.cancelled) {
            scrollElementToStart(activeAnchorSession.target);
            if (activeAnchorSession.remainingImgs <= 0 && fontsReady) {
                cancelActiveAnchorScroll();
            }
        }
        if (!userInteractedScroll && pendingRestoreScrollY !== null) {
            applyPendingRestore();
            if (fontsReady) {
                if (typeof window.requestAnimationFrame === "function") {
                    window.requestAnimationFrame(function () {
                        window.requestAnimationFrame(maybeFinishPendingRestore);
                    });
                } else {
                    maybeFinishPendingRestore();
                }
            }
        }
    });

    if (!fontsReady && document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
            fontsReady = true;
            if (activeAnchorSession && !activeAnchorSession.cancelled) {
                scrollElementToStart(activeAnchorSession.target);
                if (activeAnchorSession.remainingImgs <= 0 && pageLoaded) {
                    cancelActiveAnchorScroll();
                }
            }
            if (!userInteractedScroll && pendingRestoreScrollY !== null) {
                applyPendingRestore();
                if (pageLoaded) {
                    if (typeof window.requestAnimationFrame === "function") {
                        window.requestAnimationFrame(function () {
                            window.requestAnimationFrame(maybeFinishPendingRestore);
                        });
                    } else {
                        maybeFinishPendingRestore();
                    }
                }
            }
        });
    }

    function markUserScroll() {
        userInteractedScroll = true;
        pendingRestoreScrollY = null;
        pendingRestoreDetails = null;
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
                var anchorTarget = findAnchorTarget(rawHref);
                if (anchorTarget) {
                    e.preventDefault();
                    notifyParentAnchor(rawHref);
                    try {
                        if (
                            window.history &&
                            typeof window.history.replaceState === "function"
                        ) {
                            if (window.location.hash !== rawHref) {
                                window.history.replaceState(
                                    window.history.state,
                                    "",
                                    window.location.pathname +
                                        window.location.search +
                                        rawHref
                                );
                            }
                        } else {
                            window.location.replace(
                                window.location.pathname +
                                    window.location.search +
                                    rawHref
                            );
                        }
                    } catch (err) {}
                    scrollToAnchor(rawHref);
                }
                return;
            }
            if (isInternalHelpLink(a)) {
                if (isSameHelpDirectoryLink(a)) {
                    try {
                        var resolvedLink = new URL(rawHref, window.location.href);
                        var nextFile = extractFileFromUrl(resolvedLink.href);
                        var curFile = detectPageFile();

                        // Переход по ссылке на ту же статью (например, с другим якорем #section) —
                        // не дублируем шаг в истории, только прокручиваем к якорю
                        if (nextFile && curFile && nextFile.toLowerCase() === curFile.toLowerCase()) {
                            e.preventDefault();
                            var sameHash = resolvedLink.hash || "";
                            try {
                                if (window.history && typeof window.history.replaceState === "function") {
                                    window.history.replaceState(
                                        window.history.state,
                                        "",
                                        window.location.pathname + window.location.search + sameHash
                                    );
                                }
                            } catch (err) {}
                            if (isEmbeddedInModal) {
                                notifyParentHashChange();
                            }
                            if (sameHash) {
                                scrollToAnchor(sameHash);
                            } else {
                                cancelActiveAnchorScroll();
                                applyInstantScroll(0);
                            }
                            return;
                        }

                        if (!isEmbeddedInModal) {
                            // Ссылка смены языка на ту же статью — используем location.replace без дубля в стеке
                            if (
                                a.classList &&
                                a.classList.contains("lang-link") &&
                                nextFile &&
                                curFile &&
                                getStandalonePageBase(nextFile) === getStandalonePageBase(curFile)
                            ) {
                                e.preventDefault();
                                performStandaloneLangSwitch(/-kz\.html?$/i.test(nextFile) ? "kz" : "ru");
                                return;
                            }

                            if (nextFile && standaloneNavSessionId) {
                                window.sessionStorage.setItem(
                                    STANDALONE_NAV_FROM_KEY,
                                    JSON.stringify({
                                        sessionId: standaloneNavSessionId,
                                        fromStepIndex: standaloneNavStepIndex,
                                        fromFile: curFile,
                                        toFile: nextFile,
                                        scrollY: getCurrentScrollY(),
                                        openDetails: collectOpenDetails(),
                                        ts: Date.now()
                                    })
                                );
                            }
                        }
                    } catch (navErr) {}
                }
                leaveSentOnClick = true;
                if (leaveClickResetTimer) {
                    clearTimeout(leaveClickResetTimer);
                }
                leaveClickResetTimer = setTimeout(function () {
                    leaveSentOnClick = false;
                }, 1500);
                notifyParentLeave();
            }
        },
        true
    );
    window.addEventListener("pageshow", function () {
        if (isEmbeddedInModal) return;
        try {
            window.sessionStorage.removeItem(STANDALONE_BACK_RESTORE_KEY);
        } catch (e) {}
        var hs = window.history ? window.history.state : null;
        if (hs && hs._tcHelpNav === true) {
            var store = readStandaloneNavStore();
            if (store && store.sessionId === hs.sessionId) {
                var idx = Number(hs.stepIndex);
                if (isFinite(idx) && idx >= 0 && idx < store.stack.length) {
                    standaloneNavSessionId = store.sessionId;
                    standaloneNavStepIndex = idx;
                    store.stack = store.stack.slice(0, idx + 1);
                    writeStandaloneNavStore(store);
                }
            }
        }
        var latestTheme =
            readStoredTheme(HELP_STORAGE_KEY) || readStoredTheme(POS_STORAGE_KEY);
        if (latestTheme && latestTheme !== activeTheme) {
            activeTheme = applyTheme(latestTheme);
            syncInternalLinks(activeTheme);
            updateStandaloneThemeButton(
                document.getElementById("help-standalone-theme-btn"),
                activeTheme
            );
        }
    });
    window.addEventListener("pagehide", function () {
        if (!leaveSentOnClick) {
            notifyParentLeave();
        }
    });

    window.addEventListener("hashchange", function () {
        notifyParentHashChange();
        if (window.location.hash) {
            scrollToAnchor(window.location.hash);
        }
    });

    window.addEventListener("popstate", function () {
        notifyParentHashChange();
        if (window.location.hash) {
            scrollToAnchor(window.location.hash);
        }
    });

    // 4. Живая синхронизация, если тема справки или приложения изменилась
    window.addEventListener("storage", function (e) {
        if (!e) return;
        if (e.key === HELP_STORAGE_KEY) {
            var nextHelp =
                normalizeTheme(e.newValue) ||
                readStoredTheme(POS_STORAGE_KEY) ||
                THEME_DARK;
            activeTheme = applyTheme(nextHelp);
            syncInternalLinks(activeTheme);
            updateStandaloneThemeButton(document.getElementById("help-standalone-theme-btn"), activeTheme);
        } else if (e.key === POS_STORAGE_KEY && !readStoredTheme(HELP_STORAGE_KEY)) {
            var nextPos = normalizeTheme(e.newValue) || THEME_DARK;
            activeTheme = applyTheme(nextPos);
            syncInternalLinks(activeTheme);
            updateStandaloneThemeButton(document.getElementById("help-standalone-theme-btn"), activeTheme);
        }
    });
})();
