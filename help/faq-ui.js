/* Trade Control — Общий UI-контроллер расширенного FAQ (faq-ru/kz.html и поиск в index-ru/kz.html) */
(function () {
    "use strict";

    var FAQ_STATE_KEY = "tc_help_faq_page_state";
    var INDEX_SEARCH_STATE_KEY = "tc_help_index_search_state";
    var STATE_TTL_MS = 30 * 60 * 1000;

    var UI_TEXT = {
        ru: {
            allCategory: "Все",
            searchPlaceholder: "Поиск по вопросам и словам…",
            searchClearAria: "Очистить поиск",
            morePrefix: "Подробнее в разделе:",
            emptyTitle: "По вашему запросу ничего не найдено",
            emptyQueryPrefix: "Запрос: ",
            emptyHint: "Попробуйте другие слова (например: «сканер», «пин», «kaspi», «excel», «бэкап») или выберите другую категорию.",
            emptyResetBtn: "Сбросить поиск и фильтр",
            countFound: "Найдено вопросов:",
            countTotal: "Всего вопросов:",
            indexResultsLabel: "Найденные ответы в FAQ:",
            indexOpenAllBtn: "Открыть весь FAQ →",
            indexEmptyPrefix: "По запросу ",
            indexEmptySuffix: " ничего не найдено. Попробуйте другие слова или откройте весь справочник FAQ."
        },
        kz: {
            allCategory: "Барлығы",
            searchPlaceholder: "Сұрақтар мен сөздер бойынша іздеу…",
            searchClearAria: "Іздеуді тазарту",
            morePrefix: "Бөлімде толығырақ:",
            emptyTitle: "Сұрауыңыз бойынша ештеңе табылмады",
            emptyQueryPrefix: "Сұрау: ",
            emptyHint: "Басқа сөздермен іздеп көріңіз (мысалы: «сканер», «пин», «kaspi», «excel», «бэкап») немесе басқа санатты таңдаңыз.",
            emptyResetBtn: "Іздеу мен сүзгіні тазарту",
            countFound: "Табылған сұрақтар:",
            countTotal: "Барлық сұрақтар:",
            indexResultsLabel: "FAQ ішінен табылған жауаптар:",
            indexOpenAllBtn: "Барлық FAQ бөлімін ашу →",
            indexEmptyPrefix: "",
            indexEmptySuffix: " сұрауы бойынша ештеңе табылмады. Басқа сөздерді қолданып көріңіз немесе барлық FAQ бөлімін ашыңыз."
        }
    };

    var ALLOWED_INLINE_TAGS = {
        STRONG: true,
        B: true,
        EM: true,
        I: true,
        CODE: true,
        BR: true,
        P: true,
        UL: true,
        OL: true,
        LI: true
    };

    function detectLang() {
        var htmlLang = String(document.documentElement.getAttribute("lang") || "").trim().toLowerCase();
        if (htmlLang === "kk" || htmlLang === "kz" || htmlLang.indexOf("kk-") === 0 || htmlLang.indexOf("kz-") === 0) {
            return "kz";
        }
        if (/-kz\.html?$/i.test(window.location.pathname || "")) return "kz";
        return "ru";
    }

    function getActiveTheme() {
        var attr = String(document.documentElement.getAttribute("data-theme") || "").trim().toLowerCase();
        if (attr === "light" || attr === "dark") return attr;
        return document.documentElement.classList.contains("light-theme") ? "light" : "dark";
    }

    function normalizeSearchText(str) {
        return String(str || "")
            .toLowerCase()
            .replace(/ё/g, "е")
            .replace(/<[^>]*>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function splitQueryTokens(rawQuery) {
        var norm = normalizeSearchText(rawQuery);
        if (!norm) return [];
        var parts = norm.split(" ");
        var tokens = [];
        for (var i = 0; i < parts.length; i++) {
            if (parts[i]) tokens.push(parts[i]);
        }
        return tokens;
    }

    function readSessionState(key) {
        try {
            var raw = window.sessionStorage.getItem(key);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== "object") return null;
            if (parsed.ts && Date.now() - Number(parsed.ts) > STATE_TTL_MS) {
                window.sessionStorage.removeItem(key);
                return null;
            }
            return parsed;
        } catch (e) {
            return null;
        }
    }

    function writeSessionState(key, data) {
        try {
            if (!data) {
                window.sessionStorage.removeItem(key);
                return;
            }
            var payload = {
                category: typeof data.category === "string" ? data.category : "all",
                query: typeof data.query === "string" ? data.query : "",
                ts: Date.now()
            };
            window.sessionStorage.setItem(key, JSON.stringify(payload));
        } catch (e) {}
    }

    function clearSessionState(key) {
        try {
            window.sessionStorage.removeItem(key);
        } catch (e) {}
    }

    function buildSectionHref(link, lang) {
        if (!link || !link.page) return "";
        var safeLang = lang === "kz" ? "kz" : "ru";
        var hash = link.hash ? String(link.hash).trim() : "";
        if (hash && hash.charAt(0) !== "#") hash = "#" + hash;
        var theme = getActiveTheme();
        return "./" + link.page + "-" + safeLang + ".html?theme=" + encodeURIComponent(theme) + hash;
    }

    function appendSafeFormattedContent(targetEl, rawMarkup) {
        var text = String(rawMarkup || "");
        if (!text) return;

        var tpl = document.createElement("template");
        tpl.innerHTML = text;

        function cloneSafeNode(node) {
            if (!node) return null;
            if (node.nodeType === 3) {
                return document.createTextNode(node.nodeValue || "");
            }
            if (node.nodeType !== 1) return null;

            var tag = node.tagName.toUpperCase();
            if (!ALLOWED_INLINE_TAGS[tag]) {
                var frag = document.createDocumentFragment();
                for (var c = 0; c < node.childNodes.length; c++) {
                    var safeChild = cloneSafeNode(node.childNodes[c]);
                    if (safeChild) frag.appendChild(safeChild);
                }
                return frag;
            }

            var cleanEl = document.createElement(tag.toLowerCase());
            if (tag !== "BR") {
                for (var j = 0; j < node.childNodes.length; j++) {
                    var childCopy = cloneSafeNode(node.childNodes[j]);
                    if (childCopy) cleanEl.appendChild(childCopy);
                }
            }
            return cleanEl;
        }

        var children = tpl.content.childNodes;
        for (var i = 0; i < children.length; i++) {
            var safe = cloneSafeNode(children[i]);
            if (safe) targetEl.appendChild(safe);
        }
    }

    function createChevronSpan() {
        var span = document.createElement("span");
        span.className = "faq-chevron";
        span.setAttribute("aria-hidden", "true");
        var svgNS = "http://www.w3.org/2000/svg";
        var svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "2.5");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        var poly = document.createElementNS(svgNS, "polyline");
        poly.setAttribute("points", "6 9 12 15 18 9");
        svg.appendChild(poly);
        span.appendChild(svg);
        return span;
    }

    function buildSearchIndex(items, lang) {
        var indexed = [];
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            if (!item) continue;
            var qText = (item.q && (item.q[lang] || item.q.ru)) || "";
            var aText = (item.a && (item.a[lang] || item.a.ru)) || "";
            var kwPrimary = (item.keywords && (item.keywords[lang] || "")) || "";
            var kwAlt = (item.keywords && (item.keywords[lang === "kz" ? "ru" : "kz"] || "")) || "";
            var linkLabel = (item.link && item.link.label && (item.link.label[lang] || item.link.label.ru)) || "";
            indexed.push({
                item: item,
                haystack: normalizeSearchText(qText + " " + aText + " " + kwPrimary + " " + kwAlt + " " + linkLabel),
                titleHaystack: normalizeSearchText(qText + " " + kwPrimary)
            });
        }
        return indexed;
    }

    function filterIndexedItems(indexed, category, tokens) {
        var matched = [];
        for (var i = 0; i < indexed.length; i++) {
            var entry = indexed[i];
            if (category && category !== "all" && entry.item.category !== category) {
                continue;
            }
            if (tokens.length > 0) {
                var allFound = true;
                var titleHits = 0;
                for (var t = 0; t < tokens.length; t++) {
                    var tok = tokens[t];
                    if (entry.haystack.indexOf(tok) === -1) {
                        allFound = false;
                        break;
                    }
                    if (entry.titleHaystack.indexOf(tok) !== -1) {
                        titleHits++;
                    }
                }
                if (!allFound) continue;
                matched.push({ item: entry.item, score: titleHits, order: i });
            } else {
                matched.push({ item: entry.item, score: 0, order: i });
            }
        }
        if (tokens.length > 0) {
            matched.sort(function (a, b) {
                if (b.score !== a.score) return b.score - a.score;
                return a.order - b.order;
            });
        }
        return matched;
    }

    function createFaqItemElement(item, lang, ui, catMap) {
        var details = document.createElement("details");
        details.className = "faq-item";
        if (item.id) details.setAttribute("data-faq-id", item.id);

        var summary = document.createElement("summary");
        var qSpan = document.createElement("span");
        qSpan.className = "faq-q";
        qSpan.textContent = (item.q && (item.q[lang] || item.q.ru)) || "";
        summary.appendChild(qSpan);
        summary.appendChild(createChevronSpan());
        details.appendChild(summary);

        var body = document.createElement("div");
        body.className = "faq-body";

        if (catMap && item.category && catMap[item.category]) {
            var cat = catMap[item.category];
            var catTag = document.createElement("div");
            catTag.className = "faq-item-cat";
            catTag.textContent = (cat.icon ? cat.icon + " " : "") + ((cat.name && (cat.name[lang] || cat.name.ru)) || "");
            body.appendChild(catTag);
        }

        var answerWrap = document.createElement("div");
        answerWrap.className = "faq-answer-text";
        appendSafeFormattedContent(answerWrap, (item.a && (item.a[lang] || item.a.ru)) || "");
        body.appendChild(answerWrap);

        if (item.link && item.link.page) {
            var href = buildSectionHref(item.link, lang);
            if (href) {
                var linkWrap = document.createElement("div");
                linkWrap.className = "faq-more-wrap";

                var a = document.createElement("a");
                a.className = "faq-more-link";
                a.setAttribute("href", href);

                var prefixSpan = document.createElement("span");
                prefixSpan.className = "faq-more-prefix";
                prefixSpan.textContent = ui.morePrefix + " ";

                var labelSpan = document.createElement("span");
                labelSpan.className = "faq-more-label";
                labelSpan.textContent = (item.link.label && (item.link.label[lang] || item.link.label.ru)) || "";

                var arrowSpan = document.createElement("span");
                arrowSpan.className = "faq-more-arrow";
                arrowSpan.setAttribute("aria-hidden", "true");
                arrowSpan.textContent = " →";

                a.appendChild(prefixSpan);
                a.appendChild(labelSpan);
                a.appendChild(arrowSpan);
                linkWrap.appendChild(a);
                body.appendChild(linkWrap);
            }
        }

        details.appendChild(body);
        return details;
    }

    function initFullFaqPage(rootEl, faqData, lang, ui) {
        var inputEl = document.getElementById("faq-search-input");
        var clearBtn = document.getElementById("faq-search-clear");
        var chipsEl = document.getElementById("faq-chips");
        var metaEl = document.getElementById("faq-results-meta");
        var listEl = document.getElementById("faq-list");
        var emptyEl = document.getElementById("faq-empty");

        if (!inputEl || !chipsEl || !listEl) return;

        var categories = Array.isArray(faqData.categories) ? faqData.categories : [];
        var items = Array.isArray(faqData.items) ? faqData.items : [];
        var indexed = buildSearchIndex(items, lang);

        var catMap = {};
        var catIds = { all: true };
        var catCounts = {};
        for (var c = 0; c < categories.length; c++) {
            catMap[categories[c].id] = categories[c];
            catIds[categories[c].id] = true;
            catCounts[categories[c].id] = 0;
        }
        for (var k = 0; k < items.length; k++) {
            var cid = items[k] && items[k].category;
            if (cid && catCounts[cid] !== undefined) {
                catCounts[cid]++;
            }
        }

        // Синхронное восстановление сохранённого фильтра и поискового запроса (для ← Назад и смены RU | KZ)
        var savedState = readSessionState(FAQ_STATE_KEY);
        var activeCategory =
            savedState && typeof savedState.category === "string" && catIds[savedState.category]
                ? savedState.category
                : "all";
        var currentQuery = savedState && typeof savedState.query === "string" ? savedState.query : "";

        // Поддержка ?cat=...&q=... в URL (если переданы явно)
        try {
            var urlParams = new URLSearchParams(window.location.search || "");
            var urlCat = String(urlParams.get("cat") || "").trim().toLowerCase();
            var urlQ = urlParams.get("q");
            if (urlCat && catIds[urlCat]) activeCategory = urlCat;
            if (typeof urlQ === "string" && urlQ.trim()) currentQuery = urlQ;
        } catch (e) {}

        inputEl.value = currentQuery;

        function persistState() {
            if (activeCategory === "all" && !String(currentQuery || "").trim()) {
                clearSessionState(FAQ_STATE_KEY);
            } else {
                writeSessionState(FAQ_STATE_KEY, {
                    category: activeCategory,
                    query: currentQuery
                });
            }
        }

        function updateClearButton() {
            if (!clearBtn) return;
            var hasText = String(inputEl.value || "").length > 0;
            clearBtn.hidden = !hasText;
        }

        function renderChips() {
            while (chipsEl.firstChild) chipsEl.removeChild(chipsEl.firstChild);

            var allBtn = document.createElement("button");
            allBtn.type = "button";
            allBtn.className = "faq-chip" + (activeCategory === "all" ? " is-active" : "");
            allBtn.setAttribute("data-cat", "all");
            allBtn.setAttribute("aria-pressed", activeCategory === "all" ? "true" : "false");

            var allMain = document.createElement("span");
            allMain.className = "faq-chip-main";
            var allIco = document.createElement("span");
            allIco.className = "faq-chip-icon";
            allIco.setAttribute("aria-hidden", "true");
            allIco.textContent = "📚";
            var allLabel = document.createElement("span");
            allLabel.className = "faq-chip-name";
            allLabel.textContent = ui.allCategory;
            allMain.appendChild(allIco);
            allMain.appendChild(allLabel);

            var allCount = document.createElement("span");
            allCount.className = "faq-chip-count";
            allCount.textContent = String(items.length);
            allBtn.appendChild(allMain);
            allBtn.appendChild(allCount);
            chipsEl.appendChild(allBtn);

            for (var i = 0; i < categories.length; i++) {
                var cat = categories[i];
                var btn = document.createElement("button");
                btn.type = "button";
                var isActive = activeCategory === cat.id;
                btn.className = "faq-chip" + (isActive ? " is-active" : "");
                btn.setAttribute("data-cat", cat.id);
                btn.setAttribute("aria-pressed", isActive ? "true" : "false");

                var mainSpan = document.createElement("span");
                mainSpan.className = "faq-chip-main";

                if (cat.icon) {
                    var ico = document.createElement("span");
                    ico.className = "faq-chip-icon";
                    ico.setAttribute("aria-hidden", "true");
                    ico.textContent = cat.icon;
                    mainSpan.appendChild(ico);
                }

                var nameSpan = document.createElement("span");
                nameSpan.className = "faq-chip-name";
                nameSpan.textContent = (cat.name && (cat.name[lang] || cat.name.ru)) || cat.id;
                mainSpan.appendChild(nameSpan);

                var cntSpan = document.createElement("span");
                cntSpan.className = "faq-chip-count";
                cntSpan.textContent = String(catCounts[cat.id] || 0);

                btn.appendChild(mainSpan);
                btn.appendChild(cntSpan);

                chipsEl.appendChild(btn);
            }
        }

        function renderEmptyState(rawQuery) {
            if (!emptyEl) return;
            while (emptyEl.firstChild) emptyEl.removeChild(emptyEl.firstChild);

            var ico = document.createElement("div");
            ico.className = "faq-empty-icon";
            ico.setAttribute("aria-hidden", "true");
            ico.textContent = "🔎";
            emptyEl.appendChild(ico);

            var title = document.createElement("div");
            title.className = "faq-empty-title";
            title.textContent = ui.emptyTitle;
            emptyEl.appendChild(title);

            var trimmedQuery = String(rawQuery || "").trim();
            if (trimmedQuery) {
                var qLine = document.createElement("div");
                qLine.className = "faq-empty-query";
                var prefix = document.createElement("span");
                prefix.textContent = ui.emptyQueryPrefix;
                var qVal = document.createElement("strong");
                qVal.textContent = trimmedQuery;
                qLine.appendChild(prefix);
                qLine.appendChild(qVal);
                emptyEl.appendChild(qLine);
            }

            var hint = document.createElement("p");
            hint.className = "faq-empty-hint";
            hint.textContent = ui.emptyHint;
            emptyEl.appendChild(hint);

            var resetBtn = document.createElement("button");
            resetBtn.type = "button";
            resetBtn.className = "faq-empty-reset";
            resetBtn.textContent = ui.emptyResetBtn;
            resetBtn.addEventListener("click", function () {
                activeCategory = "all";
                currentQuery = "";
                inputEl.value = "";
                persistState();
                renderChips();
                renderList();
                inputEl.focus();
            });
            emptyEl.appendChild(resetBtn);
        }

        function renderList() {
            var tokens = splitQueryTokens(currentQuery);
            var matched = filterIndexedItems(indexed, activeCategory, tokens);

            while (listEl.firstChild) listEl.removeChild(listEl.firstChild);

            if (metaEl) {
                var isFiltered = activeCategory !== "all" || tokens.length > 0;
                metaEl.textContent = (isFiltered ? ui.countFound : ui.countTotal) + " " + matched.length;
            }

            if (matched.length === 0) {
                listEl.hidden = true;
                if (emptyEl) {
                    renderEmptyState(currentQuery);
                    emptyEl.hidden = false;
                }
            } else {
                if (emptyEl) emptyEl.hidden = true;
                listEl.hidden = false;
                var frag = document.createDocumentFragment();
                var showCatTag = activeCategory === "all";
                for (var i = 0; i < matched.length; i++) {
                    frag.appendChild(createFaqItemElement(matched[i].item, lang, ui, showCatTag ? catMap : null));
                }
                listEl.appendChild(frag);
            }

            updateClearButton();
        }

        chipsEl.addEventListener("click", function (e) {
            var btn = e.target && typeof e.target.closest === "function" ? e.target.closest("button[data-cat]") : null;
            if (!btn) return;
            var nextCat = btn.getAttribute("data-cat") || "all";
            if (!catIds[nextCat] || nextCat === activeCategory) return;
            activeCategory = nextCat;
            persistState();
            renderChips();
            renderList();
        });

        inputEl.addEventListener("input", function () {
            currentQuery = inputEl.value || "";
            persistState();
            renderList();
        });

        if (clearBtn) {
            clearBtn.addEventListener("click", function () {
                currentQuery = "";
                inputEl.value = "";
                persistState();
                renderList();
                inputEl.focus();
            });
        }

        // При клике по ссылке «Подробнее в разделе» фиксируем актуальное состояние фильтра/поиска
        rootEl.addEventListener("click", function (e) {
            var a = e.target && typeof e.target.closest === "function" ? e.target.closest("a.faq-more-link") : null;
            if (a) {
                persistState();
            }
        });

        // Синхронный первичный рендер сразу при инициализации DOM — до DOMContentLoaded / tc-help-restore-scroll
        renderChips();
        renderList();

        window.__TC_FAQ_STATE = {
            get: function () {
                return { category: activeCategory, query: currentQuery };
            },
            apply: function (nextCategory, nextQuery) {
                var changed = false;
                if (typeof nextCategory === "string" && catIds[nextCategory] && nextCategory !== activeCategory) {
                    activeCategory = nextCategory;
                    changed = true;
                }
                if (typeof nextQuery === "string" && nextQuery !== currentQuery) {
                    currentQuery = nextQuery;
                    inputEl.value = currentQuery;
                    changed = true;
                }
                if (changed) {
                    persistState();
                    renderChips();
                    renderList();
                }
            }
        };
    }

    function initIndexFaqSearch(searchRoot, faqData, lang, ui) {
        var inputEl = document.getElementById("hub-faq-search-input");
        var clearBtn = document.getElementById("hub-faq-search-clear");
        var resultsWrap = document.getElementById("hub-faq-results");
        var resultsMeta = document.getElementById("hub-faq-results-meta");
        var resultsList = document.getElementById("hub-faq-results-list");
        var emptyEl = document.getElementById("hub-faq-empty");
        var openAllLink = document.getElementById("hub-faq-open-all");
        var hubGrid = document.querySelector(".hub-grid");

        if (!inputEl || !resultsWrap || !resultsList) return;

        var categories = Array.isArray(faqData.categories) ? faqData.categories : [];
        var items = Array.isArray(faqData.items) ? faqData.items : [];
        var indexed = buildSearchIndex(items, lang);
        var catMap = {};
        for (var c = 0; c < categories.length; c++) {
            catMap[categories[c].id] = categories[c];
        }

        // При переходе на карточку FAQ или кнопку «Открыть весь FAQ →» с оглавления сбрасываем прошлый фильтр FAQ
        if (hubGrid) {
            hubGrid.addEventListener("click", function (e) {
                var a = e.target && typeof e.target.closest === "function" ? e.target.closest("a[href]") : null;
                if (!a) return;
                var href = String(a.getAttribute("href") || "");
                if (/faq-(ru|kz)\.html/i.test(href)) {
                    clearSessionState(FAQ_STATE_KEY);
                }
            });
        }
        if (openAllLink) {
            openAllLink.addEventListener("click", function () {
                clearSessionState(FAQ_STATE_KEY);
            });
        }

        // Синхронное восстановление запроса (для ← Назад из статьи, открытой из результатов поиска, и смены RU | KZ)
        var saved = readSessionState(INDEX_SEARCH_STATE_KEY);
        var currentQuery = saved && typeof saved.query === "string" ? saved.query : "";
        inputEl.value = currentQuery;

        function persistIndexSearch() {
            if (!String(currentQuery || "").trim()) {
                clearSessionState(INDEX_SEARCH_STATE_KEY);
            } else {
                writeSessionState(INDEX_SEARCH_STATE_KEY, { query: currentQuery });
            }
        }

        function renderIndexEmpty(rawQuery) {
            if (!emptyEl) return;
            while (emptyEl.firstChild) emptyEl.removeChild(emptyEl.firstChild);

            var p = document.createElement("p");
            p.className = "hub-faq-empty-text";
            if (ui.indexEmptyPrefix) {
                var pre = document.createElement("span");
                pre.textContent = ui.indexEmptyPrefix;
                p.appendChild(pre);
            }
            var qStrong = document.createElement("strong");
            qStrong.textContent = "«" + String(rawQuery || "").trim() + "»";
            p.appendChild(qStrong);
            var suf = document.createElement("span");
            suf.textContent = ui.indexEmptySuffix;
            p.appendChild(suf);
            emptyEl.appendChild(p);
        }

        function renderIndexSearch() {
            var tokens = splitQueryTokens(currentQuery);
            var hasQuery = tokens.length > 0;
            if (clearBtn) {
                clearBtn.hidden = String(inputEl.value || "").length === 0;
            }

            if (!hasQuery) {
                resultsWrap.hidden = true;
                if (hubGrid) hubGrid.hidden = false;
                while (resultsList.firstChild) resultsList.removeChild(resultsList.firstChild);
                if (emptyEl) emptyEl.hidden = true;
                return;
            }

            var matched = filterIndexedItems(indexed, "all", tokens);
            resultsWrap.hidden = false;
            if (hubGrid) hubGrid.hidden = true;

            if (resultsMeta) {
                resultsMeta.textContent = ui.indexResultsLabel + " " + matched.length;
            }

            while (resultsList.firstChild) resultsList.removeChild(resultsList.firstChild);

            if (matched.length === 0) {
                resultsList.hidden = true;
                if (emptyEl) {
                    renderIndexEmpty(currentQuery);
                    emptyEl.hidden = false;
                }
            } else {
                if (emptyEl) emptyEl.hidden = true;
                resultsList.hidden = false;
                var frag = document.createDocumentFragment();
                for (var i = 0; i < matched.length; i++) {
                    frag.appendChild(createFaqItemElement(matched[i].item, lang, ui, catMap));
                }
                resultsList.appendChild(frag);
            }
        }

        inputEl.addEventListener("input", function () {
            currentQuery = inputEl.value || "";
            persistIndexSearch();
            renderIndexSearch();
        });

        if (clearBtn) {
            clearBtn.addEventListener("click", function () {
                currentQuery = "";
                inputEl.value = "";
                persistIndexSearch();
                renderIndexSearch();
                inputEl.focus();
            });
        }

        resultsWrap.addEventListener("click", function (e) {
            var a = e.target && typeof e.target.closest === "function" ? e.target.closest("a.faq-more-link") : null;
            if (a) {
                persistIndexSearch();
            }
        });

        // Синхронный первичный рендер сразу при инициализации DOM
        renderIndexSearch();
    }

    function bootstrap() {
        var faqData = window.TC_HELP_FAQ;
        if (!faqData) return;

        var lang = detectLang();
        var ui = UI_TEXT[lang] || UI_TEXT.ru;

        var fullRoot = document.getElementById("faq-page-root");
        if (fullRoot) {
            initFullFaqPage(fullRoot, faqData, lang, ui);
        }

        var indexSearchRoot = document.getElementById("hub-faq-search-root");
        if (indexSearchRoot) {
            initIndexFaqSearch(indexSearchRoot, faqData, lang, ui);
        }
    }

    // Выполняем синхронно (скрипт подключён в конце <body>), чтобы карточки <details> были готовы
    // до DOMContentLoaded и до tc-help-restore-scroll
    bootstrap();
})();
