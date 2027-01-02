// === ЕДИНЫЕ ХЕЛПЕРЫ ЗАЩИТЫ ОТ XSS (ВОЛНА 3Б) ===
window.escapeHtml = function (str) {
  return String(str === null || str === undefined ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

window.isSafeImageDataUrl = function (src) {
  return (
    typeof src === "string" &&
    /^data:image\/(jpeg|jpg|png|webp|gif|bmp);base64,[A-Za-z0-9+/=\s]+$/i.test(
      src.trim(),
    )
  );
};

window.showLoading = function (text, i18nKey = null) {
  let loader = document.getElementById("globalLoader");

  if (!loader) {
    loader = document.createElement("div");
    loader.id = "globalLoader";
    loader.style.cssText =
      "display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.85); z-index: 999999; justify-content: center; align-items: center; flex-direction: column; color: #2ecc71; font-family: sans-serif;";
    loader.innerHTML = `
            <div style="font-size: 50px; margin-bottom: 15px; animation: spin 2s linear infinite;">⏳</div>
            <div id="globalLoaderText" style="font-size: 18px; font-weight: bold; text-align: center; padding: 0 20px;"></div>
        `;
    document.body.appendChild(loader);
  }

  const loaderText = document.getElementById("globalLoaderText");
  if (loaderText) {
    if (i18nKey) {
      // 1. Статический текст из словаря (мультиязычный)
      loaderText.setAttribute("data-i18n", i18nKey);
      if (
        typeof applyLanguage === "function" &&
        typeof currentLang !== "undefined"
      ) {
        applyLanguage(currentLang);
      }
    } else {
      // 2. Динамический текст или мультиязычный текст по умолчанию
      loaderText.removeAttribute("data-i18n");
      
      // Достаем текст из словаря, если словарь и язык доступны
      let defaultWaitText = "Подождите...";
      if (typeof translations !== "undefined" && typeof currentLang !== "undefined" && translations[currentLang] && translations[currentLang].loading_wait) {
        defaultWaitText = translations[currentLang].loading_wait;
      }
      
      loaderText.innerText = text || defaultWaitText;
    }
  }

  loader.style.display = "flex";
};

window.hideLoading = function () {
  const loader = document.getElementById("globalLoader");
  if (loader) loader.style.display = "none";
};

// 1. Детектор встроенных браузеров и ОС Android (включая планшеты в «Версии для ПК»)
function isAndroidDevice_() {
  const ua = navigator.userAgent || "";
  const uaPlatform =
    (navigator.userAgentData && navigator.userAgentData.platform) || "";
  if (/Android/i.test(ua) || /Android/i.test(uaPlatform)) {
    return true;
  }
  if (
    /Linux/i.test(ua) &&
    !/CrOS|Windows|Macintosh|iPhone|iPad|iPod/i.test(ua)
  ) {
    const hasTouch =
      (Number(navigator.maxTouchPoints) || 0) > 0 ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(pointer: coarse)").matches);
    if (hasTouch) return true;
  }
  return false;
}
window.isAndroidDevice_ = isAndroidDevice_;

function isBadInAppBrowser() {
  const ua = navigator.userAgent || navigator.vendor || window.opera;
  return (
    ua.indexOf("Telegram") > -1 ||
    ua.indexOf("Instagram") > -1 ||
    ua.indexOf("FBAN") > -1 ||
    ua.indexOf("FBAV") > -1
  );
}
// Детектор видимости страницы
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    console.log("Приложение развернуто из фона. Сброс блокировок.");
    isAuthPending = false;
  }
});

function handleCheckStatusResult_(serverResult, currentEmail) {
  const googleScreen = document.getElementById("google-screen");
  if (!serverResult || (serverResult.success === false && serverResult.error)) {
    throw new Error(
      (serverResult && (serverResult.message || serverResult.error)) ||
        "Неизвестная ошибка проверки статуса",
    );
  }

  if (
    serverResult.status === "NEW_USER" ||
    serverResult.status === "NEW_CLIENT"
  ) {
    window._setupHandoffToken = String(serverResult.handoff_token || "").trim();
    try {
      localStorage.removeItem("STAFF_JOIN_KEY");
    } catch (e) {}
    if (typeof showInstallerForm === "function") {
      showInstallerForm(currentEmail);
    } else {
      throw new Error(
        "Функция установки showInstallerForm не найдена в коде!",
      );
    }
    return "NEW_USER";
  }

  if (serverResult.status === "EXISTING_CLIENT") {
    window._setupHandoffToken = "";
    try {
      localStorage.removeItem("STAFF_JOIN_KEY");
    } catch (e) {}
    if (serverResult.api_key) {
      const nextApiKey = String(serverResult.api_key).trim();
      let prevApiKey = "";
      try {
        prevApiKey = String(
          localStorage.getItem("CLIENT_API_KEY") ||
            (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
        ).trim();
      } catch (e) {}
      if (
        prevApiKey &&
        prevApiKey !== nextApiKey &&
        typeof clearStaleCachesOnTenantSwitch === "function"
      ) {
        clearStaleCachesOnTenantSwitch();
      }
      window._staffJoinKeyEpoch = (window._staffJoinKeyEpoch || 0) + 1;
      window._currentStaffJoinKey = "";
      window._currentStaffJoinKeyApiKey = "";
      if (typeof removeUnlinkedStoreKey_ === "function") {
        removeUnlinkedStoreKey_(nextApiKey);
      }
      window.safeLocalStorageSet("CLIENT_API_KEY", nextApiKey, {
        critical: true,
      });
      CLIENT_API_KEY = nextApiKey;
    }
    if (serverResult.has_default_pin === true) {
      window.safeLocalStorageSet("pos_show_default_pin_hint", "1");
      try {
        localStorage.removeItem("pos_pin_logged_in_once");
      } catch (e) {}
    } else {
      try {
        localStorage.removeItem("pos_show_default_pin_hint");
      } catch (e) {}
    }
    if (googleScreen) googleScreen.style.display = "none";
    const pinScreen = document.getElementById("pin-screen");
    if (pinScreen) pinScreen.style.display = "flex";
    if (typeof syncPinDefaultHint_ === "function") syncPinDefaultHint_();
    return "EXISTING_CLIENT";
  }

  if (serverResult.status === "BLOCKED") {
    throw new Error(translations[currentLang].auth_blocked);
  }

  throw new Error(
    "Неизвестный статус от сервера: " + JSON.stringify(serverResult),
  );
}

function initGoogleAuth() {
  try {
    if (isBadInAppBrowser()) {
      const googleScreenEl = document.getElementById("google-screen");
      if (googleScreenEl) {
        const isKz =
          (typeof currentLang === "string" && currentLang === "kz") ||
          localStorage.getItem("pos_lang") === "kz";
        const isIos =
          typeof window.isIosBrowserDevice === "function"
            ? window.isIosBrowserDevice()
            : /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
        const titleTxt = isKz ? "Кіріктірілген браузер" : "Встроенный браузер";
        const descTxt = isKz
          ? "Кіріктірілген браузер касса жұмысын және Google авторизациясын шектейді."
          : "Встроенный браузер ограничивает работу кассы и авторизацию Google.";
        const hintTxt = isKz
          ? isIos
            ? "Төменгі оң жақ бұрыштағы компас белгішесін басып, Safari-де ашыңыз:"
            : "Жоғарғы оң жақ бұрыштағы үш нүктені басып, келесіні таңдаңыз:"
          : isIos
            ? "Нажмите на значок компаса в правом нижнем углу, чтобы открыть в Safari:"
            : "Нажмите на меню (три точки вверху или компас) и выберите:";
        const badgeTxt = isKz
          ? isIos
            ? "«Safari-де ашу»"
            : "«Браузерде ашу (Chrome)»"
          : isIos
            ? "«Открыть в Safari»"
            : "«Открыть в браузере»";
        googleScreenEl.innerHTML = `
          <div style="text-align: center; padding: 28px 22px; background: var(--bg-panel, #111); color: var(--text-main, #fff); border-radius: 10px; border: 2px dashed var(--accent-red, #e74c3c); max-width: 360px; width: 90%; box-sizing: border-box;">
            <div style="font-size: 40px; margin-bottom: 14px;">🚫</div>
            <h2 style="color: var(--accent-red, #e74c3c); margin: 0 0 12px 0; font-size: 18px;">${window.escapeHtml(titleTxt)}</h2>
            <p style="font-size: 14px; margin: 0 0 18px 0; line-height: 1.45; color: var(--text-main, #fff);">${window.escapeHtml(descTxt)}</p>
            <p style="color: var(--accent-yellow, #f1c40f); font-size: 14px; font-weight: bold; line-height: 1.5; margin: 0;">
              ${window.escapeHtml(hintTxt)}<br>
              <span style="color: #000; background: var(--accent-yellow, #f1c40f); padding: 6px 12px; border-radius: 4px; display: inline-block; margin-top: 10px;">${window.escapeHtml(badgeTxt)}</span>
            </p>
          </div>
        `;
      }
      return false;
    }

    if (
      typeof google === "undefined" ||
      !google ||
      !google.accounts ||
      !google.accounts.oauth2 ||
      typeof google.accounts.oauth2.initTokenClient !== "function"
    ) {
      return false;
    }

    // Этап 2 онбординга: на tc-hub.cc запрашиваем ТОЛЬКО базовый email (без drive/spreadsheets и красного экрана Google)
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: "https://www.googleapis.com/auth/userinfo.email",

      callback: (tokenResponse) => {
        isAuthPending = false;

        if (tokenResponse && tokenResponse.access_token) {
          window._pendingLoginHintEmail = "";
          if (typeof window.setGoogleScreenNotice_ === "function") {
            window.setGoogleScreenNotice_("", null, "warn");
          }
          const googleScreen = document.getElementById("google-screen");
          const activeLang = currentLang === "kz" ? "kz" : "ru";
          const langDict =
            (typeof translations !== "undefined" &&
              (translations[activeLang] || translations.ru)) ||
            {};

          clientAccessToken = tokenResponse.access_token;

          // Отрисовка с подстановкой текста из словаря и сохранением data-i18n для смены языка на лету
          googleScreen.innerHTML = `
                        <h2 data-i18n="auth_checking" style="color: var(--accent-yellow); margin-bottom: 15px;">${langDict.auth_checking || ""}</h2>
                        <p data-i18n="auth_connecting" style="color: var(--text-main);">${langDict.auth_connecting || ""}</p>
                    `;

          let currentEmail = "";

          fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { Authorization: "Bearer " + clientAccessToken },
          })
            .then(async (res) => {
              const text = await res.text();
              if (!res.ok)
                throw new Error(`Ошибка Google Auth ${res.status}: ${text}`);
              try {
                return JSON.parse(text);
              } catch {
                throw new Error(`Google вернул не JSON:\n${text}`);
              }
            })
            .then((userInfo) => {
              currentEmail = userInfo.email;
              const reqLang =
                (typeof window.appCurrentLang === "string" && window.appCurrentLang === "kz") ||
                currentLang === "kz"
                  ? "kz"
                  : "ru";
              const reqTheme =
                typeof window.getCurrentPosTheme === "function"
                  ? window.getCurrentPosTheme()
                  : document.body && document.body.classList.contains("light-theme")
                    ? "light"
                    : "dark";
              return fetch(GATEWAY_URL, {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify({
                  action: "check_status",
                  email: currentEmail,
                  google_access_token: clientAccessToken,
                  lang: reqLang,
                  theme: reqTheme,
                }),
              });
            })
            .then(async (res) => {
              const text = await res.text();
              try {
                return JSON.parse(text);
              } catch {
                throw new Error("Сервер GAS вернул не JSON:\n" + text);
              }
            })
            .then((serverResult) => {
              handleCheckStatusResult_(serverResult, currentEmail);
            })
            .catch((err) => {
              console.error("КРИТИЧЕСКАЯ ОШИБКА:", err);

              // Отрисовка ошибки с учетом словаря (экранирование ответа сервера)
              googleScreen.innerHTML = `
                            <div style="color: #ff6b6b; padding: 20px; text-align: left; background: #1a1a1a; border-radius: 8px; border: 1px solid #333;">
                                <h2 data-i18n="auth_error_title" style="margin-top: 0;">${window.escapeHtml(translations[currentLang].auth_error_title)}</h2>
                                <pre style="white-space: pre-wrap; font-size: 13px; background: #000; padding: 10px; border-radius: 4px; color: #ffb3b3;">${window.escapeHtml(err && err.message ? err.message : String(err))}</pre>
                                <button onclick="window.location.reload(true)" data-i18n="auth_retry" style="margin-top: 15px; padding: 10px 20px; background: #ff6b6b; color: #fff; border: none; border-radius: 4px; cursor: pointer;">
                                    ${window.escapeHtml(translations[currentLang].auth_retry)}
                                </button>
                            </div>
                        `;
            });
        }
      },
    });
    window.tokenClient = client;
    try {
      tokenClient = client;
    } catch (e) {}
    return Boolean(client);
  } catch (e) {
    console.error("Ошибка инициализации:", e);
    return false;
  }
}

function loginWithGoogle(event, forceConsent, promptOverride) {
  const tokenReqOpts = {};
  if (promptOverride) {
    tokenReqOpts.prompt = String(promptOverride);
  } else if (forceConsent) {
    tokenReqOpts.prompt = "consent";
  }
  const loginHint =
    typeof window._pendingLoginHintEmail === "string"
      ? window._pendingLoginHintEmail.trim()
      : "";
  if (loginHint) {
    tokenReqOpts.hint = loginHint;
    if (!tokenReqOpts.prompt) {
      tokenReqOpts.prompt = "select_account";
    }
  }
  const hasReqOpts = Object.keys(tokenReqOpts).length > 0;
  let activeClient =
    window.tokenClient ||
    (typeof tokenClient !== "undefined" ? tokenClient : null);
  if (!activeClient) {
    initGoogleAuth();
    activeClient =
      window.tokenClient ||
      (typeof tokenClient !== "undefined" ? tokenClient : null);
  }
  if (activeClient && typeof activeClient.requestAccessToken === "function") {
    if (hasReqOpts) {
      activeClient.requestAccessToken(tokenReqOpts);
    } else {
      activeClient.requestAccessToken();
    }
    return;
  }
  // Если gsi/client ещё догружается на медленной сети — пробуем дождаться готовности
  let attempts = 0;
  const retryTimer = setInterval(() => {
    attempts++;
    initGoogleAuth();
    const readyClient =
      window.tokenClient ||
      (typeof tokenClient !== "undefined" ? tokenClient : null);
    if (readyClient && typeof readyClient.requestAccessToken === "function") {
      clearInterval(retryTimer);
      if (hasReqOpts) {
        readyClient.requestAccessToken(tokenReqOpts);
      } else {
        readyClient.requestAccessToken();
      }
    } else if (attempts >= 12) {
      clearInterval(retryTimer);
    }
  }, 250);
}

// Флаг, который усыпляет шпиона во время ручного переключения
window.isAutoTranslating = false;

// 1. Перехватываем вашу функцию applyLanguage, чтобы шпион ей не мешал
const originalApplyLanguage =
  typeof applyLanguage === "function" ? applyLanguage : null;

if (originalApplyLanguage) {
  window.applyLanguage = function (lang) {
    window.isAutoTranslating = true; // Усыпляем шпиона
    if (lang && lang !== "undefined") {
      window.appCurrentLang = lang; // Запоминаем, какой язык вы выбрали
    }

    originalApplyLanguage(lang); // Запускаем ваш родной перевод

    // Будим шпиона через полсекунды, когда перевод точно закончился
    setTimeout(() => {
      window.isAutoTranslating = false;
    }, 500);
  };
}

// 2. Сам шпион
const domObserver = new MutationObserver((mutations) => {
  // Если сейчас идет ручной перевод по кнопке - шпион ничего не делает
  if (window.isAutoTranslating) return;

  let hasNewElements = false;
  for (let mutation of mutations) {
    if (mutation.addedNodes.length > 0) {
      hasNewElements = true;
      break;
    }
  }

  if (hasNewElements && originalApplyLanguage) {
    clearTimeout(window.translateTimeout);
    window.translateTimeout = setTimeout(() => {
      // Пытаемся узнать текущий язык из памяти приложения и localStorage
      let lang =
        window.appCurrentLang === "kz" || window.appCurrentLang === "ru"
          ? window.appCurrentLang
          : typeof currentLang === "string" &&
              (currentLang === "kz" || currentLang === "ru")
            ? currentLang
            : "";

      if (!lang) {
        try {
          const storedLang = localStorage.getItem("pos_lang");
          if (storedLang === "kz" || storedLang === "ru") lang = storedLang;
        } catch (e) {}
      }

      // Резервный вариант — смотрим на активную кнопку
      if (!lang) {
        const activeBtn = document.querySelector(".lang-btn.active");
        if (activeBtn) {
          lang = activeBtn.id.includes("kz") ? "kz" : "ru";
        } else {
          lang = "ru";
        }
      }

      // Отключаем шпиона, переводим окно и включаем обратно
      window.isAutoTranslating = true;
      domObserver.disconnect();

      originalApplyLanguage(lang, { fromObserver: true });

      domObserver.observe(document.body, { childList: true, subtree: true });
      window.isAutoTranslating = false;
    }, 50); // Ждем 50 мс, чтобы окно успело полностью отрисоваться
  }
});

// Запускаем слежку при загрузке страницы (устойчиво к динамической загрузке скриптов после DOMContentLoaded)
// === ЕДИНЫЙ БЛОК ИНИЦИАЛИЗАЦИИ ПРИ ЗАГРУЗКЕ СТРАНИЦЫ ===
let _domReadyInitExecuted = false;
function runDomReadyInit_() {
  if (_domReadyInitExecuted) return;
  _domReadyInitExecuted = true;

  // 1. Запускаем слежку за изменениями (DOM Observer)
  if (typeof domObserver !== "undefined" && document.body) {
    domObserver.observe(document.body, { childList: true, subtree: true });
  }

  // 2. Мгновенный перевод стартового окна и экрана подключения по ссылке
  if (typeof translations !== "undefined" && translations[currentLang]) {
    document
      .querySelectorAll("#google-screen [data-i18n], #join-screen [data-i18n]")
      .forEach((el) => {
        const key = el.getAttribute("data-i18n");
        if (translations[currentLang][key]) {
          el.innerHTML = translations[currentLang][key];
        }
      });
    document
      .querySelectorAll(
        "#google-screen [data-i18n-html], #join-screen [data-i18n-html]",
      )
      .forEach((el) => {
        const key = el.getAttribute("data-i18n-html");
        if (translations[currentLang][key]) {
          el.innerHTML = translations[currentLang][key];
        }
      });
  }
  if (typeof syncGoogleScreenControls_ === "function") {
    syncGoogleScreenControls_();
  }
  if (typeof displayAppVersion === "function") {
    displayAppVersion();
  }

  // 3. Обработчик для отображения имени файла накладной
  const invInput = document.getElementById("invoiceFileInput");
  if (invInput) {
    invInput.addEventListener("change", function (e) {
      const file = e.target.files[0];
      const labelSpan = document.getElementById("fileNameTextCompact");
      if (file && labelSpan) {
        try {
          if (labelSpan.previousElementSibling)
            labelSpan.previousElementSibling.innerText = "✅";
          labelSpan.innerText = file.name;
        } catch (err) {
          labelSpan.innerText = "✅ " + file.name;
        }
      }
    });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", runDomReadyInit_, {
    once: true,
  });
} else {
  setTimeout(runDomReadyInit_, 0);
}

// === БЕЗОПАСНАЯ ЗАПИСЬ В LOCALSTORAGE (ЗАЩИТА ОТ QUOTAEXCEEDEDERROR НА iOS) ===
window.safeLocalStorageSet = function (key, value, options) {
  const opts = options || {};
  const strKey = String(key || "");
  const strVal = String(value);
  try {
    localStorage.setItem(strKey, strVal);
    return true;
  } catch (err) {
    const isQuota =
      err &&
      (err.name === "QuotaExceededError" ||
        err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
        err.code === 22 ||
        err.code === 1014);
    if (isQuota) {
      // Освобождаем некритичные кэши (в первую очередь накопленные отчёты report_*)
      try {
        const disposablePrefixes = ["report_", "totals_cache_", "shift_totals_"];
        const disposableKeys = [
          "kaspiTemplatesCache",
          "suppliersCache",
          "suppliers_cache",
          "logistics_blocks_cache",
          "logistics_markers_cache",
        ];
        Object.keys(localStorage).forEach((k) => {
          if (k === strKey) return;
          if (
            disposablePrefixes.some((p) => k.startsWith(p)) ||
            disposableKeys.includes(k)
          ) {
            try {
              localStorage.removeItem(k);
            } catch (rmErr) {}
          }
        });
      } catch (cleanupErr) {}
      try {
        localStorage.setItem(strKey, strVal);
        return true;
      } catch (retryErr) {
        // Для критических записей (офлайн-очередь чеков, авторизация) можем освободить db_cache
        if (opts.critical && strKey !== "db_cache") {
          try {
            localStorage.removeItem("db_cache");
            localStorage.removeItem("staff_cache");
          } catch (rmDbErr) {}
          try {
            localStorage.setItem(strKey, strVal);
            return true;
          } catch (finalErr) {
            console.warn(
              `[Storage] Не удалось сохранить критический ключ "${strKey}" после очистки кэша:`,
              finalErr,
            );
            return false;
          }
        }
        console.warn(
          `[Storage] Переполнение localStorage при записи "${strKey}":`,
          retryErr,
        );
        return false;
      }
    }
    console.warn(`[Storage] Ошибка записи localStorage "${strKey}":`, err);
    return false;
  }
};

// === СПИСОК ОТВЯЗАННЫХ КЛЮЧЕЙ МАГАЗИНА (ЗАЩИТА ОТ ПОВТОРНОГО АВТОВХОДА ИЗ СТАРОГО ЯРЛЫКА ?s=) ===
const POS_UNLINKED_KEYS_STORAGE_KEY = "pos_unlinked_keys";
const POS_UNLINKED_KEYS_MAX = 10;

function readUnlinkedStoreKeys_() {
  try {
    const raw = localStorage.getItem(POS_UNLINKED_KEYS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((k) => String(k || "").trim())
      .filter(Boolean)
      .slice(-POS_UNLINKED_KEYS_MAX);
  } catch (e) {
    return [];
  }
}

function writeUnlinkedStoreKeys_(keys) {
  try {
    const clean = [];
    const seen = new Set();
    (Array.isArray(keys) ? keys : []).forEach((k) => {
      const s = String(k || "").trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        clean.push(s);
      }
    });
    const trimmed = clean.slice(-POS_UNLINKED_KEYS_MAX);
    if (trimmed.length === 0) {
      localStorage.removeItem(POS_UNLINKED_KEYS_STORAGE_KEY);
    } else {
      window.safeLocalStorageSet(
        POS_UNLINKED_KEYS_STORAGE_KEY,
        JSON.stringify(trimmed),
        { critical: true },
      );
    }
    return trimmed;
  } catch (e) {
    return [];
  }
}

function isStoreKeyUnlinked_(apiKey) {
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey) return false;
  return readUnlinkedStoreKeys_().includes(cleanKey);
}

function addUnlinkedStoreKey_(apiKey) {
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey) return;
  const list = readUnlinkedStoreKeys_().filter((k) => k !== cleanKey);
  list.push(cleanKey);
  writeUnlinkedStoreKeys_(list);
}

function removeUnlinkedStoreKey_(apiKey) {
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey) return;
  const list = readUnlinkedStoreKeys_();
  const next = list.filter((k) => k !== cleanKey);
  if (next.length !== list.length) {
    writeUnlinkedStoreKeys_(next);
  }
}

// 1. Читаем адресную строку и режим запуска (обычный браузер vs установленный ярлык)
const isStandaloneApp =
  (window.matchMedia &&
    window.matchMedia("(display-mode: standalone)").matches) ||
  window.navigator.standalone === true;
window._isStandaloneMode = isStandaloneApp;

const urlParams = new URLSearchParams(window.location.search);
const langParam = (
  urlParams.get("lang") ||
  window._pendingLangParam ||
  ""
)
  .trim()
  .toLowerCase();
const themeParam = (
  urlParams.get("theme") ||
  window._pendingThemeParam ||
  ""
)
  .trim()
  .toLowerCase();
if (themeParam === "light" || themeParam === "dark") {
  let existingSavedThemeEarly = "";
  try {
    const rawSavedT = String(localStorage.getItem("pos_theme") || "")
      .trim()
      .toLowerCase();
    if (rawSavedT === "light" || rawSavedT === "dark") {
      existingSavedThemeEarly = rawSavedT;
    }
  } catch (e) {}
  if (!isStandaloneApp || !existingSavedThemeEarly) {
    window.safeLocalStorageSet("pos_theme", themeParam);
  }
}
window._initialInstallStepParam = (urlParams.get("step") || "").trim().toLowerCase();
const rawUrlJoinKey = urlParams.get("k");
const rawUrlStoreKey = urlParams.get("s");
let existingStoredApiKey = "";
let existingStoredJoinKey = "";
try {
  existingStoredApiKey = String(
    localStorage.getItem("CLIENT_API_KEY") || "",
  ).trim();
  existingStoredJoinKey = String(
    localStorage.getItem("STAFF_JOIN_KEY") || "",
  ).trim();
} catch (storageInitErr) {}

const cleanUrlJoinKey = String(
  window._pendingJoinKey || rawUrlJoinKey || "",
).trim();
const isSameCachedStaffJoin = Boolean(
  cleanUrlJoinKey &&
    existingStoredApiKey &&
    existingStoredJoinKey &&
    existingStoredJoinKey === cleanUrlJoinKey,
);

// Если приложение открыто как установленный ярлык (ключ уже в localStorage) ИЛИ
// в обычном браузере по той же ссылке ?k=..., что уже привязана к устройству —
// не блокируем запуск сетевым resolveJoinKey, стартуем мгновенно из кэша
if (window._pendingJoinKey) {
  if ((isStandaloneApp && existingStoredApiKey) || isSameCachedStaffJoin) {
    window._pendingJoinKey = "";
    if (document.documentElement) {
      document.documentElement.classList.remove("is-joining");
    }
  } else if (document.documentElement) {
    document.documentElement.classList.add("is-joining");
  }
} else if (rawUrlJoinKey && String(rawUrlJoinKey).trim()) {
  if ((!isStandaloneApp || !existingStoredApiKey) && !isSameCachedStaffJoin) {
    window._pendingJoinKey = String(rawUrlJoinKey).trim();
    if (document.documentElement) {
      document.documentElement.classList.add("is-joining");
    }
  }
}

// Отдельная обработка ?s= (ключ магазина из Установщика; НЕ путать с ?k=!)
if (!window._pendingJoinKey && !cleanUrlJoinKey) {
  const cleanUrlStoreKey = String(
    window._pendingStoreKey || rawUrlStoreKey || "",
  ).trim();
  if (cleanUrlStoreKey) {
    if (
      isStandaloneApp &&
      (existingStoredApiKey || isStoreKeyUnlinked_(cleanUrlStoreKey))
    ) {
      window._pendingStoreKey = "";
      if (document.documentElement) {
        document.documentElement.classList.remove("is-joining");
      }
      try {
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
      } catch (e) {}
    } else {
      window._pendingStoreKey = cleanUrlStoreKey;
      if (document.documentElement) {
        document.documentElement.classList.add("is-joining");
      }
    }
  }
}

// ОФИЦИАЛЬНО ОБЪЯВЛЯЕМ ПЕРЕМЕННУЮ РАНЬШЕ ВСЕХ
let currentLang;

// 2. Язык: в установленной иконке PWA (standalone) приоритет у localStorage.pos_lang,
//    а в обычном браузере ?lang= применяется один раз, сохраняется в localStorage и стирается из URL.
let savedInitLang = "";
try {
  const rawSavedInitLang = String(localStorage.getItem("pos_lang") || "")
    .trim()
    .toLowerCase();
  if (rawSavedInitLang === "kz" || rawSavedInitLang === "ru") {
    savedInitLang = rawSavedInitLang;
  }
} catch (e) {}

if (isStandaloneApp) {
  if (savedInitLang) {
    currentLang = savedInitLang;
  } else if (langParam === "kz" || langParam === "ru") {
    currentLang = langParam;
    window.safeLocalStorageSet("pos_lang", langParam);
  } else {
    currentLang = "ru";
  }
} else if (langParam === "kz" || langParam === "ru") {
  currentLang = langParam;
  window.safeLocalStorageSet("pos_lang", langParam);
} else {
  currentLang = savedInitLang || "ru";
}
window.appCurrentLang = currentLang;

// Однократно применяем и сразу удаляем ?lang= и ?theme= из URL (чтобы они не запекались в ярлыки и закладки);
// в standalone также очищаем ?k=..., а в обычном браузере оставляем ?k= / ?s= (на iOS для «На экран "Домой"»).
if (urlParams.has("k")) {
  if (isStandaloneApp) {
    try {
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (e) {}
  } else if (urlParams.has("lang") || urlParams.has("theme")) {
    try {
      const cleanKUrl = new URL(window.location.href);
      cleanKUrl.searchParams.delete("lang");
      cleanKUrl.searchParams.delete("theme");
      const nextKSearch = cleanKUrl.searchParams.toString();
      window.history.replaceState(
        {},
        document.title,
        cleanKUrl.pathname + (nextKSearch ? "?" + nextKSearch : "") + cleanKUrl.hash,
      );
    } catch (e) {}
  }
} else if (urlParams.has("s")) {
  if (urlParams.has("lang") || urlParams.has("theme")) {
    try {
      const cleanSUrl = new URL(window.location.href);
      cleanSUrl.searchParams.delete("lang");
      cleanSUrl.searchParams.delete("theme");
      const nextSSearch = cleanSUrl.searchParams.toString();
      window.history.replaceState(
        {},
        document.title,
        cleanSUrl.pathname + (nextSSearch ? "?" + nextSSearch : "") + cleanSUrl.hash,
      );
    } catch (e) {}
  }
} else if (
  (urlParams.has("lang") || urlParams.has("theme")) &&
  !urlParams.has("step")
) {
  try {
    const cleanPrefUrl = new URL(window.location.href);
    cleanPrefUrl.searchParams.delete("lang");
    cleanPrefUrl.searchParams.delete("theme");
    const nextPrefSearch = cleanPrefUrl.searchParams.toString();
    window.history.replaceState(
      {},
      document.title,
      cleanPrefUrl.pathname +
        (nextPrefSearch ? "?" + nextPrefSearch : "") +
        cleanPrefUrl.hash,
    );
  } catch (e) {}
}

// === ХЕЛПЕРЫ СЕССИИ И ССЫЛКИ СОТРУДНИКА ===
window.getSessionToken = function () {
  return localStorage.getItem("session_token") || "";
};

window.getStaffJoinKey = function () {
  try {
    return String(localStorage.getItem("STAFF_JOIN_KEY") || "").trim();
  } catch (e) {
    return "";
  }
};

function setPosAuthLocked_(locked) {
  if (document.documentElement) {
    document.documentElement.classList.toggle(
      "pos-auth-locked",
      Boolean(locked),
    );
  }
}

function clearPosCartDraftStorage_() {
  const draftKeys = ["pos_cart_draft", "cart_draft", "pos_cart", "cart"];
  draftKeys.forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
    try {
      sessionStorage.removeItem(k);
    } catch (e) {}
  });
}

function closeAllPosModalsForSessionReset_() {
  if (typeof window.stopSharedQuaggaScanner === "function") {
    try {
      window.stopSharedQuaggaScanner();
    } catch (e) {}
  }
  if (typeof cancelTx === "function") {
    try {
      cancelTx();
    } catch (e) {}
  }
  if (typeof closeContextHelpViewer === "function") {
    try {
      closeContextHelpViewer();
    } catch (e) {}
  }
  if (typeof closeSheet === "function") {
    try {
      closeSheet();
    } catch (e) {}
  }

  if (typeof closeAndroidPwaProgressModal_ === "function") {
    try {
      closeAndroidPwaProgressModal_();
    } catch (e) {}
  }
  if (typeof closeGooglePermsGuideModal_ === "function") {
    try {
      closeGooglePermsGuideModal_();
    } catch (e) {}
  }

  const staticModalIds = [
    "receipt-modal",
    "report-modal",
    "settings-modal",
    "android-pwa-progress-modal",
    "google-perms-guide-modal",
    "item-menu-modal",
    "fullscreen-photo",
    "income-modal",
    "export-modal",
    "kaspi-modal",
    "kaspi-price-import-modal",
    "kpiItemPickerOverlay",
    "drive-base-modal",
    "deep-restore-modal",
    "folder-recover-modal",
    "pos-scanner-modal",
    "smartMapperContainer",
    "sheet-overlay",
    "category-action-menu-modal",
    "category-markup-modal",
    "category-rename-modal",
    "bulk-category-modal",
    "bulk-kaspi-modal",
    "custom-prompt-modal",
    "supplier-fullscreen-modal",
    "modal-quick-edit",
    "newTemplateModal",
    "tokenizer-overlay",
  ];
  staticModalIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  });

  if (typeof window._closeIosExcelDownloadModalForReset_ === "function") {
    try {
      window._closeIosExcelDownloadModalForReset_();
    } catch (e) {}
  }

  const dynamicModalIds = [
    "quickEditModal",
    "context-help-modal",
    "context-help-viewer",
    "custom-help-modal",
    "kaspiDictModal",
    "kaspiManualConstModal",
    "complexColsOverlay",
    "sheet-selector-overlay",
    "header-row-picker-overlay",
    "col-config-modal",
    "layout-supplier-picker-overlay",
    "kaspi-export-warn-overlay",
    "kaspi-notice-overlay",
    "editorMainModal",
    "editorFieldModal",
    "ios-excel-download-modal",
  ];
  dynamicModalIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });

  window._isProcessingInvoiceFile = false;
  window._isLayoutPreviewOpen = false;
  window._activeLayoutPreviewCancel = null;

  if (document.documentElement) {
    document.documentElement.classList.remove("lock");
  }
  if (document.body) {
    document.body.classList.remove("lock");
  }
  if (typeof Swal !== "undefined" && Swal && typeof Swal.close === "function") {
    try {
      Swal.close();
    } catch (e) {}
  }
}

function resetPosSessionWorkspace_() {
  if (typeof cart !== "undefined") {
    cart = [];
  }
  if (typeof pendingMethod !== "undefined") {
    pendingMethod = null;
  }
  if (typeof currentCategory !== "undefined") {
    currentCategory = "all";
  }
  if (typeof window.exitBulkSelectMode === "function") {
    try {
      window.exitBulkSelectMode(true);
    } catch (e) {}
  }
  clearPosCartDraftStorage_();
  closeAllPosModalsForSessionReset_();

  const sb = document.getElementById("sb");
  if (sb) {
    sb.value = "";
    sb.classList.remove("has-value");
    try {
      sb.blur();
    } catch (e) {}
  }
  const clearBtn = document.getElementById("clear-search");
  if (clearBtn) clearBtn.style.display = "none";
  const scanBtn = document.getElementById("btn-pos-scan");
  if (scanBtn) scanBtn.style.display = "flex";

  if (typeof sm === "function") {
    try {
      sm("sale", { skipCartUpdate: true });
    } catch (e) {}
  } else if (typeof mode !== "undefined") {
    mode = "sale";
  }

  if (typeof update === "function") {
    try {
      update();
    } catch (e) {}
  } else {
    const cartListEl = document.getElementById("cart-list");
    if (cartListEl) cartListEl.innerHTML = "";
    const taEl = document.getElementById("ta");
    if (taEl) taEl.innerText = "0 ₸";
  }
}

window.clearAllStoreBindingData = function () {
  setPosAuthLocked_(true);
  resetPosSessionWorkspace_();
  if (typeof window.stopSharedQuaggaScanner === "function") {
    window.stopSharedQuaggaScanner();
  }
  if (typeof stopBackgroundPulse === "function") {
    stopBackgroundPulse();
  }
  if (window._pinBlockInterval) {
    clearInterval(window._pinBlockInterval);
    window._pinBlockInterval = null;
  }

  currentUser = null;
  db = [];
  staffList = [];
  cart = [];
  window.suppliers = [];
  window.suppliersList = [];
  photoSessionEpoch++;
  photoRamCache.clear();
  pendingPhotoOps.clear();
  photoOpSeq.clear();
  selectedItemId = null;
  tempBase64 = null;
  failedAttempts = 0;
  blockUntil = 0;
  window._pendingJoinKey = "";
  window._staffJoinKeyEpoch = (window._staffJoinKeyEpoch || 0) + 1;
  window._userSessionEpoch = (window._userSessionEpoch || 0) + 1;
  window._reportRenderSeq = (window._reportRenderSeq || 0) + 1;
  if (typeof abortPosDataLoad_ === "function") {
    abortPosDataLoad_();
  }
  if (typeof resetItemLongPressState_ === "function") {
    resetItemLongPressState_();
  }
  if (typeof abortTodayReportPreload_ === "function") {
    abortTodayReportPreload_();
  }
  const catalogElClear = document.getElementById("catalog");
  if (catalogElClear) catalogElClear.innerHTML = "";
  window._activeShiftTotalsRam = null;
  window._lastTodayReportPreloadAt = 0;
  window._lastTodayReportPreloadScope = "";
  window._currentStaffJoinKey = "";
  window._currentStaffJoinKeyApiKey = "";
  window._lastSyncWarning = null;
  if (typeof window.resetDriveBaseCache === "function") {
    window.resetDriveBaseCache();
  }
  if (typeof resetReportModalDom_ === "function") {
    resetReportModalDom_(true);
  }
  if (typeof renderBottomTotalsDom_ === "function") {
    renderBottomTotalsDom_(createEmptyTotalsObj_());
  }
  window._activeSessionSecuredPin = "";
  window._silentReauthPromise = null;
  CLIENT_API_KEY = "";

  const keysToClear = [
    "CLIENT_API_KEY",
    "STAFF_JOIN_KEY",
    "session_token",
    "DRIVE_DATA",
    "offline_user",
    "offline_pin",
    "offline_pins_map",
    "offlineQueue",
    "user_role",
    "user_uid",
    "db_cache",
    "db_timestamp",
    "db_catalog_sig",
    "kaspiTemplatesCache",
    "suppliersCache",
    "suppliers_cache",
    "staff_cache",
    "logistics_blocks_cache",
    "logistics_markers_cache",
    "pos_fails",
    "pos_block",
    "pos_block_source",
    "pos_pin_logged_in_once",
    "pos_show_default_pin_hint",
  ];
  keysToClear.forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  });
  try {
    Object.keys(localStorage).forEach((k) => {
      if (
        k.startsWith("report_") ||
        k.startsWith("totals_cache_") ||
        k.startsWith("shift_totals_") ||
        k.startsWith("kaspi_enabled")
      ) {
        localStorage.removeItem(k);
      }
    });
  } catch (e) {}
  try {
    sessionStorage.clear();
  } catch (e) {}

  window.kaspiEnabled = undefined;
  window.kaspiTemplatesList = [];
  window.kaspiTemplatesLoaded = false;
  window.kaspiTemplateCache = {};

  if (document.documentElement) {
    document.documentElement.classList.remove("is-joining");
    document.documentElement.classList.remove("has-saved-store");
  }
  if (window._staffInstallState) {
    window._staffInstallState.active = false;
  }
  if (typeof syncAndroidPwaInstallUi_ === "function") {
    syncAndroidPwaInstallUi_();
  }
};

window.handleStaffKeyRevoked = function (serverMessage) {
  if (window._handlingStaffKeyRevoked) return;
  window._handlingStaffKeyRevoked = true;
  try {
    window.clearAllStoreBindingData();

    [
      "settings-modal",
      "report-modal",
      "item-menu-modal",
      "receipt-modal",
      "income-modal",
      "drive-base-modal",
      "kaspi-modal",
      "pin-screen",
      "staff-install-screen",
      "google-screen",
      "cashier-info",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = "none";
    });

    if (typeof clearPin === "function") clearPin();

    if (typeof showJoinErrorState === "function") {
      showJoinErrorState("staff_key_revoked_title", "staff_key_revoked_desc", {
        icon: "🔒",
        forceGoogleOnly: true,
      });
    } else {
      const dict =
        (typeof translations !== "undefined" &&
          (translations[currentLang] || translations.ru)) ||
        {};
      alert(
        dict.staff_key_revoked_desc ||
          serverMessage ||
          "Ссылка магазина была обновлена. Запросите новую ссылку у менеджера.",
      );
      clearStaffBindingAndReloadToGoogle();
    }
  } finally {
    setTimeout(() => {
      window._handlingStaffKeyRevoked = false;
    }, 1500);
  }
};

function disableGoogleAutoSelectSafe_() {
  try {
    if (
      typeof google !== "undefined" &&
      google &&
      google.accounts &&
      google.accounts.id &&
      typeof google.accounts.id.disableAutoSelect === "function"
    ) {
      google.accounts.id.disableAutoSelect();
    }
  } catch (e) {}
}

function getCleanAppRootUrl_() {
  try {
    if (window.location.origin && window.location.origin !== "null") {
      const p = window.location.pathname || "/";
      if (p === "/" || p === "/index.html") {
        return window.location.origin + "/";
      }
      return window.location.origin + p;
    }
  } catch (e) {}
  return window.location.href.split("?")[0].split("#")[0];
}

const GOOGLE_SCREEN_NOTICE_SESSION_KEY = "tc_google_screen_notice";
window._googleScreenNoticeState = window._googleScreenNoticeState || {
  key: "",
  params: null,
  tone: "warn",
};

function renderGoogleScreenNotice_() {
  const el = document.getElementById("google-screen-notice");
  if (!el) return;
  const st = window._googleScreenNoticeState;
  if (!st || !st.key) {
    el.style.display = "none";
    el.textContent = "";
    el.classList.remove("is-info");
    return;
  }
  const lang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const dict =
    (typeof translations !== "undefined" &&
      (translations[lang === "kz" ? "kz" : "ru"] || translations.ru)) ||
    {};
  let text = dict[st.key] || "";
  if (st.params && typeof st.params === "object") {
    Object.keys(st.params).forEach((pKey) => {
      text = text.replace(
        new RegExp("\\{" + pKey + "\\}", "g"),
        String(st.params[pKey] || ""),
      );
    });
  }
  if (!text) {
    el.style.display = "none";
    el.textContent = "";
    return;
  }
  el.classList.toggle("is-info", st.tone === "info");
  el.textContent = text;
  el.style.display = "block";
}

window.setGoogleScreenNotice_ = function (key, params = null, tone = "warn") {
  window._googleScreenNoticeState = {
    key: String(key || "").trim(),
    params: params && typeof params === "object" ? params : null,
    tone: tone === "info" ? "info" : "warn",
  };
  renderGoogleScreenNotice_();
};

function isInvalidStoreBindingError_(res) {
  if (!res || typeof res !== "object") return false;
  if (res.success === true || res.status === "success") return false;
  const errStr = String(res.error || "").trim();
  const msgStr = String(res.message || "").trim();
  const combined = (errStr + " " + msgStr).trim();
  if (!combined) return false;
  // Заблокированный магазин (TENANT_BLOCKED) НЕ сбрасывает локальную привязку устройства
  if (/\bTENANT_BLOCKED\b/i.test(combined)) return false;
  if (
    /\b(INVALID_API_KEY|API_KEY_MISSING|TENANT_NOT_FOUND)\b/i.test(combined)
  ) {
    return true;
  }
  if (/База клиента не найдена/i.test(combined)) {
    return true;
  }
  if (
    /No item with the given ID could be found|Документ с указанным идентификатором не найден/i.test(
      combined,
    )
  ) {
    return true;
  }
  return false;
}

window.handleInvalidStoreBinding = function (
  noticeKey = "auth_notice_invalid_binding",
) {
  if (window._handlingInvalidStoreBinding) return;
  window._handlingInvalidStoreBinding = true;
  try {
    if (typeof window.clearAllStoreBindingData === "function") {
      window.clearAllStoreBindingData();
    }
    disableGoogleAutoSelectSafe_();
    window._pendingLoginHintEmail = "";
    window._pendingSwitchAccountEmail = "";

    [
      "settings-modal",
      "report-modal",
      "item-menu-modal",
      "receipt-modal",
      "income-modal",
      "drive-base-modal",
      "kaspi-modal",
      "export-modal",
      "deep-restore-modal",
      "pin-screen",
      "staff-install-screen",
      "join-screen",
      "cashier-info",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = "none";
    });

    if (window._staffInstallState) {
      window._staffInstallState.active = false;
    }
    if (typeof clearPin === "function") clearPin();

    try {
      if (window.location.search || window.location.hash) {
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
      }
    } catch (e) {}

    if (document.documentElement) {
      document.documentElement.classList.remove("has-saved-store");
    }
    const googleScreen = document.getElementById("google-screen");
    const loginBtn = document.getElementById("login-btn");
    if (googleScreen && loginBtn) {
      googleScreen.style.display = "flex";
      window.setGoogleScreenNotice_(noticeKey, null, "warn");
      if (typeof syncGoogleScreenControls_ === "function") {
        syncGoogleScreenControls_();
      }
      if (!window.tokenClient && typeof initGoogleAuth === "function") {
        initGoogleAuth();
      }
    } else {
      try {
        sessionStorage.setItem(
          GOOGLE_SCREEN_NOTICE_SESSION_KEY,
          JSON.stringify({ key: noticeKey, tone: "warn" }),
        );
      } catch (e) {}
      window.location.replace(getCleanAppRootUrl_());
    }
  } finally {
    setTimeout(() => {
      window._handlingInvalidStoreBinding = false;
    }, 1500);
  }
};

window.handleAuthExpired = function (serverMessage) {
  if (window._handlingAuthExpired) return;
  window._handlingAuthExpired = true;
  try {
    setPosAuthLocked_(true);
    currentUser = null;
    resetPosSessionWorkspace_();
    window._staffJoinKeyEpoch = (window._staffJoinKeyEpoch || 0) + 1;
    window._userSessionEpoch = (window._userSessionEpoch || 0) + 1;
    window._reportRenderSeq = (window._reportRenderSeq || 0) + 1;
    if (typeof abortTodayReportPreload_ === "function") {
      abortTodayReportPreload_();
    }
    window._activeShiftTotalsRam = null;
    window._lastTodayReportPreloadAt = 0;
    window._lastTodayReportPreloadScope = "";
    window._currentStaffJoinKey = "";
    window._currentStaffJoinKeyApiKey = "";
    if (typeof window.resetDriveBaseCache === "function") {
      window.resetDriveBaseCache();
    }
    if (typeof resetReportModalDom_ === "function") {
      resetReportModalDom_(true);
    }
    if (typeof renderBottomTotalsDom_ === "function") {
      renderBottomTotalsDom_(createEmptyTotalsObj_());
    }
    const staffGroupEl = document.getElementById("settings-staff-access-group");
    if (staffGroupEl) staffGroupEl.style.display = "none";
    const staffLinkInp = document.getElementById("staff-join-link-input");
    if (staffLinkInp) staffLinkInp.value = "";
    localStorage.removeItem("session_token");
    localStorage.removeItem("user_role");
    localStorage.removeItem("user_uid");
    localStorage.removeItem("DRIVE_DATA");
    if (typeof abortPosDataLoad_ === "function") {
      abortPosDataLoad_();
    }
    if (typeof resetItemLongPressState_ === "function") {
      resetItemLongPressState_();
    }
    if (typeof stopBackgroundPulse === "function") {
      stopBackgroundPulse();
    }
    if (typeof syncAndroidPwaInstallUi_ === "function") {
      syncAndroidPwaInstallUi_();
    }
    const badge = document.getElementById("cashier-info");
    if (badge) badge.style.display = "none";
    const pinScreen = document.getElementById("pin-screen");
    if (pinScreen) pinScreen.style.display = "flex";
    if (typeof syncPinDefaultHint_ === "function") syncPinDefaultHint_();
    if (typeof clearPin === "function") clearPin();
    const errEl = document.getElementById("login-error");
    if (errEl) {
      errEl.innerText =
        serverMessage || "Сессия истекла. Введите ПИН-код повторно.";
      errEl.style.color = "var(--accent-yellow)";
      errEl.style.visibility = "visible";
    }
  } finally {
    setTimeout(() => {
      window._handlingAuthExpired = false;
    }, 1500);
  }
};

// === БРОНИРОВАННЫЙ ДВИЖОК ЗАПРОСОВ (smartFetch) ===
window.smartFetch = async function (url, payload, cacheKey, maxRetries = 3) {
  const TIMEOUT_MS = 30000; // Ждем максимум 30 секунд на одну попытку
  const NO_SESSION_ACTIONS = new Set([
    "check_status",
    "checkLicense",
    "createTenant",
    "verifyPin",
    "emergency_relink",
    "resolveJoinKey",
  ]);
  const NO_CACHE_ACTIONS = new Set([
    "database_clear",
    "database_restore",
    "smart_merge",
    "delete_photo",
    "upload_photo",
    "income",
    "batch_sync",
    "update_bulk_prices",
    "bulk_markup",
    "batch_update_items",
    "rename_category",
    "saveKaspiTemplate",
    "deleteKaspiTemplate",
    "updateKaspiMemory",
    "markKaspiExportedBackend",
    "revertKaspiExportBackend",
    "silentUpdateAttributesBackend",
    "getKaspiPriceImportDataBackend",
    "syncKaspiPriceListBackend",
    "emergency_relink",
    "createTenant",
    "recoverFolder",
    "resolveJoinKey",
    "getJoinKey",
    "regenerateJoinKey",
    "getShipmentsIndex",
  ]);

  const normalizedCacheKey =
    typeof cacheKey === "string" &&
    cacheKey.trim() !== "" &&
    cacheKey.trim() !== "undefined" &&
    cacheKey.trim() !== "null"
      ? cacheKey.trim()
      : "";

  const extractAction = (targetUrl, reqPayload) => {
    const actions = [];
    // 1. Проверяем action из объекта payload или распарсенного body (для POST)
    if (reqPayload && typeof reqPayload === "object") {
      if (reqPayload.action) actions.push(String(reqPayload.action).trim());
      if (typeof reqPayload.body === "string") {
        try {
          const parsedBody = JSON.parse(reqPayload.body);
          if (parsedBody && parsedBody.action) {
            actions.push(String(parsedBody.action).trim());
          }
        } catch (e) {}
      } else if (reqPayload.body && typeof reqPayload.body === "object" && reqPayload.body.action) {
        actions.push(String(reqPayload.body.action).trim());
      }
    } else if (typeof reqPayload === "string") {
      try {
        const parsedPayload = JSON.parse(reqPayload);
        if (parsedPayload && parsedPayload.action) {
          actions.push(String(parsedPayload.action).trim());
        }
      } catch (e) {}
    }

    // 2. Проверяем action из query-параметров URL
    if (typeof targetUrl === "string" && targetUrl) {
      try {
        const base =
          typeof window !== "undefined" && window.location
            ? window.location.href
            : "https://localhost";
        const parsedUrl = new URL(targetUrl, base);
        const urlAction = parsedUrl.searchParams.get("action");
        if (urlAction) actions.push(String(urlAction).trim());
      } catch (e) {}
    }
    return actions;
  };

  const detectedActions = extractAction(url, payload);
  const actionName = detectedActions[0] || "";
  const isNoCacheAction = detectedActions.some((act) =>
    NO_CACHE_ACTIONS.has(act),
  );
  const canUseCache = Boolean(normalizedCacheKey) && !isNoCacheAction;

  // Автоматически подмешиваем session_token и join_key (для устройств сотрудников) во все POST-запросы через smartFetch
  let finalPayload = payload;
  const needsSession = !detectedActions.some((act) =>
    NO_SESSION_ACTIONS.has(act),
  );
  if (
    needsSession &&
    !window.getSessionToken() &&
    typeof currentUser !== "undefined" &&
    currentUser &&
    navigator.onLine &&
    typeof window.ensureSilentSessionReauth === "function"
  ) {
    await window.ensureSilentSessionReauth(false);
  }
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const patch = {};
    if (needsSession) {
      const sessTok = window.getSessionToken();
      if (sessTok && !payload.session_token) {
        patch.session_token = sessTok;
      }
    }
    const skipJoinKeyActions = new Set([
      "resolveJoinKey",
      "check_status",
      "createTenant",
    ]);
    const shouldAttachJoinKey = !detectedActions.some((act) =>
      skipJoinKeyActions.has(act),
    );
    if (shouldAttachJoinKey && !payload.join_key && !payload.joinKey) {
      const staffJk = window.getStaffJoinKey();
      if (staffJk) {
        patch.join_key = staffJk;
      }
    }
    if (Object.keys(patch).length > 0) {
      finalPayload = Object.assign({}, payload, patch);
    }
  }

  let silentReauthRetried = false;
  for (let i = 0; i < maxRetries; i++) {
    // Создаем контроллер для прерывания зависших запросов
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(finalPayload),
        redirect: "follow",
        signal: controller.signal, // Привязываем контроллер
      });

      clearTimeout(timeoutId); // Если успели вовремя - отменяем таймер смерти

      // 1. Читаем ответ
      const text = await response.text();

      // 2. Защита от бага Гугла
      if (text.trim().startsWith("<")) {
        throw new Error("Сервер вернул HTML вместо JSON (Ошибка Google)");
      }

      // 3. Парсим данные
      const data = JSON.parse(text);

      // 3.4. При отзыве ссылки магазина немедленно сбрасываем привязку устройства сотрудника
      if (data && data.error === "STAFF_KEY_REVOKED") {
        window.handleStaffKeyRevoked(data.message);
        return data;
      }

      // 3.45. При удалённой/несуществующей базе автоматически сбрасываем привязку
      if (isInvalidStoreBindingError_(data)) {
        window.handleInvalidStoreBinding("auth_notice_invalid_binding");
        return data;
      }

      // 3.5. При истёкшей/отсутствующей сессии сначала пробуем тихую реавторизацию
      if (data && data.error === "AUTH_EXPIRED") {
        if (
          needsSession &&
          !silentReauthRetried &&
          typeof window.ensureSilentSessionReauth === "function"
        ) {
          silentReauthRetried = true;
          const reauth = await window.ensureSilentSessionReauth(true);
          if (reauth && reauth.ok && reauth.token) {
            if (
              finalPayload &&
              typeof finalPayload === "object" &&
              !Array.isArray(finalPayload)
            ) {
              finalPayload = Object.assign({}, finalPayload, {
                session_token: reauth.token,
              });
            }
            i = Math.max(-1, i - 1);
            continue;
          }
          if (reauth && (reauth.reason === "network" || reauth.reason === "offline")) {
            return null;
          }
        }
        window.handleAuthExpired(data.message);
        return data;
      }

      // 4. Успех! Тихо сохраняем в кэш только при валидном cacheKey и не-деструктивном action
      if (canUseCache && data && data.success) {
        window.safeLocalStorageSet(normalizedCacheKey, text);
      }

      return data;
    } catch (error) {
      clearTimeout(timeoutId);
      const isTimeout = error.name === "AbortError";
      console.warn(
        `Попытка ${i + 1} из ${maxRetries} для ${actionName || "request"} не удалась:`,
        isTimeout ? "Превышено время ожидания сервера" : error.message,
      );

      // Ждем 500мс перед новой попыткой
      if (i < maxRetries - 1) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  }

  // === ПЛАН Б: ИНТЕРНЕТ ИЛИ ГУГЛ УПАЛ, ДОСТАЕМ ИЗ КЭША (ЕСЛИ РАЗРЕШЕНО) ===
  if (!canUseCache) {
    return null;
  }

  console.warn(
    `Достаем данные для ${actionName || normalizedCacheKey} из локального кэша.`,
  );
  const cachedText = localStorage.getItem(normalizedCacheKey);

  if (cachedText) {
    try {
      return JSON.parse(cachedText);
    } catch (e) {
      console.error("Ошибка чтения кэша", e);
    }
  }

  return null; // Отдаем пустоту
};

// =======================================================
// 🚚 ПАКЕТНАЯ ОТПРАВКА И ОФЛАЙН-ОЧЕРЕДЬ (QUEUE MANAGER)
// =======================================================

function generateOfflineQueueId_() {
  return (
    "Q-" +
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 10).toUpperCase()
  );
}

function getOfflineQueueItemKey_(task) {
  if (!task || typeof task !== "object") return "";
  return String(
    task.queue_id || task.tx_id || task.fingerprint || task.id || "",
  ).trim();
}

// 1. Функция добавления любой задачи в кузов (очередь)
window.addToOfflineQueue = function (task) {
  let queue = [];
  try {
    queue = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
    if (!Array.isArray(queue)) queue = [];
  } catch (e) {
    queue = [];
  }
  const queuedTask =
    task && typeof task === "object"
      ? Object.assign(
          {},
          task,
          task.queue_id ? {} : { queue_id: generateOfflineQueueId_() },
        )
      : task;
  queue.push(queuedTask);
  window.safeLocalStorageSet("offlineQueue", JSON.stringify(queue), {
    critical: true,
  });

  window.updateQueueBadge(); // Обновляем красную шестеренку на экране

  // Мгновенно перерисовываем нижнюю панель оплат синхронно (онлайн и офлайн)
  if (
    queuedTask &&
    typeof queuedTask === "object" &&
    (queuedTask.tx_type === "sale" ||
      queuedTask.tx_type === "return" ||
      queuedTask.tx_type === "refund" ||
      Array.isArray(queuedTask.cart))
  ) {
    window._lastLocalPosTxAt = Date.now();
    if (typeof window.recomputeAndRenderBottomTotals === "function") {
      window.recomputeAndRenderBottomTotals();
    }
  }

  // Если интернет есть — пытаемся сразу отправить пакет
  if (navigator.onLine) {
    window.syncOfflineQueue();
  }
};

// 2. Функция визуального счетчика (красная шестеренка)
window.updateQueueBadge = function () {
  let queue = [];
  try {
    queue = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
    if (!Array.isArray(queue)) queue = [];
  } catch (e) {
    queue = [];
  }
  const badge = document.getElementById("queue-counter");
  const settingsBtn = document.getElementById("btn-settings");

  if (badge && settingsBtn) {
    if (queue.length > 0) {
      badge.innerText = queue.length;
      badge.style.display = "inline-block";
      settingsBtn.style.background = "var(--bg-danger-dim)";
      settingsBtn.style.borderColor = "var(--accent-red)";
      settingsBtn.style.color = "var(--accent-red)";
    } else {
      badge.style.display = "none";
      settingsBtn.style.background = "var(--bg-panel)";
      settingsBtn.style.borderColor = "var(--border-light)";
      settingsBtn.style.color = "var(--text-main)";
    }
  }
};

// 3. Главная функция отправки "грузовика" на сервер
window.isSyncing = false; // Защита от двойной отправки (throttle)
window._activeBgSyncTasks = 0; // Счётчик активных фоновых задач для индикатора #sync-icon

window.beginBgSyncIndicator = function () {
  window._activeBgSyncTasks = (window._activeBgSyncTasks || 0) + 1;
  const badge = document.getElementById("sync-icon");
  if (badge) badge.classList.add("syncing-active");
};

window.endBgSyncIndicator = function () {
  window._activeBgSyncTasks = Math.max(0, (window._activeBgSyncTasks || 0) - 1);
  if (window._activeBgSyncTasks === 0) {
    const badge = document.getElementById("sync-icon");
    if (badge) badge.classList.remove("syncing-active");
  }
};

// === ТИХАЯ ФОНОВАЯ РЕАВТОРИЗАЦИЯ СЕССИИ (ПОСЛЕ ОФЛАЙН-ВХОДА / ИСТЕЧЕНИЯ ТОКЕНА) ===
window._activeSessionSecuredPin = "";
window._silentReauthPromise = null;

function resolveActiveSecuredPinForReauth() {
  if (window._activeSessionSecuredPin) {
    return String(window._activeSessionSecuredPin).trim();
  }
  const activeUid =
    typeof currentUser !== "undefined" && currentUser && currentUser.uid
      ? String(currentUser.uid)
      : "";
  try {
    const rawUser = localStorage.getItem("offline_user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (
        parsed &&
        parsed.secured_pin &&
        (!activeUid || String(parsed.uid || "") === activeUid)
      ) {
        return String(parsed.secured_pin).trim();
      }
    }
  } catch (e) {}
  try {
    const rawMap = localStorage.getItem("offline_pins_map");
    if (rawMap && activeUid) {
      const pinsMap = JSON.parse(rawMap);
      if (pinsMap && typeof pinsMap === "object") {
        const vals = Object.values(pinsMap);
        const match = vals.find(
          (u) => u && String(u.uid || "") === activeUid && u.secured_pin,
        );
        if (match && match.secured_pin) {
          return String(match.secured_pin).trim();
        }
      }
    }
  } catch (e) {}
  return "";
}

window.ensureSilentSessionReauth = async function (force = false) {
  if (!navigator.onLine) {
    return { ok: false, reason: "offline" };
  }
  const existingToken = window.getSessionToken();
  if (!force && existingToken) {
    return { ok: true, token: existingToken };
  }
  if (window._silentReauthPromise) {
    return window._silentReauthPromise;
  }

  const securedPin = resolveActiveSecuredPinForReauth();
  let activeApiKey = "";
  try {
    activeApiKey = String(
      localStorage.getItem("CLIENT_API_KEY") ||
        (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
    ).trim();
  } catch (e) {
    activeApiKey =
      typeof CLIENT_API_KEY !== "undefined"
        ? String(CLIENT_API_KEY).trim()
        : "";
  }

  if (!securedPin || !activeApiKey) {
    return { ok: false, reason: "no_pin" };
  }

  window._silentReauthPromise = (async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    try {
      const verifyPayload = {
        api_key: activeApiKey,
        action: "verifyPin",
        pin: securedPin,
      };
      const staffJoinKey = window.getStaffJoinKey();
      if (staffJoinKey) {
        verifyPayload.join_key = staffJoinKey;
      }

      const response = await fetch(APPS_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(verifyPayload),
        redirect: "follow",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const textRes = await response.text();
      if (textRes.trim().startsWith("<")) {
        return { ok: false, reason: "network" };
      }
      const res = JSON.parse(textRes);
      if (res && res.success && res.session_token) {
        window.safeLocalStorageSet("session_token", res.session_token, {
          critical: true,
        });
        if (res.driveData) {
          window.safeLocalStorageSet("DRIVE_DATA", JSON.stringify(res.driveData));
        }
        return { ok: true, token: res.session_token, user: res.user || null };
      }
      if (res && res.error === "STAFF_KEY_REVOKED") {
        window.handleStaffKeyRevoked(res.message);
        return { ok: false, reason: "revoked" };
      }
      if (isInvalidStoreBindingError_(res)) {
        window.handleInvalidStoreBinding("auth_notice_invalid_binding");
        return { ok: false, reason: "invalid_binding" };
      }
      return {
        ok: false,
        reason: "rejected",
        message: (res && (res.message || res.error)) || "",
      };
    } catch (err) {
      clearTimeout(timeoutId);
      console.warn("Тихая реавторизация не удалась (сеть/таймаут):", err);
      return { ok: false, reason: "network" };
    } finally {
      window._silentReauthPromise = null;
    }
  })();

  return window._silentReauthPromise;
};

window.syncOfflineQueue = async function () {
  if (window.isSyncing || !navigator.onLine) return;

  let queue = [];
  try {
    queue = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
    if (!Array.isArray(queue)) queue = [];
  } catch (e) {
    queue = [];
  }
  if (queue.length === 0) return;

  // Гарантируем наличие стабильного queue_id у каждого отправляемого элемента (включая старые записи)
  let assignedMissingIds = false;
  const sentTasks = queue.map((item) => {
    if (item && typeof item === "object" && !item.queue_id) {
      assignedMissingIds = true;
      return Object.assign({}, item, { queue_id: generateOfflineQueueId_() });
    }
    return item;
  });
  if (assignedMissingIds) {
    window.safeLocalStorageSet("offlineQueue", JSON.stringify(sentTasks), {
      critical: true,
    });
  }
  const sentKeySet = new Set(
    sentTasks.map((t) => getOfflineQueueItemKey_(t)).filter(Boolean),
  );

  window.isSyncing = true;
  window.beginBgSyncIndicator();

  const sendBatchRequest = async (token) => {
    const payload = {
      action: "batch_sync",
      api_key: CLIENT_API_KEY,
      session_token: token,
      tasks: sentTasks,
    };
    const staffJk = window.getStaffJoinKey();
    if (staffJk) {
      payload.join_key = staffJk;
    }

    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "Content-Type": "text/plain;charset=utf-8" },
    });

    const text = await res.text();
    if (text.trim().startsWith("<")) {
      throw new Error("Сервер вернул HTML вместо JSON. Гугл перегружен.");
    }
    return JSON.parse(text);
  };

  let shouldResyncNewItems = false;
  try {
    let sessTok = window.getSessionToken();
    if (!sessTok) {
      const reauth = await window.ensureSilentSessionReauth(false);
      if (!reauth || !reauth.ok || !reauth.token) {
        return;
      }
      sessTok = reauth.token;
    }

    let response = await sendBatchRequest(sessTok);

    if (response && response.error === "STAFF_KEY_REVOKED") {
      window.handleStaffKeyRevoked(response.message);
      return;
    }

    if (response && response.error === "AUTH_EXPIRED") {
      // Тихо обновляем session_token с сохранённым PIN и повторяем отправку без выброса на #pin-screen
      const reauth = await window.ensureSilentSessionReauth(true);
      if (reauth && reauth.ok && reauth.token) {
        response = await sendBatchRequest(reauth.token);
        if (response && response.error === "STAFF_KEY_REVOKED") {
          window.handleStaffKeyRevoked(response.message);
          return;
        }
      } else if (
        reauth &&
        (reauth.reason === "network" || reauth.reason === "offline")
      ) {
        // Очередь сохраняем, на #pin-screen не выкидываем
        return;
      }
    }

    if (response && response.error === "AUTH_EXPIRED") {
      // НЕ очищаем offlineQueue! После повторного ввода ПИН очередь досинхронизируется.
      window.handleAuthExpired(response.message);
      return;
    }

    if (response && response.success) {
      // Определяем, какие именно задачи реально приняты сервером
      const acceptedKeys = new Set();
      const acceptedTasks = [];
      if (Array.isArray(response.batch_results)) {
        const resultsByTxId = new Map();
        response.batch_results.forEach((entry) => {
          if (entry && entry.tx_id !== undefined && entry.tx_id !== null) {
            resultsByTxId.set(String(entry.tx_id).trim(), entry.result);
          }
        });
        sentTasks.forEach((task, idx) => {
          const positional = response.batch_results[idx];
          const taskRef = String(
            (task && (task.tx_id || task.fingerprint)) || "task_" + idx,
          ).trim();
          const resObj =
            positional &&
            (positional.tx_id === undefined ||
              String(positional.tx_id).trim() === taskRef)
              ? positional.result
              : resultsByTxId.has(taskRef)
                ? resultsByTxId.get(taskRef)
                : positional
                  ? positional.result
                  : null;
          const isTaskAccepted = Boolean(
            resObj &&
              (resObj.success === true ||
                (resObj.status === "success" &&
                  resObj.success !== false &&
                  !resObj.error)),
          );
          if (isTaskAccepted) {
            const key = getOfflineQueueItemKey_(task);
            if (key) acceptedKeys.add(key);
            acceptedTasks.push(task);
          }
        });
      } else {
        sentKeySet.forEach((k) => acceptedKeys.add(k));
        sentTasks.forEach((task) => acceptedTasks.push(task));
      }

      // Перечитываем актуальную очередь (могли добавиться новые чеки во время отправки!)
      let latestQueue = [];
      try {
        latestQueue = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
        if (!Array.isArray(latestQueue)) latestQueue = [];
      } catch (e) {
        latestQueue = [];
      }

      const remainingQueue = latestQueue.filter((item) => {
        const key = getOfflineQueueItemKey_(item);
        return !key || !acceptedKeys.has(key);
      });

      window.safeLocalStorageSet(
        "offlineQueue",
        JSON.stringify(remainingQueue),
        { critical: true },
      );
      window.updateQueueBadge();

      // Атомарно переносим принятые чеки в recentlySynced (до прихода свежего отчёта)
      // и сразу перерисовываем нижнюю панель без скачков и двойного счёта
      if (
        acceptedTasks.length > 0 &&
        typeof recordRecentlySyncedTransactions_ === "function"
      ) {
        recordRecentlySyncedTransactions_(acceptedTasks);
      }
      if (typeof window.recomputeAndRenderBottomTotals === "function") {
        window.recomputeAndRenderBottomTotals();
      }

      // Если во время отправки добавились новые чеки — запускаем доотправку сразу после снятия флага isSyncing
      shouldResyncNewItems = remainingQueue.some((item) => {
        const key = getOfflineQueueItemKey_(item);
        return !key || !sentKeySet.has(key);
      });

      if (
        acceptedKeys.size > 0 &&
        typeof window.preloadTodayReportSilently === "function"
      ) {
        setTimeout(() => window.preloadTodayReportSilently(true), 350);
      }
    }
  } catch (err) {
    console.error("Связь оборвалась в пути или таймаут:", err.message);
  } finally {
    window.isSyncing = false;
    window.endBgSyncIndicator();
    if (shouldResyncNewItems && navigator.onLine) {
      setTimeout(() => window.syncOfflineQueue(), 300);
    }
  }
};

if (typeof window.manualSync !== "function") {
  window.manualSync = async function () {
    const statusEl = document.getElementById("sync-status");
    if (!navigator.onLine) {
      showSyncNotice("warning", "msg_no_internet");
      return;
    }
    let queue = [];
    try {
      queue = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
      if (!Array.isArray(queue)) queue = [];
    } catch (e) {
      queue = [];
    }
    if (queue.length === 0) {
      showSyncNotice("info", "msg_sync_empty");
      return;
    }
    if (statusEl) statusEl.innerText = "⏳";
    await window.syncOfflineQueue();
    let remaining = [];
    try {
      remaining = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
      if (!Array.isArray(remaining)) remaining = [];
    } catch (e) {
      remaining = [];
    }
    if (statusEl) statusEl.innerText = remaining.length === 0 ? "✅" : "📡";
    if (remaining.length === 0) {
      showSyncNotice("success", "msg_sync_success");
    } else {
      showSyncNotice("error", "msg_sync_error");
    }
  };
}

// 4. Слушатель: Автоматическая отправка при появлении интернета
window.addEventListener("online", () => {
  console.log("🌐 Интернет появился! Запускаем пакетную синхронизацию...");
  setTimeout(window.syncOfflineQueue, 2000); // Ждем 2 секунды, чтобы сеть стабилизировалась
});

// 5. Запасной фоновый таймер (страховка)
setInterval(() => {
  let queue = [];
  try {
    queue = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
    if (!Array.isArray(queue)) queue = [];
  } catch (e) {
    queue = [];
  }
  if (queue.length > 0 && navigator.onLine && !window.isSyncing) {
    console.log(
      "🕒 Сработал запасной таймер: отправляем накопившиеся данные...",
    );
    window.syncOfflineQueue();
  }
}, 10000);

// Запускаем проверку при загрузке страницы
document.addEventListener("DOMContentLoaded", () => {
  window.updateQueueBadge();
});

// Загружаем тему: в standalone приоритет у localStorage.pos_theme;
// в обычном браузере ?theme= применяется один раз и сохраняется в localStorage.pos_theme
function resolveInitialPosTheme_() {
  let savedTheme = "";
  try {
    savedTheme = String(localStorage.getItem("pos_theme") || "")
      .trim()
      .toLowerCase();
  } catch (e) {}
  const hasSaved = savedTheme === "light" || savedTheme === "dark";
  const hasUrlTheme =
    typeof themeParam === "string" &&
    (themeParam === "light" || themeParam === "dark");

  if (typeof isStandaloneApp !== "undefined" && isStandaloneApp) {
    if (hasSaved) return savedTheme;
    if (hasUrlTheme) {
      window.safeLocalStorageSet("pos_theme", themeParam);
      return themeParam;
    }
  } else {
    if (hasUrlTheme) {
      window.safeLocalStorageSet("pos_theme", themeParam);
      return themeParam;
    }
    if (hasSaved) return savedTheme;
  }
  if (
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: light)").matches
  ) {
    return "light";
  }
  return "dark";
}

let currentTheme = resolveInitialPosTheme_();
if (document.documentElement) {
  document.documentElement.classList.toggle(
    "light-theme",
    currentTheme === "light",
  );
}
if (document.body) {
  document.body.classList.toggle("light-theme", currentTheme === "light");
}

function onAndroidSwitchCheckboxChange_(checkboxEl) {
  const innerBtn = document.getElementById(
    "btn-android-new-install-after-switch",
  );
  if (innerBtn) {
    innerBtn.disabled = !Boolean(checkboxEl && checkboxEl.checked);
  }
}
window.onAndroidSwitchCheckboxChange_ = onAndroidSwitchCheckboxChange_;

function onAndroidOtherAccountToggle_(detailsEl) {
  const primaryBox = document.getElementById("android-primary-create-box");
  const cb = document.getElementById("android-switched-chrome-cb");
  const innerBtn = document.getElementById(
    "btn-android-new-install-after-switch",
  );
  const isOpen = Boolean(detailsEl && detailsEl.open);

  if (primaryBox) {
    primaryBox.style.display = isOpen ? "none" : "block";
  }
  if (!isOpen) {
    if (cb) cb.checked = false;
    if (innerBtn) innerBtn.disabled = true;
  } else if (innerBtn) {
    innerBtn.disabled = !Boolean(cb && cb.checked);
  }
}
window.onAndroidOtherAccountToggle_ = onAndroidOtherAccountToggle_;

function openAndroidNewStoreInstaller_(ev) {
  if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
  const cb = document.getElementById("android-switched-chrome-cb");
  if (cb && !cb.checked) return;
  if (typeof openGooglePermsGuideModal_ === "function") {
    openGooglePermsGuideModal_(ev, { flow: "new" });
    return;
  }
  if (typeof window.buildInstallerLaunchUrl !== "function") return;
  const url = window.buildInstallerLaunchUrl({ flow: "new" });
  if (!url) return;
  const opened = window.open(url, "_blank", "noopener,noreferrer");
  if (!opened) {
    window.location.href = url;
  }
}
window.openAndroidNewStoreInstaller_ = openAndroidNewStoreInstaller_;

// === МОДАЛКА-ПОДСКАЗКА ПОДТВЕРЖДЕНИЯ GOOGLE ПЕРЕД ПЕРЕХОДОМ В УСТАНОВЩИК (ВСЕ ПЛАТФОРМЫ) ===
window._googlePermsPendingOpts = null;

function syncGooglePermsProceedHref_() {
  const proceedLink = document.getElementById("btn-gperms-proceed");
  if (!proceedLink || typeof window.buildInstallerLaunchUrl !== "function") {
    return "";
  }
  const opts = window._googlePermsPendingOpts || { flow: "new" };
  const launchOpts =
    opts.flow === "install"
      ? {
          flow: "install",
          expectedEmail: opts.expectedEmail || window._setupEmail || "",
          handoffToken: opts.handoffToken || window._setupHandoffToken || "",
        }
      : { flow: "new" };
  const url = window.buildInstallerLaunchUrl(launchOpts);
  if (url) {
    proceedLink.setAttribute("href", url);
  }
  return url;
}
window.syncGooglePermsProceedHref_ = syncGooglePermsProceedHref_;

function openGooglePermsGuideModal_(ev, opts) {
  if (ev && typeof ev.preventDefault === "function") {
    ev.preventDefault();
  }
  const modalEl = document.getElementById("google-perms-guide-modal");
  window._googlePermsPendingOpts =
    opts && typeof opts === "object" ? opts : { flow: "new" };
  const url = syncGooglePermsProceedHref_();
  if (!modalEl) {
    if (url) {
      const opened = window.open(url, "_blank", "noopener,noreferrer");
      if (!opened) window.location.href = url;
    }
    return false;
  }
  const bodyEl = document.getElementById("gperms-modal-body");
  if (bodyEl) bodyEl.scrollTop = 0;
  modalEl.style.display = "flex";
  if (window._gpermsEscHandler) {
    document.removeEventListener("keydown", window._gpermsEscHandler);
  }
  window._gpermsEscHandler = (keyEv) => {
    if (keyEv.key === "Escape") closeGooglePermsGuideModal_();
  };
  document.addEventListener("keydown", window._gpermsEscHandler);
  return false;
}
window.openGooglePermsGuideModal_ = openGooglePermsGuideModal_;

function closeGooglePermsGuideModal_() {
  const modalEl = document.getElementById("google-perms-guide-modal");
  if (modalEl) modalEl.style.display = "none";
  if (window._gpermsEscHandler) {
    document.removeEventListener("keydown", window._gpermsEscHandler);
    window._gpermsEscHandler = null;
  }
}
window.closeGooglePermsGuideModal_ = closeGooglePermsGuideModal_;

function onGooglePermsProceedClick_() {
  syncGooglePermsProceedHref_();
  if (
    window._googlePermsPendingOpts &&
    window._googlePermsPendingOpts.flow === "install" &&
    typeof pushOnboardingPrefsToMaster_ === "function"
  ) {
    pushOnboardingPrefsToMaster_();
  }
  setTimeout(() => {
    closeGooglePermsGuideModal_();
  }, 120);
}
window.onGooglePermsProceedClick_ = onGooglePermsProceedClick_;

function syncAndroidLauncherInstallerHref_() {
  const androidBlock = document.getElementById("google-android-install-block");
  const titleEl = document.getElementById("google-screen-title");
  const descEl = document.getElementById("google-screen-desc");
  const loginBtn = document.getElementById("login-btn");
  const isAndroid =
    typeof isAndroidDevice_ === "function" && isAndroidDevice_();

  if (!isAndroid) {
    if (androidBlock) androidBlock.style.display = "none";
    if (descEl) descEl.style.display = "";
    if (loginBtn) loginBtn.style.display = "";
    return;
  }

  const lang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const dict =
    (typeof translations !== "undefined" &&
      (translations[lang === "kz" ? "kz" : "ru"] || translations.ru)) ||
    {};

  if (titleEl) {
    titleEl.setAttribute("data-i18n", "android_start_title");
    titleEl.textContent = dict.android_start_title || "Начало работы";
  }
  if (descEl) {
    descEl.style.display = "none";
  }
  if (loginBtn) {
    loginBtn.style.display = "none";
  }

  if (androidBlock) {
    androidBlock.style.display = "block";
    const installLinkEl = document.getElementById("btn-android-new-install");
    if (installLinkEl && typeof window.buildInstallerLaunchUrl === "function") {
      const href = window.buildInstallerLaunchUrl({ flow: "new" });
      if (href) {
        installLinkEl.setAttribute("href", href);
      }
    }
    const detailsEl = document.getElementById("android-other-account-details");
    if (detailsEl) {
      onAndroidOtherAccountToggle_(detailsEl);
    }
    const standaloneIntroEl = document.getElementById(
      "android-chrome-standalone-intro",
    );
    if (standaloneIntroEl) {
      const isStandaloneNow =
        typeof isStandalonePwa_ === "function"
          ? isStandalonePwa_()
          : Boolean(window._isStandaloneMode);
      standaloneIntroEl.style.display = isStandaloneNow ? "block" : "none";
    }
  }
}
window.syncAndroidLauncherInstallerHref_ = syncAndroidLauncherInstallerHref_;

function syncGoogleScreenControls_() {
  const isLight =
    document.body && document.body.classList.contains("light-theme");
  const lang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const dict =
    (typeof translations !== "undefined" &&
      (translations[lang === "kz" ? "kz" : "ru"] || translations.ru)) ||
    {};

  const themeBtn = document.getElementById("google-theme-btn");
  if (themeBtn) {
    const label = dict.theme_toggle || "Смена темы";
    themeBtn.innerHTML = isLight
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></svg>';
    themeBtn.setAttribute("aria-label", label);
    themeBtn.setAttribute("title", label);
    themeBtn.setAttribute("aria-pressed", isLight ? "true" : "false");
  }

  const ruBtn = document.getElementById("google-lang-ru");
  const kzBtn = document.getElementById("google-lang-kz");
  if (ruBtn) ruBtn.classList.toggle("active", lang !== "kz");
  if (kzBtn) kzBtn.classList.toggle("active", lang === "kz");
  syncAndroidLauncherInstallerHref_();
  if (typeof renderGoogleScreenNotice_ === "function") {
    renderGoogleScreenNotice_();
  }
}

window.setGoogleScreenLang = function (lang) {
  const safeLang = lang === "kz" ? "kz" : "ru";
  if (typeof window.applyLanguage === "function") {
    window.applyLanguage(safeLang);
  } else if (typeof applyLanguage === "function") {
    applyLanguage(safeLang);
  } else {
    currentLang = safeLang;
    window.appCurrentLang = safeLang;
    window.safeLocalStorageSet("pos_lang", safeLang);
  }
  syncGoogleScreenControls_();
};

syncGoogleScreenControls_();

const HELP_THEME_STORAGE_KEY = "tc_help_theme";

window.getCurrentPosTheme = function () {
  if (document.body) {
    return document.body.classList.contains("light-theme") ? "light" : "dark";
  }
  return localStorage.getItem("pos_theme") === "light" ? "light" : "dark";
};

window.getHelpViewerTheme = function () {
  try {
    const saved = String(localStorage.getItem(HELP_THEME_STORAGE_KEY) || "")
      .trim()
      .toLowerCase();
    if (saved === "dark" || saved === "light") return saved;
  } catch (e) {}
  return window.getCurrentPosTheme();
};

function notifyHelpViewerTheme(theme, persist = true) {
  const frame = document.querySelector("#context-help-viewer iframe");
  if (frame && frame.contentWindow) {
    try {
      frame.contentWindow.postMessage(
        { type: "tc-help-theme", theme: theme, persist: Boolean(persist) },
        "*",
      );
    } catch (e) {}
  }
}

function updateHelpViewerThemeBtn(theme, langOverride) {
  const btn = document.getElementById("help-viewer-theme-btn");
  if (!btn) return;
  const resolved = theme === "light" ? "light" : "dark";
  const activeLang =
    (typeof langOverride === "string" && langOverride) ||
    (typeof helpViewerLocalLang === "string" && helpViewerLocalLang) ||
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const langKey = activeLang === "kz" ? "kz" : "ru";
  const dict =
    typeof translations !== "undefined" && translations
      ? translations[langKey] || translations.ru || {}
      : {};
  const fallbackDict =
    typeof translations !== "undefined" && translations && translations.ru
      ? translations.ru
      : {};
  const labelKey =
    resolved === "dark" ? "help_theme_to_light" : "help_theme_to_dark";
  const labelText =
    dict[labelKey] ||
    fallbackDict[labelKey] ||
    (resolved === "dark"
      ? "Переключить справку на светлую тему"
      : "Переключить справку на тёмную тему");

  btn.textContent = resolved === "dark" ? "☀️" : "🌙";
  btn.setAttribute("data-theme-mode", resolved);
  btn.setAttribute("aria-label", labelText);
  btn.setAttribute("title", labelText);
  btn.setAttribute("aria-pressed", resolved === "dark" ? "true" : "false");
}

window.setHelpViewerTheme = function (theme, persist = true) {
  const resolved = theme === "light" ? "light" : "dark";
  if (persist) {
    try {
      localStorage.setItem(HELP_THEME_STORAGE_KEY, resolved);
    } catch (e) {}
  }
  const viewer = document.getElementById("context-help-viewer");
  if (viewer) {
    viewer.setAttribute("data-theme", resolved);
  }
  updateHelpViewerThemeBtn(resolved);
  notifyHelpViewerTheme(resolved, persist);
};

window.toggleHelpViewerTheme = function () {
  const next = window.getHelpViewerTheme() === "dark" ? "light" : "dark";
  window.setHelpViewerTheme(next, true);
};

function toggleTheme() {
  const isLight = document.body.classList.toggle("light-theme");
  if (document.documentElement) {
    document.documentElement.classList.toggle("light-theme", isLight);
  }
  currentTheme = isLight ? "light" : "dark";
  window.safeLocalStorageSet("pos_theme", currentTheme);
  let hasOwnHelpTheme = false;
  try {
    const savedHelpTheme = String(
      localStorage.getItem(HELP_THEME_STORAGE_KEY) || "",
    )
      .trim()
      .toLowerCase();
    hasOwnHelpTheme = savedHelpTheme === "dark" || savedHelpTheme === "light";
  } catch (e) {}
  if (!hasOwnHelpTheme) {
    window.setHelpViewerTheme(currentTheme, false);
  }
  if (typeof syncStaffInstallThemeButton === "function") {
    syncStaffInstallThemeButton();
  }
  if (typeof syncGoogleScreenControls_ === "function") {
    syncGoogleScreenControls_();
  }
  if (typeof syncSetupScreenControls_ === "function") {
    syncSetupScreenControls_();
  }
  if (typeof syncSetupInstallerHref_ === "function") {
    syncSetupInstallerHref_();
  }
  if (typeof syncGooglePermsProceedHref_ === "function") {
    syncGooglePermsProceedHref_();
  }
}

window.suppliersList = JSON.parse(
  localStorage.getItem("suppliers_cache") || "[]",
);
window.logisticsBlocks = JSON.parse(
  localStorage.getItem("logistics_blocks_cache") || "[]",
);
window.logisticsBlockMarkers = JSON.parse(
  localStorage.getItem("logistics_markers_cache") || "{}",
);

// Глобальный массив для хранения списка поставщиков
window.suppliers = [];

// === ОБНОВЛЕННАЯ ФУНКЦИЯ ПОСТАВЩИКОВ ===
window.loadSuppliers = async function () {
  if (
    typeof GATEWAY_URL === "undefined" ||
    typeof CLIENT_API_KEY === "undefined"
  )
    return;

  const payload = { action: "getSuppliers", api_key: CLIENT_API_KEY };

  // Вызываем наше ядро (передаем URL, пакет данных и имя ящика для кэша)
  const data = await window.smartFetch(GATEWAY_URL, payload, "suppliersCache");

  if (data && data.success && Array.isArray(data.suppliers)) {
    window.suppliers = data.suppliers;
  }
};

let db = [],
  cart = [],
  mode = "sale",
  pendingMethod = null;
const photoRamCache = new Map(); // RAM-кэш base64 фото (itemId -> data:image/...), НЕ в localStorage
const photoOpSeq = new Map(); // Per-item счётчик фото-операций для защиты от гонок
const pendingPhotoOps = new Map(); // Активные фоновые операции по товарам (itemId -> { seq, type })
let photoSessionEpoch = 0; // Эпоха сессии для отсечения устаревших ответов после logout()
let staffList = [],
  currentUser = null;
let currentPinInput = "";
let itemHoldTimer = null;
let isItemLongPress = false;

// Состояние дашборда отчетов
let reportState = {
  method: "all",
  type: "sale",
  view: "items",
  showRevenue: true,
  showProfit: false,
};

let failedAttempts = parseInt(localStorage.getItem("pos_fails")) || 0;
let blockUntil = parseInt(localStorage.getItem("pos_block")) || 0;

let invoiceSynonyms = {};
let currentCategory = "all";
window.isPosDataLoading = false;
window._isFullSyncInFlight = false;
window._pendingFullSyncAfterLoad = false;
window._pendingSyncAfterLoad = null;
window._posLoadSeq = 0;
window._posLoadAbortController = null;
window._syncSpinStopTimer = null;

function normalizeCategory(cat) {
  const trimmed = String(cat === null || cat === undefined ? "" : cat).trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    trimmed === "0" ||
    lower === "не выбрано" ||
    lower === "без категории" ||
    lower === "санатсыз"
  ) {
    return "Без категории";
  }
  return trimmed;
}
window.normalizeCategory = normalizeCategory;

// === ВСТАВЛЯЕТЕ КОД СЮДА (Начало П1) ===
window.itemHoldTimer = null;
window.isItemLongPress = false;

function resetItemLongPressState_() {
  if (window.itemHoldTimer) {
    clearTimeout(window.itemHoldTimer);
    window.itemHoldTimer = null;
  }
  window.isItemLongPress = false;
}

window.startItemHold = function (id, event) {
  if (
    typeof isBulkSelectActive_ === "function" &&
    isBulkSelectActive_()
  ) {
    return;
  }
  if (
    event &&
    event.target &&
    event.target.closest &&
    event.target.closest(".i-stock") &&
    typeof canUseBulkSelect_ === "function" &&
    canUseBulkSelect_()
  ) {
    return;
  }
  if (window.itemHoldTimer) {
    clearTimeout(window.itemHoldTimer);
    window.itemHoldTimer = null;
  }
  window.isItemLongPress = false;
  window.itemHoldTimer = setTimeout(() => {
    window.isItemLongPress = true;
    openQuickEditModal(id);
  }, 800);
};

window.cancelItemHold = function () {
  if (window.itemHoldTimer) {
    clearTimeout(window.itemHoldTimer);
    window.itemHoldTimer = null;
  }
};

window.handleItemClick = function (id, event) {
  if (
    typeof window._bulkSuppressRowClickUntil === "number" &&
    Date.now() < window._bulkSuppressRowClickUntil &&
    (!window._bulkSuppressClickItemId ||
      window._bulkSuppressClickItemId === String(id))
  ) {
    window._bulkSuppressRowClickUntil = 0;
    window._bulkSuppressClickItemId = "";
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    return false;
  }
  if (
    typeof isBulkSelectActive_ === "function" &&
    isBulkSelectActive_()
  ) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (typeof toggleBulkItemSelection_ === "function") {
      toggleBulkItemSelection_(id);
    }
    return false;
  }
  if (window.isItemLongPress) {
    event.preventDefault();
    return false;
  }
  if (typeof add === "function") {
    add(id);
  }
};

// ==========================================
// ГЛОБАЛЬНАЯ ЛОГИКА NUMPAD ДЛЯ QUICK EDIT
// ==========================================
window.currentQeInput = null;

// 1. Активация поля и показ Numpad
// Добавляем глобальный флаг выделения
window.qeNeedsClear = false;

window.setQeActive = function (el, event) {
  // 1. Проверяем, открыт ли блок прихода
  const receiveBlock = document.getElementById("qe-receive-block");
  const isReceiveMode =
    receiveBlock && window.getComputedStyle(receiveBlock).display !== "none";
  if (isReceiveMode) return;

  if (event) event.stopPropagation();

  // 2. --- ПРАВИЛЬНАЯ ПРОВЕРКА НА ПК ---
  // Вызываем кастомную клаву ТОЛЬКО на устройствах с тачскрином
  const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
  const numpad = document.getElementById("custom-numpad");
  if (numpad && isTouchDevice) {
    numpad.style.display = "grid";
  }

  // 3. --- ЭТО ДОЛЖНО РАБОТАТЬ ВЕЗДЕ (И НА ПК, И НА МОБИЛКЕ) ---
  // Убираем подсветку со старых полей
  document.querySelectorAll(".qe-active-input").forEach((input) => {
    input.classList.remove("qe-active-input");
  });

  // Подсвечиваем текущее поле (даем зеленую рамку)
  window.currentQeInput = el;
  el.classList.add("qe-active-input");

  // Нативное выделение текста синим цветом
  setTimeout(() => {
    el.setSelectionRange(0, el.value.length);
  }, 10);

  // Флаг очистки: теперь он сработает и на ПК!
  window.qeNeedsClear = true;
};

// 2. Скрытие Numpad при клике в пустоту
window.closeQeNumpad = function () {
  const numpad = document.getElementById("custom-numpad");
  if (numpad) numpad.style.display = "none"; // Прячем клаву

  if (window.currentQeInput) {
    window.currentQeInput.classList.remove("qe-active-input");
    window.currentQeInput = null;
  }
};

// 3. Обработка нажатий на цифры (с тысячными разделителями)
window.qeNumpad = function (val, event) {
  if (event) event.stopPropagation();
  if (!window.currentQeInput) return;

  // 1. Берем текущее значение и сразу убираем пробелы, чтобы работать с чистыми цифрами
  let currentVal = window.currentQeInput.value.toString().replace(/\s/g, "");

  // 2. Если поле только что выбрали и нажали цифру — стираем старое значение
  if (window.qeNeedsClear && val !== "C" && val !== "DEL") {
    currentVal = "";
  }
  // Сбрасываем флаг после любого действия на клавиатуре
  window.qeNeedsClear = false;

  // 3. Убираем ведущий ноль при вводе
  if (currentVal === "0" && val !== "C" && val !== "DEL") {
    currentVal = "";
  }

  // 4. Обработка нажатий кнопок
  if (val === "C") {
    currentVal = "";
  } else if (val === "DEL") {
    currentVal = currentVal.slice(0, -1);
  } else {
    currentVal = currentVal + val;
  }

  // 5. Форматируем обратно с пробелами по стандартам и выводим
  if (currentVal === "") {
    window.currentQeInput.value = ""; // Если удалили всё, оставляем пустое поле
  } else {
    window.currentQeInput.value = Number(currentVal)
      .toLocaleString("ru-RU")
      .replace(/,/g, " ");
  }
};

window.openQuickEditModal = function (id) {
  function formatNumberSpaces(num) {
    if (num === null || num === undefined || num === "") return "";
    return Number(num).toLocaleString("ru-RU").replace(/,/g, " ");
  }
  const item = db.find((i) => String(i.id) === String(id));
  if (!item) return;

  // Удаляем старое окно, если есть
  const existingModal = document.getElementById("quickEditModal");
  if (existingModal) existingModal.remove();

  // 1. ОПРЕДЕЛЕНИЕ ЯЗЫКА (из localStorage или переменных)
  const savedLang = localStorage.getItem("pos_lang");
  const lang =
    savedLang ||
    window.currentLang ||
    (typeof currentLang !== "undefined" ? currentLang : "ru");

  // Получаем словарь (используем 'kz' или 'ru')
  const dict =
    typeof translations !== "undefined" && translations[lang]
      ? translations[lang]
      : typeof translations !== "undefined" && translations["ru"]
        ? translations["ru"]
        : {};

  const t = (key) => dict[key] || key;

  // 2. ПОДГОТОВКА ДАННЫХ (с защитой от кавычек)
  const uniqueCats = [
    ...new Set(db.map((i) => normalizeCategory(i.category)).filter(Boolean)),
  ];

  // Функция, которая превращает кавычки в безопасный код, чтобы не сломать HTML
  const escapeHtml = (str) =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const normalizedItemCat = normalizeCategory(item.category);
  let currentCatText =
    normalizedItemCat === "Без категории"
      ? t("qe_no_category")
      : normalizedItemCat;
  let currentCatValue =
    normalizedItemCat === "Без категории" ? "0" : normalizedItemCat;

  // Собираем пункты списка
  let customDropdownHtml = `<div data-val="0" data-text="${escapeHtml(t("qe_no_category"))}" onclick="window.handleQeCatClick(this)" style="padding: 10px; cursor: pointer; border-bottom: 1px solid rgba(128,128,128,0.2);">${escapeHtml(t("qe_no_category"))}</div>`;

  uniqueCats.forEach((cat) => {
    const normCat = normalizeCategory(cat);
    if (normCat !== "Без категории") {
      const safeCat = escapeHtml(normCat);
      customDropdownHtml += `<div data-val="${safeCat}" data-text="${safeCat}" onclick="window.handleQeCatClick(this)" style="padding: 10px; cursor: pointer; border-bottom: 1px solid rgba(128,128,128,0.2);">${safeCat}</div>`;
    }
  });

  customDropdownHtml += `<div data-val="new" data-text="${escapeHtml(t("qe_new_category"))}" onclick="window.handleQeCatClick(this)" style="padding: 10px; cursor: pointer; color: #4caf50; font-weight: bold;">${escapeHtml(t("qe_new_category"))}</div>`;

  const minStockVal = parseMinStockValue_(item.min_stock);
  const currentStock = Number(item.stock) || 0;
  const formattedPrice = Number(item.price || 0).toLocaleString("ru-RU");

  // 3. HTML И СТИЛИ С ПОДДЕРЖКОЙ СВЕТЛОЙ ТЕМЫ
  const modalHtml = `
        <div id="quickEditModal" onclick="if(event.target.id === 'quickEditModal') window.closeQeNumpad()" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.85); z-index: 9999; display: flex; justify-content: center; align-items: flex-start; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 16px 0 calc(20px + env(safe-area-inset-bottom, 0px)); box-sizing: border-box; font-family: 'Roboto', sans-serif;">
            
            <style>
                .no-spinners::-webkit-outer-spin-button,
                .no-spinners::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
                .no-spinners { -moz-appearance: textfield; }
                
                /* Класс для затемнения верхней части */
                .form-disabled { opacity: 0.3; pointer-events: none; transition: 0.3s; filter: grayscale(100%); }
                
                /* --- ТЁМНАЯ ТЕМА (ПО УМОЛЧАНИЮ) --- */
                #quickEditModal .qe-container { background: #1e1e1e; color: #ffffff; border: 1px solid #333333; }
                #quickEditModal input, #quickEditModal select { background: #000000; color: #ffffff; border: 1px solid #333333; border-radius: 4px; padding: 8px; font-size: 15px; box-sizing: border-box; outline: none; }
                #quickEditModal input:focus, #quickEditModal select:focus { border-color: #2e7d32; }
                #quickEditModal label { font-size: 10px; color: #888888; text-transform: uppercase; margin-bottom: 2px; display: block; letter-spacing: 0.5px; }
                .np-btn { background: #2a2a2a; color: #ffffff; border: 1px solid #444444; border-radius: 6px; height: 45px; font-size: 20px; font-weight: bold; cursor: pointer; user-select: none; }
                .np-btn-action { background: #333333; color: #ff9800; }
                .qe-active-input { border-color: #2e7d32 !important; box-shadow: 0 0 8px rgba(46, 125, 50, 0.4); }
                /* Стили кастомного выпадающего списка (Тёмная) */
                .custom-dropdown-trigger { background: #000000; color: #ffffff; border: 1px solid #333333; }
                .custom-dropdown-list { background: #1e1e1e; border: 1px solid #333333; }

                /* --- СВЕТЛАЯ ТЕМА (АВТОМАТИЧЕСКИ ПРИ .light-theme НА BODY) --- */
                body.light-theme #quickEditModal .qe-container { background: #ffffff !important; color: #18181b !important; border-color: #e4e4e7 !important; }
                body.light-theme #quickEditModal input, 
                body.light-theme #quickEditModal select { background: #f4f4f5 !important; color: #000000 !important; border-color: #d4d4d8 !important; }
                body.light-theme #quickEditModal label { color: #71717a !important; }
                body.light-theme #quickEditModal .np-btn { background: #e4e4e7 !important; color: #18181b !important; border-color: #d4d4d8 !important; }
                body.light-theme #quickEditModal .np-btn-action { background: #d4d4d8 !important; color: #e65100 !important; }
                /* Стили кастомного выпадающего списка (Светлая) */
                body.light-theme #quickEditModal .custom-dropdown-trigger { background: #f4f4f5 !important; color: #000000 !important; border-color: #d4d4d8 !important; }
                body.light-theme #quickEditModal .custom-dropdown-list { background: #ffffff !important; border-color: #d4d4d8 !important; }
            </style>

            <div class="qe-container" style="padding: 15px; border-radius: 8px; width: 90%; max-width: 350px; box-shadow: 0 10px 30px rgba(0,0,0,0.8);">
                
                <!-- === НАЧАЛО ОБЕРТКИ (qe-top-section) === -->
                <div id="qe-top-section" style="transition: opacity 0.3s;">
                    <h3 data-i18n="qe_title" style="margin-top: 0; margin-bottom: 12px; font-size: 15px; text-align: center; text-transform: uppercase; border-bottom: 1px solid rgba(128,128,128,0.2); padding-bottom: 8px; letter-spacing: 1px;">${t("qe_title")}</h3>
                    
                    <div style="margin-bottom: 10px;">
                        <label data-i18n="qe_name">${t("qe_name")}</label>
                        <input type="text" id="qe-name" value="${escapeHtml(item.name || "")}" style="width: 100%;">
                        <div data-i18n="qe_name_hint" style="font-size: 9px; color: #2e7d32; margin-top: 3px; letter-spacing: 0.3px;">${t("qe_name_hint")}</div>
                    </div>
                    
                    <div style="margin-bottom: 10px;">
                        <label data-i18n="qe_category">${t("qe_category")}</label>
                        
                        <!-- КАСТОМНЫЙ ВЫПАДАЮЩИЙ СПИСОК -->
                        <div style="position: relative; width: 100%;">
                            <input type="hidden" id="qe-category" value="${escapeHtml(currentCatValue)}">
                            <div id="qe-category-trigger" class="custom-dropdown-trigger" onclick="window.toggleCustomDropdown()" style="width: 100%; border-radius: 4px; padding: 8px; font-size: 15px; box-sizing: border-box; cursor: pointer; display: flex; justify-content: space-between; align-items: center;">
                                <span id="qe-category-display" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(currentCatText)}</span>
                                <span id="qe-category-arrow" style="font-size: 12px; display: inline-block; transition: transform 0.2s ease;">▼</span>
                            </div>
                            <div id="qe-category-dropdown" class="custom-dropdown-list" style="display: none; position: absolute; top: 100%; left: 0; width: 100%; max-height: 45vh; overflow-y: auto; border-radius: 4px; z-index: 1000; box-shadow: 0 4px 12px rgba(0,0,0,0.5); margin-top: 4px;">
                                ${customDropdownHtml}
                            </div>
                            <div id="qe-new-category-wrapper" style="display: none; width: 100%; gap: 5px;">
                                <input type="text" id="qe-new-category" placeholder="Введите название..." style="flex: 1; width: 100%;">
                                <button type="button" id="qe-cancel-new-cat" onclick="window.cancelNewCategory()" style="background: #c62828; color: #fff; border: none; border-radius: 4px; padding: 0 12px; font-weight: bold; cursor: pointer;">✖</button>
                            </div>
                        </div>
                    </div>

                    <div style="margin-bottom: 10px;">
                        <label data-i18n="qe_barcode" style="display: block; font-size: 10px; margin-bottom: 2px;">${t("qe_barcode")}</label>
                        <div style="display: flex; margin-bottom: 8px;">
                            <input type="text" id="qe-barcode" value="${escapeHtml(item.barcode || "")}" placeholder="${escapeHtml(t("qe_barcode_placeholder"))}" inputmode="numeric" maxlength="13" onfocus="this.select()" onclick="this.select()" oninput="window.formatNtInput(this)" style="flex: 1; border-top-right-radius: 0; border-bottom-right-radius: 0; border-right: none; background: var(--bg-card); border-top: 1px solid var(--border-main); border-bottom: 1px solid var(--border-main); border-left: 1px solid var(--border-main); color: var(--text-main); padding: 12px; font-size: 15px; box-sizing: border-box; transition: all 0.2s ease;">
                            <button type="button" id="btn-qe-scan" class="barcode-scan-btn barcode-scan-btn--attached" onclick="window.startQuaggaScanner()" data-i18n-aria="scan_barcode_btn" data-i18n-title="scan_barcode_btn" aria-label="${escapeHtml(t("scan_barcode_btn"))}" title="${escapeHtml(t("scan_barcode_btn"))}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><line x1="7" y1="8" x2="7" y2="16" /><line x1="11" y1="8" x2="11" y2="16" /><line x1="14" y1="8" x2="14" y2="16" /><line x1="17" y1="8" x2="17" y2="16" /></svg></button>
                        </div>
                        
                        <div id="quagga-scanner-container" style="display: none; position: relative; width: 100%; height: 180px; background: #000; border-radius: 4px; overflow: hidden; border: 1px solid #444;">
                            <div id="quagga-video-target" style="width: 100%; height: 100%;"></div>
                            <div style="position: absolute; top: 50%; left: 10%; width: 80%; height: 2px; background: rgba(255, 0, 0, 0.7); box-shadow: 0 0 8px rgba(255, 0, 0, 1); z-index: 5; transform: translateY(-50%); pointer-events: none;"></div>
                            <button type="button" data-i18n="qe_close" onclick="window.stopQuaggaScanner()" style="position: absolute; top: 5px; right: 5px; background: rgba(0,0,0,0.7); color: #fff; border: 1px solid #555; border-radius: 4px; padding: 4px 10px; font-size: 12px; z-index: 10;">${t("qe_close")}</button>
                        </div>
                    </div>

                    <div style="margin-bottom: 10px;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 2px;">
                            <label data-i18n="qe_price" style="margin-bottom: 0;">${t("qe_price")}</label>
                            <span style="font-size: 10px; color: #2e7d32; font-weight: bold;"><span data-i18n="qe_current">${t("qe_current")}</span>: ${formattedPrice}</span>
                        </div>
                        <!-- Добавили formatNumberSpaces сюда -->
                        <input type="text" class="no-spinners" id="qe-price" value="${formattedPrice}" inputmode="none" onclick="window.setQeActive(this, event)" style="width: 100%;">
                    </div>

                    <div style="margin-bottom: 15px;">
                        <div class="qe-reserve-label-row">
                            <div class="qe-reserve-label-left">
                                <label data-i18n="qe_min_stock" style="margin-bottom: 0;">${escapeHtml(t("qe_min_stock"))}</label>
                                <button type="button" class="qe-reserve-help-ico" onclick="event.stopPropagation(); window.openContextHelp('kaspi_reserve');" aria-label="?" title="?">?</button>
                            </div>
                            <span style="font-size: 10px; color: #2e7d32; font-weight: bold; flex-shrink: 0;"><span data-i18n="qe_fact">${t("qe_fact")}</span>: ${currentStock}</span>
                        </div>
                        <input type="text" class="no-spinners" id="qe-minstock" value="${formatNumberSpaces(minStockVal)}" inputmode="none" onclick="window.setQeActive(this, event)" style="width: 100%;">
                        <div class="qe-reserve-hint-row">
                            <span data-i18n="qe_min_stock_hint">${escapeHtml(t("qe_min_stock_hint"))}</span>
                            <button type="button" class="kaspi-reserve-help-link kaspi-reserve-help-link--inline" data-i18n="kaspi_reserve_help_link" onclick="event.stopPropagation(); window.openContextHelp('kaspi_reserve');">${escapeHtml(t("kaspi_reserve_help_link"))}</button>
                        </div>
                    </div>
                </div>
                <!-- === КОНЕЦ ОБЕРТКИ (qe-top-section) === -->

                <!-- === НОВЫЙ БЛОК: ОФОРМЛЕНИЕ ПРИХОДА === -->
            <div id="qe-receive-block" style="display: none; padding: 12px; background: rgba(46,125,50,0.05); border: 1px solid #2e7d32; border-radius: 6px; margin-bottom: 15px;">
                <h4 data-i18n="qe_receive_title" style="margin: 0 0 10px 0; font-size: 12px; text-align: center; color: #4CAF50; text-transform: uppercase;">${t("qe_receive_title")}</h4>
                
                <!-- ПОСТАВЩИК -->
                <label data-i18n="qe_supplier" style="font-size: 10px; color: #888; text-transform: uppercase; margin-bottom: 2px; display: block;">${t("qe_supplier")}</label>
                <div style="position: relative; width: 100%; margin-bottom: 10px;">
                    <input type="text" id="qe-supplier-input" placeholder="Выберите поставщика" readonly onclick="window.openFullscreenSupplier()" style="width: 100%; background: #000; color: #fff; border: 1px solid #333; padding: 8px; border-radius: 4px; font-size: 15px; box-sizing: border-box; cursor: pointer;">
                </div>

                <!-- ПОЛЯ КОЛИЧЕСТВА И ЦЕНЫ -->
                <div style="display: flex; gap: 10px; margin-bottom: 10px;">
                    <div style="flex: 1;">
                        <label data-i18n="qe_receive_qty" style="font-size: 10px; color: #888; text-transform: uppercase; margin-bottom: 2px; display: block;">${t("qe_receive_qty")}</label>
                        <input type="text" id="qe-receive-qty" value="1" inputmode="none" onclick="window.activateReceiveField(this, event)" style="width: 100%; text-align: center; background: #000; color: #fff; border: 1px solid #333; padding: 8px; border-radius: 4px;">
                    </div>
                    <div style="flex: 1;">
                        <label data-i18n="qe_receive_price" style="font-size: 10px; color: #888; text-transform: uppercase; margin-bottom: 2px; display: block;">${t("qe_receive_price")}</label>
                        <input type="text" id="qe-receive-price" value="0" inputmode="none" onclick="window.activateReceiveField(this, event)" style="width: 100%; text-align: center; background: #000; color: #fff; border: 1px solid #333; padding: 8px; border-radius: 4px;">
                    </div>
                </div>

                <!-- ВНУТРЕННИЙ NUMPAD ДЛЯ ПРИХОДА -->
                <div id="receive-numpad" style="display: none; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-bottom: 15px;">
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('1', event)">1</button>
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('2', event)">2</button>
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('3', event)">3</button>
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('4', event)">4</button>
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('5', event)">5</button>
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('6', event)">6</button>
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('7', event)">7</button>
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('8', event)">8</button>
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('9', event)">9</button>
                    <button type="button" class="np-btn np-btn-action" style="height: 40px;" onclick="window.receiveNumpad('C', event)">C</button>
                    <button type="button" class="np-btn" style="height: 40px;" onclick="window.receiveNumpad('0', event)">0</button>
                    <button type="button" class="np-btn np-btn-action" style="height: 40px;" onclick="window.receiveNumpad('DEL', event)">⌫</button>
                </div>

                <!-- КНОПКИ ПРИХОДА -->
                <div style="display: flex; gap: 8px;">
                    <button type="button" id="btn-submit-receive" data-i18n="qe_btn_submit" style="flex: 2; padding: 10px; border: none; background: #2e7d32; color: #fff; border-radius: 4px; font-weight: bold; cursor: pointer;">${t("qe_btn_submit")}</button>
                    <button type="button" id="btn-cancel-receive" data-i18n="qe_btn_back" style="flex: 1; padding: 10px; border: none; background: #c62828; color: #fff; border-radius: 4px; font-weight: bold; cursor: pointer;">${t("qe_btn_back")}</button>
                </div>
            </div>
            <!-- === КОНЕЦ БЛОКА ПРИХОДА === -->

                        <!-- ОСНОВНАЯ КЛАВИАТУРА (ДЛЯ ЦЕНЫ И ОСТАТКА) -->
                <div id="custom-numpad" style="display: none; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-bottom: 15px;">
                    <button type="button" class="np-btn" onclick="window.qeNumpad('1', event)">1</button>
                    <button type="button" class="np-btn" onclick="window.qeNumpad('2', event)">2</button>
                    <button type="button" class="np-btn" onclick="window.qeNumpad('3', event)">3</button>
                    <button type="button" class="np-btn" onclick="window.qeNumpad('4', event)">4</button>
                    <button type="button" class="np-btn" onclick="window.qeNumpad('5', event)">5</button>
                    <button type="button" class="np-btn" onclick="window.qeNumpad('6', event)">6</button>
                    <button type="button" class="np-btn" onclick="window.qeNumpad('7', event)">7</button>
                    <button type="button" class="np-btn" onclick="window.qeNumpad('8', event)">8</button>
                    <button type="button" class="np-btn" onclick="window.qeNumpad('9', event)">9</button>
                    <button type="button" class="np-btn np-btn-action" onclick="window.qeNumpad('C', event)">C</button>
                    <button type="button" class="np-btn" onclick="window.qeNumpad('0', event)">0</button>
                    <button type="button" class="np-btn np-btn-action" onclick="window.qeNumpad('DEL', event)">⌫</button>
                </div>

                        <!-- НИЖНИЕ КНОПКИ (Сохранить, ПРИХОД, Закрыть) -->
                <div id="qe-bottom-buttons" style="display: flex; gap: 8px;">
                    <button type="button" data-i18n="qe_save" data-item-id="${escapeHtml(item.id)}" onclick="window.saveQuickEdit(this.dataset.itemId)" style="flex: 2; padding: 10px; border: none; background: #2e7d32; color: #fff; border-radius: 4px; font-weight: bold; font-size: 14px; text-transform: uppercase; cursor: pointer;">${escapeHtml(t("qe_save"))}</button>
                    
                    <!-- Кнопка открытия прихода -->
                    <button type="button" id="btn-open-receive" data-i18n="qe_btn_open_receive" style="flex: 1; padding: 12px; border: none; background: #ff9800; color: #fff; border-radius: 4px; font-weight: bold; font-size: 16px; cursor: pointer;">${t("qe_btn_open_receive")}</button>
                    
                    <button type="button" onclick="if (typeof window.stopQuaggaScanner === 'function') window.stopQuaggaScanner(); document.getElementById('quickEditModal').remove()" style="flex: 1; padding: 10px; border: none; background: #c62828; color: #fff; border-radius: 4px; font-weight: bold; font-size: 16px; cursor: pointer;">✖</button>
                </div>
            </div>
        </div>
    `;

  document.body.insertAdjacentHTML("beforeend", modalHtml);

  // Сбрасываем состояния прихода при каждом открытии окна
  const receiveBlock = document.getElementById("qe-receive-block");
  const numpad = document.getElementById("custom-numpad"); // Берем из твоего меморандума
  const topSection = document.getElementById("qe-top-section");

  if (receiveBlock) receiveBlock.style.display = "none";
  if (numpad) numpad.style.display = "none";
  if (topSection) topSection.classList.remove("form-disabled");
  window.activeQeFieldId = null; // Сбрасываем глобальный стейт фокуса

  // --- ПРИНУДИТЕЛЬНЫЙ ПЕРЕВОД ПЛЕЙСХОЛДЕРА ПРИ ОТКРЫТИИ ОКНА ---
  try {
    const mainSupplierInput = document.getElementById("qe-supplier-input");
    if (mainSupplierInput) {
      mainSupplierInput.placeholder =
        translations[currentLang].modal_choose_supplier;
    }
  } catch (e) {}
  // 📌 НАШ КОД: Запускаем проверку цвета штрихкода при открытии
  window.formatNtInput(document.getElementById("qe-barcode"));
};

// Открывает/закрывает наш кастомный список
window.toggleCustomDropdown = function () {
  // === ФИКС: Прячем цифровую клавиатуру при клике на Категорию ===
  const numpad = document.getElementById("custom-numpad");
  if (numpad) {
    numpad.style.display = "none";
  }
  // ================================================================
  const dropdown = document.getElementById("qe-category-dropdown");
  const arrow = document.getElementById("qe-category-arrow");

  if (dropdown.style.display === "none" || dropdown.style.display === "") {
    dropdown.style.display = "block";
    if (arrow) arrow.style.transform = "rotate(180deg)";
  } else {
    dropdown.style.display = "none";
    if (arrow) arrow.style.transform = "rotate(0deg)";
  }
};

// Обработчик клика ТОЛЬКО для модального окна быстрых правок
window.handleQeCatClick = function (element) {
  const value = element.getAttribute("data-val");
  const text = element.getAttribute("data-text");

  const dropdown = document.getElementById("qe-category-dropdown");
  const trigger = document.getElementById("qe-category-trigger");
  const display = document.getElementById("qe-category-display");
  const hiddenInput = document.getElementById("qe-category");
  const newCatWrapper = document.getElementById("qe-new-category-wrapper");
  const newCatInput = document.getElementById("qe-new-category");

  if (value === "new") {
    if (trigger) trigger.style.display = "none";
    if (dropdown) dropdown.style.display = "none";

    if (newCatWrapper) newCatWrapper.style.display = "flex";
    if (hiddenInput) hiddenInput.value = "new";

    if (newCatInput) newCatInput.focus();
  } else {
    if (display) display.innerText = text;
    if (hiddenInput) hiddenInput.value = value;
    if (dropdown) dropdown.style.display = "none";
  }
  // ДОБАВЬ ЭТОТ КОД ДЛЯ СБРОСА СТРЕЛКИ:
  const arrow = document.getElementById("qe-category-arrow");
  if (arrow) {
    arrow.style.transform = "rotate(0deg)";
  }
};

// Кнопка отмены "крестик" для новой категории
window.cancelNewCategory = function () {
  const wrapper = document.getElementById("qe-new-category-wrapper");
  const trigger = document.getElementById("qe-category-trigger");
  const input = document.getElementById("qe-new-category");
  const display = document.getElementById("qe-category-display");
  const hiddenInput = document.getElementById("qe-category");
  const defaultTextElement = document.querySelector('[data-val="0"]');

  if (wrapper) wrapper.style.display = "none";
  if (trigger) trigger.style.display = "flex";
  if (input) input.value = "";
  if (hiddenInput) hiddenInput.value = "0";

  if (display && defaultTextElement) {
    display.innerText = defaultTextElement.getAttribute("data-text");
  }
};

// ==========================================
// ЕДИНЫЙ ВИДЕО-СКАНЕР QUAGGA2 (POS / Quick Edit / Новый товар)
// ==========================================
let quaggaScanCount = 0;
let lastScannedCode = "";
let activeQuaggaSession = null;
let quaggaSessionSeq = 0;
let quaggaLifecycleBound = false;

function prepareQuaggaVideoElement(videoEl) {
  if (!videoEl || videoEl.nodeName !== "VIDEO") return;
  try {
    videoEl.muted = true;
    videoEl.defaultMuted = true;
    videoEl.playsInline = true;
    videoEl.autoplay = true;
    videoEl.setAttribute("muted", "");
    videoEl.setAttribute("playsinline", "true");
    videoEl.setAttribute("webkit-playsinline", "true");
    videoEl.setAttribute("autoplay", "true");
    videoEl.style.width = "100%";
    videoEl.style.height = "100%";
    videoEl.style.objectFit = "cover";
  } catch (e) {}
}

function bindQuaggaLifecycleAutoStop() {
  if (quaggaLifecycleBound) return;
  quaggaLifecycleBound = true;

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && activeQuaggaSession) {
      window.stopSharedQuaggaScanner();
    }
  });

  window.addEventListener("pagehide", function () {
    if (activeQuaggaSession) {
      window.stopSharedQuaggaScanner();
    }
  });
}

function getScannerTr(key, fallback) {
  const lang =
    (typeof currentLang !== "undefined" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  if (
    typeof translations !== "undefined" &&
    translations &&
    translations[lang] &&
    translations[lang][key]
  ) {
    return translations[lang][key];
  }
  if (
    typeof translations !== "undefined" &&
    translations &&
    translations.ru &&
    translations.ru[key]
  ) {
    return translations.ru[key];
  }
  return fallback || "";
}

window.handleQuaggaDetection = function (result) {
  if (!activeQuaggaSession) return;
  if (!result || !result.codeResult || !result.codeResult.code) return;
  const code = String(result.codeResult.code).trim();
  if (code.length < 3) return;

  // Ждем 3 одинаковых подтверждения подряд для защиты от ложных срабатываний
  if (code === lastScannedCode) {
    quaggaScanCount++;
  } else {
    quaggaScanCount = 1;
    lastScannedCode = code;
  }

  if (quaggaScanCount >= 3) {
    const onDetectedCb = activeQuaggaSession.onDetected;
    window.stopSharedQuaggaScanner();
    if (typeof onDetectedCb === "function") {
      onDetectedCb(code);
    }
  }
};

window.stopSharedQuaggaScanner = function (expectedContainerId) {
  const session = activeQuaggaSession;
  if (
    expectedContainerId &&
    session &&
    session.containerId !== expectedContainerId
  ) {
    const fallbackContainer = document.getElementById(expectedContainerId);
    if (fallbackContainer) fallbackContainer.style.display = "none";
    return;
  }

  quaggaSessionSeq++;
  activeQuaggaSession = null;

  if (session && session.escHandler) {
    document.removeEventListener("keydown", session.escHandler);
  }
  if (session && session.videoObserver) {
    try {
      session.videoObserver.disconnect();
    } catch (e) {}
  }

  try {
    if (typeof Quagga !== "undefined") {
      Quagga.offDetected(window.handleQuaggaDetection);
      const stopRes = Quagga.stop();
      if (stopRes && typeof stopRes.catch === "function") {
        stopRes.catch(() => {});
      }
    }
  } catch (e) {}

  const targetEl =
    (session && session.targetId && document.getElementById(session.targetId)) ||
    null;
  if (targetEl) {
    try {
      const videoEl = targetEl.querySelector("video");
      if (videoEl && videoEl.srcObject && typeof videoEl.srcObject.getTracks === "function") {
        videoEl.srcObject.getTracks().forEach((track) => track.stop());
        videoEl.srcObject = null;
      }
    } catch (e) {}
    targetEl.innerHTML = "";
  }

  const containerEl =
    (session &&
      session.containerId &&
      document.getElementById(session.containerId)) ||
    (expectedContainerId && document.getElementById(expectedContainerId)) ||
    null;
  if (containerEl) {
    containerEl.style.display = "none";
  }

  quaggaScanCount = 0;
  lastScannedCode = "";
};

function isMobileScannerDevice() {
  const ua = navigator.userAgent || "";
  const isMobileUa =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const hasCoarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const hasFinePointerOnly =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: fine)").matches &&
    !hasCoarsePointer;
  if (hasFinePointerOnly && !isMobileUa) return false;
  return isMobileUa || hasCoarsePointer;
}

window.startSharedQuaggaScanner = function (options) {
  const opts = options || {};

  // На ПК / десктопе не вызываем камеру — просто фокусируем поле для USB/Bluetooth-сканера
  if (!isMobileScannerDevice()) {
    const inputEl = opts.inputId ? document.getElementById(opts.inputId) : null;
    if (inputEl) {
      inputEl.focus();
      if (typeof inputEl.select === "function") {
        inputEl.select();
      }
    }
    return;
  }

  const container = document.getElementById(opts.containerId);
  const target = document.getElementById(opts.targetId);

  if (!container || !target) return;

  // Повторное нажатие на ту же кнопку закрывает активный сканер
  if (activeQuaggaSession && activeQuaggaSession.containerId === opts.containerId) {
    window.stopSharedQuaggaScanner();
    return;
  }

  if (typeof Quagga === "undefined") {
    alert(getScannerTr("scanner_not_loaded", "Модуль сканера не загружен"));
    return;
  }

  // Pre-check доступности камеры (на iOS без HTTPS или при запрете WebKit getUserMedia отсутствует)
  if (
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== "function"
  ) {
    alert(
      getScannerTr(
        "scanner_camera_unavailable",
        "Камера недоступна в этом браузере. Проверьте разрешения и подключение по HTTPS.",
      ),
    );
    return;
  }

  bindQuaggaLifecycleAutoStop();

  // Гарантированно закрываем любую другую активную сессию камеры
  if (activeQuaggaSession) {
    window.stopSharedQuaggaScanner();
  }

  const sessionId = ++quaggaSessionSeq;
  const displayMode = opts.displayMode || "block";
  const isIos =
    typeof window.isIosBrowserDevice === "function"
      ? window.isIosBrowserDevice()
      : /iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
        ((Number(navigator.maxTouchPoints) || 0) > 1 &&
          /Macintosh/i.test(navigator.userAgent || ""));

  let escHandler = null;
  if (opts.closeOnEsc) {
    escHandler = function (e) {
      if (e.key === "Escape") {
        window.stopSharedQuaggaScanner();
      }
    };
    document.addEventListener("keydown", escHandler);
  }

  // На iOS WebKit атрибуты muted/playsinline/webkit-playsinline должны стоять на <video> ДО play()
  let videoObserver = null;
  if (typeof MutationObserver === "function") {
    videoObserver = new MutationObserver(function (mutations) {
      for (let i = 0; i < mutations.length; i++) {
        const added = mutations[i].addedNodes;
        for (let j = 0; j < added.length; j++) {
          const node = added[j];
          if (!node || node.nodeType !== 1) continue;
          if (node.nodeName === "VIDEO") {
            prepareQuaggaVideoElement(node);
          } else if (typeof node.querySelectorAll === "function") {
            const videos = node.querySelectorAll("video");
            for (let k = 0; k < videos.length; k++) {
              prepareQuaggaVideoElement(videos[k]);
            }
          }
        }
      }
    });
    videoObserver.observe(target, { childList: true, subtree: true });
  }

  activeQuaggaSession = {
    id: sessionId,
    containerId: opts.containerId,
    targetId: opts.targetId,
    onDetected: opts.onDetected,
    escHandler: escHandler,
    videoObserver: videoObserver,
  };

  quaggaScanCount = 0;
  lastScannedCode = "";
  container.style.display = displayMode;

  Quagga.init(
    {
      inputStream: {
        name: "Live",
        type: "LiveStream",
        target: target,
        constraints: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "environment", // Задняя камера
        },
      },
      locator: {
        patchSize: "medium",
        halfSample: true,
        area: {
          top: "40%",
          bottom: "40%",
          left: "0%",
          right: "0%",
        },
      },
      // На iOS WebKit воркеры Quagga2 вешают вкладку — принудительно 0
      numOfWorkers: isIos
        ? 0
        : navigator.hardwareConcurrency
          ? Math.min(navigator.hardwareConcurrency, 4)
          : 2,
      decoder: {
        // Все основные кассовые форматы
        readers: [
          "ean_reader",
          "ean_8_reader",
          "upc_reader",
          "upc_e_reader",
          "code_128_reader",
        ],
      },
      locate: true,
    },
    function (err) {
      // Если пользователь успел закрыть сканер до завершения инициализации
      if (!activeQuaggaSession || activeQuaggaSession.id !== sessionId) {
        try {
          Quagga.stop();
        } catch (e) {}
        return;
      }

      if (err) {
        console.error("Ошибка Quagga:", err);
        alert(
          getScannerTr("scanner_camera_err", "Ошибка доступа к камере: ") +
            (err.message || err),
        );
        window.stopSharedQuaggaScanner();
        return;
      }

      const videoEl = target.querySelector("video");
      if (videoEl) {
        prepareQuaggaVideoElement(videoEl);
      }

      Quagga.offDetected(window.handleQuaggaDetection);
      Quagga.onDetected(window.handleQuaggaDetection);
      Quagga.start();
    },
  );
};

// Обертка для Quick Edit
window.startQuaggaScanner = function () {
  window.startSharedQuaggaScanner({
    containerId: "quagga-scanner-container",
    targetId: "quagga-video-target",
    inputId: "qe-barcode",
    displayMode: "block",
    onDetected: function (code) {
      const barcodeInput = document.getElementById("qe-barcode");
      if (barcodeInput) {
        barcodeInput.value = code;
        if (typeof window.formatNtInput === "function") {
          window.formatNtInput(barcodeInput);
        }
        barcodeInput.blur();
      }
    },
  });
};

window.stopQuaggaScanner = function () {
  window.stopSharedQuaggaScanner("quagga-scanner-container");
};

// Обертка для поиска на главном экране кассы (#sb)
window.startPosSearchScanner = function () {
  if (isMobileScannerDevice()) {
    const sb = document.getElementById("sb");
    if (sb) sb.blur();
  }

  window.startSharedQuaggaScanner({
    containerId: "pos-scanner-modal",
    targetId: "pos-video-target",
    inputId: "sb",
    displayMode: "flex",
    closeOnEsc: true,
    onDetected: function (code) {
      const cleanCode = String(code || "").trim();
      const searchInput = document.getElementById("sb");
      if (!searchInput || !cleanCode) return;

      if (navigator.vibrate) {
        try {
          navigator.vibrate(40);
        } catch (e) {}
      }

      // 1. Подставляем считанный код в #sb
      searchInput.value = cleanCode;

      // 2. Если выбрана конкретная категория, проверяем точное (barcode / id) и частичное совпадение:
      // если подходящий товар находится в другой категории — переключаемся на "Все"
      if (
        typeof currentCategory !== "undefined" &&
        currentCategory !== "all" &&
        Array.isArray(db)
      ) {
        const targetCat = normalizeCategory(currentCategory);
        const qLower = cleanCode.toLowerCase();
        const isExactMatch = (item) => {
          if (!item) return false;
          const bc = String(item.barcode || "").trim();
          const idStr = String(item.id || "").trim();
          return (
            (bc !== "" && bc === cleanCode) ||
            (idStr !== "" && idStr === cleanCode)
          );
        };
        const isPartialMatch = (item) => {
          if (!item) return false;
          const bc = String(item.barcode || "").trim().toLowerCase();
          const idStr = String(item.id || "").trim().toLowerCase();
          const nm = String(item.name || "").trim().toLowerCase();
          return (
            (bc !== "" && bc.includes(qLower)) ||
            (idStr !== "" && idStr.includes(qLower)) ||
            (nm !== "" && nm.includes(qLower))
          );
        };

        const exactIdInAny = db.filter(
          (item) => item && String(item.id || "").trim() === cleanCode,
        );
        const exactIdInCurrent = exactIdInAny.some(
          (item) => normalizeCategory(item.category) === targetCat,
        );
        const exactInAny = db.filter(isExactMatch);
        const exactInCurrent = exactInAny.some(
          (item) => normalizeCategory(item.category) === targetCat,
        );
        const needAllCategory =
          (exactIdInAny.length > 0 && !exactIdInCurrent) ||
          (exactInAny.length > 0 && !exactInCurrent) ||
          (exactInAny.length === 0 &&
            db.some(isPartialMatch) &&
            !db.some(
              (item) =>
                isPartialMatch(item) &&
                normalizeCategory(item.category) === targetCat,
            ));

        if (needAllCategory) {
          currentCategory = "all";
          if (typeof renderCategories === "function") {
            renderCategories();
          }
        }
      }

      // 3. Синхронизируем состояние поля (#clear-search / #btn-pos-scan) и гарантированно фильтруем каталог
      const applyScanFilter = () => {
        if (typeof handleSearchInput === "function") {
          handleSearchInput();
        } else if (typeof filter === "function") {
          filter();
        }
        const catalogEl = document.getElementById("catalog");
        if (catalogEl) catalogEl.scrollTop = 0;
      };

      applyScanFilter();
      searchInput.blur();

      // Повторное применение после завершения закрытия камеры/репейнта на мобильных
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(applyScanFilter);
      }
      setTimeout(applyScanFilter, 120);
    },
  });
};

window.stopPosSearchScanner = function () {
  window.stopSharedQuaggaScanner("pos-scanner-modal");
};

// Функция для защиты от фантомных окон на iOS и адаптивной верстке
window.getLatestValue = function (idPrefix) {
  const elements = document.querySelectorAll(`[id="${idPrefix}"]`);
  for (let el of elements) {
    // Проверяем, видимо ли поле на экране
    if (el.offsetParent !== null) {
      return el.value || "";
    }
  }
  // Если видимого нет, пытаемся взять хотя бы из первого попавшегося
  return elements.length > 0 ? elements[0].value || "" : "";
};

window.saveQuickEdit = function (id) {
  const item = db.find((i) => String(i.id) === String(id));
  if (!item) {
    console.error("Ошибка: Товар не найден!");
    return;
  }

  // Адаптивная проверка режима (Приемка или Редактирование)
  const receiveBlocks = document.querySelectorAll("#qe-receive-block");
  let isReceiveMode = false;
  receiveBlocks.forEach((b) => {
    if (b.offsetParent !== null) isReceiveMode = true;
  });

  let payload = {};

  if (isReceiveMode) {
    // ==========================================
    // ВЕТКА А: ПРИХОД (с защитой полей для iOS)
    // ==========================================
    const rawQty = window.getLatestValue("qe-receive-qty");
    const rawPrice = window.getLatestValue("qe-receive-price");
    const rawSupplier = window.getLatestValue("qe-supplier-input");

    const qty = parseInt(String(rawQty).replace(/\D/g, ""), 10) || 0;
    const price = parseInt(String(rawPrice).replace(/\D/g, ""), 10) || 0;

    let supplier =
      typeof translations !== "undefined" &&
      translations[currentLang] &&
      translations[currentLang].modal_unknown_supplier
        ? translations[currentLang].modal_unknown_supplier
        : "Неизвестный поставщик";

    if (rawSupplier && rawSupplier.trim() !== "") {
      supplier = rawSupplier.trim();
    }

    if (qty <= 0) {
      alert("Пожалуйста, заполните количество корректно.");
      return;
    }

    const requestFingerprint =
      "income_" + Date.now() + "_" + Math.floor(Math.random() * 1000);

    payload = {
      action: "income",
      api_key: CLIENT_API_KEY,
      currency: "KZT",
      vat: 0,
      fingerprint: requestFingerprint,
      data: [
        {
          doc_no: "AUTO-" + Date.now(),
          supplier: supplier,
          item_id: String(item.id),
          item_name: item.name,
          qty: qty,
          cost: price,
          // === ЖЕСТКИЙ ФИЛЬТР КАТЕГОРИИ ИЗ СТАРОЙ БАЗЫ ===
          category: normalizeCategory(item.category),
          // ===============================================
          cbm: 0,
          weight: 0,
        },
      ],
    };

    item.stock = (parseFloat(item.stock) || 0) + qty;
  } else {
    // ==========================================
    // ВЕТКА Б: РЕДАКТИРОВАНИЕ (с защитой полей)
    // ==========================================
    const rawName = window.getLatestValue("qe-name");
    const rawPrice = window.getLatestValue("qe-price");
    const rawCategory = window.getLatestValue("qe-category");
    const rawBarcode = window.getLatestValue("qe-barcode");
    const rawMinStock = window.getLatestValue("qe-minstock");

    const newName = rawName.trim();

    if (newName === "" && item.name !== "" && item.name !== "Без названия") {
      alert(
        "Сработала защита: скрипт попытался сохранить пустое имя. Попробуйте еще раз.",
      );
      return;
    }

    const newPrice =
      parseFloat(String(rawPrice).replace(/\s/g, "").replace(",", ".")) || 0;
    const newMinStock =
      parseFloat(String(rawMinStock).replace(/\s/g, "").replace(",", ".")) || 0;

    // === НОВЫЙ ЖЕСТКИЙ ФИЛЬТР КАТЕГОРИИ ПРИ РЕДАКТИРОВАНИИ ===
    let newCategory = String(rawCategory || "").trim();
    if (newCategory === "new") {
      newCategory = window.getLatestValue("qe-new-category").trim();
    }

    newCategory = normalizeCategory(newCategory);
    // =========================================================

    payload = {
      action: "update_single_item",
      api_key: CLIENT_API_KEY,
      itemId: String(item.id),
      data: {
        item_name: newName,
        price: newPrice,
        category: newCategory,
        min_stock: newMinStock,
        barcode: rawBarcode.trim(),
      },
    };

    item.name = newName;
    item.item_name = newName;
    item.price = newPrice;
    item.category = newCategory;
    item.min_stock = newMinStock;
    item.barcode = rawBarcode.trim();
  }

  // ==========================================
  // ОТПРАВКА НА СЕРВЕР (без вывода payload/api_key в консоль)
  // ==========================================
  // === СОХРАНЯЕМ ИЗМЕНЕНИЯ В КЭШ, ЧТОБЫ ОНИ НЕ ИСЧЕЗЛИ ===
  if (typeof db !== "undefined") {
    window.safeLocalStorageSet("db_cache", JSON.stringify(db));
  }
  // =======================================================

  document.querySelectorAll("#quickEditModal").forEach((m) => m.remove());
  if (typeof render === "function") render();
  document.querySelectorAll("#quickEditModal").forEach((m) => m.remove());
  document
    .querySelectorAll("[data-tippy-root], .tippy-box, .dropdown-menu")
    .forEach((t) => t.remove());

  // Отправляем задачу диспетчеру очереди
  if (typeof window.addToOfflineQueue === "function") {
    window.addToOfflineQueue(payload);
  } else {
    console.error("Диспетчер не найден!");
  }

  const numpad = document.getElementById("custom-numpad");
  if (numpad) numpad.style.display = "none";
};

window.saveNewProduct = function () {
  // 1. Собираем данные из полей ввода
  const barcode = document.getElementById("nt-barcode").value.trim();
  const name = document.getElementById("nt-name").value.trim();

  // Берем поставщика
  const supplier =
    document.getElementById("nt-supplier-input").value.trim() || "Не указан";

  // === НОВЫЙ ЖЕСТКИЙ ФИЛЬТР КАТЕГОРИИ ===
  let category = normalizeCategory(
    document.getElementById("nt-category-input").value,
  );
  // =====================================

  // Очищаем цифры от пробелов
  const qty =
    parseInt(document.getElementById("nt-qty").value.replace(/\D/g, ""), 10) ||
    0;
  const priceIn =
    parseInt(
      document.getElementById("nt-price-in").value.replace(/\D/g, ""),
      10,
    ) || 0;
  const priceOut =
    parseInt(
      document.getElementById("nt-price-out").value.replace(/\D/g, ""),
      10,
    ) || 0;

  // 2. Базовая валидация (ТЕПЕРЬ С ПЕРЕВОДОМ)
  if (!name) {
    alert(translations[currentLang].msg_barcode_req);
    return;
  }

  if (qty <= 0) {
    alert(translations[currentLang].msg_qty_req);
    return;
  }

  // 3. Формируем пакет данных (payload)
  const requestFingerprint =
    "new_item_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
  const generatedItemId = "SKU-" + Date.now().toString(36).toUpperCase(); // 📌 ГЕНЕРИРУЕМ УНИКАЛЬНЫЙ ID например:SKU-LZZ12X45

  const payload = {
    action: "income",
    api_key: typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "",
    currency: "KZT",
    vat: 0,
    fingerprint: requestFingerprint,
    data: [
      {
        doc_no: "AUTO-NEW-" + Date.now(),
        supplier: supplier,
        item_id: generatedItemId, // 📌 Отправляем сгенерированный ID
        barcode: barcode, // 📌 Отправляем штрихкод отдельным полем
        item_name: name,
        qty: qty,
        cost: priceIn,
        price: priceOut,
        category: category,
        cbm: 0,
        weight: 0,
      },
    ],
  };

  // Блокируем кнопку (ТЕПЕРЬ С ПЕРЕВОДОМ)
  const saveBtn = document.getElementById("saveNewProductBtn");
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerText = translations[currentLang].btn_saving;
  }

  // 4. Отправляем запрос на бэкенд
  payload.session_token = window.getSessionToken();
  const newProdJoinKey = window.getStaffJoinKey();
  if (newProdJoinKey) {
    payload.join_key = newProdJoinKey;
  }
  fetch(typeof GATEWAY_URL !== "undefined" ? GATEWAY_URL : "", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: { "Content-Type": "text/plain;charset=utf-8" },
  })
    .then((res) => res.json())
    .then((response) => {
      if (response && response.error === "STAFF_KEY_REVOKED") {
        window.handleStaffKeyRevoked(response.message);
        return;
      }
      if (response && response.error === "AUTH_EXPIRED") {
        window.handleAuthExpired(response.message);
        return;
      }
      if (response && response.error) {
        alert(translations[currentLang].msg_server_err + response.error); // ПЕРЕВОД
      } else {
        // 5. Оптимистичное обновление UI: добавляем товар в кэш
        if (typeof db !== "undefined") {
          db.push({
            id: generatedItemId, // 📌 Сохраняем сгенерированный ID в локальный кэш
            barcode: barcode, // 📌 Штрихкод остается штрихкодом
            name: name,
            category: category,
            price: priceOut,
            cost: priceIn,
            stock: qty,
            min_stock: 0,
            kaspi_sku: "",
            reserved_qty: 0,
          });
          // === ДОБАВЛЯЕМ ЭТУ СТРОКУ, ЧТОБЫ ТОВАР НЕ СТИРАЛСЯ ДО СИНХРОНИЗАЦИИ ===
          window.safeLocalStorageSet("db_cache", JSON.stringify(db));
        }

        // Если есть функция обновления витрины
        if (typeof render === "function") render();

        // Закрываем модалку
        if (typeof toggleIncomeModule === "function") toggleIncomeModule();

        // Очищаем форму для следующего раза
        document.getElementById("nt-barcode").value = "";
        document.getElementById("nt-name").value = "";
        document.getElementById("nt-qty").value = "0";
        document.getElementById("nt-price-in").value = "0";
        document.getElementById("nt-price-out").value = "0";
      }
    })
    .catch((err) => {
      alert(translations[currentLang].msg_conn_err + err.message); // ПЕРЕВОД
    })
    .finally(() => {
      // Возвращаем кнопку в исходное состояние (ТЕПЕРЬ С ПЕРЕВОДОМ)
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerText = translations[currentLang].btn_save_ready;
      }
    });
};

// === (Конец П1) ===

// Криптографическое хеширование ПИН-кода на стороне кассы
async function getSecurePin(rawPin) {
  const encoder = new TextEncoder();
  const data = encoder.encode(String(rawPin).trim());
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Солёный хэш ПИН-кода для локального offline_pin (соль = CLIENT_API_KEY)
async function getOfflinePinHash(rawPin) {
  const salt =
    localStorage.getItem("CLIENT_API_KEY") ||
    (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "");
  const encoder = new TextEncoder();
  const data = encoder.encode(String(salt).trim() + ":" + String(rawPin).trim());
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function renderCategories() {
  const categories = new Set();
  document.querySelectorAll(".c-item").forEach((el) => {
    const cat = normalizeCategory(el.getAttribute("data-cat"));
    if (cat) categories.add(cat);
  });

  const bar = document.getElementById("categoryBar");
  if (!bar) return;

  const activeCat =
    currentCategory === "all" ? "all" : normalizeCategory(currentCategory);

  let html = `<div class="cat-btn ${activeCat === "all" ? "active" : ""}" 
                onmousedown="startCatHold('all', event)" 
                onmouseup="cancelCatHold()" 
                onmouseleave="cancelCatHold()" 
                ontouchstart="startCatHold('all', event)" 
                ontouchend="cancelCatHold()" 
                ontouchmove="cancelCatHold()"
                ontouchcancel="cancelCatHold()" 
                onclick="handleCatClick('all')" 
                data-i18n="cat_all">${window.escapeHtml(translations[currentLang].cat_all)}</div>`;

  categories.forEach((c) => {
    const safeCat = window.escapeHtml(c);
    const isUncategorized = c === "Без категории";
    const displayLabel = isUncategorized
      ? (translations[currentLang] &&
          translations[currentLang].cat_uncategorized) ||
        "Без категории"
      : c;
    const safeLabel = window.escapeHtml(displayLabel);
    const i18nAttr = isUncategorized ? ' data-i18n="cat_uncategorized"' : "";
    html += `<div class="cat-btn ${activeCat === c ? "active" : ""}" 
                data-cat="${safeCat}"${i18nAttr}
                onmousedown="startCatHold(this.dataset.cat, event)" 
                onmouseup="cancelCatHold()" 
                onmouseleave="cancelCatHold()" 
                ontouchstart="startCatHold(this.dataset.cat, event)" 
                ontouchend="cancelCatHold()" 
                ontouchmove="cancelCatHold()"
                ontouchcancel="cancelCatHold()" 
                onclick="handleCatClick(this.dataset.cat)">${safeLabel}</div>`;
  });

  bar.innerHTML = html;
}

function setCategory(cat) {
  currentCategory = cat;
  renderCategories();
  filter();
}

function checkBlockTimer() {
  if (window._pinBlockInterval) {
    clearInterval(window._pinBlockInterval);
    window._pinBlockInterval = null;
  }

  if (blockUntil > Date.now()) {
    const err = document.getElementById("login-error");
    const field = document.getElementById("pin-field");
    if (!err || !field) return true;

    field.style.color = "var(--accent-red)";
    err.style.color = "var(--accent-red)";
    err.style.visibility = "visible";

    const renderCountdown = () => {
      const remaining = Math.ceil((blockUntil - Date.now()) / 1000);
      const dict =
        (typeof translations !== "undefined" &&
          (translations[currentLang] || translations.ru)) ||
        {};

      if (remaining <= 0) {
        if (window._pinBlockInterval) {
          clearInterval(window._pinBlockInterval);
          window._pinBlockInterval = null;
        }
        failedAttempts = 0;
        blockUntil = 0;
        localStorage.removeItem("pos_fails");
        localStorage.removeItem("pos_block");
        localStorage.removeItem("pos_block_source");

        err.style.visibility = "hidden";
        field.style.color = "var(--accent-yellow)";
        err.innerText = dict.pin_wrong || "НЕВЕРНЫЙ ПИН-КОД";
      } else {
        const mins = Math.floor(remaining / 60);
        const secs = remaining % 60;
        const isServerBlock =
          localStorage.getItem("pos_block_source") === "server";
        const prefix = isServerBlock
          ? dict.pin_server_block || dict.pin_block || "БЛОКИРОВКА. ОЖИДАНИЕ: "
          : dict.pin_block || "БЛОКИРОВКА. ОЖИДАНИЕ: ";
        err.innerText = `${prefix}${mins}:${secs < 10 ? "0" : ""}${secs}`;
      }
    };

    renderCountdown();
    window._pinBlockInterval = setInterval(renderCountdown, 1000);
    return true;
  }
  return false;
}

function applyLanguage(lang, opts) {
  // 1. Лечим корень: если язык не передали (вызов из Токенизатора) или в кэше "undefined"
  if (lang !== "kz" && lang !== "ru") {
    lang =
      window.appCurrentLang ||
      (typeof currentLang === "string" ? currentLang : "") ||
      localStorage.getItem("pos_lang");
    if (lang !== "kz" && lang !== "ru") lang = "ru"; // финальный фолбэк
  }

  currentLang = lang;
  window.appCurrentLang = lang;
  window.safeLocalStorageSet("pos_lang", lang);
  const langRuEl = document.getElementById("lang-ru");
  const langKzEl = document.getElementById("lang-kz");
  if (langRuEl) langRuEl.classList.toggle("active", lang === "ru");
  if (langKzEl) langKzEl.classList.toggle("active", lang === "kz");
  if (typeof syncGoogleScreenControls_ === "function") {
    syncGoogleScreenControls_();
  }
  if (typeof syncSetupScreenControls_ === "function") {
    syncSetupScreenControls_();
  }
  if (typeof syncSetupInstallerHref_ === "function") {
    syncSetupInstallerHref_();
  }
  if (typeof syncGooglePermsProceedHref_ === "function") {
    syncGooglePermsProceedHref_();
  }
  if (typeof syncStaffInstallLangButtons === "function") {
    syncStaffInstallLangButtons();
  }

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    // 2. Безопасная 1574 строка: проверяем, что словарь для языка существует
    if (translations[lang] && translations[lang][key])
      el.innerText = translations[lang][key];
  });

  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const key = el.getAttribute("data-i18n-html");
    if (translations[lang] && translations[lang][key])
      el.innerHTML = translations[lang][key];
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (translations[lang] && translations[lang][key])
      el.placeholder = translations[lang][key];
  });

  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const key = el.getAttribute("data-i18n-aria");
    if (translations[lang] && translations[lang][key])
      el.setAttribute("aria-label", translations[lang][key]);
  });

  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    if (translations[lang] && translations[lang][key])
      el.setAttribute("title", translations[lang][key]);
  });

  if (typeof window.renderSettingsBgSyncStatus === "function") {
    window.renderSettingsBgSyncStatus();
  }
  if (typeof renderAndroidPwaProgressModal_ === "function") {
    renderAndroidPwaProgressModal_();
  }
  if (typeof syncBulkSelectUI_ === "function") {
    syncBulkSelectUI_();
  }

  sm(mode, { skipCartUpdate: Boolean(opts && opts.fromObserver) });
}

function sm(m, opts) {
  mode = m;
  document.getElementById("ms").classList.toggle("active-s", m === "sale");
  document.getElementById("mr").classList.toggle("active-r", m === "return");
  document.getElementById("cs").classList.toggle("r-theme", m === "return");
  document.getElementById("tl").innerText =
    m === "return"
      ? translations[currentLang].total_label_return
      : translations[currentLang].total_label_sale;

  // МАГИЯ ПЕРЕМЕННЫХ: Принудительно меняем базовый цвет ВСЕЙ программы
  if (m === "return") {
    document.body.style.setProperty("--bg-body", "var(--bg-return)");
  } else {
    document.body.style.removeProperty("--bg-body");
  }

  // Перерисовываем корзину при смене режима (или ручной смене языка),
  // но НЕ при авто-вызове из MutationObserver (domObserver), чтобы не уничтожать активную кнопку проверки Kaspi и фокус полей
  if (
    !(opts && opts.skipCartUpdate) &&
    typeof cart !== "undefined" &&
    cart.length > 0 &&
    typeof update === "function"
  ) {
    update();
  }
}

function syncPinDefaultHint_() {
  const hintEl = document.getElementById("pin-default-hint");
  if (!hintEl) return;
  let showHint = false;
  let loggedInOnce = false;
  try {
    showHint = localStorage.getItem("pos_show_default_pin_hint") === "1";
    loggedInOnce = localStorage.getItem("pos_pin_logged_in_once") === "1";
  } catch (e) {}
  hintEl.style.display = showHint && !loggedInOnce ? "block" : "none";
}

function addPin(digit) {
  if (currentPinInput.length < 4) {
    currentPinInput += digit;
    document.getElementById("pin-field").value = currentPinInput;
    if (currentPinInput.length === 4) {
      handleAutoLogin(currentPinInput);
    }
  }
}

function clearPin() {
  currentPinInput = "";
  document.getElementById("pin-field").value = "";
}

function delPin() {
  currentPinInput = currentPinInput.slice(0, -1);
  document.getElementById("pin-field").value = currentPinInput;
}

function saveOfflinePinCache(offlineSaltedPin, user, securedPin) {
  if (!offlineSaltedPin || !user) return;
  const safeUser = {
    uid: user.uid,
    name: user.name,
    role: user.role,
  };
  if (securedPin) {
    safeUser.secured_pin = String(securedPin).trim();
  }
  window.safeLocalStorageSet("offline_pin", offlineSaltedPin, {
    critical: true,
  });
  window.safeLocalStorageSet("offline_user", JSON.stringify(safeUser), {
    critical: true,
  });
  let pinsMap = {};
  try {
    const rawMap = localStorage.getItem("offline_pins_map");
    const parsed = rawMap ? JSON.parse(rawMap) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      pinsMap = parsed;
    }
  } catch (e) {
    pinsMap = {};
  }
  pinsMap[offlineSaltedPin] = safeUser;
  window.safeLocalStorageSet("offline_pins_map", JSON.stringify(pinsMap), {
    critical: true,
  });
}

function findOfflinePinUser(offlineSaltedPin, securedPin) {
  let hasAnyCachedPin = false;

  // 1. Мульти-пользовательская карта офлайн-PIN (все сотрудники, входившие на этом терминале)
  try {
    const rawMap = localStorage.getItem("offline_pins_map");
    if (rawMap) {
      const pinsMap = JSON.parse(rawMap);
      if (pinsMap && typeof pinsMap === "object" && !Array.isArray(pinsMap)) {
        if (Object.keys(pinsMap).length > 0) hasAnyCachedPin = true;
        const matched = pinsMap[offlineSaltedPin];
        if (matched && matched.uid && matched.role) {
          return { user: matched, hasAnyCachedPin: true };
        }
      }
    }
  } catch (e) {}

  // 2. Основной кэш последнего вошедшего сотрудника (offline_pin + offline_user)
  try {
    const savedPin = localStorage.getItem("offline_pin");
    const savedUserRaw = localStorage.getItem("offline_user");
    if (savedPin && savedUserRaw) {
      hasAnyCachedPin = true;
      if (offlineSaltedPin === savedPin) {
        const parsedUser = JSON.parse(savedUserRaw);
        if (parsedUser && parsedUser.uid && parsedUser.role) {
          return { user: parsedUser, hasAnyCachedPin: true };
        }
      }
    }
  } catch (e) {}

  // 3. Резервная сверка по staff_cache (если в записях сохранён pin_hash)
  try {
    const rawStaff = localStorage.getItem("staff_cache");
    if (rawStaff) {
      const cachedStaff = JSON.parse(rawStaff);
      if (Array.isArray(cachedStaff)) {
        const matchedStaff = cachedStaff.find(
          (s) =>
            s &&
            ((s.pin_hash &&
              (s.pin_hash === offlineSaltedPin || s.pin_hash === securedPin)) ||
              (s.offline_pin && s.offline_pin === offlineSaltedPin)),
        );
        if (matchedStaff && matchedStaff.uid && matchedStaff.role) {
          return {
            user: {
              uid: matchedStaff.uid,
              name: matchedStaff.name || matchedStaff.uid,
              role: matchedStaff.role,
            },
            hasAnyCachedPin: true,
          };
        }
      }
    }
  } catch (e) {}

  return { user: null, hasAnyCachedPin };
}

function grantOfflinePinLogin(user, field, err, securedPin) {
  if (securedPin) {
    window._activeSessionSecuredPin = String(securedPin).trim();
  } else if (user && user.secured_pin) {
    window._activeSessionSecuredPin = String(user.secured_pin).trim();
  }
  field.style.color = "var(--accent-green)";
  err.innerText =
    translations[currentLang].pin_granted +
    translations[currentLang].status_offline;
  err.style.color = "var(--accent-green)";
  err.style.visibility = "visible";

  setTimeout(() => {
    login(user);
    field.style.color = "var(--accent-yellow)";
    err.style.color = "var(--accent-red)";
    err.style.visibility = "hidden";
    err.innerText = translations[currentLang].pin_wrong;
  }, 400);
}

async function handleAutoLogin(val) {
  if (blockUntil > Date.now()) {
    clearPin();
    return;
  }

  // Жёсткая защита: без привязанного CLIENT_API_KEY вход по PIN (в т.ч. офлайн) запрещён
  let boundApiKey = "";
  try {
    boundApiKey = String(
      localStorage.getItem("CLIENT_API_KEY") ||
        (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
    ).trim();
  } catch (e) {
    boundApiKey =
      typeof CLIENT_API_KEY !== "undefined"
        ? String(CLIENT_API_KEY).trim()
        : "";
  }
  if (!boundApiKey) {
    clearPin();
    window.handleStaffKeyRevoked();
    return;
  }

  const err = document.getElementById("login-error");
  const field = document.getElementById("pin-field");

  const securedPin = await getSecurePin(val);
  const offlineSaltedPin = await getOfflinePinHash(val);

  // === НАЧАЛО: УМНАЯ ОФЛАЙН-АВТОРИЗАЦИЯ ===
  if (!navigator.onLine) {
    const offlineMatch = findOfflinePinUser(offlineSaltedPin, securedPin);

    if (offlineMatch.user) {
      grantOfflinePinLogin(offlineMatch.user, field, err, securedPin);
      return;
    } else {
      field.style.color = "var(--accent-red)";
      field.classList.add("error-shake");
      err.innerText = translations[currentLang].pin_no_internet;
      err.style.color = "var(--accent-red)";
      err.style.visibility = "visible";
      setTimeout(() => {
        field.classList.remove("error-shake");
        err.style.visibility = "hidden";
        field.style.color = "var(--accent-yellow)";
        clearPin();
      }, 1200);
      return;
    }
  }
  // === КОНЕЦ: ОФЛАЙН-АВТОРИЗАЦИЯ ===

  field.style.color = "var(--accent-blue)";
  err.innerText = translations[currentLang].pin_checking;
  err.style.color = "var(--accent-blue)";
  err.style.visibility = "visible";

  try {
    // Достаем актуальный API-ключ
    let activeApiKey =
      localStorage.getItem("CLIENT_API_KEY") ||
      (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "");

    // === НОВОЕ: КОНТРОЛЛЕР ТАЙМ-АУТА (6 СЕКУНД) ===
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 11000);

    const verifyPayload = {
      api_key: activeApiKey,
      action: "verifyPin",
      pin: securedPin,
    };
    const staffJoinKey = window.getStaffJoinKey();
    if (staffJoinKey) {
      verifyPayload.join_key = staffJoinKey;
    }

    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      signal: controller.signal, // Привязываем контроллер для прерывания
      body: JSON.stringify(verifyPayload),
    });

    clearTimeout(timeoutId); // Если успели вовремя - отменяем таймер смерти

    const textRes = await response.text();
    let res;
    try {
      res = JSON.parse(textRes);
    } catch (e) {
      throw new Error("SERVER_ERROR");
    }

    if (res.success) {
      failedAttempts = 0;
      blockUntil = 0;
      if (window._pinBlockInterval) {
        clearInterval(window._pinBlockInterval);
        window._pinBlockInterval = null;
      }
      localStorage.removeItem("pos_fails");
      localStorage.removeItem("pos_block");
      localStorage.removeItem("pos_block_source");
      try {
        localStorage.removeItem("pos_show_default_pin_hint");
      } catch (e) {}

      // Записываем session_token в localStorage ДО вызова login() / load()!
      if (res.session_token) {
        window.safeLocalStorageSet("session_token", res.session_token, {
          critical: true,
        });
      }

      window._activeSessionSecuredPin = securedPin;
      saveOfflinePinCache(offlineSaltedPin, res.user, securedPin);

      if (res.driveData) {
        window.safeLocalStorageSet("DRIVE_DATA", JSON.stringify(res.driveData));
      } else {
        try {
          localStorage.removeItem("DRIVE_DATA");
        } catch (e) {}
      }
      if (typeof res.kaspi_enabled === "boolean") {
        setKaspiIntegrationEnabled_(res.kaspi_enabled);
      }

      field.style.color = "var(--accent-green)";
      err.innerText = translations[currentLang].pin_granted;
      err.style.color = "var(--accent-green)";

      setTimeout(() => {
        login(res.user);
        field.style.color = "var(--accent-yellow)";
        err.style.color = "var(--accent-red)";
        err.style.visibility = "hidden";
        err.innerText = translations[currentLang].pin_wrong;
      }, 400);
    } else {
      if (res.error === "STAFF_KEY_REVOKED") {
        window.handleStaffKeyRevoked(res.message);
        return;
      }
      if (res.error === "RATE_LIMITED" || res.blocked === true) {
        const rateErr = new Error("RATE_LIMITED");
        rateErr.serverMessage = res.message;
        rateErr.retryAfterSec = Math.max(
          1,
          Number(res.retry_after_sec) || 300,
        );
        throw rateErr;
      }
      // Заблокированный магазин: не сбрасываем привязку, показываем сообщение
      if (
        res.error &&
        /\bTENANT_BLOCKED\b/i.test(
          String(res.error) + " " + String(res.message || ""),
        )
      ) {
        throw new Error("TENANT_BLOCKED");
      }
      // Автосброс при удалённой/несуществующей базе
      if (isInvalidStoreBindingError_(res)) {
        throw new Error("BAD_API_KEY");
      }
      const wrongPinErr = new Error("WRONG_PIN");
      if (typeof res.attempts_left === "number") {
        wrongPinErr.attemptsLeft = Math.max(0, res.attempts_left);
      }
      if (typeof res.attempts_used === "number") {
        wrongPinErr.attemptsUsed = res.attempts_used;
      }
      throw wrongPinErr;
    }
  } catch (error) {
    console.error("Ошибка авторизации:", error);

    if (error.message === "RATE_LIMITED") {
      const retrySec = Math.max(1, Number(error.retryAfterSec) || 300);
      blockUntil = Date.now() + retrySec * 1000;
      window.safeLocalStorageSet("pos_block", String(blockUntil));
      window.safeLocalStorageSet("pos_block_source", "server");
      field.classList.add("error-shake");
      setTimeout(() => {
        field.classList.remove("error-shake");
        clearPin();
      }, 800);
      checkBlockTimer();
      return;
    }

    if (error.message === "TENANT_BLOCKED") {
      field.style.color = "var(--accent-red)";
      field.classList.add("error-shake");
      err.innerText =
        (translations[currentLang] && translations[currentLang].auth_blocked) ||
        "Доступ приостановлен. Обратитесь в поддержку.";
      err.style.color = "var(--accent-red)";
      err.style.visibility = "visible";
      setTimeout(() => {
        field.classList.remove("error-shake");
        field.style.color = "var(--accent-yellow)";
        clearPin();
      }, 2200);
      return;
    }

    // Автоматический сброс при удалённой / невалидной базе (сохраняя pos_lang и pos_theme)
    if (error.message === "BAD_API_KEY") {
      window.handleInvalidStoreBinding("auth_notice_invalid_binding");
      return;
    }

    let isWrongPin = error.message === "WRONG_PIN";
    let attemptsLeft = 0;

    // Если запрос verifyPin упал по сети / таймауту (1 палка связи / обрыв) —
    // пробуем офлайн-вход по кэшированному PIN, не блокируя кассира
    if (!isWrongPin) {
      const offlineFallback = findOfflinePinUser(offlineSaltedPin, securedPin);
      if (offlineFallback.user) {
        grantOfflinePinLogin(offlineFallback.user, field, err, securedPin);
        return;
      }
    }

    if (isWrongPin) {
      if (typeof error.attemptsLeft === "number") {
        attemptsLeft = error.attemptsLeft;
        failedAttempts =
          typeof error.attemptsUsed === "number"
            ? error.attemptsUsed
            : Math.max(0, 5 - attemptsLeft);
        window.safeLocalStorageSet("pos_fails", failedAttempts);
      } else {
        failedAttempts++;
        window.safeLocalStorageSet("pos_fails", failedAttempts);

        if (failedAttempts >= 5) {
          blockUntil = Date.now() + 5 * 60 * 1000;
          window.safeLocalStorageSet("pos_block", blockUntil);
          try {
            localStorage.removeItem("pos_block_source");
          } catch (e) {}
          field.classList.add("error-shake");
          setTimeout(() => {
            field.classList.remove("error-shake");
            clearPin();
          }, 800);
          checkBlockTimer();
          return;
        }
        attemptsLeft = Math.max(0, 5 - failedAttempts);
      }
    }

    field.style.color = "var(--accent-red)";
    field.classList.add("error-shake");

    err.innerText = isWrongPin
      ? `${translations[currentLang].pin_wrong_left}${attemptsLeft}`
      : translations[currentLang].pin_no_internet;
    err.style.color = "var(--accent-red)";
    err.style.visibility = "visible";

    setTimeout(() => {
      field.classList.remove("error-shake");
      err.style.visibility = "hidden";
      field.style.color = "var(--accent-yellow)";
      clearPin();
    }, 1200);
  }
}
async function login(user) {
  // Новая эпоха сессии: отменяем все устаревшие сетевые ответы предыдущего сотрудника
  // и гарантированно очищаем незавершённую корзину, режим, черновики и открытые модалки
  window._userSessionEpoch = (window._userSessionEpoch || 0) + 1;
  window._reportRenderSeq = (window._reportRenderSeq || 0) + 1;
  const loginEpoch = window._userSessionEpoch;
  if (typeof abortPosDataLoad_ === "function") {
    abortPosDataLoad_();
  }
  if (typeof resetItemLongPressState_ === "function") {
    resetItemLongPressState_();
  }
  if (typeof abortTodayReportPreload_ === "function") {
    abortTodayReportPreload_();
  }
  window._activeShiftTotalsRam = null;
  window._lastTodayReportPreloadAt = 0;
  window._lastTodayReportPreloadScope = "";
  resetPosSessionWorkspace_();

  currentUser = user;
  window.safeLocalStorageSet("user_role", user.role, { critical: true });
  window.safeLocalStorageSet("user_uid", user.uid, { critical: true });
  window.safeLocalStorageSet("pos_pin_logged_in_once", "1");
  try {
    localStorage.removeItem("pos_show_default_pin_hint");
  } catch (e) {}
  syncPinDefaultHint_();
  const badge = document.getElementById("cashier-info");
  badge.innerText = `👤 ${user.name.toUpperCase()} (${user.uid})`;
  badge.style.display = "inline-block";
  clearPin();
  document.getElementById("sb").blur();

  // Сразу очищаем DOM «Отчёта» от следов предыдущего сотрудника, синхронно гидратируем
  // каталог из локального кэша (не завися от window.isPosDataLoading) и рисуем нижнюю панель
  if (typeof resetReportModalDom_ === "function") {
    resetReportModalDom_(true);
  }
  if (typeof hydrateCatalogFromLocalCache_ === "function") {
    hydrateCatalogFromLocalCache_();
  } else if (typeof window.recomputeAndRenderBottomTotals === "function") {
    window.recomputeAndRenderBottomTotals();
  }

  // Снимаем блокировку и показываем основной интерфейс только после полной инициализации входа
  document.getElementById("pin-screen").style.display = "none";
  setPosAuthLocked_(false);
  if (typeof syncAndroidPwaInstallUi_ === "function") {
    syncAndroidPwaInstallUi_();
  }

  // === НЕБЛОКИРУЮЩАЯ ФОНОВАЯ СИНХРОНИЗАЦИЯ ПРИ ВХОДЕ ПО PIN ===
  // Мгновенно открываем кассу на локальном кэше и запускаем лёгкий ping -> delta/full
  // с индикатором на кнопке обновления (↻), без блокирующего оверлея и всплывающих ошибок сети.
  const syncPromise = refreshPosData(true, false, {
    showSpinner: true,
    silentErrors: true,
    hydrateCacheOnOffline: true,
  }).catch((err) => {
    console.warn("Фоновая синхронизация при входе по PIN не удалась:", err);
  });

  // Запускаем фоновый пульс (флаг window.isPosDataLoading защищает от дублирующего параллельного запроса)
  if (typeof startBackgroundPulse === "function") {
    startBackgroundPulse();
  }

  // После первичной проверки обновлений досинхронизируем очередь, отчёт и справочники менеджера
  // (не плодим шторм параллельных запросов в GAS в момент входа)
  syncPromise.finally(() => {
    if (!currentUser || window._userSessionEpoch !== loginEpoch) return;

    if (typeof window.syncOfflineQueue === "function" && navigator.onLine) {
      window.syncOfflineQueue();
    }

    const repModalEl = document.getElementById("report-modal");
    const isReportModalVisible = Boolean(
      repModalEl && repModalEl.style.display && repModalEl.style.display !== "none",
    );
    if (
      typeof window.preloadTodayReportSilently === "function" &&
      navigator.onLine &&
      !window._isReportFetchInFlight &&
      !isReportModalVisible
    ) {
      window.preloadTodayReportSilently(true);
    }

    const isManagerUser = user && user.role === "manager";
    if (
      isManagerUser &&
      typeof window.preloadDriveBaseUrls === "function" &&
      navigator.onLine
    ) {
      window.preloadDriveBaseUrls(false);
    }
    if (
      isManagerUser &&
      typeof loadSuppliers === "function" &&
      navigator.onLine
    ) {
      loadSuppliers();
    }

    const tplSelect = document.getElementById("kaspiTemplateSelect");
    const isAlreadyLoaded = tplSelect && tplSelect.options.length > 2;

    if (
      isManagerUser &&
      typeof loadKaspiTemplatesFromServer === "function" &&
      !isAlreadyLoaded &&
      navigator.onLine
    ) {
      loadKaspiTemplatesFromServer(true);
    }
  });
}

function logout() {
  setPosAuthLocked_(true);
  if (typeof window.stopSharedQuaggaScanner === "function") {
    window.stopSharedQuaggaScanner();
  }
  window._userSessionEpoch = (window._userSessionEpoch || 0) + 1;
  window._reportRenderSeq = (window._reportRenderSeq || 0) + 1;
  if (typeof abortPosDataLoad_ === "function") {
    abortPosDataLoad_();
  }
  if (typeof resetItemLongPressState_ === "function") {
    resetItemLongPressState_();
  }
  if (typeof abortTodayReportPreload_ === "function") {
    abortTodayReportPreload_();
  }
  window._activeShiftTotalsRam = null;
  window._lastTodayReportPreloadAt = 0;
  window._lastTodayReportPreloadScope = "";

  currentUser = null;
  window._activeSessionSecuredPin = "";
  window._silentReauthPromise = null;
  resetPosSessionWorkspace_();
  db = [];
  const catalogEl = document.getElementById("catalog");
  if (catalogEl) catalogEl.innerHTML = "";
  staffList = [];
  window.suppliers = [];
  window.suppliersList = [];

  // Очищаем оперативный RAM-кэш и состояние фоновых операций с фото
  photoSessionEpoch++;
  photoRamCache.clear();
  pendingPhotoOps.clear();
  photoOpSeq.clear();
  selectedItemId = null;
  tempBase64 = null;

  // При обычном выходе (смене кассира) очищаем активную сессию, DOM и устаревшие неизолированные кэши;
  // сохраняем изолированные по apiKey+uid+role кэши report_today_v2_* и shift_totals_v2_*,
  // а также offline_pin, offline_user, offline_pins_map, staff_cache, db_cache, CLIENT_API_KEY, offlineQueue,
  // чтобы сотрудник мог вернуться на смену (в т.ч. без интернета) без потери своих данных и без утечки чужих
  const keysToRemove = [
    "session_token",
    "DRIVE_DATA",
    "user_role",
    "user_uid",
  ];
  keysToRemove.forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  });
  window.kaspiTemplatesList = [];
  window.kaspiTemplatesLoaded = false;
  window.kaspiTemplateCache = {};
  window._staffJoinKeyEpoch = (window._staffJoinKeyEpoch || 0) + 1;
  window._currentStaffJoinKey = "";
  window._currentStaffJoinKeyApiKey = "";
  if (typeof syncAndroidPwaInstallUi_ === "function") {
    syncAndroidPwaInstallUi_();
  }
  window._lastSyncWarning = null;
  if (typeof window.resetDriveBaseCache === "function") {
    window.resetDriveBaseCache();
  }
  const staffGroupEl = document.getElementById("settings-staff-access-group");
  if (staffGroupEl) staffGroupEl.style.display = "none";
  const staffLinkInp = document.getElementById("staff-join-link-input");
  if (staffLinkInp) staffLinkInp.value = "";
  try {
    Object.keys(localStorage).forEach((k) => {
      if (
        (k.startsWith("report_") && !k.startsWith("report_today_v2_")) ||
        k.startsWith("totals_cache_")
      ) {
        localStorage.removeItem(k);
      }
    });
  } catch (e) {}

  // Немедленно очищаем DOM «Отчёта» и обнуляем нижнюю панель, чтобы сменщик не увидел чужих цифр
  if (typeof resetReportModalDom_ === "function") {
    resetReportModalDom_(true);
  }
  if (typeof renderBottomTotalsDom_ === "function") {
    renderBottomTotalsDom_(createEmptyTotalsObj_());
  } else {
    ["sum-cash", "sum-qr", "sum-red", "sum-card", "sum-trans"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerText = "0 ₸";
    });
  }

  document.getElementById("cashier-info").style.display = "none";
  document.getElementById("pin-screen").style.display = "flex";
  syncPinDefaultHint_();
  clearPin();

  // === ОСТАНАВЛИВАЕМ ФОНОВЫЕ ПРОЦЕССЫ ===
  // Чтобы касса не отправляла запросы, пока никого нет за терминалом
  if (typeof stopBackgroundPulse === "function") {
    stopBackgroundPulse();
  }
}

function showSyncNotice(icon, textKey, detailText = "") {
  const dict = translations[currentLang] || translations.ru || {};
  const baseText = dict[textKey] || "";
  const message = detailText ? `${baseText}: ${detailText}` : baseText;
  if (!message) return;
  if (typeof Swal !== "undefined" && Swal && typeof Swal.fire === "function") {
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: icon,
      title: message,
      showConfirmButton: false,
      timer: icon === "error" || icon === "info" ? 5000 : 3500,
      timerProgressBar: true,
      background: "var(--bg-modal)",
      color: "var(--text-main)",
    });
  } else {
    alert(message);
  }
}

function abortPosDataLoad_() {
  window._posLoadSeq = (window._posLoadSeq || 0) + 1;
  const ctrl = window._posLoadAbortController;
  window._posLoadAbortController = null;
  if (ctrl) {
    try {
      ctrl.abort();
    } catch (e) {}
  }
  window.isPosDataLoading = false;
  window._isFullSyncInFlight = false;
  window._pendingFullSyncAfterLoad = false;
  window._pendingSyncAfterLoad = null;
}

function hydrateCatalogFromLocalCache_() {
  let hydrated = false;
  try {
    const cachedDb = localStorage.getItem("db_cache");
    if (cachedDb) {
      const parsedDb = JSON.parse(cachedDb);
      if (Array.isArray(parsedDb)) {
        db = parsedDb;
        hydrated = true;
      }
    }
  } catch (e) {
    console.error("Ошибка чтения db_cache:", e);
  }
  try {
    const cachedStaff = localStorage.getItem("staff_cache");
    if (cachedStaff) {
      const parsedStaff = JSON.parse(cachedStaff);
      if (Array.isArray(parsedStaff)) {
        staffList = parsedStaff;
      }
    }
  } catch (e) {
    console.error("Ошибка чтения staff_cache:", e);
  }
  if (typeof window.recomputeAndRenderBottomTotals === "function") {
    window.recomputeAndRenderBottomTotals();
  }
  if (typeof render === "function") {
    render();
  }
  return hydrated && Array.isArray(db) && db.length > 0;
}

async function load(isFullSync = false, options = {}) {
  if (window.isPosDataLoading) return;
  const myLoadSeq = (window._posLoadSeq || 0) + 1;
  window._posLoadSeq = myLoadSeq;
  const loadController =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  window._posLoadAbortController = loadController;
  window.isPosDataLoading = true;
  window._isFullSyncInFlight = Boolean(isFullSync);
  const silentErrors = Boolean(options && options.silentErrors);

  try {
    const loadEpoch = window._userSessionEpoch || 0;
    const isLoadStale_ = () =>
      myLoadSeq !== (window._posLoadSeq || 0) ||
      Boolean(
        loadController &&
          loadController.signal &&
          loadController.signal.aborted,
      ) ||
      typeof currentUser === "undefined" ||
      !currentUser ||
      loadEpoch !== (window._userSessionEpoch || 0);
    const loadScope =
      typeof getActiveUserScope_ === "function" ? getActiveUserScope_() : null;
    const loadStartTs = Date.now();
    const localTimestamp = localStorage.getItem("db_timestamp") || "0";
    const localCatalogSig = localStorage.getItem("db_catalog_sig");
    let forceFullFetch = Boolean(isFullSync);

    // 1. МГНОВЕННАЯ ЗАГРУЗКА ИЗ КЭША
    hydrateCatalogFromLocalCache_();

    // Если после чтения локального кэша каталог пуст — принудительно запрашиваем полную базу (last_sync=0),
    // чтобы дельта-ответ с несколькими обновлёнными товарами не перезаписал весь каталог.
    if (!Array.isArray(db) || db.length === 0) {
      forceFullFetch = true;
    }

    if (!navigator.onLine) return;
    if (isLoadStale_()) {
      return;
    }

    // === БЛОК 1: МИКРО-ПИНГ (С ТАЙМ-АУТОМ 10 СЕК) ===
    let activeSessionToken = window.getSessionToken();
    if (
      !activeSessionToken &&
      typeof window.ensureSilentSessionReauth === "function"
    ) {
      const reauth = await window.ensureSilentSessionReauth(false);
      if (isLoadStale_()) return;
      if (reauth && reauth.ok && reauth.token) {
        activeSessionToken = reauth.token;
      } else if (
        reauth &&
        (reauth.reason === "network" || reauth.reason === "offline")
      ) {
        return;
      }
    }
    const activeStaffJoinKey = window.getStaffJoinKey();
    if (!isFullSync && !forceFullFetch && localStorage.getItem("db_cache")) {
      const pingController = new AbortController();
      const onAbortPing = () => {
        try {
          pingController.abort();
        } catch (e) {}
      };
      if (loadController && loadController.signal) {
        if (loadController.signal.aborted) return;
        loadController.signal.addEventListener("abort", onAbortPing, {
          once: true,
        });
      }
      const pingTimeout = setTimeout(() => pingController.abort(), 10000);
      try {
        const pingPayload = {
          action: "ping",
          api_key: typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "",
          session_token: activeSessionToken,
        };
        if (activeStaffJoinKey) {
          pingPayload.join_key = activeStaffJoinKey;
        }

        const pingRes = await fetch(
          typeof APPS_SCRIPT_URL !== "undefined" ? APPS_SCRIPT_URL : "",
          {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(pingPayload),
            redirect: "follow",
            signal: pingController.signal,
          },
        );

        clearTimeout(pingTimeout);
        const pingText = await pingRes.text();
        if (isLoadStale_()) return;

        if (!pingText.trim().startsWith("<")) {
          const pingData = JSON.parse(pingText);
          if (pingData && pingData.error === "STAFF_KEY_REVOKED") {
            window.handleStaffKeyRevoked(pingData.message);
            return;
          }
          if (isInvalidStoreBindingError_(pingData)) {
            window.handleInvalidStoreBinding("auth_notice_invalid_binding");
            return;
          }
          if (pingData && pingData.error === "AUTH_EXPIRED") {
            if (typeof window.ensureSilentSessionReauth === "function") {
              const reauth = await window.ensureSilentSessionReauth(true);
              if (isLoadStale_()) return;
              if (reauth && reauth.ok && reauth.token) {
                activeSessionToken = reauth.token;
              } else if (
                reauth &&
                (reauth.reason === "network" || reauth.reason === "offline")
              ) {
                return;
              } else {
                window.handleAuthExpired(pingData.message);
                return;
              }
            } else {
              window.handleAuthExpired(pingData.message);
              return;
            }
          }
          if (
            pingData.success &&
            pingData.timestamp !== undefined &&
            pingData.timestamp !== null
          ) {
            const pingTs = String(pingData.timestamp).trim();
            const hasServerSig =
              pingData.catalog_sig !== undefined &&
              pingData.catalog_sig !== null &&
              String(pingData.catalog_sig).trim() !== "";
            const serverSig = hasServerSig
              ? String(pingData.catalog_sig).trim()
              : null;
            const tsMatches = String(localTimestamp).trim() === pingTs;
            const sigChanged = hasServerSig && serverSig !== localCatalogSig;

            if (
              tsMatches &&
              !sigChanged &&
              localStorage.getItem("logistics_blocks_cache") !== null
            ) {
              console.log("✅ База актуальна, загрузка отменена.");
              return;
            }
            if (tsMatches && sigChanged) {
              forceFullFetch = true;
              console.log(
                "🔍 Сигнатура каталога изменилась без смены timestamp — запускаем полную синхронизацию.",
              );
            }
            window._pendingTimestamp = pingTs;
          }
        }
      } catch (pingErr) {
        if (isLoadStale_()) return;
        console.warn(
          "⚠️ Ошибка пинга (возможно, сервер занят):",
          pingErr.message,
        );
      } finally {
        clearTimeout(pingTimeout);
        if (loadController && loadController.signal) {
          loadController.signal.removeEventListener("abort", onAbortPing);
        }
      }
    }

    if (isLoadStale_()) return;

    // === БЛОК 2: ЗАГРУЗКА БАЗЫ ИЛИ ДЕЛЬТЫ (С ТАЙМ-АУТОМ 25 СЕК, 2 ПОПЫТКИ) ===
    let fetchSuccess = false;
    let data = null;
    const timeToSend = forceFullFetch ? "0" : localTimestamp;
    const joinKeyQs = activeStaffJoinKey
      ? `&join_key=${encodeURIComponent(activeStaffJoinKey)}`
      : "";
    const buildInitialDataUrl = (tok) =>
      `${typeof APPS_SCRIPT_URL !== "undefined" ? APPS_SCRIPT_URL : ""}?action=getInitialData&api_key=${encodeURIComponent(typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "")}&session_token=${encodeURIComponent(tok)}${joinKeyQs}&t=${Date.now()}&last_sync=${encodeURIComponent(timeToSend)}`;

    let loadAuthRetried = false;
    for (let i = 0; i < 2; i++) {
      if (isLoadStale_()) return;
      const dbController = new AbortController();
      const onAbortDb = () => {
        try {
          dbController.abort();
        } catch (e) {}
      };
      if (loadController && loadController.signal) {
        if (loadController.signal.aborted) return;
        loadController.signal.addEventListener("abort", onAbortDb, {
          once: true,
        });
      }
      const dbTimeout = setTimeout(() => dbController.abort(), 25000);
      try {
        const res = await fetch(buildInitialDataUrl(activeSessionToken), {
          redirect: "follow",
          signal: dbController.signal,
        });

        clearTimeout(dbTimeout);
        const text = await res.text();
        if (isLoadStale_()) return;

        if (text.trim().startsWith("<"))
          throw new Error("Сервер вернул HTML вместо JSON");

        data = JSON.parse(text);
        if (data && data.error === "STAFF_KEY_REVOKED") {
          window.handleStaffKeyRevoked(data.message);
          return;
        }
        if (isInvalidStoreBindingError_(data)) {
          window.handleInvalidStoreBinding("auth_notice_invalid_binding");
          return;
        }
        if (data && data.error === "AUTH_EXPIRED") {
          if (
            !loadAuthRetried &&
            typeof window.ensureSilentSessionReauth === "function"
          ) {
            loadAuthRetried = true;
            const reauth = await window.ensureSilentSessionReauth(true);
            if (isLoadStale_()) return;
            if (reauth && reauth.ok && reauth.token) {
              activeSessionToken = reauth.token;
              i = Math.max(-1, i - 1);
              continue;
            }
            if (
              reauth &&
              (reauth.reason === "network" || reauth.reason === "offline")
            ) {
              return;
            }
          }
          window.handleAuthExpired(data.message);
          return;
        }
        if (data && (data.success === false || data.error)) {
          const errDetail = String(data.message || data.error || "").trim();
          console.error("Ошибка сервера при загрузке базы:", errDetail);
          if (!silentErrors) {
            showSyncNotice("error", "sync_err_server", errDetail);
          }
          return;
        }
        fetchSuccess = true;
        break;
      } catch (err) {
        if (isLoadStale_()) return;
        console.warn(
          `Попытка ${i + 1} из 2 для загрузки базы не удалась:`,
          err.message,
        );
        if (i < 1) await new Promise((resolve) => setTimeout(resolve, 800));
      } finally {
        clearTimeout(dbTimeout);
        if (loadController && loadController.signal) {
          loadController.signal.removeEventListener("abort", onAbortDb);
        }
      }
    }

    if (isLoadStale_()) return;

    if (!fetchSuccess || !data) {
      console.warn("Не удалось обновить базу с сервера.");
      if (!silentErrors) {
        showSyncNotice("error", "sync_err_network");
      }
      return;
    }

    if (isLoadStale_()) {
      return;
    }

    // === БЛОК 3: УМНОЕ СЛИЯНИЕ (с защитой активных фоновых фото-операций) ===
    try {
      if (Array.isArray(data.items)) {
        const prevImgById = new Map(
          (db || []).map((item) => [String(item.id), item.img || ""]),
        );
        const mergedIncoming = data.items.map((rawItem) => {
          const key = String(rawItem.id);
          const pendingOp = pendingPhotoOps.get(key);
          if (pendingOp) {
            const preservedImg =
              pendingOp.type === "delete" ? "" : prevImgById.get(key) || "";
            return Object.assign({}, rawItem, { img: preservedImg });
          }
          if (
            prevImgById.has(key) &&
            String(prevImgById.get(key) || "") !== String(rawItem.img || "")
          ) {
            photoRamCache.delete(key);
          }
          return rawItem;
        });

        if (forceFullFetch || localTimestamp === "0" || !db || db.length === 0) {
          db = mergedIncoming;
          console.log("📥 Полная загрузка базы: " + db.length + " товаров.");
        } else {
          let updatedCount = mergedIncoming.length;
          if (updatedCount > 0) {
            let dbMap = new Map(db.map((item) => [String(item.id), item]));
            mergedIncoming.forEach((newItem) => {
              dbMap.set(String(newItem.id), newItem);
            });
            db = Array.from(dbMap.values());
            console.log(
              `🔄 Дельта-синхронизация: обновлено ${updatedCount} товаров.`,
            );
          } else {
            console.log("🔄 Дельта-синхронизация: изменений в товарах нет.");
          }
          if (Array.isArray(data.active_ids)) {
            const activeIdSet = new Set(data.active_ids.map(String));
            const beforeCount = db.length;
            db = db.filter((item) => {
              const keep = activeIdSet.has(String(item.id));
              if (!keep) photoRamCache.delete(String(item.id));
              return keep;
            });
            const removedCount = beforeCount - db.length;
            if (removedCount > 0) {
              console.log(`🧹 Удалено призрачных товаров: ${removedCount}.`);
            }
          }
        }
        if (currentCategory !== "all") {
          const normCurrentCat = normalizeCategory(currentCategory);
          const hasCurrentCat = db.some(
            (item) => normalizeCategory(item.category) === normCurrentCat,
          );
          if (!hasCurrentCat) {
            currentCategory = "all";
          } else {
            currentCategory = normCurrentCat;
          }
        }
        window.safeLocalStorageSet("db_cache", JSON.stringify(db));
      }

      if (data.staff) {
        staffList = data.staff;
        window.safeLocalStorageSet("staff_cache", JSON.stringify(staffList), {
          critical: true,
        });
      }
      if (data.synonyms && Object.keys(data.synonyms).length > 0)
        invoiceSynonyms = data.synonyms;
      if (data.suppliers) {
        window.suppliersList = data.suppliers;
        window.safeLocalStorageSet(
          "suppliers_cache",
          JSON.stringify(data.suppliers),
        );
      }
      if (Array.isArray(data.logisticsBlocks)) {
        window.logisticsBlocks = data.logisticsBlocks;
        window.safeLocalStorageSet(
          "logistics_blocks_cache",
          JSON.stringify(data.logisticsBlocks),
        );
      }
      if (
        data.logisticsBlockMarkers &&
        typeof data.logisticsBlockMarkers === "object"
      ) {
        window.logisticsBlockMarkers = data.logisticsBlockMarkers;
        window.safeLocalStorageSet(
          "logistics_markers_cache",
          JSON.stringify(data.logisticsBlockMarkers),
        );
      }
      if (typeof data.kaspi_enabled === "boolean") {
        setKaspiIntegrationEnabled_(data.kaspi_enabled);
      }
      if (typeof window.populateLogisticsSelect === "function") {
        const intSel = document.getElementById("internalLogisticsSelect");
        if (intSel) window.populateLogisticsSelect(intSel, intSel.value);
      }

      const t = data.totals || {
        cash: 0,
        qr_kaspi: 0,
        installment: 0,
        pos_terminal: 0,
        transfer: 0,
      };
      if (typeof applyServerTotalsSnapshot_ === "function") {
        applyServerTotalsSnapshot_(t, {
          dateISO: getLocalTodayISO_(),
          snapshotStartTs: loadStartTs,
          scope: loadScope,
        });
      }
      if (typeof window.recomputeAndRenderBottomTotals === "function") {
        window.recomputeAndRenderBottomTotals();
      }

      if (typeof render === "function") render();

      const nextServerTs =
        data.server_timestamp !== undefined &&
        data.server_timestamp !== null &&
        String(data.server_timestamp).trim() !== ""
          ? String(data.server_timestamp).trim()
          : window._pendingTimestamp !== undefined &&
              window._pendingTimestamp !== null &&
              String(window._pendingTimestamp).trim() !== ""
            ? String(window._pendingTimestamp).trim()
            : "";

      if (nextServerTs) {
        window.safeLocalStorageSet("db_timestamp", nextServerTs);
      }
      if (
        data.catalog_sig !== undefined &&
        data.catalog_sig !== null &&
        String(data.catalog_sig).trim() !== ""
      ) {
        window.safeLocalStorageSet(
          "db_catalog_sig",
          String(data.catalog_sig).trim(),
        );
      }
      if (window._pendingTimestamp !== undefined) {
        delete window._pendingTimestamp;
      }
      if (
        data &&
        data.sync_warning &&
        typeof window.maybeShowPullSyncWarning === "function"
      ) {
        window.maybeShowPullSyncWarning(data.sync_warning);
      }
      if (
        typeof window.preloadTodayReportSilently === "function" &&
        navigator.onLine &&
        typeof currentUser !== "undefined" &&
        currentUser
      ) {
        window.preloadTodayReportSilently(false);
      }
    } catch (e) {
      console.error("Ошибка обработки полученных данных", e);
    }
  } finally {
    if (myLoadSeq === (window._posLoadSeq || 0)) {
      if (window._posLoadAbortController === loadController) {
        window._posLoadAbortController = null;
      }
      window.isPosDataLoading = false;
      window._isFullSyncInFlight = false;
      const queuedSync = window._pendingSyncAfterLoad;
      const queuedFull = Boolean(window._pendingFullSyncAfterLoad);
      window._pendingSyncAfterLoad = null;
      window._pendingFullSyncAfterLoad = false;

      if (queuedSync || queuedFull) {
        const targetEpoch = queuedSync
          ? queuedSync.epoch
          : window._userSessionEpoch || 0;
        const runIsSilent = queuedSync ? queuedSync.isSilent : false;
        const runIsFull = Boolean(
          queuedFull || (queuedSync && queuedSync.isFullSync),
        );
        const runOptions = (queuedSync && queuedSync.options) || {};
        setTimeout(() => {
          if (
            typeof currentUser !== "undefined" &&
            currentUser &&
            (window._userSessionEpoch || 0) === targetEpoch
          ) {
            refreshPosData(runIsSilent, runIsFull, runOptions);
          }
        }, 0);
      } else {
        const syncBtn = document.getElementById("btn-sync-data");
        if (syncBtn && syncBtn.classList.contains("sync-spin")) {
          stopSyncSpinner_(600);
        }
      }
    }
  }
}

function startSyncSpinner_() {
  if (window._syncSpinStopTimer) {
    clearTimeout(window._syncSpinStopTimer);
    window._syncSpinStopTimer = null;
  }
  const btn = document.getElementById("btn-sync-data");
  if (btn) {
    btn.classList.add("sync-spin");
  }
}

function stopSyncSpinner_(delayMs = 600) {
  if (window._syncSpinStopTimer) {
    clearTimeout(window._syncSpinStopTimer);
    window._syncSpinStopTimer = null;
  }
  window._syncSpinStopTimer = setTimeout(() => {
    window._syncSpinStopTimer = null;
    if (window.isPosDataLoading) return;
    const btn = document.getElementById("btn-sync-data");
    if (btn) {
      btn.classList.remove("sync-spin");
    }
  }, delayMs);
}

async function refreshPosData(isSilent = false, isFullSync = false, options = {}) {
  const showSpinner =
    options && options.showSpinner !== undefined
      ? Boolean(options.showSpinner)
      : !isSilent;
  const silentErrors =
    options && options.silentErrors !== undefined
      ? Boolean(options.silentErrors)
      : Boolean(isSilent);

  if (!navigator.onLine) {
    // При офлайн-входе всё равно поднимаем локальный кэш каталога без сетевых запросов
    if (options && options.hydrateCacheOnOffline && typeof load === "function") {
      try {
        await load(false, { silentErrors: true });
      } catch (e) {}
    }
    // Выдаем ошибку только если обновление запрошено вручную
    if (isSilent !== true) {
      alert(translations[currentLang].msg_no_internet);
    }
    return;
  }

  // Страховка: не запускаем дублирующий параллельный запрос синхронизации,
  // но ставим повторный синк в очередь, чтобы он не потерялся после завершения текущего load()
  if (window.isPosDataLoading) {
    if (showSpinner) {
      startSyncSpinner_();
    }
    const prevPending = window._pendingSyncAfterLoad || null;
    const nextIsFull = Boolean(
      isFullSync ||
        window._pendingFullSyncAfterLoad ||
        (prevPending && prevPending.isFullSync),
    );
    const nextIsSilent = prevPending
      ? Boolean(prevPending.isSilent && isSilent)
      : Boolean(isSilent);
    const nextSilentErrors = prevPending
      ? Boolean(
          prevPending.options &&
            prevPending.options.silentErrors &&
            silentErrors,
        )
      : Boolean(silentErrors);
    const nextShowSpinner = Boolean(
      showSpinner ||
        (prevPending && prevPending.options && prevPending.options.showSpinner),
    );
    window._pendingSyncAfterLoad = {
      isSilent: nextIsSilent,
      isFullSync: nextIsFull,
      options: {
        showSpinner: nextShowSpinner,
        silentErrors: nextSilentErrors,
        hydrateCacheOnOffline: Boolean(
          (options && options.hydrateCacheOnOffline) ||
            (prevPending &&
              prevPending.options &&
              prevPending.options.hydrateCacheOnOffline),
        ),
      },
      epoch: window._userSessionEpoch || 0,
    };
    if (nextIsFull && !window._isFullSyncInFlight) {
      window._pendingFullSyncAfterLoad = true;
    }
    return;
  }

  if (showSpinner) {
    startSyncSpinner_();
  }

  try {
    // ПЕРЕДАЕМ ПАРАМЕТРЫ ДАЛЬШЕ В ФУНКЦИЮ ЗАГРУЗКИ
    await load(isFullSync, { silentErrors });
  } catch (err) {
    if (!silentErrors) {
      console.error("Ошибка синхронизации:", err);
    } else {
      console.warn("Тихая фоновая синхронизация не удалась:", err);
    }
  } finally {
    if (
      showSpinner &&
      !window._pendingFullSyncAfterLoad &&
      !window._pendingSyncAfterLoad
    ) {
      stopSyncSpinner_(600);
    }
  }
}

function render() {
  const catalog = document.getElementById("catalog");
  if (currentCategory !== "all") {
    const normCurrentCat = normalizeCategory(currentCategory);
    const hasCurrentCat =
      Array.isArray(db) &&
      db.some((item) => normalizeCategory(item.category) === normCurrentCat);
    if (!hasCurrentCat) {
      currentCategory = "all";
    } else {
      currentCategory = normCurrentCat;
    }
  }
  if (!db || db.length === 0) {
    if (typeof bulkSelectedIds !== "undefined" && bulkSelectedIds.size > 0) {
      bulkSelectedIds.clear();
    }
    catalog.innerHTML = `<div data-i18n="loading_items" style="color:var(--text-muted); padding:20px; text-align:center;">${translations[currentLang].loading_items}</div>`;
    renderCategories();
    if (typeof syncBulkSelectUI_ === "function") syncBulkSelectUI_();
    return;
  }

  // Удаляем из выделения несуществующие ID (если товар удалили в таблице)
  if (typeof bulkSelectedIds !== "undefined" && bulkSelectedIds.size > 0) {
    const existingIdSet = new Set(db.map((it) => String(it.id)));
    bulkSelectedIds.forEach((selId) => {
      if (!existingIdSet.has(String(selId))) bulkSelectedIds.delete(selId);
    });
  }

  const hasAnyKaspiSkuInDb = db.some(
    (x) => x && String(x.kaspi_sku || "").trim() !== "",
  );
  const kaspiEnabledNow = isKaspiIntegrationEnabled_();
  const canBulkNow =
    typeof canUseBulkSelect_ === "function" && canUseBulkSelect_();

  catalog.innerHTML = db
    .map((i) => {
      const idStr = String(i.id);
      const isSelected =
        canBulkNow &&
        typeof bulkSelectedIds !== "undefined" &&
        bulkSelectedIds.has(idStr);
      const hasPhoto =
        photoRamCache.has(idStr) ||
        (i.img && i.img.toString().length > 10);
      const safeId = window.escapeHtml(i.id);
      const safeBarcode = window.escapeHtml(i.barcode || "");
      const safeName = window.escapeHtml(i.name || "Без названия");
      const safeCat = window.escapeHtml(normalizeCategory(i.category));
      // Компактная иконка вместо слова ФОТО с правильным курсором
      const photoBadge = `<span data-item-id="${safeId}" onclick="openItemMenu(this.dataset.itemId); event.stopPropagation();" style="display:flex; align-items:center; justify-content:center; width: 28px; height: 28px; background-color: ${hasPhoto ? "var(--accent-yellow)" : "var(--bg-hover)"}; color: ${hasPhoto ? "#000" : "var(--text-muted)"}; font-size: 15px; border-radius: 4px; margin-right: 8px; border: 1px solid ${hasPhoto ? "var(--accent-yellow)" : "var(--border-focus)"}; flex-shrink: 0; cursor: pointer; user-select: none;">📷</span>`;

      const channelBadgesHtml =
        typeof buildItemChannelBadgesHtml_ === "function"
          ? buildItemChannelBadgesHtml_(i, kaspiEnabledNow, hasAnyKaspiSkuInDb)
          : "";

      const roundedPrice = Math.round(Number(i.price) || 0);

      return `<div class="c-item${isSelected ? " is-bulk-selected" : ""}" 
                    data-item-id="${safeId}"
                    data-barcode="${safeBarcode}"
                    onmousedown="window.startItemHold(this.dataset.itemId, event)" 
                    onmouseup="window.cancelItemHold()" 
                    onmouseleave="window.cancelItemHold()" 
                    ontouchstart="window.startItemHold(this.dataset.itemId, event)" 
                    ontouchend="window.cancelItemHold()" 
                    ontouchcancel="window.cancelItemHold()" 
                    oncontextmenu="event.preventDefault(); return false;"
                    onclick="window.handleItemClick(this.dataset.itemId, event)" 
                    data-cat="${safeCat}">
                    <div class="i-name" style="display:flex; align-items:center; flex: 1; min-width: 0;">
                        ${photoBadge} 
                        
                        <div class="i-text-col">
                            <div class="hscroll-text hscroll-text--flex i-title-line">
                                <span style="color: var(--text-main); font-size: 13px;">${safeName}</span>
                                <span style="color: var(--text-muted); font-size: 11px; font-family: 'Roboto', sans-serif; font-weight: normal;">#${safeId}</span>
                            </div>
                            ${channelBadgesHtml}
                        </div>
                        
                    </div>
                    
                    <div class="i-price" style="width: auto; min-width: 60px; white-space: nowrap; flex-shrink: 0; margin-left: 6px;">${roundedPrice.toLocaleString("ru-RU")} ₸</div>
                    
                    <div class="i-stock${isSelected ? " is-selected" : ""}" style="flex-shrink: 0; margin-left: 6px;">${Number(i.stock) || 0}</div>
                </div>`;
    })
    .join("");

  renderCategories();
  filter();
  if (typeof syncBulkSelectUI_ === "function") syncBulkSelectUI_();
}

function filter() {
  const sb = document.getElementById("sb");
  const q = sb ? String(sb.value || "").trim().toLowerCase() : "";
  const qNoHash = q.replace(/^#+/, "");
  const isBarcodeQuery = /^\d{8,14}$/.test(qNoHash);
  const targetCat =
    currentCategory === "all" ? "all" : normalizeCategory(currentCategory);

  let barcodeById = null;
  if (q && Array.isArray(db) && db.length > 0) {
    barcodeById = new Map();
    for (let idx = 0; idx < db.length; idx++) {
      const it = db[idx];
      if (it && it.id !== undefined && it.id !== null) {
        const bc = String(it.barcode || "").trim().toLowerCase();
        if (bc) barcodeById.set(String(it.id).trim().toLowerCase(), bc);
      }
    }
  }

  const rows = [];
  let exactIdInCatCount = 0;
  let exactBarcodeInCatCount = 0;

  document.querySelectorAll("#catalog .c-item").forEach((el) => {
    const nameEl = el.querySelector(".i-name");
    const name = (nameEl ? nameEl.textContent : el.textContent || "").toLowerCase();
    const itemId = (el.getAttribute("data-item-id") || "").trim().toLowerCase();
    let barcode = (el.getAttribute("data-barcode") || "").trim().toLowerCase();
    if (!barcode && barcodeById && itemId && barcodeById.has(itemId)) {
      barcode = barcodeById.get(itemId);
    }
    const itemCat = normalizeCategory(el.getAttribute("data-cat"));

    const matchesCat = targetCat === "all" || itemCat === targetCat;
    const isExactId = Boolean(qNoHash && itemId !== "" && itemId === qNoHash);
    const isExactBarcode = Boolean(
      qNoHash && barcode !== "" && barcode === qNoHash,
    );
    const matchesSearch =
      !q ||
      name.includes(q) ||
      (qNoHash !== "" && name.includes(qNoHash)) ||
      (barcode !== "" &&
        (barcode.includes(q) ||
          (qNoHash !== "" && barcode.includes(qNoHash)))) ||
      (itemId !== "" &&
        (itemId.includes(q) || (qNoHash !== "" && itemId.includes(qNoHash))));

    if (matchesCat && isExactId) exactIdInCatCount++;
    if (matchesCat && isExactBarcode) exactBarcodeInCatCount++;

    rows.push({
      el,
      matchesCat,
      matchesSearch,
      isExactId,
      isExactBarcode,
    });
  });

  // Если в базе у нескольких товаров продублирован один и тот же тестовый barcode,
  // но у конкретной карточки item_id точно совпадает со сканированным кодом — показываем именно её
  const preferExactIdOnly =
    isBarcodeQuery && exactIdInCatCount > 0 && exactBarcodeInCatCount > 1;

  let visibleCount = 0;
  rows.forEach((r) => {
    r.isVisible = preferExactIdOnly
      ? r.matchesCat && r.isExactId
      : r.matchesCat && r.matchesSearch;
    if (r.isVisible) visibleCount++;
  });

  rows.forEach((r) => {
    const isSingleExact = Boolean(
      qNoHash &&
        r.isVisible &&
        visibleCount === 1 &&
        (r.isExactId || r.isExactBarcode),
    );
    r.el.classList.toggle("is-filtered-out", !r.isVisible);
    r.el.classList.toggle("is-exact-match", isSingleExact);
    if (r.isVisible) {
      r.el.style.setProperty("display", "flex");
    } else {
      r.el.style.setProperty("display", "none", "important");
    }
  });
  if (typeof window.scheduleHScrollRefresh === "function") {
    window.scheduleHScrollRefresh(document.getElementById("catalog"));
  }
  if (typeof syncBulkSelectUI_ === "function") {
    syncBulkSelectUI_();
  }
}
window.filter = filter;

function handleSearchInput() {
  const sb = document.getElementById("sb");
  const clearBtn = document.getElementById("clear-search");
  const scanBtn = document.getElementById("btn-pos-scan");
  const hasValue = Boolean(sb && sb.value.length > 0);
  if (sb) sb.classList.toggle("has-value", hasValue);
  if (clearBtn) clearBtn.style.display = hasValue ? "flex" : "none";
  if (scanBtn) scanBtn.style.display = hasValue ? "none" : "flex";
  filter();
  if (hasValue) {
    const catalogEl = document.getElementById("catalog");
    if (catalogEl) catalogEl.scrollTop = 0;
  }
}
window.handleSearchInput = handleSearchInput;

function clearSearch(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const sb = document.getElementById("sb");
  const clearBtn = document.getElementById("clear-search");
  const scanBtn = document.getElementById("btn-pos-scan");
  if (sb) {
    sb.value = "";
    sb.classList.remove("has-value");
    sb.blur();
  }
  if (
    document.activeElement &&
    typeof document.activeElement.blur === "function"
  ) {
    document.activeElement.blur();
  }
  if (clearBtn) clearBtn.style.display = "none";
  if (scanBtn) scanBtn.style.display = "flex";
  filter();
}
window.clearSearch = clearSearch;

function parseMinStockValue_(rawVal) {
  if (rawVal === "" || rawVal === null || rawVal === undefined) return 0;
  const cleaned = String(rawVal).replace(/\s/g, "").replace(",", ".");
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function parseReservedQtyValue_(rawVal) {
  if (rawVal === "" || rawVal === null || rawVal === undefined) return 0;
  const cleaned = String(rawVal).replace(/\s/g, "").replace(",", ".");
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function isItemLinkedToKaspi_(item) {
  if (!item) return false;
  const hasAnyKaspiSkuInDb =
    typeof db !== "undefined" &&
    Array.isArray(db) &&
    db.some((x) => x && String(x.kaspi_sku || "").trim() !== "");
  if (!hasAnyKaspiSkuInDb) return true;
  if (String(item.kaspi_sku || "").trim() !== "") return true;
  const key = String(item.id ?? "");
  if (key && typeof db !== "undefined" && Array.isArray(db)) {
    const dbItem = db.find((x) => x && String(x.id) === key);
    if (dbItem && String(dbItem.kaspi_sku || "").trim() !== "") return true;
  }
  return false;
}

function getPendingOfflineSaleQty_(itemId) {
  const targetId = String(itemId ?? "").trim();
  if (!targetId) return 0;
  let queue = [];
  try {
    const parsed = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
    if (Array.isArray(parsed)) queue = parsed;
  } catch (e) {
    return 0;
  }
  let totalQty = 0;
  for (let i = 0; i < queue.length; i++) {
    const task = queue[i];
    if (!task || !Array.isArray(task.cart)) continue;
    const act = String(task.action || "").trim().toLowerCase();
    const txType = String(task.tx_type || act || "sale").trim().toLowerCase();
    if (act && act !== "sale") continue;
    if (txType !== "sale") continue;
    for (let j = 0; j < task.cart.length; j++) {
      const line = task.cart[j];
      if (!line) continue;
      const lineId = String(line.item_id ?? line.id ?? "").trim();
      if (lineId === targetId) {
        const q = parseFloat(line.qty);
        if (Number.isFinite(q) && q > 0) totalQty += q;
      }
    }
  }
  return totalQty;
}

function getKaspiReserveLimitInfo_(itemId, fallbackItem) {
  const key = String(itemId ?? (fallbackItem && fallbackItem.id) ?? "");
  const dbItem =
    typeof db !== "undefined" && Array.isArray(db)
      ? db.find((x) => x && String(x.id) === key)
      : null;
  const src = dbItem || fallbackItem || {};
  const rawStock = parseFloat(src.stock);
  const stock = Number.isFinite(rawStock) ? rawStock : 0;
  const minStock = parseMinStockValue_(
    dbItem && dbItem.min_stock !== undefined
      ? dbItem.min_stock
      : fallbackItem && fallbackItem.min_stock,
  );
  const reservedQty = parseReservedQtyValue_(
    dbItem && dbItem.reserved_qty !== undefined
      ? dbItem.reserved_qty
      : fallbackItem && fallbackItem.reserved_qty,
  );
  const kaspiSku = String(
    (dbItem && dbItem.kaspi_sku) ||
      (fallbackItem && fallbackItem.kaspi_sku) ||
      "",
  ).trim();
  const isManager =
    typeof isCurrentUserManager === "function"
      ? isCurrentUserManager()
      : false;
  const isKaspiActive =
    mode !== "return" &&
    isKaspiIntegrationEnabled_() &&
    isItemLinkedToKaspi_({ id: key, kaspi_sku: kaspiSku });
  const hasReserveRule = isKaspiActive && minStock > 0;
  const safeLimit = hasReserveRule
    ? Math.max(0, stock - minStock)
    : Math.max(0, stock);
  const maxAllowedForRole = isManager ? Math.max(0, stock) : safeLimit;
  return {
    stock,
    minStock,
    reservedQty,
    kaspiSku,
    isManager,
    isKaspiActive,
    hasReserveRule,
    safeLimit,
    maxAllowedForRole,
  };
}

function getActualItemStock_(itemId, fallbackStock) {
  const key = String(itemId ?? "");
  const dbItem =
    typeof db !== "undefined" && Array.isArray(db)
      ? db.find((x) => String(x.id) === key)
      : null;
  const raw = parseFloat(dbItem ? dbItem.stock : fallbackStock);
  return Number.isFinite(raw) ? raw : 0;
}

function showStockLimitToast_(availableStock, itemName) {
  const tr =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const safeStock = Math.max(0, Number(availableStock) || 0);
  let msg =
    safeStock <= 0
      ? tr.stock_out_of_stock || "Товара нет в наличии"
      : String(
          tr.stock_limit_reached || "На складе только {stock} шт.",
        ).replace("{stock}", String(safeStock));
  if (itemName) {
    msg = `${itemName}: ${msg}`;
  }
  showKaspiCheckToast_("warning", msg);
  if (navigator.vibrate) {
    try {
      navigator.vibrate([40, 30, 40]);
    } catch (e) {}
  }
}

function showKaspiReserveLimitToast_(info, itemName) {
  const tr =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const safeLimit = Math.max(0, Number(info && info.safeLimit) || 0);
  const reserveVal = Math.max(0, Number(info && info.minStock) || 0);
  const stockVal = Math.max(0, Number(info && info.stock) || 0);
  const heldQty = stockVal > 0 ? Math.min(stockVal, reserveVal) : reserveVal;
  let msg =
    safeLimit <= 0
      ? String(
          tr.kaspi_reserve_blocked_all ||
            "Весь остаток ({reserve} шт.) в резерве для Kaspi — продажа с кассы заблокирована",
        ).replace("{reserve}", String(heldQty))
      : String(
          tr.kaspi_reserve_limit_reached ||
            "Доступно для кассы: {avail} шт. ({reserve} шт. в резерве для Kaspi)",
        )
          .replace("{avail}", String(safeLimit))
          .replace("{reserve}", String(reserveVal));
  if (itemName) {
    msg = `${itemName}: ${msg}`;
  }
  showKaspiCheckToast_("warning", msg);
  if (navigator.vibrate) {
    try {
      navigator.vibrate([40, 30, 40]);
    } catch (e) {}
  }
}

function validateCartStockForSale_() {
  if (mode === "return") return true;
  for (let idx = 0; idx < cart.length; idx++) {
    const c = cart[idx];
    if (!c) continue;
    const info = getKaspiReserveLimitInfo_(c.id, c);
    c.stock = info.stock;
    c.min_stock = info.minStock;
    c.kaspi_sku = info.kaspiSku;
    c.reserved_qty = info.reservedQty;
    if (info.stock <= 0 || Number(c.qty) > info.stock) {
      showStockLimitToast_(info.stock, c.name);
      if (typeof update === "function") update();
      return false;
    }
    if (
      !info.isManager &&
      info.hasReserveRule &&
      (info.safeLimit <= 0 || Number(c.qty) > info.safeLimit)
    ) {
      showKaspiReserveLimitToast_(info, c.name);
      if (typeof update === "function") update();
      return false;
    }
  }
  return true;
}

function handleCartQtyInput(idx, itemId, inputEl) {
  const item =
    cart[idx] && String(cart[idx].id) === String(itemId)
      ? cart[idx]
      : cart.find((x) => String(x.id) === String(itemId));
  if (!item || !inputEl) return;

  let parsedQty =
    parseInt(String(inputEl.value || "").replace(/\s/g, ""), 10) || 0;

  if (mode !== "return") {
    const info = getKaspiReserveLimitInfo_(item.id, item);
    item.stock = info.stock;
    item.min_stock = info.minStock;
    item.kaspi_sku = info.kaspiSku;
    item.reserved_qty = info.reservedQty;
    if (info.stock <= 0) {
      showStockLimitToast_(0, item.name);
      rm(item.id);
      return;
    }
    if (!info.isManager && info.hasReserveRule) {
      if (info.safeLimit <= 0) {
        showKaspiReserveLimitToast_(info, item.name);
        rm(item.id);
        return;
      }
      if (parsedQty > info.safeLimit) {
        parsedQty = info.safeLimit;
        inputEl.value = String(info.safeLimit);
        showKaspiReserveLimitToast_(info, item.name);
      }
    }
    if (parsedQty > info.stock) {
      parsedQty = info.stock;
      inputEl.value = String(info.stock);
      showStockLimitToast_(info.stock, item.name);
    }
  }

  item.qty = parsedQty;
  total();
  updateCartRowWarning(item.id);
}

function handleCartQtyBlur(idx, itemId, inputEl) {
  const item =
    cart[idx] && String(cart[idx].id) === String(itemId)
      ? cart[idx]
      : cart.find((x) => String(x.id) === String(itemId));
  if (!item) return;

  if (mode !== "return") {
    const info = getKaspiReserveLimitInfo_(item.id, item);
    item.stock = info.stock;
    item.min_stock = info.minStock;
    item.kaspi_sku = info.kaspiSku;
    item.reserved_qty = info.reservedQty;
    if (info.stock <= 0) {
      showStockLimitToast_(0, item.name);
      rm(item.id);
      return;
    }
    if (!info.isManager && info.hasReserveRule) {
      if (info.safeLimit <= 0) {
        showKaspiReserveLimitToast_(info, item.name);
        rm(item.id);
        return;
      }
      if (item.qty > info.safeLimit) {
        item.qty = info.safeLimit;
        showKaspiReserveLimitToast_(info, item.name);
      }
    }
    if (item.qty > info.stock) {
      item.qty = info.stock;
      showStockLimitToast_(info.stock, item.name);
    }
  }

  if (item.qty <= 0) {
    rm(item.id);
  } else if (inputEl) {
    inputEl.value = item.qty.toLocaleString("ru-RU");
  }
}

function add(id) {
  const itemKey = String(id ?? "");
  const p = db.find((x) => String(x.id) === itemKey);
  if (!p) return;

  const inC = cart.find((x) => String(x.id) === itemKey);

  const roundedPrice = Math.round(Number(p.price) || 0);
  const roundedCost = Math.round(Number(p.cost) || 0);

  const info = getKaspiReserveLimitInfo_(p.id, p);
  const currentStock = info.stock;
  const minStock = info.minStock;
  const kaspiSku = info.kaspiSku;
  const reservedQty = info.reservedQty;

  // Жёсткий контроль остатка и резерва для Kaspi строго в режиме ПРОДАЖА (ВОЗВРАТ не ограничиваем)
  if (mode !== "return") {
    if (currentStock <= 0) {
      showStockLimitToast_(0, p.name);
      return;
    }
    if (!info.isManager && info.hasReserveRule) {
      if (info.safeLimit <= 0) {
        showKaspiReserveLimitToast_(info, p.name);
        return;
      }
      if (inC && inC.qty >= info.safeLimit) {
        inC.stock = currentStock;
        inC.min_stock = minStock;
        inC.kaspi_sku = kaspiSku;
        inC.reserved_qty = reservedQty;
        showKaspiReserveLimitToast_(info, p.name);
        return;
      }
    }
    if (inC) {
      inC.stock = currentStock;
      inC.min_stock = minStock;
      inC.kaspi_sku = kaspiSku;
      inC.reserved_qty = reservedQty;
      if (inC.qty >= currentStock) {
        showStockLimitToast_(currentStock, p.name);
        return;
      }
    }
  }

  if (inC) {
    inC.stock = currentStock;
    inC.min_stock = minStock;
    inC.kaspi_sku = kaspiSku;
    inC.reserved_qty = reservedQty;
    inC.qty++;
  } else {
    cart.push({
      id: p.id,
      name: p.name,
      qty: 1,
      price: roundedPrice,
      origPrice: roundedPrice,
      cost: roundedCost,
      stock: currentStock,
      min_stock: minStock,
      kaspi_sku: kaspiSku,
      reserved_qty: reservedQty,
    });
  }

  if (navigator.vibrate) {
    navigator.vibrate(40);
  }

  const clickedElement =
    typeof event !== "undefined" && event
      ? event.currentTarget || event.target.closest(".c-item")
      : null;
  if (clickedElement && clickedElement.classList.contains("c-item")) {
    const originalBg = clickedElement.style.background;
    clickedElement.style.background = "var(--bg-success-dim)";
    clickedElement.style.transition = "none";

    setTimeout(() => {
      clickedElement.style.transition = "background 0.3s";
      clickedElement.style.background = originalBg || "";
    }, 150);
  }

  update();
}

function handleFocus(elem, rowId) {
  elem.select();
  const alignRow = () => {
    const row = document.getElementById(rowId);
    if (row) row.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  setTimeout(alignRow, 350);
  setTimeout(alignRow, 750);
}

function getKaspiEnabledStorageKey_() {
  const apiKey =
    typeof CLIENT_API_KEY === "string" && CLIENT_API_KEY
      ? CLIENT_API_KEY.trim()
      : "";
  return apiKey ? "kaspi_enabled_" + apiKey : "kaspi_enabled";
}

function isKaspiIntegrationEnabled_() {
  if (typeof window.kaspiEnabled === "boolean") {
    return window.kaspiEnabled === true;
  }
  try {
    const raw = localStorage.getItem(getKaspiEnabledStorageKey_());
    if (raw === "1" || raw === "true") {
      window.kaspiEnabled = true;
      return true;
    }
    if (raw === "0" || raw === "false") {
      window.kaspiEnabled = false;
      return false;
    }
  } catch (e) {}
  return false;
}

function setKaspiIntegrationEnabled_(val, opts) {
  if (typeof val !== "boolean") return;
  const prev = window.kaspiEnabled;
  window.kaspiEnabled = val;
  window.safeLocalStorageSet(getKaspiEnabledStorageKey_(), val ? "1" : "0");
  if (
    !(opts && opts.skipCartUpdate) &&
    prev !== val &&
    typeof cart !== "undefined" &&
    cart.length > 0 &&
    typeof update === "function"
  ) {
    update();
  }
}

function shouldShowKaspiCartWarning_(item) {
  if (!item || mode === "return") return false;
  if (!isKaspiIntegrationEnabled_()) return false;
  const info = getKaspiReserveLimitInfo_(item.id, item);
  if (!info.isKaspiActive) return false;
  const remainingStock = info.stock - (parseFloat(item.qty) || 0);
  return remainingStock <= info.minStock;
}

function showKaspiCheckToast_(icon, text) {
  const safeText = String(text || "").trim();
  if (!safeText) return;
  if (typeof Swal !== "undefined" && Swal && typeof Swal.fire === "function") {
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: icon || "info",
      title: safeText,
      showConfirmButton: false,
      timer: 3500,
      timerProgressBar: true,
      background: "var(--bg-modal)",
      color: "var(--text-main)",
      didOpen: (toastEl) => {
        const container = toastEl && toastEl.closest(".swal2-container");
        if (container) container.style.zIndex = "2147483640";
      },
    });
  } else {
    alert(safeText);
  }
}

function buildKaspiCheckBtnHtml(itemIdOrObj) {
  if (!isKaspiIntegrationEnabled_() || mode === "return") return "";
  const item =
    itemIdOrObj && typeof itemIdOrObj === "object"
      ? itemIdOrObj
      : cart.find((x) => String(x.id) === String(itemIdOrObj));
  if (!item) return "";
  const info = getKaspiReserveLimitInfo_(item.id, item);
  if (!info.isKaspiActive) return "";

  const tr =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const safeId = window.escapeHtml(item.id);
  const btnText = tr.kaspi_check_btn || "🔍 ПРОВЕРИТЬ РЕЗЕРВ KASPI";
  const helpLinkText =
    tr.kaspi_reserve_help_link || "ℹ️ Как работает резерв Kaspi?";

  let managerOverrideHtml = "";
  if (info.isManager && info.hasReserveRule && Number(item.qty) > info.safeLimit) {
    const warnText = String(
      tr.kaspi_cart_mgr_override_warn ||
        "⚠️ Из резерва Kaspi: в чеке {qty} шт. (без резерва: {safe} шт., резерв: {reserve} шт.)",
    )
      .replace("{qty}", String(item.qty))
      .replace("{safe}", String(info.safeLimit))
      .replace("{reserve}", String(info.minStock));
    managerOverrideHtml = `<div class="kaspi-cart-reserve-note kaspi-cart-reserve-note--override">${window.escapeHtml(warnText)}</div>`;
  }

  return `
    <div class="kaspi-cart-block">
        ${managerOverrideHtml}
        <div class="kaspi-check-row">
            <button type="button" class="kaspi-check-btn" data-item-id="${safeId}" data-i18n="kaspi_check_btn" onclick="checkKaspiFromCart(this.dataset.itemId, this)">
                ${window.escapeHtml(btnText)}
            </button>
            <button type="button" class="kaspi-cart-help-btn" data-i18n-aria="kaspi_reserve_help_link" data-i18n-title="kaspi_reserve_help_link" aria-label="${window.escapeHtml(helpLinkText)}" title="${window.escapeHtml(helpLinkText)}" onclick="event.stopPropagation(); window.openContextHelp('kaspi_reserve');">
                <span aria-hidden="true">ℹ️</span>
            </button>
        </div>
    </div>
  `;
}

function buildKaspiCartPassiveReserveNoteHtml_(item) {
  if (!item || mode === "return" || !isKaspiIntegrationEnabled_()) return "";
  const info = getKaspiReserveLimitInfo_(item.id, item);
  if (!info.isKaspiActive || info.reservedQty <= 0) return "";
  const tr =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const noteText = String(
    tr.kaspi_cart_active_reserve_note ||
      "ℹ️ В резерве заказов Kaspi: {res} шт. (свободно: {stock} шт.)",
  )
    .replace("{res}", String(info.reservedQty))
    .replace("{stock}", String(Math.max(0, info.stock)));
  return `<div class="kaspi-cart-reserve-note kaspi-cart-reserve-note--info">${window.escapeHtml(noteText)}</div>`;
}

function updateCartRowWarning(itemId) {
  const item = cart.find((x) => String(x.id) === String(itemId));
  const row = document.getElementById(`r-${itemId}`);
  const wrap = document.getElementById(`kaspi-wrap-${itemId}`);
  if (!item || !row || !wrap) return;

  const shouldWarn = shouldShowKaspiCartWarning_(item);

  row.style.background = shouldWarn ? "var(--bg-danger-dim)" : "var(--bg-panel)";
  row.style.border = shouldWarn
    ? "2px solid var(--accent-red)"
    : "1px solid var(--border-main)";
  // Всегда сбрасываем предыдущий проверенный статус/disabled кнопки при изменении количества
  wrap.innerHTML = shouldWarn
    ? buildKaspiCheckBtnHtml(item)
    : buildKaspiCartPassiveReserveNoteHtml_(item);
}

function update() {
  document.getElementById("cart-list").innerHTML = cart
    .map((item, idx) => {
      const safeId = window.escapeHtml(item.id);
      const safeName = window.escapeHtml(item.name);
      // === ПРОВЕРКА КРИТИЧЕСКОГО ОСТАТКА ДЛЯ ОТРИСОВКИ КНОПКИ KASPI ===
      let rowBgColor = "var(--bg-panel)";
      let rowBorder = "1px solid var(--border-main)";
      let kaspiBtnHtml = "";

      if (shouldShowKaspiCartWarning_(item)) {
        rowBgColor = "var(--bg-danger-dim)";
        rowBorder = "2px solid var(--accent-red)";
        kaspiBtnHtml = buildKaspiCheckBtnHtml(item);
      } else {
        kaspiBtnHtml = buildKaspiCartPassiveReserveNoteHtml_(item);
      }
      // ===============================================

      return `
                <div class="cart-row" id="r-${safeId}" style="background: ${rowBgColor}; border: ${rowBorder}; padding: 5px 8px; display: flex; flex-direction: column; gap: 4px; border-radius: 4px; margin-bottom: 3px; color: var(--text-main);">
                    
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; min-width: 0;">
                        <div class="hscroll-text hscroll-text--flex">
                            <span style="color: var(--text-main); font-size: 13px; font-weight: bold;">${safeName}</span>
                            <span style="color: var(--text-muted); font-size: 11px; font-family: 'Roboto', sans-serif; font-weight: normal;">#${safeId}</span>
                        </div>
                        
                        <div style="display: flex; justify-content: flex-end; align-items: center; width: 110px; flex-shrink: 0;">
                            <span style="color: var(--text-muted); font-size: 12px; font-family: 'Roboto', sans-serif; text-decoration: ${item.origPrice && item.origPrice !== item.price ? "line-through" : "none"};">${item.origPrice ? item.origPrice.toLocaleString("ru-RU") : item.price.toLocaleString("ru-RU")} ₸</span>
                            <div data-item-id="${safeId}" onclick="rm(this.dataset.itemId)" style="color:var(--accent-red); font-size:18px; font-weight:bold; cursor:pointer; margin-left: 10px; line-height: 1; user-select: none;">✕</div>
                        </div>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div class="qty-box">
                            <button class="q-btn" data-item-id="${safeId}" onclick="qty(this.dataset.itemId,-1)">-</button>
                            <input type="text" inputmode="numeric" class="q-val" data-item-id="${safeId}" value="${item.qty.toLocaleString("ru-RU")}" 
                                onfocus="handleFocus(this, 'r-' + this.dataset.itemId)" 
                                oninput="handleCartQtyInput(${idx}, this.dataset.itemId, this)" 
                                onblur="handleCartQtyBlur(${idx}, this.dataset.itemId, this)">
                            <button class="q-btn" data-item-id="${safeId}" onclick="qty(this.dataset.itemId,1)">+</button>
                        </div>
                                                
                        <div style="position: relative; width: 110px; flex-shrink: 0;">
                            <input type="text" inputmode="numeric" class="p-input" data-item-id="${safeId}" value="${item.price.toLocaleString("ru-RU")}" 
                                onfocus="handleFocus(this, 'r-' + this.dataset.itemId)" 
                                oninput="cart[${idx}].price=parseFloat(this.value.replace(/\\s/g, '').replace(',', '.'))||0; total()" 
                                onblur="this.value = cart[${idx}].price.toLocaleString('ru-RU')">
                            <span style="position: absolute; right: 8px; top: 50%; transform: translateY(-50%); color: var(--accent-yellow); font-size: 14px; pointer-events: none; font-family: 'Roboto', sans-serif; font-weight: bold;">₸</span>
                        </div>
                    </div>
                    
                    <div class="kaspi-check-wrap" id="kaspi-wrap-${safeId}">${kaspiBtnHtml}</div>

                </div>`;
    })
    .join("");
  total();
  if (
    cart.length > 0 &&
    typeof bulkSelectedIds !== "undefined" &&
    bulkSelectedIds.size > 0 &&
    typeof window.exitBulkSelectMode === "function"
  ) {
    window.exitBulkSelectMode(true);
  } else if (typeof syncBulkSelectUI_ === "function") {
    syncBulkSelectUI_();
  }
  if (typeof window.scheduleHScrollRefresh === "function") {
    window.scheduleHScrollRefresh(document.getElementById("cart-list"));
  }
}

async function checkKaspiFromCart(itemId, btnElem) {
  const tr =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const getLiveBtn = () => {
    if (btnElem && btnElem.isConnected) return btnElem;
    const wrap = document.getElementById(`kaspi-wrap-${itemId}`);
    return wrap ? wrap.querySelector("button.kaspi-check-btn") : null;
  };
  const initialBtn = getLiveBtn();
  if (!initialBtn) return;
  if (initialBtn.dataset.checking === "1") return;

  const setBtnErrorState = (targetBtn, errMsg) => {
    if (!targetBtn) return;
    targetBtn.removeAttribute("data-i18n");
    targetBtn.style.background = "var(--bg-hover)";
    targetBtn.style.color = "var(--accent-red)";
    targetBtn.style.border = "2px solid var(--accent-red)";
    targetBtn.style.opacity = "1";
    targetBtn.disabled = false;
    delete targetBtn.dataset.checking;
    targetBtn.innerHTML = `❌ ${window.escapeHtml(errMsg || tr.kaspi_err_server || "ОШИБКА СВЯЗИ С СЕРВЕРОМ")}`;
  };

  if (!navigator.onLine) {
    const netMsg = tr.kaspi_err_net || "Ошибка сети";
    setBtnErrorState(initialBtn, netMsg);
    showKaspiCheckToast_("error", netMsg);
    return;
  }

  const cartItem = cart.find((x) => String(x.id) === String(itemId));
  const requestedQty =
    cartItem && Number(cartItem.qty) > 0 ? Number(cartItem.qty) : 1;

  const idleText = tr.kaspi_check_btn || "🔍 ПРОВЕРИТЬ РЕЗЕРВ KASPI";
  initialBtn.dataset.checking = "1";
  initialBtn.removeAttribute("data-i18n");
  initialBtn.innerHTML = window.escapeHtml(tr.kaspi_checking || "⏳ ПРОВЕРКА...");
  initialBtn.disabled = true;
  initialBtn.style.opacity = "0.75";

  const sendCheckRequest = async (tokenOverride) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);
    try {
      const kaspiCheckPayload = {
        api_key: CLIENT_API_KEY,
        session_token: tokenOverride || window.getSessionToken(),
        action: "check_kaspi",
        item_id: itemId,
        requested_qty: requestedQty,
      };
      const kaspiStaffJk = window.getStaffJoinKey();
      if (kaspiStaffJk) {
        kaspiCheckPayload.join_key = kaspiStaffJk;
      }

      const response = await fetch(APPS_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(kaspiCheckPayload),
        redirect: "follow",
        signal: controller.signal,
      });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      if (text.trim().startsWith("<")) {
        throw new Error(tr.kaspi_err_server || "ОШИБКА СВЯЗИ С СЕРВЕРОМ");
      }
      return JSON.parse(text);
    } finally {
      clearTimeout(timeoutId);
    }
  };

  try {
    let sessTok = window.getSessionToken();
    if (
      !sessTok &&
      typeof window.ensureSilentSessionReauth === "function"
    ) {
      const reauth = await window.ensureSilentSessionReauth(false);
      if (reauth && reauth.ok && reauth.token) {
        sessTok = reauth.token;
      }
    }

    let res = await sendCheckRequest(sessTok);

    if (
      res &&
      res.error === "AUTH_EXPIRED" &&
      typeof window.ensureSilentSessionReauth === "function"
    ) {
      const reauth = await window.ensureSilentSessionReauth(true);
      if (reauth && reauth.ok && reauth.token) {
        res = await sendCheckRequest(reauth.token);
      }
    }

    const liveBtn = getLiveBtn();

    if (res && res.error === "STAFF_KEY_REVOKED") {
      if (liveBtn) {
        liveBtn.setAttribute("data-i18n", "kaspi_check_btn");
        liveBtn.innerHTML = window.escapeHtml(idleText);
        liveBtn.disabled = false;
        liveBtn.style.opacity = "1";
        delete liveBtn.dataset.checking;
      }
      window.handleStaffKeyRevoked(res.message);
      return;
    }
    if (res && isInvalidStoreBindingError_(res)) {
      if (liveBtn) {
        liveBtn.disabled = false;
        liveBtn.style.opacity = "1";
        delete liveBtn.dataset.checking;
      }
      window.handleInvalidStoreBinding("auth_notice_invalid_binding");
      return;
    }
    if (res && res.error === "AUTH_EXPIRED") {
      if (liveBtn) {
        liveBtn.setAttribute("data-i18n", "kaspi_check_btn");
        liveBtn.innerHTML = window.escapeHtml(idleText);
        liveBtn.disabled = false;
        liveBtn.style.opacity = "1";
        delete liveBtn.dataset.checking;
      }
      window.handleAuthExpired(res.message);
      return;
    }

    if (!liveBtn) return;
    liveBtn.style.opacity = "1";
    liveBtn.disabled = false;
    delete liveBtn.dataset.checking;

    // 1. Явная серверная ошибка (проверяем ДО res.safe === false!)
    if (!res || res.success === false || res.status === "error" || res.error) {
      const errDetail = String(
        (res && (res.message || res.error)) ||
          tr.kaspi_err_api ||
          "ОШИБКА СЕРВЕРА KASPI",
      ).trim();
      setBtnErrorState(liveBtn, errDetail);
      showKaspiCheckToast_("error", errDetail);
      return;
    }

    const serverCurrentQty =
      res.current_qty !== undefined ? Number(res.current_qty) || 0 : 0;
    const pendingOfflineSaleQty = getPendingOfflineSaleQty_(itemId);
    const liveStock = Math.max(0, serverCurrentQty - pendingOfflineSaleQty);
    const reservedQty = parseReservedQtyValue_(res.reserved_qty);
    const freshReserve = parseReservedQtyValue_(res.fresh_kaspi_reserve);
    const totalRes = reservedQty + freshReserve;
    const minStockVal = parseMinStockValue_(res.min_stock);
    const realFree = Math.max(0, liveStock - freshReserve);
    const safeLimit = Math.max(0, realFree - minStockVal);
    const isManager =
      typeof isCurrentUserManager === "function"
        ? isCurrentUserManager()
        : false;
    const sellerAvail = minStockVal > 0 ? safeLimit : realFree;
    const pcsShort = tr.kaspi_pcs_short || "шт.";
    const availLabel = tr.kaspi_avail_short || "Доступно:";
    const isKaspiNotConfigured =
      res.kaspi_checked === false && !res.kaspi_error;

    // Актуализируем живой остаток и резерв в db, DOM каталога и объекте корзины
    const dbItem =
      typeof db !== "undefined" && Array.isArray(db)
        ? db.find((x) => x && String(x.id) === String(itemId))
        : null;
    if (dbItem) {
      dbItem.stock = liveStock;
      dbItem.reserved_qty = reservedQty;
      dbItem.min_stock = minStockVal;
      window.safeLocalStorageSet("db_cache", JSON.stringify(db));
      const catRows = document.querySelectorAll("#catalog .c-item");
      for (let rIdx = 0; rIdx < catRows.length; rIdx++) {
        if (String(catRows[rIdx].getAttribute("data-item-id")) === String(itemId)) {
          const stockEl = catRows[rIdx].querySelector(".i-stock");
          if (stockEl) stockEl.textContent = String(liveStock);
          break;
        }
      }
    }

    const liveCartItem = cart.find((x) => String(x.id) === String(itemId));
    if (liveCartItem) {
      liveCartItem.stock = liveStock;
      liveCartItem.reserved_qty = reservedQty;
      liveCartItem.min_stock = minStockVal;
      liveCartItem._kaspiCheck = {
        current_qty: serverCurrentQty,
        live_stock: liveStock,
        pending_offline_sale_qty: pendingOfflineSaleQty,
        reserved_qty: reservedQty,
        fresh_kaspi_reserve: freshReserve,
        min_stock: minStockVal,
        realFree: realFree,
        available: safeLimit,
        safe: Boolean(res.safe),
        kaspi_checked: Boolean(res.kaspi_checked),
        kaspi_error: Boolean(res.kaspi_error),
        checkedAt: Date.now(),
      };
    }

    if (isKaspiNotConfigured) {
      setKaspiIntegrationEnabled_(false, { skipCartUpdate: true });
    }

    const statusNoteText = res.kaspi_error
      ? tr.kaspi_db_only_note || "(Kaspi недоступен, проверка по базе)"
      : isKaspiNotConfigured
        ? tr.kaspi_not_configured_note || "(Kaspi не настроен, проверка по базе)"
        : "";
    const statusNoteHtml = statusNoteText
      ? `<div style="font-size: 10px; font-weight: 600; opacity: 0.9; margin-top: 2px; text-transform: none;">${window.escapeHtml(statusNoteText)}</div>`
      : "";

    liveBtn.classList.remove("kaspi-check-btn--warn");
    liveBtn.classList.add("kaspi-check-btn--result");

    // 2. Прямой конфликт: в чеке больше, чем реальный свободный остаток с учётом свежих заказов Kaspi
    if (requestedQty > realFree) {
      liveBtn.style.background = "var(--accent-red)";
      liveBtn.style.color = "#ffffff";
      liveBtn.style.border = "2px solid var(--accent-red)";
      const conflictFree = isManager ? realFree : sellerAvail;
      const conflictText = String(
        tr.kaspi_check_conflict || "⚠️ В резерве Kaspi: свободно {free} шт.",
      ).replace("{free}", String(conflictFree));
      const freshPart =
        freshReserve > 0 && reservedQty > 0
          ? ` (+${freshReserve} ${tr.kaspi_fresh_label || "нов."})`
          : "";
      const resSubHtml =
        totalRes > 0
          ? `<div style="font-size: 10.5px; font-weight: 700; margin-top: 2px;">${window.escapeHtml(tr.kaspi_danger || "ТОВАР В РЕЗЕРВЕ KASPI:")} ${totalRes}${window.escapeHtml(freshPart)} ${window.escapeHtml(pcsShort)}</div>`
          : "";
      liveBtn.innerHTML =
        `<span>${window.escapeHtml(conflictText)}</span>` +
        resSubHtml +
        statusNoteHtml;
      if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
      return;
    }

    // 3. Активный резерв заказов Kaspi есть (fresh_kaspi_reserve > 0 или reserved_qty > 0)
    if (totalRes > 0) {
      if (!isManager && minStockVal > 0 && requestedQty > sellerAvail) {
        liveBtn.style.background = "var(--accent-red)";
        liveBtn.style.color = "#ffffff";
        liveBtn.style.border = "2px solid var(--accent-red)";
        const sellerBlockedResText = String(
          tr.kaspi_check_reserve_conflict_seller_min ||
            "⚠️ Заказов Kaspi: {res} шт. • Доступно к продаже: {safe} шт. ({min} шт. в резерве для Kaspi)",
        )
          .replace("{res}", String(totalRes))
          .replace("{safe}", String(sellerAvail))
          .replace("{min}", String(minStockVal));
        liveBtn.innerHTML =
          `<span>${window.escapeHtml(sellerBlockedResText)}</span>` +
          statusNoteHtml;
        if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
        return;
      }

      liveBtn.classList.add("kaspi-check-btn--warn");
      liveBtn.style.background = "";
      liveBtn.style.color = "";
      liveBtn.style.border = "";
      let infoText = "";
      if (minStockVal > 0) {
        infoText = isManager
          ? String(
              tr.kaspi_check_reserve_ok_mgr_min ||
                "ℹ️ Заказов Kaspi: {res} шт. • Для кассы: {safe} шт. (резерв Kaspi: {min} шт., всего свободно: {free} шт.)",
            )
              .replace("{res}", String(totalRes))
              .replace("{safe}", String(safeLimit))
              .replace("{min}", String(minStockVal))
              .replace("{free}", String(realFree))
          : String(
              tr.kaspi_check_reserve_ok_seller_min ||
                "ℹ️ Заказов Kaspi: {res} шт. • Доступно к продаже: {safe} шт. (резерв Kaspi: {min} шт.)",
            )
              .replace("{res}", String(totalRes))
              .replace("{safe}", String(sellerAvail))
              .replace("{min}", String(minStockVal));
      } else {
        infoText = String(
          tr.kaspi_check_reserve_ok ||
            "ℹ️ Резерв Kaspi: {res} шт., сверх резерва свободно {free} шт.",
        )
          .replace("{res}", String(totalRes))
          .replace("{free}", String(realFree));
      }
      liveBtn.innerHTML =
        `<span>${window.escapeHtml(infoText)}</span>` + statusNoteHtml;
      return;
    }

    // 4. Токен Kaspi не настроен (проверка только по базе)
    if (isKaspiNotConfigured) {
      liveBtn.style.background = "var(--bg-hover)";
      liveBtn.style.color = "var(--text-main)";
      liveBtn.style.border = "2px solid var(--border-focus)";
      const notCfgSub =
        minStockVal > 0
          ? isManager
            ? String(
                tr.kaspi_not_cfg_mgr_min ||
                  "Для кассы: {safe} шт. (резерв Kaspi: {min} шт., всего: {free} шт.)",
              )
                .replace("{safe}", String(safeLimit))
                .replace("{min}", String(minStockVal))
                .replace("{free}", String(realFree))
            : String(
                tr.kaspi_not_cfg_seller_min ||
                  "Доступно к продаже: {safe} шт. ({min} шт. в резерве для Kaspi)",
              )
                .replace("{safe}", String(sellerAvail))
                .replace("{min}", String(minStockVal))
          : `${availLabel} ${realFree} ${pcsShort}`;
      liveBtn.innerHTML =
        `⚙️ ${window.escapeHtml(tr.kaspi_no_token || "ТОКЕН KASPI НЕ НАСТРОЕН")}` +
        `<div style="font-size: 10.5px; font-weight: 700; margin-top: 2px;">${window.escapeHtml(notCfgSub)}</div>` +
        statusNoteHtml;
      showKaspiCheckToast_(
        "info",
        tr.kaspi_no_token || "ТОКЕН KASPI НЕ НАСТРОЕН",
      );
      return;
    }

    // 5. Активных заказов Kaspi нет (0) и задан резерв для Kaspi (min_stock > 0)
    if (minStockVal > 0) {
      if (!isManager) {
        const isSellerBlocked = requestedQty > sellerAvail;
        if (isSellerBlocked) {
          liveBtn.style.background = "var(--accent-red)";
          liveBtn.style.color = "#ffffff";
          liveBtn.style.border = "2px solid var(--accent-red)";
          if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
        } else {
          liveBtn.style.background = "var(--bg-success-dim)";
          liveBtn.style.color = "var(--accent-green)";
          liveBtn.style.border = "2px solid var(--accent-green)";
        }
        const sellerZeroText = String(
          (isSellerBlocked
            ? tr.kaspi_check_zero_seller_blocked
            : tr.kaspi_check_zero_seller_min) ||
            (isSellerBlocked
              ? "⚠️ Заказов Kaspi: 0 • Доступно к продаже: {safe} шт. ({min} шт. в резерве для Kaspi — не для продажи)"
              : "✅ Заказов Kaspi: 0 • Доступно к продаже: {safe} шт. ({min} шт. в резерве для Kaspi — не для продажи)"),
        )
          .replace("{safe}", String(sellerAvail))
          .replace("{min}", String(minStockVal));
        liveBtn.innerHTML =
          `<span>${window.escapeHtml(sellerZeroText)}</span>` + statusNoteHtml;
        return;
      }

      liveBtn.style.background = "var(--bg-success-dim)";
      liveBtn.style.color = "var(--accent-green)";
      liveBtn.style.border = "2px solid var(--accent-green)";
      const mgrZeroText = String(
        tr.kaspi_check_zero_mgr_min ||
          "✅ Заказов Kaspi: 0 • Для кассы: {safe} шт. (резерв Kaspi: {min} шт., всего: {free} шт.)",
      )
        .replace("{safe}", String(safeLimit))
        .replace("{min}", String(minStockVal))
        .replace("{free}", String(realFree));
      liveBtn.innerHTML =
        `<span>${window.escapeHtml(mgrZeroText)}</span>` + statusNoteHtml;
      return;
    }

    // 6. Активных заказов Kaspi нет (0) и резерв для Kaspi не задан (min_stock === 0)
    liveBtn.style.background = "var(--bg-success-dim)";
    liveBtn.style.color = "var(--accent-green)";
    liveBtn.style.border = "2px solid var(--accent-green)";
    liveBtn.innerHTML =
      `✅ ${window.escapeHtml(tr.kaspi_safe || "В РЕЗЕРВЕ ЧИСТО. МОЖНО ПРОДАВАТЬ")} <span style="margin-left: 4px; font-weight: 900;">(${window.escapeHtml(availLabel)} ${realFree} ${window.escapeHtml(pcsShort)})</span>` +
      statusNoteHtml;
    return;
  } catch (e) {
    const liveBtn = getLiveBtn();
    const isTimeout = e && e.name === "AbortError";
    const errMsg = isTimeout
      ? tr.kaspi_err_timeout || "Превышено время ожидания сервера"
      : (tr.kaspi_err_server || "ОШИБКА СВЯЗИ С СЕРВЕРОМ") +
        (e && e.message ? ` (${e.message})` : "");
    setBtnErrorState(liveBtn, errMsg);
    showKaspiCheckToast_("error", errMsg);
  }
}

function qty(id, d) {
  const i = cart.find((x) => String(x.id) === String(id));
  if (i) {
    if (mode !== "return" && d > 0) {
      const info = getKaspiReserveLimitInfo_(i.id, i);
      i.stock = info.stock;
      i.min_stock = info.minStock;
      i.kaspi_sku = info.kaspiSku;
      i.reserved_qty = info.reservedQty;
      if (info.stock <= 0) {
        showStockLimitToast_(0, i.name);
        rm(i.id);
        return;
      }
      if (!info.isManager && info.hasReserveRule) {
        if (info.safeLimit <= 0) {
          showKaspiReserveLimitToast_(info, i.name);
          rm(i.id);
          return;
        }
        if (i.qty + d > info.safeLimit) {
          showKaspiReserveLimitToast_(info, i.name);
          return;
        }
      }
      if (i.qty + d > info.stock) {
        showStockLimitToast_(info.stock, i.name);
        return;
      }
    }
    i.qty += d;
    if (i.qty <= 0) {
      rm(id);
    } else {
      update(); // Перерисовываем корзину с новыми цифрами

      // 1. Виброотклик (для Android-устройств)
      if (navigator.vibrate) navigator.vibrate(40);

      // 2. Визуальная вспышка нужной строки
      const row = document.getElementById("r-" + id);
      if (row) {
        // Если d > 0 (плюс) — зеленая вспышка, иначе — красная
        row.style.background =
          d > 0 ? "var(--bg-success-dim)" : "var(--bg-danger-dim)";
        row.style.transition = "none"; // Резко включаем цвет

        setTimeout(() => {
          row.style.transition = "background 0.3s"; // Плавно гасим
          row.style.background = shouldShowKaspiCartWarning_(i)
            ? "var(--bg-danger-dim)"
            : "var(--bg-panel)";
        }, 150);
      }
    }
  }
}
function rm(id) {
  cart = cart.filter((x) => String(x.id) !== String(id));
  update();
}
function total() {
  document.getElementById("ta").innerText =
    cart.reduce((a, b) => a + b.price * b.qty, 0).toLocaleString() + " ₸";
}

window._receiptKaspiGuard = {
  sellerBlocked: false,
  needsFreshConfirm: false,
  needsReserveConfirm: false,
};

function updateReceiptConfirmLock_() {
  const btnConfirm = document.getElementById("btn-confirm");
  if (!btnConfirm) return;
  const g = window._receiptKaspiGuard || {};
  const freshCb = document.getElementById("r-kaspi-fresh-ack");
  const reserveCb = document.getElementById("r-kaspi-reserve-ack");
  const isLocked =
    Boolean(g.sellerBlocked) ||
    (Boolean(g.needsFreshConfirm) && (!freshCb || !freshCb.checked)) ||
    (Boolean(g.needsReserveConfirm) && (!reserveCb || !reserveCb.checked));
  btnConfirm.disabled = isLocked;
  btnConfirm.classList.toggle("is-locked", isLocked);
}
window.updateReceiptConfirmLock_ = updateReceiptConfirmLock_;

function renderReceiptKaspiWarning_() {
  const warnEl = document.getElementById("r-kaspi-warning");
  const btnConfirm = document.getElementById("btn-confirm");
  window._receiptKaspiGuard = {
    sellerBlocked: false,
    needsFreshConfirm: false,
    needsReserveConfirm: false,
  };
  if (warnEl) {
    warnEl.innerHTML = "";
    warnEl.style.display = "none";
  }
  if (btnConfirm) {
    btnConfirm.disabled = false;
    btnConfirm.classList.remove("is-locked");
  }
  if (!warnEl || mode !== "sale" || !isKaspiIntegrationEnabled_()) return;

  const tr =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const isManager =
    typeof isCurrentUserManager === "function"
      ? isCurrentUserManager()
      : false;
  const nowMs = Date.now();
  const FRESH_CHECK_TTL_MS = 10 * 60 * 1000;

  const freshConflicts = [];
  const minStockExceeds = [];
  const activeReserves = [];

  for (let i = 0; i < cart.length; i++) {
    const c = cart[i];
    if (!c) continue;
    const info = getKaspiReserveLimitInfo_(c.id, c);
    if (!info.isKaspiActive) continue;

    const check =
      c._kaspiCheck &&
      nowMs - (Number(c._kaspiCheck.checkedAt) || 0) <= FRESH_CHECK_TTL_MS
        ? c._kaspiCheck
        : null;
    const qtyNum = Number(c.qty) || 0;
    const hasFreshConflict = Boolean(check && qtyNum > Number(check.realFree));

    if (hasFreshConflict) {
      freshConflicts.push({
        name: c.name,
        qty: qtyNum,
        realFree: Math.max(0, Number(check.realFree) || 0),
        totalRes:
          (Number(check.reserved_qty) || 0) +
          (Number(check.fresh_kaspi_reserve) || 0),
      });
    }

    if (info.isManager && info.hasReserveRule && qtyNum > info.safeLimit) {
      minStockExceeds.push({
        name: c.name,
        qty: qtyNum,
        stock: info.stock,
        minStock: info.minStock,
        afterStock: Math.max(0, info.stock - qtyNum),
      });
    }

    const totalActiveRes = Math.max(
      info.reservedQty,
      check
        ? (Number(check.reserved_qty) || 0) +
            (Number(check.fresh_kaspi_reserve) || 0)
        : 0,
    );
    if (!hasFreshConflict && totalActiveRes > 0) {
      activeReserves.push({
        name: c.name,
        reserved: totalActiveRes,
        stock: Math.max(0, info.stock),
      });
    }
  }

  if (
    freshConflicts.length === 0 &&
    minStockExceeds.length === 0 &&
    activeReserves.length === 0
  ) {
    return;
  }

  const helpLinkText =
    tr.kaspi_reserve_help_link || "ℹ️ Как работает резерв Kaspi?";
  const blocks = [];

  if (freshConflicts.length > 0) {
    const listHtml = freshConflicts
      .map((item) => {
        const line = String(
          tr.receipt_kaspi_conflict_item ||
            "{name}: в чеке {qty} шт., свободно {free} шт. (в резерве Kaspi: {res} шт.)",
        )
          .replace("{name}", item.name)
          .replace("{qty}", String(item.qty))
          .replace("{free}", String(item.realFree))
          .replace("{res}", String(item.totalRes));
        return `<li>${window.escapeHtml(line)}</li>`;
      })
      .join("");

    if (!isManager) {
      window._receiptKaspiGuard.sellerBlocked = true;
      const title =
        tr.receipt_kaspi_conflict_seller_title ||
        "🚫 Продажа заблокирована: конфликт с резервом Kaspi";
      const sub =
        tr.receipt_kaspi_conflict_seller_desc ||
        "На этот товар уже оформлен заказ в Kaspi. Уменьшите количество или обратитесь к менеджеру.";
      blocks.push(`
        <div class="r-kaspi-box r-kaspi-box--danger">
          <div class="r-kaspi-box-title">${window.escapeHtml(title)}</div>
          <ul class="r-kaspi-list">${listHtml}</ul>
          <p class="r-kaspi-sub">${window.escapeHtml(sub)}</p>
        </div>
      `);
    } else {
      window._receiptKaspiGuard.needsFreshConfirm = true;
      const title =
        tr.receipt_kaspi_conflict_mgr_title ||
        "⚠️ Конфликт со свежим резервом Kaspi";
      const ackLabel =
        tr.receipt_kaspi_conflict_mgr_ack ||
        "Подтверждаю продажу несмотря на резерв Kaspi";
      blocks.push(`
        <div class="r-kaspi-box r-kaspi-box--danger">
          <div class="r-kaspi-box-title">${window.escapeHtml(title)}</div>
          <ul class="r-kaspi-list">${listHtml}</ul>
          <label class="r-kaspi-ack-label">
            <input type="checkbox" id="r-kaspi-fresh-ack" onchange="window.updateReceiptConfirmLock_()" />
            <span>${window.escapeHtml(ackLabel)}</span>
          </label>
        </div>
      `);
    }
  }

  if (minStockExceeds.length > 0) {
    window._receiptKaspiGuard.needsReserveConfirm = true;
    const title =
      tr.receipt_kaspi_reserve_mgr_title ||
      "⚠️ Продажа из резерва для Kaspi";
    const listHtml = minStockExceeds
      .map((item) => {
        const line = String(
          tr.receipt_kaspi_reserve_mgr_item ||
            "{name}: в чеке {qty} шт., резерв {reserve} шт., останется {after} шт.",
        )
          .replace("{name}", item.name)
          .replace("{qty}", String(item.qty))
          .replace("{reserve}", String(item.minStock))
          .replace("{after}", String(item.afterStock));
        return `<li>${window.escapeHtml(line)}</li>`;
      })
      .join("");
    const ackLabel =
      tr.receipt_kaspi_reserve_mgr_ack ||
      "Подтверждаю продажу из резерва Kaspi (при остатке 0 сниму товар с продажи в Kaspi Pay вручную)";
    blocks.push(`
      <div class="r-kaspi-box r-kaspi-box--override">
        <div class="r-kaspi-box-title">${window.escapeHtml(title)}</div>
        <ul class="r-kaspi-list">${listHtml}</ul>
        <label class="r-kaspi-ack-label">
          <input type="checkbox" id="r-kaspi-reserve-ack" onchange="window.updateReceiptConfirmLock_()" />
          <span>${window.escapeHtml(ackLabel)}</span>
        </label>
      </div>
    `);
  }

  if (activeReserves.length > 0) {
    const title =
      tr.receipt_kaspi_active_res_title ||
      "ℹ️ Есть активный резерв заказов Kaspi";
    const listHtml = activeReserves
      .map((item) => {
        const line = String(
          tr.receipt_kaspi_active_res_item ||
            "{name}: в резерве Kaspi {res} шт. (сверх резерва свободно {stock} шт.)",
        )
          .replace("{name}", item.name)
          .replace("{res}", String(item.reserved))
          .replace("{stock}", String(item.stock));
        return `<li>${window.escapeHtml(line)}</li>`;
      })
      .join("");
    blocks.push(`
      <div class="r-kaspi-box r-kaspi-box--info">
        <div class="r-kaspi-box-title">${window.escapeHtml(title)}</div>
        <ul class="r-kaspi-list">${listHtml}</ul>
      </div>
    `);
  }

  blocks.push(`
    <button type="button" class="kaspi-reserve-help-link kaspi-reserve-help-link--full" data-i18n="kaspi_reserve_help_link" onclick="event.stopPropagation(); window.openContextHelp('kaspi_reserve');">
      ${window.escapeHtml(helpLinkText)}
    </button>
  `);

  warnEl.innerHTML = blocks.join("");
  warnEl.style.display = "flex";
  updateReceiptConfirmLock_();
}

function initPay(methodCode, methodName) {
  if (!cart.length) return;
  if (!validateCartStockForSale_()) return;
  pendingMethod = methodCode;
  const colors = {
    cash: "var(--accent-green)",
    qr_kaspi: "var(--accent-red)",
    installment: "#8e44ad",
    pos_terminal: "#2980b9",
    transfer: "#f39c12",
  };
  const activeColor = colors[methodCode] || "var(--accent-green)";
  document.querySelector(".receipt-box").style.borderColor = activeColor;
  document.getElementById("r-method").style.color = activeColor;
  const btnConfirm = document.getElementById("btn-confirm");
  btnConfirm.style.background = activeColor;
  btnConfirm.style.color =
    methodCode === "transfer" ? "var(--text-dark)" : "#fff";
  document.getElementById("r-title").innerText =
    mode === "sale"
      ? translations[currentLang].txt_sale_confirm
      : translations[currentLang].txt_return_confirm;
  document.getElementById("r-method").innerText =
    translations[currentLang].txt_payment + methodName;
  document.getElementById("r-items-list").innerHTML = cart
    .map(
      (c) =>
        `<div class="r-item"><span class="r-item-name hscroll-text">${window.escapeHtml(c.name)}</span><b>${c.qty} x ${c.price.toLocaleString()}</b></div>`,
    )
    .join("");
  document.getElementById("r-total").innerText =
    translations[currentLang].txt_total +
    cart.reduce((a, b) => a + b.price * b.qty, 0).toLocaleString() +
    " ₸";
  renderReceiptKaspiWarning_();
  const receiptModal = document.getElementById("receipt-modal");
  if (receiptModal) {
    receiptModal.style.display = "flex";
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(receiptModal);
    }
  }
}

function cancelTx() {
  pendingMethod = null;
  const receiptModal = document.getElementById("receipt-modal");
  if (receiptModal) receiptModal.style.display = "none";
  const rItems = document.getElementById("r-items-list");
  if (rItems) rItems.innerHTML = "";
  const warnEl = document.getElementById("r-kaspi-warning");
  if (warnEl) {
    warnEl.innerHTML = "";
    warnEl.style.display = "none";
  }
  const btnConfirm = document.getElementById("btn-confirm");
  if (btnConfirm) {
    btnConfirm.disabled = false;
    btnConfirm.classList.remove("is-locked");
  }
  window._receiptKaspiGuard = {
    sellerBlocked: false,
    needsFreshConfirm: false,
    needsReserveConfirm: false,
  };
}

async function confirmTx() {
  if (!cart.length) return;
  if (!validateCartStockForSale_()) {
    cancelTx();
    return;
  }
  const g = window._receiptKaspiGuard || {};
  const freshCb = document.getElementById("r-kaspi-fresh-ack");
  const reserveCb = document.getElementById("r-kaspi-reserve-ack");
  if (
    g.sellerBlocked ||
    (g.needsFreshConfirm && (!freshCb || !freshCb.checked)) ||
    (g.needsReserveConfirm && (!reserveCb || !reserveCb.checked))
  ) {
    updateReceiptConfirmLock_();
    return;
  }
  const btn = document.getElementById("btn-confirm");
  btn.disabled = true;

  // Оставляем вашу логику генерации ID
  const tid =
    (mode === "sale" ? "SL-" : "RT-") +
    Math.random().toString(36).substring(2, 9).toUpperCase();

  // === 1. ИСПРАВЛЕНИЕ ВРЕМЕНИ (Формат ГГГГ-ММ-ДД ЧЧ:ММ:СС) ===
  const now = new Date();
  const pad = (n) => n.toString().padStart(2, "0");
  const localTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  // === 2. ДИНАМИЧЕСКАЯ ВЕРСИЯ ИЗ ВАШЕГО КОНФИГА ===
  // Склеиваем "pos_v" и "5.5.45" (из APP_VERSION)
  const appSource =
    typeof APP_VERSION !== "undefined" ? "pos_v" + APP_VERSION : "pos_v5.5.0";

  const p = {
    tx_id: tid,
    tx_type: mode,
    payment_method: pendingMethod,
    source: appSource, // Передаем склеенную строку
    created_at: localTime,
    seller_id: currentUser ? currentUser.uid : "S-XX",
    cart: cart.map((c) => ({
      item_id: c.id,
      item_name: c.name,
      qty: c.qty,
      price: c.price,
      cost_price: c.cost,
    })),
  };

  try {
    if (typeof window.addToOfflineQueue === "function") {
      window.addToOfflineQueue(p);
    } else if (typeof window.recomputeAndRenderBottomTotals === "function") {
      window.recomputeAndRenderBottomTotals();
    }
    cancelTx();

    cart.forEach((c) => {
      let dbItem = db.find((i) => String(i.id) === String(c.id));
      if (dbItem) {
        let sign = mode === "sale" ? -1 : 1;
        dbItem.stock = (parseFloat(dbItem.stock) || 0) + c.qty * sign;
      }
    });
    render();
    window.safeLocalStorageSet("db_cache", JSON.stringify(db));

    cart = [];
    update();
    sm("sale");
    const searchInput = document.getElementById("sb");
    searchInput.value = "";
    searchInput.classList.remove("has-value");
    const clearBtn = document.getElementById("clear-search");
    if (clearBtn) clearBtn.style.display = "none";
    const scanBtn = document.getElementById("btn-pos-scan");
    if (scanBtn) scanBtn.style.display = "flex";
    searchInput.blur();
    filter();
  } catch (e) {
    alert("ОШИБКА: " + e.message);
  } finally {
    btn.disabled = false;
  }
}

function showOfflineHelpNotice(langOverride) {
  let lang = langOverride;
  if (!lang) {
    try {
      lang =
        (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
        (typeof currentLang === "string" && currentLang) ||
        localStorage.getItem("pos_lang") ||
        "ru";
    } catch (e) {
      lang = "ru";
    }
  }
  const safeLang = lang === "kz" ? "kz" : "ru";
  const dict =
    typeof translations !== "undefined" && translations
      ? translations[safeLang] || translations.ru || {}
      : {};
  const msg =
    dict.help_offline_notice ||
    (safeLang === "kz"
      ? "Толық анықтама интернетке қосылған кезде қолжетімді"
      : "Полная справка доступна при подключении к интернету");
  if (typeof Swal !== "undefined" && Swal && typeof Swal.fire === "function") {
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: "info",
      title: msg,
      showConfirmButton: false,
      timer: 3500,
      timerProgressBar: true,
      background: "var(--bg-modal)",
      color: "var(--text-main)",
      didOpen: (toastEl) => {
        const container = toastEl && toastEl.closest(".swal2-container");
        if (container) container.style.zIndex = "2147483640";
      },
    });
  } else {
    alert(msg);
  }
}

function openHelpDocument() {
  // Определяем текущий язык интерфейса
  let lang = "ru";
  const kzButton = document.getElementById("lang-kz");
  if (kzButton && kzButton.classList.contains("active")) {
    lang = "kz";
  } else if (
    (typeof window.appCurrentLang === "string" && window.appCurrentLang === "kz") ||
    (typeof currentLang === "string" && currentLang === "kz") ||
    localStorage.getItem("pos_lang") === "kz"
  ) {
    lang = "kz";
  }

  if (!navigator.onLine) {
    showOfflineHelpNotice(lang);
    return;
  }

  // Берем ссылку на оглавление из config.js (с фолбэком на встроенный справочник)
  const fallbackSlug = lang === "kz" ? "index-kz.html" : "index-ru.html";
  let link =
    typeof HELP_LINKS !== "undefined" && HELP_LINKS
      ? HELP_LINKS[lang] || HELP_LINKS["ru"] || fallbackSlug
      : fallbackSlug;

  if (!link) return;

  const baseUrl =
    typeof HELP_BASE_URL !== "undefined" && HELP_BASE_URL
      ? String(HELP_BASE_URL)
      : "help/";
  if (
    !/^https?:\/\//i.test(link) &&
    !link.startsWith("/") &&
    !link.startsWith("./") &&
    !link.startsWith("../") &&
    /\.html?([?#]|$)/i.test(link)
  ) {
    link = baseUrl + link;
  }

  if (
    typeof window.isInternalHelpUrl === "function" &&
    window.isInternalHelpUrl(link)
  ) {
    const appVer =
      typeof APP_VERSION !== "undefined" && APP_VERSION
        ? String(APP_VERSION)
        : "";
    let targetUrl = link;
    if (appVer && !/[?&]v=/.test(targetUrl)) {
      targetUrl +=
        (targetUrl.indexOf("?") === -1 ? "?" : "&") +
        "v=" +
        encodeURIComponent(appVer);
    }
    targetUrl = window.appendHelpThemeParam(targetUrl);

    const dict =
      typeof translations !== "undefined" && translations
        ? translations[lang] || translations.ru || {}
        : {};
    const fallbackDict =
      typeof translations !== "undefined" && translations && translations.ru
        ? translations.ru
        : {};
    const backLabel =
      dict.help_back_to_pos || fallbackDict.help_back_to_pos || "";

    if (typeof window.openContextHelpViewer === "function") {
      window.openContextHelpViewer(targetUrl, backLabel);
      return;
    }
    window.open(targetUrl, "_blank");
    return;
  }

  window.open(link, "_blank"); // Внешние ссылки (например, Notion) открываем в новой вкладке
}

const STAFF_JOIN_BASE_URL = "https://tc-hub.cc/";
window._currentStaffJoinKey = "";
window._currentStaffJoinKeyApiKey = "";
window._staffJoinKeyEpoch = 0;

function isCurrentUserManager() {
  if (typeof currentUser !== "undefined" && currentUser && currentUser.role) {
    return String(currentUser.role).trim().toLowerCase() === "manager";
  }
  const savedRole = localStorage.getItem("user_role");
  if (savedRole) {
    return String(savedRole).trim().toLowerCase() === "manager";
  }
  try {
    const userStr = localStorage.getItem("offline_user");
    if (userStr) {
      const user = JSON.parse(userStr);
      if (user && user.role) {
        return String(user.role).trim().toLowerCase() === "manager";
      }
      const userId = String((user && (user.uid || user.id)) || "").toUpperCase();
      return /M\d+/.test(userId);
    }
  } catch (e) {}
  return false;
}

function buildStaffJoinUrl(joinKey) {
  const cleanKey = String(joinKey || "").trim();
  if (!cleanKey) return "";
  return STAFF_JOIN_BASE_URL + "?k=" + encodeURIComponent(cleanKey);
}

function showStaffLinkToast(icon, text) {
  if (!text) return;
  if (typeof Swal !== "undefined" && Swal && typeof Swal.fire === "function") {
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: icon,
      title: text,
      showConfirmButton: false,
      timer: icon === "error" || icon === "warning" ? 3500 : 2000,
      timerProgressBar: true,
      background: "var(--bg-modal)",
      color: "var(--text-main)",
    });
  } else {
    alert(text);
  }
}

function setStaffLinkControlsState(isBusy, hasValue) {
  const copyBtn = document.getElementById("btn-copy-join-link");
  const regenBtn = document.getElementById("btn-regen-join-link");
  if (copyBtn) copyBtn.disabled = Boolean(isBusy || !hasValue);
  if (regenBtn) regenBtn.disabled = Boolean(isBusy);
}

async function loadStaffJoinKey(forceReload = false) {
  const groupEl = document.getElementById("settings-staff-access-group");
  const inputEl = document.getElementById("staff-join-link-input");
  if (!groupEl || !inputEl) return;

  const dict =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};

  if (!isCurrentUserManager()) {
    groupEl.style.display = "none";
    inputEl.value = "";
    window._currentStaffJoinKey = "";
    window._currentStaffJoinKeyApiKey = "";
    return;
  }

  let activeApiKey = "";
  try {
    activeApiKey = String(
      localStorage.getItem("CLIENT_API_KEY") ||
        (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
    ).trim();
  } catch (e) {
    activeApiKey =
      typeof CLIENT_API_KEY !== "undefined" ? String(CLIENT_API_KEY).trim() : "";
  }

  if (
    window._currentStaffJoinKey &&
    window._currentStaffJoinKeyApiKey === activeApiKey &&
    !forceReload
  ) {
    inputEl.value = buildStaffJoinUrl(window._currentStaffJoinKey);
    setStaffLinkControlsState(false, true);
    return;
  }

  if (!navigator.onLine) {
    inputEl.value = "";
    inputEl.placeholder = dict.msg_no_internet || "Нет интернета";
    setStaffLinkControlsState(true, false);
    return;
  }

  inputEl.value = "";
  inputEl.placeholder = dict.staff_link_loading || "Загрузка ссылки...";
  setStaffLinkControlsState(true, false);

  const reqEpoch = ++window._staffJoinKeyEpoch;
  try {
    const res = await window.smartFetch(
      APPS_SCRIPT_URL,
      {
        action: "getJoinKey",
        api_key: activeApiKey,
      },
      null,
      2,
    );

    if (reqEpoch !== window._staffJoinKeyEpoch || !isCurrentUserManager()) {
      return;
    }

    if (res && res.error === "FORBIDDEN") {
      groupEl.style.display = "none";
      window._currentStaffJoinKey = "";
      window._currentStaffJoinKeyApiKey = "";
      return;
    }

    const receivedKey = res && res.success ? res.join_key || res.k : "";
    if (receivedKey) {
      window._currentStaffJoinKey = String(receivedKey).trim();
      window._currentStaffJoinKeyApiKey = activeApiKey;
      inputEl.value = buildStaffJoinUrl(window._currentStaffJoinKey);
      setStaffLinkControlsState(false, true);
    } else {
      inputEl.placeholder =
        dict.staff_link_load_err || "Не удалось загрузить ссылку";
      setStaffLinkControlsState(false, false);
    }
  } catch (err) {
    if (reqEpoch !== window._staffJoinKeyEpoch) return;
    console.error("Ошибка загрузки ссылки магазина:", err);
    inputEl.placeholder =
      dict.staff_link_load_err || "Не удалось загрузить ссылку";
    setStaffLinkControlsState(false, false);
  }
}

async function copyStaffJoinLink() {
  const dict =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const inputEl = document.getElementById("staff-join-link-input");
  const url =
    buildStaffJoinUrl(window._currentStaffJoinKey) ||
    (inputEl ? String(inputEl.value || "").trim() : "");
  if (!url) return;

  let copied = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(url);
      copied = true;
    }
  } catch (e) {}

  if (!copied) {
    try {
      const tmpArea = document.createElement("textarea");
      tmpArea.value = url;
      tmpArea.setAttribute("readonly", "");
      tmpArea.style.position = "fixed";
      tmpArea.style.top = "-9999px";
      tmpArea.style.left = "-9999px";
      document.body.appendChild(tmpArea);
      tmpArea.focus();
      tmpArea.select();
      tmpArea.setSelectionRange(0, tmpArea.value.length);
      copied = document.execCommand("copy");
      document.body.removeChild(tmpArea);
    } catch (e) {}
  }

  if (copied) {
    showStaffLinkToast("success", dict.staff_link_copied || "Скопировано");
  } else {
    showStaffLinkToast(
      "error",
      dict.staff_link_copy_err || "Не удалось скопировать ссылку",
    );
  }
}

async function regenerateStaffJoinLink() {
  if (!isCurrentUserManager()) return;
  const dict =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};

  if (!navigator.onLine) {
    showStaffLinkToast("warning", dict.msg_no_internet || "Нет интернета");
    return;
  }

  const confirmTitle =
    dict.staff_link_regen_title || "Перевыпустить ссылку?";
  const confirmText =
    dict.staff_link_regen_confirm ||
    "Старая ссылка магазина сразу перестанет работать. Все ранее подключённые устройства сотрудников будут отключены — им потребуется один раз открыть новую ссылку.";
  const confirmBtnText = dict.staff_link_regen_btn || "Перевыпустить";
  const cancelBtnText = dict.btn_cancel || "ОТМЕНА";

  let confirmed = false;
  if (typeof Swal !== "undefined" && Swal && typeof Swal.fire === "function") {
    const isLight = document.body.classList.contains("light-theme");
    const modalRes = await Swal.fire({
      title: confirmTitle,
      text: confirmText,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: confirmBtnText,
      cancelButtonText: cancelBtnText,
      confirmButtonColor: "#e74c3c",
      cancelButtonColor: isLight ? "#8e8e93" : "#444",
      background: isLight ? "#ffffff" : "#1c1c1e",
      color: isLight ? "#000000" : "#ffffff",
    });
    confirmed = Boolean(modalRes && modalRes.isConfirmed);
  } else {
    confirmed = window.confirm(confirmTitle + "\n\n" + confirmText);
  }

  if (!confirmed) return;

  const inputEl = document.getElementById("staff-join-link-input");
  const prevUrl = inputEl ? inputEl.value : "";
  if (inputEl) {
    inputEl.value = "";
    inputEl.placeholder =
      dict.staff_link_regenerating || "Перевыпуск ссылки...";
  }
  setStaffLinkControlsState(true, false);

  const reqEpoch = ++window._staffJoinKeyEpoch;
  try {
    let activeApiKey = "";
    try {
      activeApiKey = String(
        localStorage.getItem("CLIENT_API_KEY") ||
          (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
      ).trim();
    } catch (e) {
      activeApiKey =
        typeof CLIENT_API_KEY !== "undefined"
          ? String(CLIENT_API_KEY).trim()
          : "";
    }
    const res = await window.smartFetch(
      APPS_SCRIPT_URL,
      {
        action: "regenerateJoinKey",
        api_key: activeApiKey,
      },
      null,
      1,
    );

    if (reqEpoch !== window._staffJoinKeyEpoch || !isCurrentUserManager()) {
      return;
    }

    const nextKey = res && res.success ? res.join_key || res.k : "";
    if (nextKey) {
      window._currentStaffJoinKey = String(nextKey).trim();
      window._currentStaffJoinKeyApiKey = activeApiKey;
      if (window.getStaffJoinKey()) {
        window.safeLocalStorageSet(
          "STAFF_JOIN_KEY",
          window._currentStaffJoinKey,
          { critical: true },
        );
      }
      if (res.session_token) {
        window.safeLocalStorageSet("session_token", res.session_token, {
          critical: true,
        });
      }
      if (inputEl) {
        inputEl.value = buildStaffJoinUrl(window._currentStaffJoinKey);
      }
      setStaffLinkControlsState(false, true);
      showStaffLinkToast(
        "success",
        dict.staff_link_regenerated || "Новая ссылка создана",
      );
    } else {
      if (inputEl) inputEl.value = prevUrl;
      setStaffLinkControlsState(false, Boolean(prevUrl));
      showStaffLinkToast(
        "error",
        dict.staff_link_regen_err || "Не удалось перевыпустить ссылку",
      );
    }
  } catch (err) {
    if (reqEpoch !== window._staffJoinKeyEpoch) return;
    console.error("Ошибка перевыпуска ссылки магазина:", err);
    if (inputEl) inputEl.value = prevUrl;
    setStaffLinkControlsState(false, Boolean(prevUrl));
    showStaffLinkToast(
      "error",
      dict.staff_link_regen_err || "Не удалось перевыпустить ссылку",
    );
  }
}

function openSettings() {
  // 1. Открываем само окно настроек
  document.getElementById("settings-modal").style.display = "flex";

  const isManager = isCurrentUserManager();

  // 2. Управляем видимостью кнопки "База"
  const driveBtn = document.getElementById("btn-settings-drive");
  if (driveBtn) {
    driveBtn.style.display = isManager ? "flex" : "none";
  }

  // 3. Управляем видимостью блока "Доступ для сотрудников" (только Менеджер)
  const staffGroup = document.getElementById("settings-staff-access-group");
  if (staffGroup) {
    if (isManager) {
      staffGroup.style.display = "block";
      loadStaffJoinKey(false);
    } else {
      staffGroup.style.display = "none";
    }
  }

  // 4. Заранее подгружаем и кэшируем ссылки «Базы» (Google Диск / Таблицы)
  if (isManager && typeof window.preloadDriveBaseUrls === "function") {
    window.preloadDriveBaseUrls(false);
  }

  // 5. Блок статуса фоновой синхронизации (Диск + Kaspi) — только для Менеджера
  if (typeof window.renderSettingsBgSyncStatus === "function") {
    window.renderSettingsBgSyncStatus();
  }

  // 6. Кнопка вывода иконки на рабочий стол (только Android, вне standalone PWA)
  if (typeof syncAndroidPwaInstallUi_ === "function") {
    syncAndroidPwaInstallUi_();
  }
}
function closeSettings() {
  document.getElementById("settings-modal").style.display = "none";
}

window.forceAppUpdate = function () {
  const statusIcon = document.getElementById("update-status");
  if (statusIcon) statusIcon.innerText = "⏳";

  try {
    // 1. Выжигаем ТОЛЬКО память кассы (товары, суммы, метки времени).
    // sessionStorage мы больше не трогаем, чтобы не сломать Google Auth!
    localStorage.clear();
  } catch (e) {
    console.warn("Ошибка при очистке:", e);
  } finally {
    // 2. Безопасная перезагрузка без потери исходной ссылки
    window.location.replace(window.location.href.split("#")[0]);
  }
};

// === ЕДИНЫЕ ХЕЛПЕРЫ ИЗОЛЯЦИИ ПО СОТРУДНИКУ, ОТЧЁТА И НИЖНЕЙ ПАНЕЛИ ОПЛАТ ===
window._userSessionEpoch = window._userSessionEpoch || 0;
window._reportRenderSeq = window._reportRenderSeq || 0;
window._activeShiftTotalsRam = null;
window._todayReportPreloadInFlight = null;
window._todayReportPreloadController = null;
window._todayReportPreloadInFlightEpoch = 0;
window._lastTodayReportPreloadAt = 0;
window._lastTodayReportPreloadScope = "";
window._lastLocalPosTxAt = window._lastLocalPosTxAt || 0;

function getLocalTodayISO_() {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset() * 60000)
    .toISOString()
    .split("T")[0];
}

function normalizeDateToISO_(rawDate) {
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    return new Date(rawDate - rawDate.getTimezoneOffset() * 60000)
      .toISOString()
      .split("T")[0];
  }
  const str = String(rawDate || "").trim().replace(/,$/, "");
  if (!str) return "";
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = str.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  return "";
}

function formatReportHHMM_(dt) {
  const d = dt instanceof Date && !Number.isNaN(dt.getTime()) ? dt : new Date();
  return (
    String(d.getHours()).padStart(2, "0") +
    ":" +
    String(d.getMinutes()).padStart(2, "0")
  );
}

function getActiveUserScope_(userOverride) {
  let apiKey = "";
  try {
    apiKey = String(
      localStorage.getItem("CLIENT_API_KEY") ||
        (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
    ).trim();
  } catch (e) {
    apiKey =
      typeof CLIENT_API_KEY !== "undefined" ? String(CLIENT_API_KEY).trim() : "";
  }

  let uid = "";
  let role = "";
  const srcUser =
    userOverride && typeof userOverride === "object"
      ? userOverride
      : typeof currentUser !== "undefined" && currentUser
        ? currentUser
        : null;

  if (srcUser && srcUser.uid) {
    uid = String(srcUser.uid).trim();
    role = String(srcUser.role || "").trim().toLowerCase();
  } else {
    try {
      uid = String(localStorage.getItem("user_uid") || "").trim();
      role = String(localStorage.getItem("user_role") || "").trim().toLowerCase();
    } catch (e) {}
  }

  if (!apiKey || !uid) return null;
  const safeRole = role === "manager" ? "manager" : "seller";
  const safeApiKey = apiKey.replace(/[^A-Za-z0-9_-]/g, "_");
  const safeUid = uid.replace(/[^A-Za-z0-9_-]/g, "_");
  const scopeKey = `${safeApiKey}__${safeUid}__${safeRole}`;
  return {
    apiKey,
    uid,
    role: safeRole,
    isManager: safeRole === "manager",
    scopeKey,
    reportCacheKey: `report_today_v2_${scopeKey}`,
    totalsCacheKey: `shift_totals_v2_${scopeKey}`,
  };
}

function createEmptyTotalsObj_() {
  return {
    cash: 0,
    qr_kaspi: 0,
    installment: 0,
    pos_terminal: 0,
    transfer: 0,
  };
}

function normalizeServerTotalsObj_(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    cash: Number(src.cash) || 0,
    qr_kaspi: Number(src.qr_kaspi !== undefined ? src.qr_kaspi : src.qr) || 0,
    installment:
      Number(src.installment !== undefined ? src.installment : src.red) || 0,
    pos_terminal:
      Number(
        src.pos_terminal !== undefined
          ? src.pos_terminal
          : src.pos !== undefined
            ? src.pos
            : src.card,
      ) || 0,
    transfer: Number(src.transfer) || 0,
  };
}

function normalizeBottomPaymentMethod_(rawMethod) {
  const m = String(rawMethod || "").trim().toLowerCase();
  if (!m) return "cash";
  if (m.includes("market")) return "";
  if (m.includes("cash") || m.includes("налич")) return "cash";
  if (m.includes("qr")) return "qr_kaspi";
  if (
    m.includes("installment") ||
    m.includes("red") ||
    m.includes("rassrochka") ||
    m.includes("рассроч")
  ) {
    return "installment";
  }
  if (
    m.includes("pos") ||
    m.includes("card") ||
    m.includes("terminal") ||
    m.includes("терм")
  ) {
    return "pos_terminal";
  }
  if (m.includes("transfer") || m.includes("перевод")) return "transfer";
  return "";
}

function extractTxPaymentContributions_(tx) {
  if (!tx || typeof tx !== "object") return [];
  const txType = String(tx.tx_type || tx.type || "sale").trim().toLowerCase();
  if (txType === "reserve" || txType === "unreserve") return [];
  const sign = txType === "return" || txType === "refund" ? -1 : 1;

  // Поддержка смешанной оплаты (если передан массив payments / split_payments)
  const splits = Array.isArray(tx.payments)
    ? tx.payments
    : Array.isArray(tx.split_payments)
      ? tx.split_payments
      : null;
  if (splits && splits.length > 0) {
    const out = [];
    splits.forEach((sp) => {
      if (!sp || typeof sp !== "object") return;
      const bucket = normalizeBottomPaymentMethod_(
        sp.payment_method || sp.methodCode || sp.method || sp.code,
      );
      const rawAmt =
        sp.amount !== undefined
          ? sp.amount
          : sp.sum !== undefined
            ? sp.sum
            : 0;
      const amt = Math.abs(Number(rawAmt) || 0);
      if (bucket && Number.isFinite(amt) && amt > 0) {
        out.push({ bucket, delta: amt * sign });
      }
    });
    return out;
  }

  const bucket = normalizeBottomPaymentMethod_(
    tx.payment_method || tx.methodCode || "cash",
  );
  if (!bucket) return [];

  let txSum = 0;
  if (Array.isArray(tx.cart) && tx.cart.length > 0) {
    tx.cart.forEach((c) => {
      if (!c) return;
      const q = Math.abs(Number(c.qty) || 0);
      const p = Math.abs(Number(c.price) || 0);
      txSum += q * p;
    });
  } else if (tx.total !== undefined && tx.total !== null) {
    txSum = Math.abs(Number(tx.total) || 0);
  }
  if (!Number.isFinite(txSum) || txSum === 0) return [];
  return [{ bucket, delta: txSum * sign }];
}

function computeBottomTotalsFromReport_(reportArray) {
  const totals = createEmptyTotalsObj_();
  const txIds = [];
  if (!Array.isArray(reportArray)) {
    return { totals, txIds };
  }
  reportArray.forEach((tx) => {
    if (!tx || typeof tx !== "object") return;
    if (tx.tx_id) {
      const cleanId = String(tx.tx_id).trim();
      if (cleanId) txIds.push(cleanId);
    }
    const contribs = extractTxPaymentContributions_(tx);
    contribs.forEach((c) => {
      if (totals[c.bucket] !== undefined) {
        totals[c.bucket] += c.delta;
      }
    });
  });
  return { totals, txIds };
}

function createEmptyShiftTotalsRecord_(scope, dateISO) {
  return {
    version: 2,
    date: dateISO || getLocalTodayISO_(),
    apiKey: scope ? scope.apiKey : "",
    uid: scope ? scope.uid : "",
    role: scope ? scope.role : "",
    serverTotals: createEmptyTotalsObj_(),
    serverTotalsAt: 0,
    serverTxIds: [],
    recentlySynced: [],
    savedAt: 0,
  };
}

function readShiftTotalsRecord_(scopeOverride, expectedDateISO) {
  const scope = scopeOverride || getActiveUserScope_();
  const todayISO = expectedDateISO || getLocalTodayISO_();
  if (!scope) return createEmptyShiftTotalsRecord_(null, todayISO);

  if (
    window._activeShiftTotalsRam &&
    window._activeShiftTotalsRam.scopeKey === scope.scopeKey &&
    window._activeShiftTotalsRam.record &&
    window._activeShiftTotalsRam.record.date === todayISO &&
    window._activeShiftTotalsRam.record.apiKey === scope.apiKey &&
    window._activeShiftTotalsRam.record.uid === scope.uid &&
    window._activeShiftTotalsRam.record.role === scope.role
  ) {
    return window._activeShiftTotalsRam.record;
  }

  try {
    const raw = localStorage.getItem(scope.totalsCacheKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.date === todayISO &&
        parsed.apiKey === scope.apiKey &&
        parsed.uid === scope.uid &&
        parsed.role === scope.role
      ) {
        const rec = {
          version: 2,
          date: todayISO,
          apiKey: scope.apiKey,
          uid: scope.uid,
          role: scope.role,
          serverTotals: normalizeServerTotalsObj_(parsed.serverTotals),
          serverTotalsAt: Number(parsed.serverTotalsAt) || 0,
          serverTxIds: Array.isArray(parsed.serverTxIds)
            ? parsed.serverTxIds.map((x) => String(x).trim()).filter(Boolean)
            : [],
          recentlySynced: Array.isArray(parsed.recentlySynced)
            ? parsed.recentlySynced.filter(
                (entry) => entry && entry.date === todayISO,
              )
            : [],
          savedAt: Number(parsed.savedAt) || 0,
        };
        const activeScope = getActiveUserScope_();
        if (activeScope && activeScope.scopeKey === scope.scopeKey) {
          window._activeShiftTotalsRam = {
            scopeKey: scope.scopeKey,
            record: rec,
          };
        }
        return rec;
      }
    }
  } catch (e) {}

  return createEmptyShiftTotalsRecord_(scope, todayISO);
}

function saveShiftTotalsRecord_(record, scopeOverride) {
  const scope = scopeOverride || getActiveUserScope_();
  if (!scope || !record) return false;
  const cleanRecord = Object.assign({}, record, {
    version: 2,
    apiKey: scope.apiKey,
    uid: scope.uid,
    role: scope.role,
    serverTotals: normalizeServerTotalsObj_(record.serverTotals),
    savedAt: Date.now(),
  });
  const activeScope = getActiveUserScope_();
  if (activeScope && activeScope.scopeKey === scope.scopeKey) {
    window._activeShiftTotalsRam = {
      scopeKey: scope.scopeKey,
      record: cleanRecord,
    };
  }
  return window.safeLocalStorageSet(
    scope.totalsCacheKey,
    JSON.stringify(cleanRecord),
  );
}

function applyServerTotalsSnapshot_(serverTotalsObj, options) {
  const opts = options || {};
  const scope = opts.scope || getActiveUserScope_();
  const todayISO = opts.dateISO || getLocalTodayISO_();
  if (!scope) return null;

  const existing = readShiftTotalsRecord_(scope, todayISO);
  const snapshotStartTs = Number(opts.snapshotStartTs) || Date.now();
  const nextTxIds = Array.isArray(opts.serverTxIds)
    ? Array.from(
        new Set(
          opts.serverTxIds.map((x) => String(x).trim()).filter(Boolean),
        ),
      )
    : existing.serverTxIds || [];
  const nextTxIdSet = new Set(nextTxIds);

  // Удаляем из recentlySynced чеки, которые гарантированно попали в свежий серверный снимок
  const prunedRecentlySynced = (existing.recentlySynced || []).filter((entry) => {
    if (!entry || entry.date !== todayISO) return false;
    if (entry.tx_id && nextTxIdSet.has(String(entry.tx_id).trim())) return false;
    if ((Number(entry.syncedAt) || 0) <= snapshotStartTs) return false;
    return true;
  });

  const updated = {
    version: 2,
    date: todayISO,
    apiKey: scope.apiKey,
    uid: scope.uid,
    role: scope.role,
    serverTotals: normalizeServerTotalsObj_(serverTotalsObj),
    serverTotalsAt: snapshotStartTs,
    serverTxIds: nextTxIds,
    recentlySynced: prunedRecentlySynced,
    savedAt: Date.now(),
  };
  saveShiftTotalsRecord_(updated, scope);
  return updated;
}

function applyServerTotalsFromReport_(
  reportArray,
  dateISO,
  snapshotStartTs,
  scopeOverride,
) {
  const scope = scopeOverride || getActiveUserScope_();
  const todayISO = dateISO || getLocalTodayISO_();
  if (!scope || todayISO !== getLocalTodayISO_()) return;
  const computed = computeBottomTotalsFromReport_(reportArray);
  applyServerTotalsSnapshot_(computed.totals, {
    dateISO: todayISO,
    snapshotStartTs: snapshotStartTs || Date.now(),
    serverTxIds: computed.txIds,
    scope: scope,
  });
  const activeScope = getActiveUserScope_();
  if (activeScope && activeScope.scopeKey === scope.scopeKey) {
    window.recomputeAndRenderBottomTotals();
  }
}

function recordRecentlySyncedTransactions_(acceptedTasks) {
  if (!Array.isArray(acceptedTasks) || acceptedTasks.length === 0) return;
  const todayISO = getLocalTodayISO_();
  const nowTs = Date.now();
  const activeScope = getActiveUserScope_();

  let activeApiKey = activeScope ? activeScope.apiKey : "";
  if (!activeApiKey) {
    try {
      activeApiKey = String(
        localStorage.getItem("CLIENT_API_KEY") ||
          (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
      ).trim();
    } catch (e) {}
  }
  if (!activeApiKey) return;

  const appendToScope = (targetScope, entry) => {
    if (!targetScope) return;
    const rec = readShiftTotalsRecord_(targetScope, todayISO);
    const serverTxSet = new Set(rec.serverTxIds || []);
    if (entry.tx_id && serverTxSet.has(entry.tx_id)) return;
    const alreadyExists = (rec.recentlySynced || []).some(
      (x) =>
        x &&
        ((entry.tx_id && x.tx_id && x.tx_id === entry.tx_id) ||
          (entry.queue_id && x.queue_id && x.queue_id === entry.queue_id)),
    );
    if (alreadyExists) return;
    rec.recentlySynced = (rec.recentlySynced || []).concat([entry]);
    saveShiftTotalsRecord_(rec, targetScope);
  };

  acceptedTasks.forEach((task) => {
    if (!task || typeof task !== "object") return;
    const isPosTx =
      task.tx_type === "sale" ||
      task.tx_type === "return" ||
      task.tx_type === "refund" ||
      Array.isArray(task.cart);
    if (!isPosTx || !task.created_at) return;

    const qDateRaw = String(task.created_at).trim().split(/\s+/)[0] || "";
    const qDateISO = normalizeDateToISO_(qDateRaw);
    if (qDateISO !== todayISO) return;

    const contributions = extractTxPaymentContributions_(task);
    if (contributions.length === 0) return;

    const parts = String(task.created_at).trim().split(/\s+/);
    const qTime = (
      parts[1] || formatReportHHMM_(new Date(nowTs))
    ).substring(0, 5);
    const cleanCart = Array.isArray(task.cart)
      ? task.cart.map((c) => ({
          item_id: (c && (c.item_id || c.id)) || "",
          name: (c && (c.item_name || c.name)) || "",
          qty: Number(c && c.qty) || 0,
          price: Number(c && c.price) || 0,
          cost_price:
            c && c.cost_price !== undefined && c.cost_price !== null
              ? Number(c.cost_price) || 0
              : 0,
        }))
      : [];
    const qTotal = cleanCart.reduce(
      (sum, c) => sum + Math.abs(c.qty) * Math.abs(c.price),
      0,
    );

    const txId = task.tx_id ? String(task.tx_id).trim() : "";
    const queueId = task.queue_id ? String(task.queue_id).trim() : "";
    const txSeller = String(task.seller_id || "").trim();
    const entry = {
      tx_id: txId,
      queue_id: queueId,
      seller_id: txSeller,
      date: todayISO,
      time: qTime,
      type: String(task.tx_type || task.type || "sale").trim().toLowerCase(),
      methodCode: String(
        task.payment_method || task.methodCode || "cash",
      ).trim(),
      payments: Array.isArray(task.payments) ? task.payments : undefined,
      split_payments: Array.isArray(task.split_payments)
        ? task.split_payments
        : undefined,
      total: qTotal,
      cart: cleanCart,
      syncedAt: nowTs,
      contributions: contributions,
    };

    if (
      activeScope &&
      (activeScope.isManager || (txSeller && txSeller === activeScope.uid))
    ) {
      appendToScope(activeScope, entry);
    }
    if (
      txSeller &&
      (!activeScope ||
        activeScope.isManager ||
        activeScope.uid !== txSeller)
    ) {
      const sellerScope = getActiveUserScope_({
        uid: txSeller,
        role: "seller",
      });
      if (sellerScope) {
        appendToScope(sellerScope, entry);
      }
    }
  });
}

function renderBottomTotalsDom_(totals) {
  const t = normalizeServerTotalsObj_(totals);
  const elCash = document.getElementById("sum-cash");
  const elQr = document.getElementById("sum-qr");
  const elRed = document.getElementById("sum-red");
  const elCard = document.getElementById("sum-card");
  const elTrans = document.getElementById("sum-trans");
  if (elCash) elCash.innerText = t.cash.toLocaleString("ru-RU") + " ₸";
  if (elQr) elQr.innerText = t.qr_kaspi.toLocaleString("ru-RU") + " ₸";
  if (elRed) elRed.innerText = t.installment.toLocaleString("ru-RU") + " ₸";
  if (elCard) elCard.innerText = t.pos_terminal.toLocaleString("ru-RU") + " ₸";
  if (elTrans) elTrans.innerText = t.transfer.toLocaleString("ru-RU") + " ₸";
}

window.recomputeAndRenderBottomTotals = function () {
  const scope = getActiveUserScope_();
  if (!scope) {
    renderBottomTotalsDom_(createEmptyTotalsObj_());
    return createEmptyTotalsObj_();
  }

  const todayISO = getLocalTodayISO_();
  const record = readShiftTotalsRecord_(scope, todayISO);
  const combined = normalizeServerTotalsObj_(record.serverTotals);

  const countedTxIds = new Set(record.serverTxIds || []);
  const countedQueueIds = new Set();

  // 1. Прибавляем недавно синхронизированные чеки (пока не пришёл свежий серверный снимок)
  (record.recentlySynced || []).forEach((entry) => {
    if (!entry || entry.date !== todayISO) return;
    if (!scope.isManager) {
      const sId = String(entry.seller_id || "").trim();
      if (!sId || sId !== scope.uid) return;
    }
    const tid = entry.tx_id ? String(entry.tx_id).trim() : "";
    const qid = entry.queue_id ? String(entry.queue_id).trim() : "";
    if ((tid && countedTxIds.has(tid)) || (qid && countedQueueIds.has(qid))) {
      return;
    }
    if (tid) countedTxIds.add(tid);
    if (qid) countedQueueIds.add(qid);

    (entry.contributions || []).forEach((c) => {
      if (c && combined[c.bucket] !== undefined) {
        combined[c.bucket] += Number(c.delta) || 0;
      }
    });
  });

  // 2. Прибавляем несинхронизированные чеки текущего сотрудника за сегодня из localStorage.offlineQueue
  let fullQueue = [];
  try {
    fullQueue = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
    if (!Array.isArray(fullQueue)) fullQueue = [];
  } catch (e) {
    fullQueue = [];
  }

  fullQueue.forEach((qTx) => {
    if (!qTx || typeof qTx !== "object" || !qTx.created_at) return;
    const isPosTx =
      qTx.tx_type === "sale" ||
      qTx.tx_type === "return" ||
      qTx.tx_type === "refund" ||
      Array.isArray(qTx.cart);
    if (!isPosTx) return;

    if (!scope.isManager) {
      const qSeller = String(qTx.seller_id || "").trim();
      if (!qSeller || qSeller !== scope.uid) return;
    }

    const qDateRaw = String(qTx.created_at).trim().split(/\s+/)[0] || "";
    const qDateISO = normalizeDateToISO_(qDateRaw);
    if (qDateISO !== todayISO) return;

    const tid = qTx.tx_id ? String(qTx.tx_id).trim() : "";
    const qid = qTx.queue_id ? String(qTx.queue_id).trim() : "";
    if ((tid && countedTxIds.has(tid)) || (qid && countedQueueIds.has(qid))) {
      return;
    }
    if (tid) countedTxIds.add(tid);
    if (qid) countedQueueIds.add(qid);

    const contribs = extractTxPaymentContributions_(qTx);
    contribs.forEach((c) => {
      if (combined[c.bucket] !== undefined) {
        combined[c.bucket] += c.delta;
      }
    });
  });

  renderBottomTotalsDom_(combined);
  return combined;
};

function syncReportFooterVisibility_() {
  const totalsBox = document.getElementById("rep-totals");
  const footer =
    document.getElementById("report-footer") ||
    (totalsBox ? totalsBox.closest(".footer-fixed") : null);
  if (!footer) return;
  const hasContent = Boolean(
    totalsBox &&
      totalsBox.style.display !== "none" &&
      totalsBox.innerHTML.trim() !== "",
  );
  footer.style.display = hasContent ? "block" : "none";
}

function safeReportNum_(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function roundReportInt_(v) {
  const r = Math.round(safeReportNum_(v));
  return Object.is(r, -0) ? 0 : r;
}

function formatSignedAmount_(val, opts = {}) {
  const num = roundReportInt_(val);
  const cur = opts.withCurrency ? " ₸" : "";
  if (num < 0) {
    return "-" + Math.abs(num).toLocaleString("ru-RU") + cur;
  }
  return num.toLocaleString("ru-RU") + cur;
}

function formatProfitText_(val, opts = {}) {
  const num = roundReportInt_(val);
  const est = opts.estimated ? "~" : "";
  const cur = opts.withCurrency ? " ₸" : "";
  if (num > 0) {
    return est + "+" + num.toLocaleString("ru-RU") + cur;
  }
  if (num < 0) {
    return est + "-" + Math.abs(num).toLocaleString("ru-RU") + cur;
  }
  return est + "0" + cur;
}

function getProfitColorClass_(val) {
  const num = roundReportInt_(val);
  if (num > 0) return "rep-val-pos";
  if (num < 0) return "rep-val-neg";
  return "rep-val-zero";
}

function getEffectiveReportMetrics_(isManager) {
  if (!isManager) {
    return {
      showRev: true,
      showProf: false,
      isDual: false,
      isProfitOnly: false,
    };
  }
  let showRev = reportState.showRevenue !== false;
  let showProf = reportState.showProfit === true;
  if (!showRev && !showProf) {
    showRev = true;
  }
  return {
    showRev: showRev,
    showProf: showProf,
    isDual: showRev && showProf,
    isProfitOnly: !showRev && showProf,
  };
}

function syncReportMetricsUI_(isManager) {
  const metrics = getEffectiveReportMetrics_(isManager);
  const bar = document.getElementById("rep-metrics-bar");
  const cbRev = document.getElementById("rep-metric-rev");
  const cbProf = document.getElementById("rep-metric-prof");
  const chipRev = document.getElementById("rep-chip-rev");
  const chipProf = document.getElementById("rep-chip-prof");
  const modal = document.getElementById("report-modal");
  const hSingle = document.getElementById("rep-h-single");
  const dict =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};

  if (bar) {
    bar.style.display = isManager ? "flex" : "none";
  }
  if (cbRev) cbRev.checked = metrics.showRev;
  if (cbProf) cbProf.checked = metrics.showProf;
  if (chipRev) chipRev.classList.toggle("is-checked", metrics.showRev);
  if (chipProf) chipProf.classList.toggle("is-checked", metrics.showProf);

  if (modal) {
    modal.classList.toggle("rep-mode-both", metrics.isDual);
    modal.classList.toggle("rep-mode-prof", metrics.isProfitOnly);
    modal.classList.toggle("rep-mode-rev", !metrics.isDual && !metrics.isProfitOnly);
  }

  if (hSingle) {
    if (!isManager) {
      hSingle.setAttribute("data-i18n", "report_sum");
      hSingle.innerText = dict.report_sum || "СУММА";
    } else if (metrics.isDual) {
      hSingle.setAttribute("data-i18n", "report_sum");
      hSingle.innerText = dict.report_sum || "СУММА";
    } else if (metrics.isProfitOnly) {
      hSingle.setAttribute("data-i18n", "report_col_profit");
      hSingle.innerText = dict.report_col_profit || "ПРИБЫЛЬ";
    } else {
      hSingle.setAttribute("data-i18n", "report_col_revenue");
      hSingle.innerText = dict.report_col_revenue || "ОБОРОТ";
    }
  }
  return metrics;
}

function lookupCachedUnitCost_(itemId, itemName) {
  if (!Array.isArray(db) || db.length === 0) return 0;
  const cleanId = String(itemId || "").trim();
  if (cleanId) {
    const byId = db.find((it) => it && String(it.id || "").trim() === cleanId);
    if (byId && safeReportNum_(byId.cost) > 0) {
      return safeReportNum_(byId.cost);
    }
  }
  const cleanName = String(itemName || "").trim().toLowerCase();
  if (cleanName) {
    const byName = db.find(
      (it) => it && String(it.name || "").trim().toLowerCase() === cleanName,
    );
    if (byName && safeReportNum_(byName.cost) > 0) {
      return safeReportNum_(byName.cost);
    }
  }
  return 0;
}

function buildOfflineCartItem_(rawCartItem, isReturn, isManager) {
  const q = Math.abs(safeReportNum_(rawCartItem && rawCartItem.qty));
  const p = Math.abs(safeReportNum_(rawCartItem && rawCartItem.price));
  const name =
    (rawCartItem && (rawCartItem.item_name || rawCartItem.name)) || "Товар";
  const base = {
    name: name,
    qty: q,
    price: p,
  };
  if (isManager) {
    const rawCost = safeReportNum_(rawCartItem && rawCartItem.cost_price);
    const unitCost =
      rawCost > 0
        ? rawCost
        : lookupCachedUnitCost_(
            rawCartItem && (rawCartItem.item_id || rawCartItem.id),
            name,
          );
    const sign = isReturn ? -1 : 1;
    if (unitCost > 0) {
      const costAmt = q * unitCost * sign;
      const grossSigned = q * p * sign;
      base.cost_price = unitCost;
      base.cost_amount = costAmt;
      base.profit = grossSigned - costAmt;
    } else {
      base.cost_price = 0;
      base.cost_amount = 0;
      base.profit = 0;
    }
    base._estimated = true;
  }
  return base;
}

function resetReportModalDom_(closeModal = false) {
  window._lastReportRenderCtx = null;
  if (closeModal) {
    const modal = document.getElementById("report-modal");
    if (modal) modal.style.display = "none";
  }
  [
    "rep-sum-all",
    "rep-sum-cash",
    "rep-sum-qr",
    "rep-sum-card",
    "rep-sum-red",
    "rep-sum-trans",
    "rep-sum-market",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.innerText = "0 ₸";
      el.classList.remove("rep-val-pos", "rep-val-neg", "rep-val-zero", "rep-val-neutral");
    }
  });
  [
    "rep-prof-all",
    "rep-prof-cash",
    "rep-prof-qr",
    "rep-prof-card",
    "rep-prof-red",
    "rep-prof-trans",
    "rep-prof-market",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.innerText = "";
      el.classList.remove("rep-val-pos", "rep-val-neg", "rep-val-zero", "rep-val-neutral");
    }
  });
  const repList = document.getElementById("rep-list");
  if (repList) repList.innerHTML = "";
  const totalsBox = document.getElementById("rep-totals");
  if (totalsBox) totalsBox.innerHTML = "";
  syncReportFooterVisibility_();
  const searchInput = document.getElementById("rep-search");
  if (searchInput) searchInput.value = "";
  const clearBtn = document.getElementById("rep-clear-search");
  if (clearBtn) clearBtn.style.display = "none";
}

function abortTodayReportPreload_() {
  if (
    window._todayReportPreloadInFlight &&
    window._todayReportPreloadInFlight.controller
  ) {
    try {
      window._todayReportPreloadInFlight.controller.abort();
    } catch (e) {}
  }
  if (window._todayReportPreloadController) {
    try {
      window._todayReportPreloadController.abort();
    } catch (e) {}
    window._todayReportPreloadController = null;
  }
  window._todayReportPreloadInFlight = null;
  window._todayReportPreloadInFlightEpoch = 0;
  window._isReportFetchInFlight = false;
}

function classifyReportOfflineReason_(err, isOfflineNavigator) {
  const isKz = currentLang === "kz";
  if (
    isOfflineNavigator ||
    !navigator.onLine ||
    (err && String(err.message || "") === "OFFLINE_REAUTH")
  ) {
    return isKz ? "желі жоқ" : "нет сети";
  }
  const errName = err && err.name ? String(err.name) : "";
  const errMsg = err && err.message ? String(err.message) : String(err || "");
  if (errName === "AbortError" || /abort|timeout/i.test(errMsg)) {
    return "таймаут";
  }
  const httpMatch = errMsg.match(/^HTTP_(\d{3})/);
  if (httpMatch) {
    return "HTTP " + httpMatch[1];
  }
  if (errMsg === "SERVER_HTML") {
    return isKz ? "HTML жауабы" : "ответ HTML";
  }
  if (err instanceof SyntaxError || /json/i.test(errMsg)) {
    return "JSON";
  }
  return isKz ? "желі қатесі" : "ошибка сети";
}

function saveTodayReportCache_(reportArray, dateISO, scopeOverride) {
  const scope = scopeOverride || getActiveUserScope_();
  if (!scope) return false;
  const iso = dateISO || getLocalTodayISO_();
  const now = new Date();
  const payload = {
    version: 2,
    date: iso,
    apiKey: scope.apiKey,
    uid: scope.uid,
    role: scope.role,
    savedAt: now.getTime(),
    timeLabel: formatReportHHMM_(now),
    report: Array.isArray(reportArray) ? reportArray : [],
  };
  return window.safeLocalStorageSet(
    scope.reportCacheKey,
    JSON.stringify(payload),
  );
}

function readTodayReportCache_(expectedDateISO, scopeOverride) {
  const scope = scopeOverride || getActiveUserScope_();
  const iso = expectedDateISO || getLocalTodayISO_();
  if (!scope) {
    return { found: false, report: [], savedAt: 0, timeLabel: "" };
  }
  try {
    const raw = localStorage.getItem(scope.reportCacheKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.date === iso &&
        parsed.apiKey === scope.apiKey &&
        parsed.uid === scope.uid &&
        parsed.role === scope.role &&
        Array.isArray(parsed.report)
      ) {
        return {
          found: true,
          report: parsed.report.slice(),
          savedAt: parsed.savedAt || 0,
          timeLabel:
            parsed.timeLabel ||
            (parsed.savedAt ? formatReportHHMM_(new Date(parsed.savedAt)) : ""),
        };
      }
    }
  } catch (e) {}
  return { found: false, report: [], savedAt: 0, timeLabel: "" };
}

window.preloadTodayReportSilently = function (force = false) {
  if (!navigator.onLine) {
    return Promise.resolve({ ok: false, kind: "network", error: new Error("OFFLINE_NAV") });
  }
  if (typeof currentUser === "undefined" || !currentUser) {
    return Promise.resolve({ ok: false, kind: "stale" });
  }
  const scope = getActiveUserScope_();
  if (!scope) {
    return Promise.resolve({ ok: false, kind: "stale" });
  }

  const reqEpoch = window._userSessionEpoch || 0;
  const todayISO = getLocalTodayISO_();
  const nowMs = Date.now();

  // Single-flight: если для текущего сотрудника и сегодняшнего дня preload уже идёт — переиспользуем его Promise
  const existing = window._todayReportPreloadInFlight;
  if (
    existing &&
    existing.scopeKey === scope.scopeKey &&
    existing.dateISO === todayISO &&
    existing.epoch === reqEpoch
  ) {
    return existing.promise;
  }

  // Если пользователь прямо сейчас загружает отчёт в модалке — не дублируем параллельный GET к GAS
  if (window._isReportFetchInFlight) {
    return Promise.resolve({ ok: false, kind: "skipped" });
  }

  if (
    !force &&
    window._lastTodayReportPreloadScope === scope.scopeKey &&
    nowMs - (window._lastTodayReportPreloadAt || 0) < 15000
  ) {
    return Promise.resolve({ ok: true, skipped: true });
  }

  // Отменяем только чужой/устаревший фоновый запрос (другого сотрудника/дня/эпохи)
  if (existing && existing.controller) {
    try {
      existing.controller.abort();
    } catch (e) {}
  }

  const controller = new AbortController();
  const startedAt = Date.now();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  const inFlightPromise = (async () => {
    try {
      let repToken = window.getSessionToken();
      if (!repToken && typeof window.ensureSilentSessionReauth === "function") {
        const reauth = await window.ensureSilentSessionReauth(false);
        if (reauth && reauth.ok && reauth.token) {
          repToken = reauth.token;
        } else if (
          reauth &&
          (reauth.reason === "network" || reauth.reason === "offline")
        ) {
          return {
            ok: false,
            kind: "network",
            error: new Error("OFFLINE_REAUTH"),
          };
        }
      }
      if (reqEpoch !== (window._userSessionEpoch || 0) || !currentUser) {
        return { ok: false, kind: "stale" };
      }
      if (!repToken) {
        return { ok: false, kind: "auth_expired", message: "" };
      }

      const serverToday = todayISO.split("-").reverse().join(".");
      const repJoinKey = window.getStaffJoinKey();
      const repJoinQs = repJoinKey
        ? `&join_key=${encodeURIComponent(repJoinKey)}`
        : "";
      let url = `${APPS_SCRIPT_URL}?action=report&date=${encodeURIComponent(serverToday)}&endDate=${encodeURIComponent(serverToday)}&api_key=${encodeURIComponent(scope.apiKey)}&session_token=${encodeURIComponent(repToken)}${repJoinQs}&t=${Date.now()}`;
      if (!scope.isManager) {
        url += `&seller_id=${encodeURIComponent(scope.uid)}`;
      }

      const response = await fetch(url, {
        redirect: "follow",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!response.ok) {
        throw new Error(`HTTP_${response.status}`);
      }
      const text = await response.text();
      if (reqEpoch !== (window._userSessionEpoch || 0) || !currentUser) {
        return { ok: false, kind: "stale" };
      }
      if (text.trim().startsWith("<")) {
        throw new Error("SERVER_HTML");
      }
      const data = JSON.parse(text);
      if (reqEpoch !== (window._userSessionEpoch || 0) || !currentUser) {
        return { ok: false, kind: "stale" };
      }
      if (data && data.error === "STAFF_KEY_REVOKED") {
        return { ok: false, kind: "revoked", message: data.message };
      }
      if (data && data.error === "AUTH_EXPIRED") {
        return { ok: false, kind: "auth_expired", message: data.message };
      }
      if (data && !data.error && Array.isArray(data.report)) {
        const cleanReport = data.report.slice();
        try {
          saveTodayReportCache_(cleanReport, todayISO, scope);
          window._lastTodayReportPreloadAt = Date.now();
          window._lastTodayReportPreloadScope = scope.scopeKey;
          applyServerTotalsFromReport_(cleanReport, todayISO, startedAt, scope);
        } catch (postErr) {
          console.error("[ReportPreload] Ошибка кэширования итогов:", postErr);
        }
        return {
          ok: true,
          report: cleanReport,
          startedAt: startedAt,
          dateISO: todayISO,
        };
      }
      return {
        ok: false,
        kind: "server",
        error: String((data && data.error) || "REPORT_ERROR"),
        message: String((data && (data.message || data.error)) || "REPORT_ERROR"),
      };
    } catch (err) {
      clearTimeout(timeoutId);
      if (reqEpoch !== (window._userSessionEpoch || 0) || !currentUser) {
        return { ok: false, kind: "stale" };
      }
      return { ok: false, kind: "network", error: err };
    } finally {
      clearTimeout(timeoutId);
      if (window._todayReportPreloadController === controller) {
        window._todayReportPreloadController = null;
      }
      if (
        window._todayReportPreloadInFlight &&
        window._todayReportPreloadInFlight.controller === controller
      ) {
        window._todayReportPreloadInFlight = null;
      }
      if (window._todayReportPreloadInFlightEpoch === reqEpoch) {
        window._todayReportPreloadInFlightEpoch = 0;
      }
    }
  })();

  window._todayReportPreloadController = controller;
  window._todayReportPreloadInFlightEpoch = reqEpoch;
  window._todayReportPreloadInFlight = {
    promise: inFlightPromise,
    scopeKey: scope.scopeKey,
    dateISO: todayISO,
    epoch: reqEpoch,
    startedAt: startedAt,
    controller: controller,
  };

  return inFlightPromise;
};

function openReport() {
  // Немедленно обнуляем DOM предыдущего отчёта до открытия модалки (0 мс мелькания чужих данных)
  resetReportModalDom_(false);
  document.getElementById("report-modal").style.display = "flex";
  const scope = getActiveUserScope_();
  const isManager = scope ? scope.isManager : localStorage.getItem("user_role") === "manager";
  const controls = document.getElementById("date-range-controls");
  const titleEl = document.getElementById("rep-header-title");

  // При каждом открытии отчёта всегда включён только Оборот (Прибыль выключена по умолчанию)
  reportState.showRevenue = true;
  reportState.showProfit = false;
  syncReportMetricsUI_(isManager);

  const repSearchEl = document.getElementById("rep-search");
  if (repSearchEl) {
    const trDict =
      (typeof translations !== "undefined" &&
        (translations[currentLang] || translations.ru)) ||
      {};
    repSearchEl.placeholder = trDict.search_placeholder || "ПОИСК...";
  }

  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  const localISO = new Date(now - offset).toISOString().split("T")[0];

  document.getElementById("rep-date-start").value = localISO;
  document.getElementById("rep-date-end").value = localISO;

  if (isManager) {
    if (controls) controls.style.display = "flex";
    titleEl.innerText =
      currentLang === "kz" ? "КЕЗЕҢДІК ЕСЕП" : "ОТЧЕТ ЗА ПЕРИОД";
  } else {
    if (controls) controls.style.display = "none";
    titleEl.innerText =
      (currentLang === "kz" ? "БҮГІНГІ ЕСЕП: " : "ОТЧЕТ ЗА СЕГОДНЯ: ") +
      now.toLocaleDateString("ru-RU");
  }

  // Сбрасываем фильтры при открытии на карточку "ВСЕ"
  // (renderReport запустится автоматически внутри этой функции)
  setReportMethod("all", document.getElementById("card-all"), "active-all");
}

// --- ЛОГИКА ПОИСКА ПО ОТЧЕТУ ---
function clearReportSearch() {
  const searchInput = document.getElementById("rep-search");
  if (searchInput) searchInput.value = "";
  const clearBtn = document.getElementById("rep-clear-search");
  if (clearBtn) clearBtn.style.display = "none";
  filterReport();
  // УБРАНО: searchInput.focus(); -> Чтобы клавиатура на мобилках не прыгала
}

function filterReport() {
  const searchInput = document.getElementById("rep-search");
  if (!searchInput) return;
  const q = searchInput.value.toLowerCase().trim();
  const clearBtn = document.getElementById("rep-clear-search");
  if (clearBtn) clearBtn.style.display = q.length > 0 ? "block" : "none";

  document.querySelectorAll("#rep-list .acc-item").forEach((el) => {
    const name = (el.getAttribute("data-name") || "").toLowerCase();
    el.style.display = name.includes(q) ? "block" : "none";
  });
  if (typeof refreshReportScrollFades_ === "function") {
    requestAnimationFrame(() => refreshReportScrollFades_());
  }
}

// --- ГЛАВНЫЙ ДВИЖОК ДАШБОРДА (МАТРИЦА 2x2) ---
async function renderReport() {
  const reqEpoch = window._userSessionEpoch || 0;
  const reqSeq = ++window._reportRenderSeq;
  const scope = getActiveUserScope_();
  const reqStartTs = Date.now();

  const start = document.getElementById("rep-date-start").value;
  const end = document.getElementById("rep-date-end").value;
  const repList = document.getElementById("rep-list");
  const totalsBox = document.getElementById("rep-totals");

  const isStaleRequest = () =>
    reqEpoch !== (window._userSessionEpoch || 0) ||
    reqSeq !== window._reportRenderSeq ||
    typeof currentUser === "undefined" ||
    !currentUser ||
    !scope;

  const fmt = (d) => d.split("-").reverse().join(".");
  const serverStart = fmt(start);
  const serverEnd = fmt(end);

  const todayISO = getLocalTodayISO_();
  const isTodayReport = start === todayISO && end === todayISO;
  const formatHHMM = formatReportHHMM_;

  const resetReportCardsToEmpty = () => {
    [
      "rep-sum-all",
      "rep-sum-cash",
      "rep-sum-qr",
      "rep-sum-card",
      "rep-sum-red",
      "rep-sum-trans",
      "rep-sum-market",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.innerText = "0 ₸";
        el.classList.remove("rep-val-pos", "rep-val-neg", "rep-val-zero", "rep-val-neutral");
      }
    });
    [
      "rep-prof-all",
      "rep-prof-cash",
      "rep-prof-qr",
      "rep-prof-card",
      "rep-prof-red",
      "rep-prof-trans",
      "rep-prof-market",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.innerText = "";
        el.classList.remove("rep-val-pos", "rep-val-neg", "rep-val-zero", "rep-val-neutral");
      }
    });
    if (totalsBox) totalsBox.innerHTML = "";
    syncReportFooterVisibility_();
  };

  const renderOfflinePeriodStub = () => {
    resetReportCardsToEmpty();
    const dict =
      (typeof translations !== "undefined" &&
        (translations[currentLang] || translations.ru)) ||
      {};
    const stubText =
      dict.report_offline_period_stub ||
      (currentLang === "kz"
        ? "Интернет жоқ. Кезеңдік есеп желіге қосылған кезде қолжетімді"
        : "Нет интернета. Отчёт за период доступен при подключении к сети");
    repList.innerHTML = `<div style="margin:24px auto; max-width:340px; padding:18px 16px; border-radius:10px; border:1px dashed var(--border-light); background:var(--bg-panel); text-align:center; color:var(--text-muted); font-size:13px; line-height:1.45;"><div style="font-size:26px; margin-bottom:8px;">📡</div><div>${window.escapeHtml(stubText)}</div></div>`;
  };

  // Всегда мгновенно сбрасываем карточки и итоги предыдущего экрана до старта загрузки
  resetReportCardsToEmpty();
  repList.innerHTML = `<div style="text-align:center; color:var(--accent-yellow); margin-top:30px; font-weight: bold; font-size: 14px;">⏳ ${translations[currentLang].msg_loading}</div>`;

  if (!scope) return;

  let reportDataToRender = [];
  let isOfflineReportView = false;
  let offlineReasonLabel = "";
  let serverReportErrorMsg = "";
  let hasCachedTodaySnapshot = false;
  let offlineTimeLabel = "";

  const loadTodayCachedReport = () => {
    const cached = readTodayReportCache_(todayISO, scope);
    if (cached.found) {
      reportDataToRender = cached.report;
      hasCachedTodaySnapshot = true;
      offlineTimeLabel = cached.savedAt
        ? formatHHMM(new Date(cached.savedAt))
        : cached.timeLabel || "";
    }
  };

  if (!navigator.onLine) {
    isOfflineReportView = true;
    offlineReasonLabel = classifyReportOfflineReason_(null, true);
    if (!isTodayReport) {
      renderOfflinePeriodStub();
      return;
    }
    loadTodayCachedReport();
  } else {
    const fetchReportOnce = async (token) => {
      const repJoinKey = window.getStaffJoinKey();
      const repJoinQs = repJoinKey
        ? `&join_key=${encodeURIComponent(repJoinKey)}`
        : "";
      let url = `${APPS_SCRIPT_URL}?action=report&date=${encodeURIComponent(serverStart)}&endDate=${encodeURIComponent(serverEnd)}&api_key=${encodeURIComponent(scope.apiKey)}&session_token=${encodeURIComponent(token)}${repJoinQs}&t=${Date.now()}`;
      if (!scope.isManager) {
        url += `&seller_id=${encodeURIComponent(scope.uid)}`;
      }
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch(url, {
          redirect: "follow",
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (!response.ok) {
          throw new Error(`HTTP_${response.status}`);
        }
        const text = await response.text();
        if (text.trim().startsWith("<")) throw new Error("SERVER_HTML");
        return JSON.parse(text);
      } catch (e) {
        clearTimeout(timeoutId);
        throw e;
      }
    };

    const fetchReportWithRetry = async (token, maxAttempts = 2) => {
      let lastErr = null;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          return await fetchReportOnce(token);
        } catch (err) {
          lastErr = err;
          if (isStaleRequest() || !navigator.onLine) throw err;
          if (attempt < maxAttempts - 1) {
            console.warn(
              `[Report] Попытка ${attempt + 1}/${maxAttempts} не удалась, повторяем запрос отчёта:`,
              err && err.message ? err.message : err,
            );
            await new Promise((resolve) => setTimeout(resolve, 600));
            if (isStaleRequest()) throw err;
          }
        }
      }
      throw lastErr;
    };

    let fetchedServerReport = null;
    let shouldPostProcessFreshReport = false;
    let effectiveReqStartTs = reqStartTs;

    // 1. Быстрый путь (< 5с): если свежий снимок текущего сотрудника только что получен
    //    и после него не было новых локальных продаж/возвратов — используем его без удара в GAS
    const lastPreloadAt = window._lastTodayReportPreloadAt || 0;
    const lastLocalTxAt = window._lastLocalPosTxAt || 0;
    if (
      isTodayReport &&
      window._lastTodayReportPreloadScope === scope.scopeKey &&
      lastPreloadAt > 0 &&
      Date.now() - lastPreloadAt < 5000 &&
      lastLocalTxAt <= lastPreloadAt
    ) {
      const freshCached = readTodayReportCache_(todayISO, scope);
      if (freshCached.found && (freshCached.savedAt || 0) >= lastLocalTxAt) {
        fetchedServerReport = freshCached.report;
      }
    }

    if (fetchedServerReport === null) {
      window._isReportFetchInFlight = true;
      try {
        let shouldDoDirectFetch = true;
        let directMaxAttempts = 2;

        // 2. Single-flight: переиспользуем уже идущий preloadTodayReportSilently для того же scope/даты/эпохи
        //    (НЕ отменяем его, чтобы не плодить «зомби»-запросы в GAS)
        const inFlightPreload = window._todayReportPreloadInFlight;
        if (
          isTodayReport &&
          inFlightPreload &&
          inFlightPreload.scopeKey === scope.scopeKey &&
          inFlightPreload.dateISO === todayISO &&
          inFlightPreload.epoch === reqEpoch
        ) {
          const preloadRes = await inFlightPreload.promise;
          if (isStaleRequest()) return;
          if (preloadRes && preloadRes.ok && Array.isArray(preloadRes.report)) {
            fetchedServerReport = preloadRes.report.slice();
            effectiveReqStartTs = preloadRes.startedAt || reqStartTs;
            shouldDoDirectFetch = false;
          } else if (preloadRes && preloadRes.kind === "revoked") {
            window.handleStaffKeyRevoked(preloadRes.message);
            return;
          } else if (preloadRes && preloadRes.kind === "server") {
            const errDetail = String(
              preloadRes.message || preloadRes.error || "REPORT_ERROR",
            ).trim();
            console.error("[Report] Сервер вернул ошибку отчёта (preload):", errDetail);
            serverReportErrorMsg = errDetail;
            loadTodayCachedReport();
            shouldDoDirectFetch = false;
          } else if (preloadRes && preloadRes.kind === "network") {
            // 1 чистый ретрай уже без параллельного конкурента
            console.warn(
              "[Report] Фоновый preload завершился сетевой ошибкой, выполняем 1 чистый ретрай:",
              preloadRes.error && preloadRes.error.message
                ? preloadRes.error.message
                : preloadRes.error,
            );
            directMaxAttempts = 1;
          }
          // Для auth_expired / stale — переходим к штатному запросу ниже (с silentReauth)
        }

        if (shouldDoDirectFetch) {
          let repToken = window.getSessionToken();
          if (
            !repToken &&
            typeof window.ensureSilentSessionReauth === "function"
          ) {
            const reauth = await window.ensureSilentSessionReauth(false);
            if (isStaleRequest()) return;
            if (reauth && reauth.ok && reauth.token) {
              repToken = reauth.token;
            } else if (
              reauth &&
              (reauth.reason === "network" || reauth.reason === "offline")
            ) {
              throw new Error("OFFLINE_REAUTH");
            }
          }

          let data = await fetchReportWithRetry(repToken, directMaxAttempts);
          if (isStaleRequest()) return;
          if (data && data.error === "STAFF_KEY_REVOKED") {
            window.handleStaffKeyRevoked(data.message);
            return;
          }
          if (data && data.error === "AUTH_EXPIRED") {
            if (typeof window.ensureSilentSessionReauth === "function") {
              const reauth = await window.ensureSilentSessionReauth(true);
              if (isStaleRequest()) return;
              if (reauth && reauth.ok && reauth.token) {
                data = await fetchReportWithRetry(reauth.token, 1);
                if (isStaleRequest()) return;
                if (data && data.error === "STAFF_KEY_REVOKED") {
                  window.handleStaffKeyRevoked(data.message);
                  return;
                }
              } else if (
                reauth &&
                (reauth.reason === "network" || reauth.reason === "offline")
              ) {
                throw new Error("OFFLINE_REAUTH");
              }
            }
            if (data && data.error === "AUTH_EXPIRED") {
              window.handleAuthExpired(data.message);
              return;
            }
          }
          if (data && !data.error) {
            fetchedServerReport = Array.isArray(data.report)
              ? data.report.slice()
              : [];
            shouldPostProcessFreshReport = true;
          } else {
            const errCode = String((data && data.error) || "REPORT_ERROR");
            const errDetail = String((data && data.message) || errCode).trim();
            console.error(
              "[Report] Сервер вернул ошибку отчёта:",
              errCode,
              errDetail,
            );
            serverReportErrorMsg = errDetail;
            if (isTodayReport) {
              loadTodayCachedReport();
            } else {
              resetReportCardsToEmpty();
              repList.innerHTML = `<div style="margin:24px auto; max-width:340px; padding:18px 16px; border-radius:10px; border:1px dashed var(--accent-red); background:var(--bg-panel); text-align:center; color:var(--accent-red); font-size:13px; line-height:1.45;"><div style="font-size:24px; margin-bottom:8px;">⚠️</div><div>${window.escapeHtml(errDetail)}</div></div>`;
              return;
            }
          }
        }
      } catch (error) {
        if (isStaleRequest()) return;
        console.error(
          "[Report] Сетевая ошибка или таймаут при загрузке отчёта:",
          error,
        );
        isOfflineReportView = true;
        offlineReasonLabel = classifyReportOfflineReason_(error, false);
        if (!isTodayReport) {
          renderOfflinePeriodStub();
          return;
        }
        loadTodayCachedReport();
      } finally {
        if (reqSeq === window._reportRenderSeq) {
          window._isReportFetchInFlight = false;
        }
      }
    }

    // Постобработка ответа сервера вынесена из сетевого try/catch,
    // чтобы локальное JS-исключение никогда не маскировалось под «Офлайн-данные»
    if (fetchedServerReport !== null) {
      reportDataToRender = fetchedServerReport;
      if (isTodayReport && shouldPostProcessFreshReport) {
        try {
          saveTodayReportCache_(reportDataToRender, todayISO, scope);
          window._lastTodayReportPreloadAt = Date.now();
          window._lastTodayReportPreloadScope = scope.scopeKey;
          applyServerTotalsFromReport_(
            reportDataToRender,
            todayISO,
            effectiveReqStartTs,
            scope,
          );
        } catch (postErr) {
          console.error(
            "[Report] Ошибка локального кэширования/синхронизации итогов:",
            postErr,
          );
        }
      }
    }
  }

  if (isStaleRequest()) return;

  const reportStartISO =
    normalizeDateToISO_(serverStart) || normalizeDateToISO_(start);
  const reportEndISO =
    normalizeDateToISO_(serverEnd) || normalizeDateToISO_(end);

  const serverTxIdSet = new Set();
  reportDataToRender.forEach((tx) => {
    if (tx && tx.tx_id) {
      serverTxIdSet.add(String(tx.tx_id).trim());
    }
  });
  const seenQueueKeys = new Set();

  // 1. Подмешиваем недавно синхронизированные через batch_sync чеки из recentlySynced,
  // чтобы они не пропадали при падении/задержке запроса отчёта или в офлайн-кэше
  try {
    const shiftRec = readShiftTotalsRecord_(scope, todayISO);
    const recentList = Array.isArray(shiftRec.recentlySynced)
      ? shiftRec.recentlySynced
      : [];
    recentList.forEach((rTx) => {
      if (!rTx || typeof rTx !== "object") return;
      if (!scope.isManager) {
        const rSeller = String(rTx.seller_id || "").trim();
        if (!rSeller || rSeller !== scope.uid) return;
      }
      const rDateISO = normalizeDateToISO_(rTx.date);
      if (
        !rDateISO ||
        !reportStartISO ||
        !reportEndISO ||
        rDateISO < reportStartISO ||
        rDateISO > reportEndISO
      ) {
        return;
      }
      const rTxId = rTx.tx_id ? String(rTx.tx_id).trim() : "";
      const rQueueId = rTx.queue_id ? String(rTx.queue_id).trim() : "";
      const rKey = rQueueId || rTxId;
      if (rTxId && serverTxIdSet.has(rTxId)) return;
      if (rKey && seenQueueKeys.has(rKey)) return;
      if (rKey) seenQueueKeys.add(rKey);
      if (rTxId) serverTxIdSet.add(rTxId);

      const rDateDisplay = rDateISO.split("-").reverse().join(".");
      const rTypeNorm = String(rTx.type || "sale").trim().toLowerCase();
      const rIsRet = rTypeNorm === "return" || rTypeNorm === "refund";
      const rCart =
        Array.isArray(rTx.cart) && rTx.cart.length > 0
          ? rTx.cart.map((c) => buildOfflineCartItem_(c, rIsRet, scope.isManager))
          : (rTx.contributions || []).map((c) =>
              buildOfflineCartItem_(
                {
                  name: "Чек " + (rTxId || ""),
                  qty: 1,
                  price: Math.abs(Number(c && c.delta) || 0),
                  cost_price: 0,
                },
                rIsRet,
                scope.isManager,
              ),
            );
      const rTotal =
        rTx.total !== undefined && rTx.total !== null
          ? Math.abs(Number(rTx.total) || 0)
          : rCart.reduce((sum, c) => sum + Math.abs(c.qty) * Math.abs(c.price), 0);

      const rEntryObj = {
        tx_id: rTxId,
        type: rTx.type || "sale",
        total: rTotal,
        cart: rCart,
        methodCode: rTx.methodCode || "cash",
        payments: rTx.payments,
        split_payments: rTx.split_payments,
        time:
          (rTx.time ||
            (rTx.syncedAt ? formatHHMM(new Date(rTx.syncedAt)) : "00:00")) +
          " ✓",
        date: rDateDisplay,
        seller: rTx.seller_id || scope.uid,
      };
      if (scope.isManager) {
        rEntryObj.cost_amount = rCart.reduce(
          (sum, c) => sum + safeReportNum_(c.cost_amount),
          0,
        );
        rEntryObj.profit = rCart.reduce(
          (sum, c) => sum + safeReportNum_(c.profit),
          0,
        );
        rEntryObj._estimated = true;
      }
      reportDataToRender.push(rEntryObj);
    });
  } catch (recentErr) {
    console.error("[Report] Ошибка подмешивания recentlySynced:", recentErr);
  }

  // 2. Подмешиваем несинхронизированные чеки из localStorage.offlineQueue
  let fullQueue = [];
  try {
    fullQueue = JSON.parse(localStorage.getItem("offlineQueue") || "[]");
    if (!Array.isArray(fullQueue)) fullQueue = [];
  } catch (e) {
    fullQueue = [];
  }
  let queue = fullQueue.filter(
    (item) =>
      item &&
      (item.tx_type === "sale" ||
        item.tx_type === "return" ||
        item.tx_type === "refund" ||
        Array.isArray(item.cart)),
  );
  if (queue.length > 0) {
    queue.forEach((qTx) => {
      if (!qTx || !Array.isArray(qTx.cart) || !qTx.created_at) return;
      if (!scope.isManager) {
        const qSeller = String(qTx.seller_id || "").trim();
        if (!qSeller || qSeller !== scope.uid) return;
      }
      const qTxId = qTx.tx_id ? String(qTx.tx_id).trim() : "";
      const qKey = getOfflineQueueItemKey_(qTx);
      if (qTxId && serverTxIdSet.has(qTxId)) return;
      if (qKey && seenQueueKeys.has(qKey)) return;
      if (qKey) seenQueueKeys.add(qKey);

      const parts = String(qTx.created_at).trim().split(/\s+/);
      const qDateRaw = (parts[0] || "").replace(/,$/, "");
      const qDateISO = normalizeDateToISO_(qDateRaw);
      const qTime = (parts[1] || "00:00").substring(0, 5);
      if (
        qDateISO &&
        reportStartISO &&
        reportEndISO &&
        qDateISO >= reportStartISO &&
        qDateISO <= reportEndISO
      ) {
        const qDateDisplay = qDateISO.split("-").reverse().join(".");
        const qTypeNorm = String(qTx.tx_type || "sale").trim().toLowerCase();
        const qIsRet = qTypeNorm === "return" || qTypeNorm === "refund";
        const qCart = qTx.cart.map((c) =>
          buildOfflineCartItem_(c, qIsRet, scope.isManager),
        );
        const qTotal = qCart.reduce((sum, c) => sum + c.qty * c.price, 0);
        const qEntryObj = {
          tx_id: qTxId,
          type: qTx.tx_type,
          total: qTotal,
          cart: qCart,
          methodCode: qTx.payment_method,
          payments: qTx.payments,
          split_payments: qTx.split_payments,
          time: qTime + " ⏳",
          date: qDateDisplay,
          seller: qTx.seller_id,
        };
        if (scope.isManager) {
          qEntryObj.cost_amount = qCart.reduce(
            (sum, c) => sum + safeReportNum_(c.cost_amount),
            0,
          );
          qEntryObj.profit = qCart.reduce(
            (sum, c) => sum + safeReportNum_(c.profit),
            0,
          );
          qEntryObj._estimated = true;
        }
        reportDataToRender.push(qEntryObj);
      }
    });
  }

  // ОТСЕКАЕМ РЕЗЕРВЫ (Они еще не стали деньгами и не должны идти в отчет)
  reportDataToRender = reportDataToRender.filter(
    (tx) => tx.type !== "reserve" && tx.type !== "unreserve",
  );

  const offlineBannerHtml = (() => {
    if (serverReportErrorMsg) {
      const errPrefix =
        currentLang === "kz" ? "Сервер қатесі" : "Ошибка сервера";
      return `<div style="display:flex; align-items:center; justify-content:center; gap:6px; padding:7px 10px; margin-bottom:8px; border-radius:6px; background:var(--bg-panel); border:1px solid var(--accent-red); color:var(--accent-red); font-size:12px; font-weight:bold;"><span>⚠️</span><span>${window.escapeHtml(errPrefix + ": " + serverReportErrorMsg)}</span></div>`;
    }
    if (!isOfflineReportView) return "";
    const dict =
      (typeof translations !== "undefined" &&
        (translations[currentLang] || translations.ru)) ||
      {};
    let label = "";
    const reasonSuffix = offlineReasonLabel ? ` · ${offlineReasonLabel}` : "";
    if (offlineTimeLabel) {
      const tpl =
        dict.report_offline_badge ||
        (currentLang === "kz"
          ? "Офлайн деректер ({time} жағдайы бойынша)"
          : "Офлайн-данные (на {time})");
      const baseLabel = String(tpl).replace("{time}", offlineTimeLabel);
      label = reasonSuffix
        ? baseLabel.replace(/\)$/, `${reasonSuffix})`)
        : baseLabel;
    } else {
      label =
        currentLang === "kz"
          ? `Офлайн деректер (жергілікті кезек${reasonSuffix})`
          : `Офлайн-данные (локальная очередь${reasonSuffix})`;
    }
    return `<div style="display:flex; align-items:center; justify-content:center; gap:6px; padding:7px 10px; margin-bottom:8px; border-radius:6px; background:var(--bg-panel); border:1px solid var(--border-light); color:var(--accent-yellow); font-size:12px; font-weight:bold;"><span>📡</span><span>${window.escapeHtml(label)}</span></div>`;
  })();

  if (
    isOfflineReportView &&
    !hasCachedTodaySnapshot &&
    (!reportDataToRender || reportDataToRender.length === 0)
  ) {
    renderOfflinePeriodStub();
    return;
  }

  window._lastReportRenderCtx = {
    epoch: reqEpoch,
    start: start,
    end: end,
    scope: scope,
    reportData: reportDataToRender,
    offlineBannerHtml: offlineBannerHtml,
  };

  renderReportFromData_(window._lastReportRenderCtx);
}

function renderReportFromData_(ctx) {
  if (!ctx || !ctx.scope) return;
  const scope = ctx.scope;
  const isManager = Boolean(scope.isManager);
  const metrics = syncReportMetricsUI_(isManager);
  const reportDataToRender = Array.isArray(ctx.reportData) ? ctx.reportData : [];
  const offlineBannerHtml = ctx.offlineBannerHtml || "";
  const repList = document.getElementById("rep-list");
  const totalsBox = document.getElementById("rep-totals");
  if (!repList || !totalsBox) return;

  const dict =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};

  // Локализованные бейджи способов оплаты внутри строк отчёта (ТОВАРЫ и ЧЕКИ)
  const methodNames = {
    cash: dict.report_badge_cash || "Нал",
    qr_kaspi: dict.report_badge_qr || "QR",
    installment: dict.report_badge_installment || "Рассрочка",
    pos_terminal: dict.report_badge_card || "Терминал",
    transfer: dict.report_badge_transfer || "Перевод",
    kaspi_market: dict.report_badge_market || "Маркет",
    halyk_market: dict.report_badge_market || "Маркет",
    ozon_market: dict.report_badge_market || "Маркет",
    market: dict.report_badge_market || "Маркет",
  };

  // Раскрашиваем теги в фирменные цвета площадок
  const methodColors = {
    cash: "var(--pay-cash)",
    qr_kaspi: "var(--pay-qr)",
    installment: "var(--pay-red)",
    pos_terminal: "var(--pay-card)",
    transfer: "var(--pay-trans)",
    kaspi_market: "#f24e1e",
    halyk_market: "#007054",
    ozon_market: "#005bff",
    market: "var(--pay-market)",
  };
  const uiStr = {
    sale: dict.report_sales || "ПРОДАЖИ",
    ret: dict.report_returns || "ВОЗВРАТЫ",
    avg: dict.report_avg || "ср:",
    qty: dict.report_qty || "КОЛ.",
    colRev: dict.report_col_revenue || "ОБОРОТ",
    colProf: dict.report_col_profit || "ПРИБЫЛЬ",
    totalLabel: dict.report_total_net || "Итого:",
    costAmount: dict.report_cost_amount || "Себестоимость (закуп)",
    netProfit: dict.report_net_profit || "Чистая прибыль",
    grossSum: dict.report_gross_sum || "Исходная сумма",
    marketCom: dict.report_market_commission || "Комиссия маркета",
    marketLog: dict.report_market_logistics || "Логистика",
  };

  // ==========================================
  // ШАГ 1: ЖЕЛЕЗОБЕТОННАЯ МАТЕМАТИКА (ОБОРОТ + ПРИБЫЛЬ)
  // ==========================================
  let cardSums = {
    cash: 0,
    qr_kaspi: 0,
    pos_terminal: 0,
    installment: 0,
    transfer: 0,
    market: 0,
  };
  let cardProfits = {
    cash: 0,
    qr_kaspi: 0,
    pos_terminal: 0,
    installment: 0,
    transfer: 0,
    market: 0,
  };
  let cardEst = {
    all: false,
    cash: false,
    qr_kaspi: false,
    pos_terminal: false,
    installment: false,
    transfer: false,
    market: false,
  };
  let totalAllNet = 0;
  let totalAllProfit = 0;
  let footSalesQty = 0,
    footSalesSum = 0,
    footSalesProfit = 0,
    footSalesEst = false;
  let footRetQty = 0,
    footRetSum = 0,
    footRetProfit = 0,
    footRetEst = false;

  reportDataToRender.forEach((tx) => {
    const isRet = tx.type === "return" || tx.type === "refund";
    const m = String(tx.methodCode || "cash").trim();
    const mGroup = m.toLowerCase().includes("market")
      ? "market"
      : normalizeBottomPaymentMethod_(m) || m;

    let txSumAbs = 0;
    let txQty = 0;
    let txCartProfit = 0;
    let txIsEst = Boolean(tx._estimated);
    (tx.cart || []).forEach((c) => {
      const q = Math.abs(safeReportNum_(c.qty));
      const s = q * Math.abs(safeReportNum_(c.price));
      txQty += q;
      txSumAbs += s;
      if (isManager) {
        txCartProfit += safeReportNum_(c.profit);
        if (c._estimated) txIsEst = true;
      }
    });

    // Для маркета берём модуль чистой выплаты (без двойного минуса на возвратах)
    let txNetAbs = txSumAbs;
    if (mGroup === "market") {
      if (tx.netPayoutTotal !== undefined && tx.netPayoutTotal !== null) {
        txNetAbs = Math.abs(safeReportNum_(tx.netPayoutTotal));
      } else {
        const tComAbs = Math.abs(safeReportNum_(tx.marketCommission));
        const tLogAbs = Math.abs(safeReportNum_(tx.marketLogistics));
        txNetAbs = Math.max(0, txSumAbs - tComAbs - tLogAbs);
      }
    }

    const txProfitSigned = isManager
      ? tx.profit !== undefined && tx.profit !== null
        ? safeReportNum_(tx.profit)
        : txCartProfit
      : 0;

    const sign = isRet ? -1 : 1;
    const splits = Array.isArray(tx.payments)
      ? tx.payments
      : Array.isArray(tx.split_payments)
        ? tx.split_payments
        : null;

    if (splits && splits.length > 0) {
      let splitTotal = 0;
      const parsedSplits = [];
      splits.forEach((sp) => {
        if (!sp || typeof sp !== "object") return;
        const spMethod = String(
          sp.payment_method || sp.methodCode || sp.method || sp.code || "cash",
        ).trim();
        const spGroup = spMethod.toLowerCase().includes("market")
          ? "market"
          : normalizeBottomPaymentMethod_(spMethod) || spMethod;
        const spAmt = Math.abs(
          safeReportNum_(sp.amount !== undefined ? sp.amount : sp.sum),
        );
        if (spAmt <= 0) return;
        splitTotal += spAmt;
        parsedSplits.push({ group: spGroup, amt: spAmt });
      });

      const effectiveTotal = splitTotal > 0 ? splitTotal : txNetAbs;
      parsedSplits.forEach((sp) => {
        const ratio = splitTotal > 0 ? sp.amt / splitTotal : 0;
        const spProfit = txProfitSigned * ratio;
        if (cardSums[sp.group] !== undefined) cardSums[sp.group] += sp.amt * sign;
        else cardSums[sp.group] = sp.amt * sign;

        if (isManager) {
          if (cardProfits[sp.group] !== undefined) cardProfits[sp.group] += spProfit;
          else cardProfits[sp.group] = spProfit;
          if (txIsEst) cardEst[sp.group] = true;
        }

        if (reportState.method === sp.group) {
          if (isRet) {
            footRetSum += sp.amt;
            if (isManager) {
              footRetProfit += spProfit;
              if (txIsEst) footRetEst = true;
            }
          } else {
            footSalesSum += sp.amt;
            if (isManager) {
              footSalesProfit += spProfit;
              if (txIsEst) footSalesEst = true;
            }
          }
        }
      });

      totalAllNet += effectiveTotal * sign;
      if (isManager) {
        totalAllProfit += txProfitSigned;
        if (txIsEst) cardEst.all = true;
      }

      if (reportState.method === "all") {
        if (isRet) {
          footRetQty += txQty;
          footRetSum += effectiveTotal;
          if (isManager) {
            footRetProfit += txProfitSigned;
            if (txIsEst) footRetEst = true;
          }
        } else {
          footSalesQty += txQty;
          footSalesSum += effectiveTotal;
          if (isManager) {
            footSalesProfit += txProfitSigned;
            if (txIsEst) footSalesEst = true;
          }
        }
      }
    } else {
      if (cardSums[mGroup] !== undefined) cardSums[mGroup] += txNetAbs * sign;
      else cardSums[mGroup] = txNetAbs * sign;
      totalAllNet += txNetAbs * sign;

      if (isManager) {
        if (cardProfits[mGroup] !== undefined) cardProfits[mGroup] += txProfitSigned;
        else cardProfits[mGroup] = txProfitSigned;
        totalAllProfit += txProfitSigned;
        if (txIsEst) {
          cardEst[mGroup] = true;
          cardEst.all = true;
        }
      }

      if (reportState.method === "all" || reportState.method === mGroup) {
        if (isRet) {
          footRetQty += txQty;
          footRetSum += txNetAbs;
          if (isManager) {
            footRetProfit += txProfitSigned;
            if (txIsEst) footRetEst = true;
          }
        } else {
          footSalesQty += txQty;
          footSalesSum += txNetAbs;
          if (isManager) {
            footSalesProfit += txProfitSigned;
            if (txIsEst) footSalesEst = true;
          }
        }
      }
    }
  });

  // Зона 1: Карточки способов оплаты
  const updateMethodCardEl = (sumId, profId, revVal, profVal, isEst) => {
    const sumEl = document.getElementById(sumId);
    const profEl = document.getElementById(profId);
    if (sumEl) {
      sumEl.classList.remove("rep-val-pos", "rep-val-neg", "rep-val-zero", "rep-val-neutral");
      if (metrics.isProfitOnly) {
        sumEl.innerText = formatProfitText_(profVal, {
          estimated: isEst,
          withCurrency: true,
        });
        sumEl.classList.add(getProfitColorClass_(profVal));
      } else {
        sumEl.innerText = formatSignedAmount_(revVal, { withCurrency: true });
        if (metrics.isDual) {
          sumEl.classList.add("rep-val-neutral");
        }
      }
    }
    if (profEl) {
      profEl.classList.remove("rep-val-pos", "rep-val-neg", "rep-val-zero", "rep-val-neutral");
      if (metrics.isDual) {
        profEl.innerText = formatProfitText_(profVal, {
          estimated: isEst,
          withCurrency: true,
        });
        profEl.classList.add(getProfitColorClass_(profVal));
      } else {
        profEl.innerText = "";
      }
    }
  };

  updateMethodCardEl("rep-sum-all", "rep-prof-all", totalAllNet, totalAllProfit, cardEst.all);
  updateMethodCardEl("rep-sum-cash", "rep-prof-cash", cardSums.cash || 0, cardProfits.cash || 0, cardEst.cash);
  updateMethodCardEl("rep-sum-qr", "rep-prof-qr", cardSums.qr_kaspi || 0, cardProfits.qr_kaspi || 0, cardEst.qr_kaspi);
  updateMethodCardEl("rep-sum-card", "rep-prof-card", cardSums.pos_terminal || 0, cardProfits.pos_terminal || 0, cardEst.pos_terminal);
  updateMethodCardEl("rep-sum-red", "rep-prof-red", cardSums.installment || 0, cardProfits.installment || 0, cardEst.installment);
  updateMethodCardEl("rep-sum-trans", "rep-prof-trans", cardSums.transfer || 0, cardProfits.transfer || 0, cardEst.transfer);
  updateMethodCardEl("rep-sum-market", "rep-prof-market", cardSums.market || 0, cardProfits.market || 0, cardEst.market);

  if (!reportDataToRender || reportDataToRender.length === 0) {
    repList.innerHTML =
      offlineBannerHtml +
      `<div style="text-align:center; color:var(--text-muted); margin-top:30px; font-size: 13px;">${window.escapeHtml(dict.msg_no_data || "ОПЕРАЦИЙ НЕ НАЙДЕНО")}</div>`;
    totalsBox.innerHTML = "";
    syncReportFooterVisibility_();
    return;
  }

  // ==========================================
  // ШАГ 2: НАРЕЗКА СПИСКА (ЗОНЫ 2 И 3)
  // ==========================================
  let htmlString = "";
  let viewTx = reportDataToRender;

  // Фильтр по способу оплаты с учетом группировки маркетов
  if (reportState.method !== "all") {
    viewTx = viewTx.filter((tx) => {
      const m = String(tx.methodCode || "cash").trim();
      const grp = m.toLowerCase().includes("market")
        ? "market"
        : normalizeBottomPaymentMethod_(m) || m;
      return grp === reportState.method;
    });
  }

  const isSaleMode = reportState.type === "sale";
  viewTx = viewTx.filter((tx) =>
    isSaleMode
      ? tx.type !== "return" && tx.type !== "refund"
      : tx.type === "return" || tx.type === "refund",
  );

  const sumColor = isSaleMode ? "var(--accent-green)" : "var(--accent-red)";
  // Лесенка себестоимости и прибыли показывается менеджеру ТОЛЬКО при включённом чекбоксе «Прибыль»
  const showLadderProfit = isManager && metrics.showProf;

  const formatRowRevenue = (absVal) => {
    const num = roundReportInt_(Math.abs(absVal));
    if (num === 0) return "0";
    return (isSaleMode ? "" : "-") + num.toLocaleString("ru-RU");
  };

  const buildRowHeaderRightHtml = (absRev, signedProf, isEst) => {
    const revDisplay = formatRowRevenue(absRev);
    const profDisplay = formatProfitText_(signedProf, { estimated: isEst });
    const profCls = getProfitColorClass_(signedProf);

    if (metrics.isDual) {
      return `<div class="acc-sum-col"><div class="acc-metrics-values"><span class="acc-val-rev">${revDisplay}</span><span class="acc-val-prof ${profCls}">${profDisplay}</span></div><span class="arr">▼</span></div>`;
    }
    if (metrics.isProfitOnly) {
      return `<div class="acc-sum-col"><span class="acc-val-single ${profCls}">${profDisplay}</span><span class="arr">▼</span></div>`;
    }
    return `<div class="acc-sum-col" style="color:${sumColor}"><span class="acc-val-single">${revDisplay}</span><span class="arr">▼</span></div>`;
  };

  const buildCostLadderRowHtml = (costAmountRaw, isEst, extraClass = "") => {
    const costAbs = roundReportInt_(Math.abs(costAmountRaw));
    const estPfx = isEst ? "~" : "";
    let costText = estPfx + "0";
    let costCls = "rep-val-zero";
    if (costAbs > 0) {
      if (isSaleMode) {
        costText = estPfx + "-" + costAbs.toLocaleString("ru-RU");
        costCls = "rep-val-neg";
      } else {
        // Возврат товара на склад — со знаком "+", без двойного минуса
        costText = estPfx + "+" + costAbs.toLocaleString("ru-RU");
        costCls = "rep-val-pos";
      }
    }
    const cls = extraClass ? ` ${extraClass}` : "";
    return `<div class="acc-detail-row acc-detail-row--step ${costCls}${cls}"><span>↳ ${window.escapeHtml(uiStr.costAmount)}</span><span>${costText}</span></div>`;
  };

  const buildNetProfitLadderRowHtml = (profitRaw, isEst) => {
    const profText = formatProfitText_(profitRaw, { estimated: isEst });
    const profCls = getProfitColorClass_(profitRaw);
    return `<div class="acc-detail-row acc-detail-row--profit"><span>${window.escapeHtml(uiStr.netProfit)}:</span><span class="${profCls}">${profText}</span></div>`;
  };

  if (reportState.view === "items") {
    let agg = {};

    viewTx.forEach((tx) => {
      const m = String(tx.methodCode || "cash").trim();
      const mGroup = m.toLowerCase().includes("market")
        ? "market"
        : normalizeBottomPaymentMethod_(m) || m;
      const txIsEst = Boolean(tx._estimated);

      (tx.cart || []).forEach((c) => {
        const key = reportState.method === "all" ? `${c.name}_${mGroup}` : c.name;

        if (!agg[key]) {
          agg[key] = {
            name: c.name,
            method: mGroup,
            qty: 0,
            sum: 0,
            sellers: {},
            rawGross: 0,
            totalCom: 0,
            totalLog: 0,
            costAmount: 0,
            profit: 0,
            isEst: false,
          };
        }
        if (!agg[key].sellers[tx.seller]) {
          agg[key].sellers[tx.seller] = {
            qty: 0,
            sum: 0,
            profit: 0,
            isEst: false,
          };
        }

        const q = Math.abs(safeReportNum_(c.qty));
        const s = q * Math.abs(safeReportNum_(c.price));
        const cComAbs = Math.abs(safeReportNum_(c.commission));
        const cLogAbs = Math.abs(safeReportNum_(c.logistics));
        const cNetAbs =
          mGroup === "market"
            ? c.netPayout !== undefined && c.netPayout !== null
              ? Math.abs(safeReportNum_(c.netPayout))
              : Math.max(0, s - cComAbs - cLogAbs)
            : s;

        agg[key].qty += q;
        agg[key].sum += cNetAbs;
        agg[key].rawGross += s;
        agg[key].totalCom += cComAbs;
        agg[key].totalLog += cLogAbs;

        if (isManager) {
          const cCostAmt = safeReportNum_(c.cost_amount);
          const cProf = safeReportNum_(c.profit);
          const cEst = txIsEst || Boolean(c._estimated);
          agg[key].costAmount += cCostAmt;
          agg[key].profit += cProf;
          if (cEst) agg[key].isEst = true;

          agg[key].sellers[tx.seller].profit += cProf;
          if (cEst) agg[key].sellers[tx.seller].isEst = true;
        }

        agg[key].sellers[tx.seller].qty += q;
        agg[key].sellers[tx.seller].sum += cNetAbs;
      });
    });

    const sorted = Object.values(agg).sort((a, b) => {
      if (metrics.isProfitOnly) {
        return isSaleMode
          ? b.profit - a.profit
          : Math.abs(b.profit) - Math.abs(a.profit);
      }
      return b.sum - a.sum;
    });

    sorted.forEach((item) => {
      const mColor = methodColors[item.method] || "var(--text-muted)";
      const methodTag =
        reportState.method === "all"
          ? ` <span class="acc-method-tag" style="color:${mColor}; font-size:10px;">[${window.escapeHtml(methodNames[item.method] || item.method)}]</span>`
          : "";

      let detHtml = "";

      if (
        item.method === "market" &&
        (item.totalCom > 0 || item.totalLog > 0 || showLadderProfit)
      ) {
        const grossText = formatRowRevenue(item.rawGross);
        const comSign = isSaleMode ? "-" : "+";
        const comCls = isSaleMode ? "rep-val-neg" : "rep-val-pos";

        detHtml += `<div class="acc-detail-row acc-detail-row--step"><span>${window.escapeHtml(uiStr.grossSum)}:</span><span class="${isSaleMode ? "" : "rep-val-neg"}">${grossText}</span></div>`;
        if (item.totalCom > 0) {
          detHtml += `<div class="acc-detail-row acc-detail-row--step ${comCls}"><span>↳ ${window.escapeHtml(uiStr.marketCom)}</span><span>${comSign}${roundReportInt_(item.totalCom).toLocaleString("ru-RU")}</span></div>`;
        }
        if (item.totalLog > 0) {
          detHtml += `<div class="acc-detail-row acc-detail-row--step ${comCls}"><span>↳ ${window.escapeHtml(uiStr.marketLog)}</span><span>${comSign}${roundReportInt_(item.totalLog).toLocaleString("ru-RU")}</span></div>`;
        }

        if (showLadderProfit) {
          detHtml += buildCostLadderRowHtml(item.costAmount, item.isEst);
          detHtml += buildNetProfitLadderRowHtml(item.profit, item.isEst);
        } else {
          detHtml += `<div class="acc-detail-sep"></div>`;
        }
      } else if (showLadderProfit) {
        detHtml += buildCostLadderRowHtml(item.costAmount, item.isEst);
        detHtml += buildNetProfitLadderRowHtml(item.profit, item.isEst);
      }

      for (let seller in item.sellers) {
        const s = item.sellers[seller];
        const lbl = isSaleMode ? uiStr.sale : uiStr.ret;
        const avgPrice = s.qty > 0 ? Math.round(s.sum / s.qty) : 0;
        let sellerRightHtml = "";
        if (metrics.isProfitOnly) {
          const sProfText = formatProfitText_(s.profit, { estimated: s.isEst });
          const sProfCls = getProfitColorClass_(s.profit);
          sellerRightHtml = `<span class="acc-detail-right ${sProfCls}">${sProfText}</span>`;
        } else {
          const sRevText = formatRowRevenue(s.sum);
          sellerRightHtml = `<span class="acc-detail-right" style="color:${metrics.isDual ? "var(--text-main)" : sumColor}">${sRevText}</span>`;
        }
        detHtml += `<div class="acc-detail-row"><span class="acc-detail-meta">${window.escapeHtml(lbl)} (${s.qty}) 👤 ${window.escapeHtml(seller)} | ${window.escapeHtml(uiStr.avg)} ${avgPrice.toLocaleString("ru-RU")} ₸</span>${sellerRightHtml}</div>`;
      }

      htmlString += `
                <div class="acc-item" data-name="${window.escapeHtml(String(item.name || "").toLowerCase())}" style="border-left: 3px solid ${mColor};">
                    <div class="acc-header">
                        <div class="acc-title-col hscroll-text">${window.escapeHtml(item.name)}${methodTag}</div>
                        <div class="acc-qty-col">${item.qty}</div>
                        ${buildRowHeaderRightHtml(item.sum, item.profit, item.isEst)}
                    </div>
                    <div class="acc-body">${detHtml}</div>
                </div>`;
    });
  } else {
    // Режим "ЧЕКИ"
    viewTx.forEach((tx) => {
      let txSumAbs = 0;
      let txQty = 0;
      let txCostAmt = 0;
      let txProfitFromCart = 0;
      let txIsEst = Boolean(tx._estimated);
      const m = String(tx.methodCode || "cash").trim();
      const mGroup = m.toLowerCase().includes("market")
        ? "market"
        : normalizeBottomPaymentMethod_(m) || m;
      const mColor = methodColors[mGroup] || "var(--text-muted)";
      const methodTag =
        reportState.method === "all"
          ? ` <span class="acc-method-tag" style="color:${mColor}; font-size:10px;">[${window.escapeHtml(methodNames[mGroup] || mGroup)}]</span>`
          : "";

      let detHtml = "";
      (tx.cart || []).forEach((c) => {
        const q = Math.abs(safeReportNum_(c.qty));
        const p = Math.abs(safeReportNum_(c.price));
        const s = q * p;
        txSumAbs += s;
        txQty += q;
        if (isManager) {
          txCostAmt += safeReportNum_(c.cost_amount);
          txProfitFromCart += safeReportNum_(c.profit);
          if (c._estimated) txIsEst = true;
        }
        detHtml += `<div class="acc-detail-row"><span class="acc-detail-name hscroll-text">${window.escapeHtml(c.name)}</span><span class="acc-detail-right" style="color:${metrics.isDual ? "var(--text-main)" : sumColor}">${q} x ${roundReportInt_(p).toLocaleString("ru-RU")}</span></div>`;
      });

      const txCostTotal = isManager
        ? tx.cost_amount !== undefined && tx.cost_amount !== null
          ? safeReportNum_(tx.cost_amount)
          : txCostAmt
        : 0;
      const txProfitTotal = isManager
        ? tx.profit !== undefined && tx.profit !== null
          ? safeReportNum_(tx.profit)
          : txProfitFromCart
        : 0;

      let txEffectiveAbs = txSumAbs;
      if (mGroup === "market") {
        const tComAbs = Math.abs(safeReportNum_(tx.marketCommission));
        const tLogAbs = Math.abs(safeReportNum_(tx.marketLogistics));
        txEffectiveAbs =
          tx.netPayoutTotal !== undefined && tx.netPayoutTotal !== null
            ? Math.abs(safeReportNum_(tx.netPayoutTotal))
            : Math.max(0, txSumAbs - tComAbs - tLogAbs);

        if (tComAbs > 0 || tLogAbs > 0 || showLadderProfit) {
          const comSign = isSaleMode ? "-" : "+";
          const comCls = isSaleMode ? "rep-val-neg" : "rep-val-pos";

          detHtml += `<div class="acc-detail-row acc-detail-row--step acc-detail-row--divider"><span>${window.escapeHtml(uiStr.grossSum)}:</span><span class="${isSaleMode ? "" : "rep-val-neg"}">${formatRowRevenue(txSumAbs)}</span></div>`;
          if (tComAbs > 0) {
            detHtml += `<div class="acc-detail-row acc-detail-row--step ${comCls}"><span>↳ ${window.escapeHtml(uiStr.marketCom)}</span><span>${comSign}${roundReportInt_(tComAbs).toLocaleString("ru-RU")}</span></div>`;
          }
          if (tLogAbs > 0) {
            detHtml += `<div class="acc-detail-row acc-detail-row--step ${comCls}"><span>↳ ${window.escapeHtml(uiStr.marketLog)}</span><span>${comSign}${roundReportInt_(tLogAbs).toLocaleString("ru-RU")}</span></div>`;
          }

          if (showLadderProfit) {
            detHtml += buildCostLadderRowHtml(txCostTotal, txIsEst);
            detHtml += buildNetProfitLadderRowHtml(txProfitTotal, txIsEst);
          }
        }
      } else if (showLadderProfit) {
        detHtml += buildCostLadderRowHtml(
          txCostTotal,
          txIsEst,
          "acc-detail-row--divider",
        );
        detHtml += buildNetProfitLadderRowHtml(txProfitTotal, txIsEst);
      }

      const safeDate = window.escapeHtml(tx.date);
      const safeTime = window.escapeHtml(tx.time);
      const safeSeller = window.escapeHtml(tx.seller);
      htmlString += `
                <div class="acc-item" data-name="${safeDate} ${safeTime}" style="border-left: 3px solid ${mColor};">
                    <div class="acc-header">
                        <div class="acc-title-col hscroll-text">${safeDate} ${safeTime}${methodTag} <span style="font-size:10px; font-weight:normal; color:var(--text-muted); display:block;">👤 ${safeSeller}</span></div>
                        <div class="acc-qty-col">${txQty}</div>
                        ${buildRowHeaderRightHtml(txEffectiveAbs, txProfitTotal, txIsEst)}
                    </div>
                    <div class="acc-body">${detHtml}</div>
                </div>`;
    });
  }

  if (htmlString === "") {
    htmlString = `<div style="text-align:center; color:var(--text-muted); margin-top:30px; font-size:13px;">${window.escapeHtml(dict.msg_no_data || "ОПЕРАЦИЙ НЕ НАЙДЕНО")}</div>`;
  }
  repList.innerHTML = offlineBannerHtml + htmlString;
  bindReportListInteraction_(repList);
  if (typeof window.scheduleHScrollRefresh === "function") {
    window.scheduleHScrollRefresh(repList);
  }

  // ==========================================
  // ШАГ 3: ОБНОВЛЕНИЕ ЗАКРЕПЛЁННОГО ПОДВАЛА (ЗОНА 4)
  // ==========================================
  const totalNetQty = footSalesQty - footRetQty;
  const totalNetRev = footSalesSum - footRetSum;
  const totalNetProf = footSalesProfit + footRetProfit;
  const totalNetEst = footSalesEst || footRetEst;

  if (metrics.isDual) {
    const salesProfTxt = formatProfitText_(footSalesProfit, { estimated: footSalesEst });
    const retProfTxt = formatProfitText_(footRetProfit, { estimated: footRetEst });
    const netProfTxt = formatProfitText_(totalNetProf, {
      estimated: totalNetEst,
      withCurrency: true,
    });
    totalsBox.innerHTML = `
        <div class="tot-head tot-grid-dual">
            <span></span>
            <span class="tot-num-qty">${window.escapeHtml(uiStr.qty)}</span>
            <span class="tot-num-val">${window.escapeHtml(uiStr.colRev)}</span>
            <span class="tot-num-val">${window.escapeHtml(uiStr.colProf)}</span>
        </div>
        <div class="tot-row tot-grid-dual">
            <span class="tot-lbl">${window.escapeHtml(uiStr.sale)}:</span>
            <span class="tot-num-qty">${footSalesQty}</span>
            <span class="tot-num-val rep-val-neutral">${roundReportInt_(footSalesSum).toLocaleString("ru-RU")}</span>
            <span class="tot-num-val ${getProfitColorClass_(footSalesProfit)}">${salesProfTxt}</span>
        </div>
        <div class="tot-row tot-row--return tot-grid-dual" style="color: var(--accent-red);">
            <span class="tot-lbl">${window.escapeHtml(uiStr.ret)}:</span>
            <span class="tot-num-qty">${footRetQty > 0 ? "-" + footRetQty : "0"}</span>
            <span class="tot-num-val">${footRetSum > 0 ? "-" + roundReportInt_(footRetSum).toLocaleString("ru-RU") : "0"}</span>
            <span class="tot-num-val ${getProfitColorClass_(footRetProfit)}">${retProfTxt}</span>
        </div>
        <div class="tot-main tot-grid-dual">
            <span class="tot-lbl">${window.escapeHtml(uiStr.totalLabel)}</span>
            <span class="tot-num-qty">${totalNetQty}</span>
            <span class="tot-num-val rep-val-neutral">${formatSignedAmount_(totalNetRev, { withCurrency: true })}</span>
            <span class="tot-num-val ${getProfitColorClass_(totalNetProf)}">${netProfTxt}</span>
        </div>`;
  } else if (metrics.isProfitOnly) {
    const salesProfTxt = formatProfitText_(footSalesProfit, { estimated: footSalesEst });
    const retProfTxt = formatProfitText_(footRetProfit, { estimated: footRetEst });
    const netProfTxt = formatProfitText_(totalNetProf, {
      estimated: totalNetEst,
      withCurrency: true,
    });
    totalsBox.innerHTML = `
        <div class="tot-head tot-grid-single">
            <span></span>
            <span class="tot-num-qty">${window.escapeHtml(uiStr.qty)}</span>
            <span class="tot-num-val">${window.escapeHtml(uiStr.colProf)}</span>
        </div>
        <div class="tot-row tot-grid-single">
            <span class="tot-lbl">${window.escapeHtml(uiStr.sale)}:</span>
            <span class="tot-num-qty">${footSalesQty}</span>
            <span class="tot-num-val ${getProfitColorClass_(footSalesProfit)}">${salesProfTxt}</span>
        </div>
        <div class="tot-row tot-row--return tot-grid-single" style="color: var(--accent-red);">
            <span class="tot-lbl">${window.escapeHtml(uiStr.ret)}:</span>
            <span class="tot-num-qty">${footRetQty > 0 ? "-" + footRetQty : "0"}</span>
            <span class="tot-num-val ${getProfitColorClass_(footRetProfit)}">${retProfTxt}</span>
        </div>
        <div class="tot-main tot-grid-single">
            <span class="tot-lbl">${window.escapeHtml(uiStr.totalLabel)}</span>
            <span class="tot-num-qty">${totalNetQty}</span>
            <span class="tot-num-val ${getProfitColorClass_(totalNetProf)}">${netProfTxt}</span>
        </div>`;
  } else {
    totalsBox.innerHTML = `
        <div class="tot-row tot-grid-single">
            <span class="tot-lbl">${window.escapeHtml(uiStr.sale)}:</span>
            <span class="tot-num-qty">${footSalesQty}</span>
            <span class="tot-num-val">${roundReportInt_(footSalesSum).toLocaleString("ru-RU")}</span>
        </div>
        <div class="tot-row tot-row--return tot-grid-single" style="color: var(--accent-red);">
            <span class="tot-lbl">${window.escapeHtml(uiStr.ret)}:</span>
            <span class="tot-num-qty">${footRetQty > 0 ? "-" + footRetQty : "0"}</span>
            <span class="tot-num-val">${footRetSum > 0 ? "-" + roundReportInt_(footRetSum).toLocaleString("ru-RU") : "0"}</span>
        </div>
        <div class="tot-main tot-grid-single">
            <span class="tot-lbl">${window.escapeHtml(uiStr.totalLabel)}</span>
            <span class="tot-num-qty">${totalNetQty}</span>
            <span class="tot-num-val">${formatSignedAmount_(totalNetRev, { withCurrency: true })}</span>
        </div>`;
  }
  syncReportFooterVisibility_();

  filterReport();
}

// ==========================================
// ЕДИНЫЙ ГОРИЗОНТАЛЬНЫЙ СКРОЛЛ ДЛИННЫХ НАЗВАНИЙ (.hscroll-text)
// ==========================================
window.updateHScrollFade = function (el) {
  if (!el || !el.classList) return;
  const clientW = el.clientWidth;
  if (clientW <= 0) {
    el.classList.remove("is-scrollable", "is-fade-left", "is-fade-right");
    return;
  }
  const maxScroll = el.scrollWidth - clientW;
  const hasOverflow = maxScroll > 1;
  el.classList.toggle("is-scrollable", hasOverflow);
  el.classList.toggle("is-fade-left", hasOverflow && el.scrollLeft > 2);
  el.classList.toggle(
    "is-fade-right",
    hasOverflow && el.scrollLeft < maxScroll - 2,
  );
};

window.refreshHScrollFades = function (rootEl) {
  const scope = rootEl || document;
  if (scope.matches && scope.matches(".hscroll-text")) {
    window.updateHScrollFade(scope);
  }
  if (scope.querySelectorAll) {
    scope.querySelectorAll(".hscroll-text").forEach(window.updateHScrollFade);
  }
};

window.scheduleHScrollRefresh = function (rootEl) {
  requestAnimationFrame(() => {
    window.refreshHScrollFades(rootEl);
  });
};

window.resetHScrollEl = function (el) {
  if (!el) return;
  el.scrollLeft = 0;
  window.updateHScrollFade(el);
};

function initGlobalHScroll_() {
  if (window._globalHScrollBound) return;
  window._globalHScrollBound = true;

  const SCROLL_SEL = ".hscroll-text";
  const DRAG_THRESHOLD_PX = 5;
  const SUPPRESS_CLICK_MS = 280;

  let suppressClickUntil = 0;

  const isFormControl = (node) => {
    if (!node || !node.tagName) return false;
    const tag = node.tagName.toUpperCase();
    return (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      tag === "OPTION"
    );
  };

  // Перехват click в capture-фазе: подавляет клики (addEventListener и inline onclick) сразу после drag/swipe
  // и автоматически сбрасывается либо при первом пойманном click, либо по истечении окна SUPPRESS_CLICK_MS
  document.addEventListener(
    "click",
    (e) => {
      if (Date.now() < suppressClickUntil) {
        suppressClickUntil = 0;
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
      }
    },
    true,
  );

  // Реальный горизонтальный скролл (capture-фаза, т.к. scroll не всплывает)
  document.addEventListener(
    "scroll",
    (e) => {
      const el = e.target;
      if (el && el.matches && el.matches(SCROLL_SEL)) {
        window.updateHScrollFade(el);
      }
    },
    true,
  );

  // ПК: ленивая актуализация переполнения и курсора grab при наведении
  document.addEventListener("mouseover", (e) => {
    const el = e.target && e.target.closest ? e.target.closest(SCROLL_SEL) : null;
    if (el) window.updateHScrollFade(el);
  });

  // ПК: drag-to-scroll зажатой ЛКМ (только при реальном переполнении)
  let dragEl = null;
  let dragStartX = 0;
  let dragStartScrollLeft = 0;
  let dragMoved = false;

  const finishMouseDrag = () => {
    if (!dragEl) return;
    const el = dragEl;
    const didMove =
      dragMoved || Math.abs(el.scrollLeft - dragStartScrollLeft) > 2;
    el.classList.remove("is-dragging");
    if (document.body) document.body.classList.remove("hscroll-dragging");
    if (didMove) {
      suppressClickUntil = Date.now() + SUPPRESS_CLICK_MS;
      if (typeof window.cancelItemHold === "function") {
        window.cancelItemHold();
      }
      window.isItemLongPress = false;
    }
    window.updateHScrollFade(el);
    dragEl = null;
    dragMoved = false;
  };

  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if (isFormControl(e.target)) return;
    const el = e.target && e.target.closest ? e.target.closest(SCROLL_SEL) : null;
    if (!el) return;
    window.updateHScrollFade(el);
    // Строгий ранний выход, если текст полностью помещается — не затрагиваем обычные клики и startItemHold()
    if (el.scrollWidth <= el.clientWidth + 1) return;
    dragEl = el;
    dragStartX = e.clientX;
    dragStartScrollLeft = el.scrollLeft;
    dragMoved = false;
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragEl) return;
    if ((e.buttons & 1) === 0) {
      finishMouseDrag();
      return;
    }
    const dx = e.clientX - dragStartX;
    if (!dragMoved && Math.abs(dx) >= DRAG_THRESHOLD_PX) {
      dragMoved = true;
      dragEl.classList.add("is-dragging");
      if (document.body) document.body.classList.add("hscroll-dragging");
      if (typeof window.cancelItemHold === "function") {
        window.cancelItemHold();
      }
      window.isItemLongPress = false;
    }
    if (dragMoved) {
      dragEl.scrollLeft = dragStartScrollLeft - dx;
      window.updateHScrollFade(dragEl);
      e.preventDefault();
    }
  });

  window.addEventListener("mouseup", finishMouseDrag);
  window.addEventListener("blur", finishMouseDrag);
  document.addEventListener("dragstart", (e) => {
    if (dragEl) e.preventDefault();
  });

  // Мобильные: отслеживание горизонтального свайпа пальцем (passive, без конфликта с вертикальным скроллом)
  let touchTarget = null;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartScrollLeft = 0;
  let touchMovedHoriz = false;

  document.addEventListener(
    "touchstart",
    (e) => {
      if (!e.touches || e.touches.length !== 1 || isFormControl(e.target)) {
        touchTarget = null;
        return;
      }
      const el =
        e.target && e.target.closest ? e.target.closest(SCROLL_SEL) : null;
      if (!el) {
        touchTarget = null;
        return;
      }
      window.updateHScrollFade(el);
      if (el.scrollWidth <= el.clientWidth + 1) {
        touchTarget = null;
        return;
      }
      touchTarget = el;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartScrollLeft = el.scrollLeft;
      touchMovedHoriz = false;
    },
    { passive: true },
  );

  document.addEventListener(
    "touchmove",
    (e) => {
      if (!touchTarget || !e.touches || e.touches.length !== 1) return;
      const dx = Math.abs(e.touches[0].clientX - touchStartX);
      const dy = Math.abs(e.touches[0].clientY - touchStartY);
      if (
        (dx >= DRAG_THRESHOLD_PX && dx >= dy) ||
        Math.abs(touchTarget.scrollLeft - touchStartScrollLeft) > 2
      ) {
        touchMovedHoriz = true;
        if (typeof window.cancelItemHold === "function") {
          window.cancelItemHold();
        }
        window.isItemLongPress = false;
      }
    },
    { passive: true },
  );

  document.addEventListener(
    "touchend",
    () => {
      if (touchTarget) {
        if (
          touchMovedHoriz ||
          Math.abs(touchTarget.scrollLeft - touchStartScrollLeft) > 2
        ) {
          suppressClickUntil = Date.now() + SUPPRESS_CLICK_MS;
        }
        window.updateHScrollFade(touchTarget);
      }
      touchTarget = null;
      touchMovedHoriz = false;
    },
    { passive: true },
  );

  document.addEventListener(
    "touchcancel",
    () => {
      touchTarget = null;
      touchMovedHoriz = false;
    },
    { passive: true },
  );

  // Пересчёт затухания при изменении размера окна
  let resizeFadeRaf = 0;
  window.addEventListener("resize", () => {
    if (resizeFadeRaf) cancelAnimationFrame(resizeFadeRaf);
    resizeFadeRaf = requestAnimationFrame(() => {
      resizeFadeRaf = 0;
      window.refreshHScrollFades(document);
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initGlobalHScroll_, {
    once: true,
  });
} else {
  initGlobalHScroll_();
}

function updateReportScrollFade_(el) {
  window.updateHScrollFade(el);
}

function refreshReportScrollFades_(rootEl) {
  window.refreshHScrollFades(rootEl || document.getElementById("rep-list"));
}

function bindReportListInteraction_(repList) {
  if (!repList || repList._repInteractBound) return;
  repList._repInteractBound = true;

  // Единый клик для раскрытия/сворачивания строки (клики после drag/swipe подавляются глобально в initGlobalHScroll_)
  repList.addEventListener("click", (e) => {
    const item = e.target && e.target.closest ? e.target.closest(".acc-item") : null;
    if (!item || !repList.contains(item)) return;
    const isNowOpen = item.classList.toggle("open");
    if (isNowOpen) {
      window.scheduleHScrollRefresh(item);
    }
  });
}

function canReuseLastReportCtx_() {
  const ctx = window._lastReportRenderCtx;
  if (!ctx || !ctx.scope) return false;
  if (ctx.epoch !== (window._userSessionEpoch || 0)) return false;
  const startEl = document.getElementById("rep-date-start");
  const endEl = document.getElementById("rep-date-end");
  if (!startEl || !endEl) return false;
  return ctx.start === startEl.value && ctx.end === endEl.value;
}

function toggleReportMetric(metric) {
  const scope = getActiveUserScope_();
  const isManager = scope ? scope.isManager : localStorage.getItem("user_role") === "manager";
  if (!isManager) {
    reportState.showRevenue = true;
    reportState.showProfit = false;
    syncReportMetricsUI_(false);
    return;
  }

  // Защита от пустого экрана: при попытке снять последнюю активную галочку переключаемся на второй чекбокс
  if (metric === "revenue") {
    if (reportState.showRevenue && !reportState.showProfit) {
      reportState.showRevenue = false;
      reportState.showProfit = true;
    } else {
      reportState.showRevenue = !reportState.showRevenue;
    }
  } else if (metric === "profit") {
    if (reportState.showProfit && !reportState.showRevenue) {
      reportState.showProfit = false;
      reportState.showRevenue = true;
    } else {
      reportState.showProfit = !reportState.showProfit;
    }
  }

  syncReportMetricsUI_(true);
  if (canReuseLastReportCtx_()) {
    renderReportFromData_(window._lastReportRenderCtx);
  } else {
    renderReport();
  }
}

function closeReport() {
  document.getElementById("report-modal").style.display = "none";
}

// --- УПРАВЛЕНИЕ ТУМБЛЕРАМИ ДАШБОРДА ---

function setReportMethod(method, element, activeClass) {
  reportState.method = method;

  document
    .querySelectorAll(".method-card")
    .forEach((c) => (c.className = "method-card"));
  if (element) element.classList.add(activeClass);

  const toggles = document.getElementById("rep-toggles-row");
  if (toggles) toggles.style.display = "flex";

  clearReportSearch();
  if (canReuseLastReportCtx_()) {
    renderReportFromData_(window._lastReportRenderCtx);
  } else {
    renderReport();
  }
}

function setReportType(type) {
  reportState.type = type;
  document.getElementById("t-sale").classList.toggle("active", type === "sale");
  document
    .getElementById("t-return")
    .classList.toggle("active", type === "return");
  if (canReuseLastReportCtx_()) {
    renderReportFromData_(window._lastReportRenderCtx);
  } else {
    renderReport();
  }
}

function setReportView(view) {
  reportState.view = view;
  document
    .getElementById("t-item")
    .classList.toggle("active", view === "items");
  document
    .getElementById("t-date")
    .classList.toggle("active", view === "dates");
  if (canReuseLastReportCtx_()) {
    renderReportFromData_(window._lastReportRenderCtx);
  } else {
    renderReport();
  }
}

function displayAppVersion() {
  // Берем версию из config.js
  const v = typeof APP_VERSION !== "undefined" ? APP_VERSION : "5.5.1";
  const versionText = "v: " + v;

  // 1. В шапке внутри самой кассы
  const appVer = document.getElementById("app-version");
  if (appVer) appVer.innerText = versionText;

  // 2. На стартовом экране Google
  const googleVer = document.getElementById("version-google");
  if (googleVer) googleVer.innerText = versionText;

  // 3. На экране ввода ПИН-кода
  const pinVer = document.getElementById("version-pin");
  if (pinVer) pinVer.innerText = versionText;
}

// === ПРИНУДИТЕЛЬНОЕ УДАЛЕНИЕ SERVICE WORKER ===
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then(function (registrations) {
    for (let registration of registrations) {
      registration.unregister(); // Убиваем старый SW
    }
  });
  // Удаляем старые кэши браузера
  if ("caches" in window) {
    caches.keys().then(function (names) {
      for (let name of names) {
        caches.delete(name);
      }
    });
  }
  const appVerEl = document.getElementById("app-version");
  if (appVerEl && typeof APP_VERSION !== "undefined") {
    appVerEl.innerText = "v: " + APP_VERSION;
  }
}

window._staffInstallCopyResetTimer = null;

window.isIosBrowserDevice = function () {
  const ua = navigator.userAgent || navigator.vendor || window.opera || "";
  const maxTouch = Number(navigator.maxTouchPoints) || 0;
  return (
    /iPhone|iPad|iPod/i.test(ua) ||
    (maxTouch > 1 && /Macintosh/i.test(ua))
  );
};

window.isAndroidBrowserDevice = function () {
  const ua = navigator.userAgent || navigator.vendor || window.opera || "";
  const maxTouch = Number(navigator.maxTouchPoints) || 0;
  return (
    /Android/i.test(ua) ||
    (!window.isIosBrowserDevice() && maxTouch > 1 && /Linux/i.test(ua))
  );
};

window.isStandalonePwaMode = function () {
  return (
    Boolean(
      window.matchMedia &&
        window.matchMedia("(display-mode: standalone)").matches,
    ) || window.navigator.standalone === true
  );
};

const IOS_SAFARI_CONFIRMED_KEY = "tc_ios_safari_confirmed";
const IOS_INSTALL_DISMISSED_KEY = "tc_ios_install_dismissed";
window._iosSafariConfirmedRam = false;
window._iosInstallDismissedRam = false;

function isIosThirdPartyBrowser() {
  const ua = navigator.userAgent || "";
  return /CriOS|FxiOS|YaBrowser|EdgiOS|OPiOS|GSA\/|DuckDuckGo|Focus\/|SamsungBrowser|UCBrowser/i.test(
    ua,
  );
}

function isIosKnownWebView() {
  const ua = navigator.userAgent || navigator.vendor || window.opera || "";
  const isIOS =
    typeof window.isIosBrowserDevice === "function"
      ? window.isIosBrowserDevice()
      : /iPhone|iPad|iPod/i.test(ua);
  if (!isIOS) return false;
  const isKnownApp =
    /Telegram|Instagram|FBAN|FBAV|FB_IAB|FBIOS|TikTok|BytedanceWebview|musical_ly|WhatsApp|Snapchat|Line\/|MicroMessenger|Viber|VKClient|OKApp/i.test(
      ua,
    ) ||
    typeof window.TelegramWebviewProxy !== "undefined" ||
    Boolean(
      window.Telegram &&
        window.Telegram.WebApp &&
        window.Telegram.WebApp.initData,
    );
  if (isKnownApp) return true;
  return (
    /\bAppleWebKit\b/i.test(ua) &&
    !/\bSafari\b/i.test(ua) &&
    !isIosThirdPartyBrowser()
  );
}

function isRealIosSafari() {
  const ua = navigator.userAgent || navigator.vendor || window.opera || "";
  const isIOS =
    typeof window.isIosBrowserDevice === "function"
      ? window.isIosBrowserDevice()
      : /iPhone|iPad|iPod/i.test(ua);
  return (
    isIOS &&
    !isIosKnownWebView() &&
    !isIosThirdPartyBrowser() &&
    /\bVersion\/\d/i.test(ua) &&
    /\bSafari\/\d/i.test(ua)
  );
}

function isIosSafariConfirmedInSession() {
  if (window._iosSafariConfirmedRam) return true;
  try {
    return sessionStorage.getItem(IOS_SAFARI_CONFIRMED_KEY) === "1";
  } catch (e) {
    return false;
  }
}

function markIosSafariConfirmedInSession() {
  window._iosSafariConfirmedRam = true;
  try {
    sessionStorage.setItem(IOS_SAFARI_CONFIRMED_KEY, "1");
  } catch (e) {}
}

function isIosInstallDismissedInSession() {
  if (window._iosInstallDismissedRam) return true;
  try {
    return sessionStorage.getItem(IOS_INSTALL_DISMISSED_KEY) === "1";
  } catch (e) {
    return false;
  }
}

function dismissIosInstallScreen() {
  window._iosInstallDismissedRam = true;
  try {
    sessionStorage.setItem(IOS_INSTALL_DISMISSED_KEY, "1");
  } catch (e) {}

  try {
    const sp = new URLSearchParams(window.location.search);
    if (sp.has("s")) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  } catch (e) {}

  if (window._staffInstallState) {
    window._staffInstallState.active = false;
  }
  const installScreen = document.getElementById("staff-install-screen");
  const googleScreen = document.getElementById("google-screen");
  const pinScreen = document.getElementById("pin-screen");
  if (installScreen) installScreen.style.display = "none";

  let savedKey = "";
  try {
    savedKey = String(
      localStorage.getItem("CLIENT_API_KEY") ||
        (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
    ).trim();
  } catch (e) {
    savedKey =
      typeof CLIENT_API_KEY !== "undefined"
        ? String(CLIENT_API_KEY).trim()
        : "";
  }

  if (savedKey) {
    if (googleScreen) googleScreen.style.display = "none";
    if (pinScreen) pinScreen.style.display = "flex";
    if (typeof syncPinDefaultHint_ === "function") syncPinDefaultHint_();
    if (typeof checkBlockTimer === "function") checkBlockTimer();
  } else {
    if (document.documentElement) {
      document.documentElement.classList.remove("has-saved-store");
    }
    if (pinScreen) pinScreen.style.display = "none";
    if (googleScreen) googleScreen.style.display = "flex";
    if (typeof syncGoogleScreenControls_ === "function") {
      syncGoogleScreenControls_();
    }
  }
}

function shouldRequirePwaInstallScreen() {
  if (typeof isAndroidDevice_ === "function" && isAndroidDevice_()) {
    return false;
  }
  if (isIosInstallDismissedInSession()) return false;
  const env = detectStaffInstallEnv();
  return Boolean(env.isMobile && !env.isStandalone && env.scenario !== "none");
}

// === ANDROID IN-APP PWA INSTALL (ТОЛЬКО ПОСЛЕ ВХОДА В МАГАЗИН) ===
const ANDROID_PWA_BANNER_DISMISSED_KEY = "tc_android_pwa_banner_dismissed";
let deferredInstallPrompt_ = window._deferredInstallPrompt || null;
let androidPwaProgressTimer_ = null;
let androidPwaProgressState_ = {
  open: false,
  done: false,
  secLeft: 10,
};

function isStandalonePwa_() {
  return (
    Boolean(
      window.matchMedia &&
        window.matchMedia("(display-mode: standalone)").matches,
    ) || window.navigator.standalone === true
  );
}
window.isStandalonePwa_ = isStandalonePwa_;

function isAndroidPwaBannerDismissed_() {
  try {
    return localStorage.getItem(ANDROID_PWA_BANNER_DISMISSED_KEY) === "1";
  } catch (e) {
    return false;
  }
}

function syncAndroidPwaInstallUi_() {
  if (!deferredInstallPrompt_ && window._deferredInstallPrompt) {
    deferredInstallPrompt_ = window._deferredInstallPrompt;
  }
  const isAndroid =
    typeof isAndroidDevice_ === "function" && isAndroidDevice_();
  const isLoggedIn = Boolean(typeof currentUser !== "undefined" && currentUser);
  const canInstall =
    isAndroid &&
    !isStandalonePwa_() &&
    !window._staffAppInstalled &&
    isLoggedIn;

  const bannerEl = document.getElementById("android-pwa-install-banner");
  if (bannerEl) {
    const showBanner =
      canInstall &&
      Boolean(deferredInstallPrompt_) &&
      !isAndroidPwaBannerDismissed_();
    bannerEl.style.display = showBanner ? "flex" : "none";
  }

  const settingsGroupEl = document.getElementById("settings-android-pwa-group");
  if (settingsGroupEl) {
    settingsGroupEl.style.display = canInstall ? "block" : "none";
  }
}
window.syncAndroidPwaInstallUi_ = syncAndroidPwaInstallUi_;

function dismissAndroidPwaBanner_() {
  window.safeLocalStorageSet(ANDROID_PWA_BANNER_DISMISSED_KEY, "1");
  const bannerEl = document.getElementById("android-pwa-install-banner");
  if (bannerEl) bannerEl.style.display = "none";
}
window.dismissAndroidPwaBanner_ = dismissAndroidPwaBanner_;

function renderAndroidPwaProgressModal_() {
  const modalEl = document.getElementById("android-pwa-progress-modal");
  if (!modalEl || !androidPwaProgressState_.open) return;

  const lang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const dict =
    (typeof translations !== "undefined" &&
      (translations[lang === "kz" ? "kz" : "ru"] || translations.ru)) ||
    {};

  const icoEl = document.getElementById("android-pwa-progress-ico");
  const titleEl = document.getElementById("android-pwa-progress-title");
  const fillEl = document.getElementById("android-pwa-progress-fill");
  const hintEl = document.getElementById("android-pwa-progress-hint");
  const closeBtn = document.getElementById("btn-android-pwa-progress-close");

  if (androidPwaProgressState_.done) {
    if (icoEl) {
      icoEl.textContent = "✅";
      icoEl.classList.add("is-done");
    }
    if (titleEl) {
      titleEl.textContent =
        dict.android_pwa_installed_title ||
        "Готово! Иконка Trade Control добавлена на рабочий стол";
    }
    if (fillEl) fillEl.style.width = "100%";
    if (hintEl) {
      hintEl.textContent =
        dict.android_pwa_installed_hint ||
        "Теперь вы можете запускать кассу прямо с рабочего стола.";
    }
    if (closeBtn) {
      closeBtn.textContent = dict.help_close || "Понятно";
      closeBtn.style.display = "block";
    }
  } else {
    const sec = Math.max(1, Number(androidPwaProgressState_.secLeft) || 1);
    const pct = Math.min(100, Math.max(0, Math.round(((10 - sec) / 10) * 100)));
    if (icoEl) {
      icoEl.textContent = "📲";
      icoEl.classList.remove("is-done");
    }
    if (titleEl) {
      titleEl.textContent = String(
        dict.android_pwa_installing_status ||
          "Создаём иконку на рабочем столе... {sec} сек",
      ).replace("{sec}", String(sec));
    }
    if (fillEl) fillEl.style.width = pct + "%";
    if (hintEl) {
      hintEl.textContent =
        dict.android_pwa_installing_hint ||
        "Пожалуйста, подождите и не закрывайте окно — иконка скоро появится";
    }
    if (closeBtn) closeBtn.style.display = "none";
  }
}

function closeAndroidPwaProgressModal_() {
  if (androidPwaProgressTimer_) {
    clearInterval(androidPwaProgressTimer_);
    androidPwaProgressTimer_ = null;
  }
  androidPwaProgressState_.open = false;
  const modalEl = document.getElementById("android-pwa-progress-modal");
  if (modalEl) modalEl.style.display = "none";
}
window.closeAndroidPwaProgressModal_ = closeAndroidPwaProgressModal_;

function startAndroidPwaInstallProgressModal_() {
  if (androidPwaProgressTimer_) {
    clearInterval(androidPwaProgressTimer_);
    androidPwaProgressTimer_ = null;
  }
  androidPwaProgressState_ = {
    open: true,
    done: false,
    secLeft: 10,
  };
  const modalEl = document.getElementById("android-pwa-progress-modal");
  if (modalEl) modalEl.style.display = "flex";
  renderAndroidPwaProgressModal_();

  androidPwaProgressTimer_ = setInterval(() => {
    androidPwaProgressState_.secLeft -= 1;
    if (androidPwaProgressState_.secLeft <= 0) {
      clearInterval(androidPwaProgressTimer_);
      androidPwaProgressTimer_ = null;
      androidPwaProgressState_.secLeft = 0;
      androidPwaProgressState_.done = true;
      window._staffAppInstalled = true;
      syncAndroidPwaInstallUi_();
    }
    renderAndroidPwaProgressModal_();
  }, 1000);
}

async function triggerInAppAndroidPwaInstall_() {
  const promptEv = deferredInstallPrompt_ || window._deferredInstallPrompt;
  const lang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const dict =
    (typeof translations !== "undefined" &&
      (translations[lang === "kz" ? "kz" : "ru"] || translations.ru)) ||
    {};

  if (promptEv && typeof promptEv.prompt === "function") {
    try {
      promptEv.prompt();
      const choice = await promptEv.userChoice;
      deferredInstallPrompt_ = null;
      window._deferredInstallPrompt = null;
      if (choice && choice.outcome === "accepted") {
        window._staffAppInstalled = true;
        if (typeof closeSettings === "function") closeSettings();
        syncAndroidPwaInstallUi_();
        startAndroidPwaInstallProgressModal_();
      } else {
        syncAndroidPwaInstallUi_();
      }
      return;
    } catch (e) {
      deferredInstallPrompt_ = null;
      window._deferredInstallPrompt = null;
      syncAndroidPwaInstallUi_();
    }
  }

  const hintTitle =
    dict.android_pwa_manual_hint_title || "Вывести иконку на рабочий стол";
  const hintText =
    dict.android_pwa_manual_hint_text ||
    "Нажмите ⋮ в правом верхнем углу браузера → «Установить приложение» (или «Добавить на главный экран»)";
  const okText = dict.help_close || "Понятно";

  if (typeof Swal !== "undefined" && Swal && typeof Swal.fire === "function") {
    const isLight =
      document.body && document.body.classList.contains("light-theme");
    Swal.fire({
      icon: "info",
      title: hintTitle,
      text: hintText,
      confirmButtonText: okText,
      confirmButtonColor: "#2ecc71",
      background: isLight ? "#ffffff" : "#1c1c1e",
      color: isLight ? "#000000" : "#ffffff",
    });
  } else {
    alert(hintText);
  }
}
window.triggerInAppAndroidPwaInstall_ = triggerInAppAndroidPwaInstall_;

window.addEventListener("beforeinstallprompt", function (ev) {
  ev.preventDefault();
  deferredInstallPrompt_ = ev;
  window._deferredInstallPrompt = ev;
  syncAndroidPwaInstallUi_();
});

window.addEventListener("appinstalled", function () {
  deferredInstallPrompt_ = null;
  window._deferredInstallPrompt = null;
  window._staffAppInstalled = true;
  syncAndroidPwaInstallUi_();
});

window._staffInstallState = {
  active: false,
  scenario: "none",
  storeName: "",
};

function hasSafariStepParam() {
  try {
    if (new URLSearchParams(window.location.search).get("step") === "safari") {
      return true;
    }
  } catch (e) {}
  return window._initialInstallStepParam === "safari";
}

function buildSafariStepCopyUrl() {
  try {
    const targetUrl = new URL(window.location.href);
    targetUrl.searchParams.set("step", "safari");
    return targetUrl.toString();
  } catch (e) {
    const raw = window.location.href;
    const hashIdx = raw.indexOf("#");
    const base = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw;
    const hash = hashIdx >= 0 ? raw.slice(hashIdx) : "";
    if (/[?&]step=safari(&|$)/i.test(base)) return raw;
    const sep = base.indexOf("?") === -1 ? "?" : "&";
    return base + sep + "step=safari" + hash;
  }
}

async function copyCurrentUrlOnInstallScreen(btnEl) {
  const url = buildSafariStepCopyUrl();
  let copied = false;
  try {
    if (
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(url);
      copied = true;
    }
  } catch (e) {}

  if (!copied) {
    try {
      const tmpArea = document.createElement("textarea");
      tmpArea.value = url;
      tmpArea.setAttribute("readonly", "");
      tmpArea.style.position = "fixed";
      tmpArea.style.top = "-9999px";
      tmpArea.style.left = "-9999px";
      document.body.appendChild(tmpArea);
      tmpArea.focus();
      tmpArea.select();
      tmpArea.setSelectionRange(0, tmpArea.value.length);
      copied = document.execCommand("copy");
      document.body.removeChild(tmpArea);
    } catch (e) {}
  }

  const dict = getStaffInstallDict();
  if (!copied) {
    try {
      window.prompt(dict.staff_inst_ios_copy_btn || "Скопировать ссылку", url);
    } catch (e) {}
    return;
  }

  if (window._staffInstallState) {
    window._staffInstallState.iosLinkCopied = true;
  }

  if (btnEl) {
    btnEl.textContent =
      dict.staff_inst_ios_copied_full ||
      "Ссылка скопирована! Откройте Safari и вставьте её";
    btnEl.classList.add("is-copied");
  }
}

function createIosQuickStepsCard(dict) {
  const card = document.createElement("div");
  card.className = "staff-install-ios-scheme";

  const activeStepNum =
    (window._staffInstallState && window._staffInstallState.activeIosStep) || "";

  const safariMatch = (navigator.userAgent || "").match(/Version\/(\d+)/i);
  const safariVersion = safariMatch ? parseInt(safariMatch[1], 10) : 0;
  const step1Text =
    safariVersion >= 26
      ? dict.staff_inst_ios_s2_step1_safari26 ||
        "Нажмите ⋯ внизу справа → «Поделиться» (или сразу значок «Поделиться», если он на панели)."
      : dict.staff_inst_ios_s2_step1 ||
        "Нажмите значок «Поделиться» на панели браузера.";

  const steps = [
    {
      num: "1",
      iconHtml:
        '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 15V3" />' +
        '<path d="M7.5 7.5 12 3l4.5 4.5" />' +
        '<path d="M5 10.5H4.5A1.5 1.5 0 0 0 3 12v7.5A1.5 1.5 0 0 0 4.5 21h15a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H19" />' +
        "</svg>",
      text: step1Text,
      iconModifier: "",
    },
    {
      num: "2",
      iconHtml:
        '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="3.5" y="3.5" width="17" height="17" rx="4" />' +
        '<path d="M12 8v8M8 12h8" />' +
        "</svg>",
      text:
        dict.staff_inst_ios_s2_step2 ||
        "Пролистайте вниз → «На экран „Домой“» → «Добавить».",
      iconModifier: "staff-install-ios-icon--done",
    },
  ];

  const selectStepRow = (targetRow, stepNum) => {
    const allRows = card.querySelectorAll(".staff-install-ios-row--clickable");
    allRows.forEach((el) => {
      const isTarget = el === targetRow;
      el.classList.toggle("is-active", isTarget);
      el.setAttribute("aria-pressed", isTarget ? "true" : "false");
    });
    if (window._staffInstallState) {
      window._staffInstallState.activeIosStep = stepNum;
    }
  };

  steps.forEach((step) => {
    const isInitialActive = activeStepNum === step.num;
    const row = document.createElement("div");
    row.className = isInitialActive
      ? "staff-install-ios-row staff-install-ios-row--clickable is-active"
      : "staff-install-ios-row staff-install-ios-row--clickable";
    row.setAttribute("role", "button");
    row.setAttribute("tabindex", "0");
    row.setAttribute("aria-pressed", isInitialActive ? "true" : "false");
    row.dataset.step = step.num;

    row.addEventListener("click", () => {
      selectStepRow(row, step.num);
    });
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectStepRow(row, step.num);
      }
    });

    const iconBox = document.createElement("div");
    iconBox.className = step.iconModifier
      ? "staff-install-ios-icon staff-install-ios-icon--lg " + step.iconModifier
      : "staff-install-ios-icon staff-install-ios-icon--lg";
    iconBox.setAttribute("aria-hidden", "true");
    iconBox.innerHTML = step.iconHtml;

    const textWrap = document.createElement("div");
    textWrap.className = "staff-install-ios-step-body";

    const numBadge = document.createElement("span");
    numBadge.className = "staff-install-step-num staff-install-ios-num";
    numBadge.textContent = step.num;

    const textEl = document.createElement("p");
    textEl.className = "staff-install-ios-step-text";
    textEl.textContent = step.text;

    textWrap.appendChild(numBadge);
    textWrap.appendChild(textEl);
    row.appendChild(iconBox);
    row.appendChild(textWrap);
    card.appendChild(row);
  });

  return card;
}

function detectStaffInstallEnv() {
  const ua = navigator.userAgent || navigator.vendor || window.opera || "";
  const maxTouch = Number(navigator.maxTouchPoints) || 0;
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (maxTouch > 1 && /Macintosh/i.test(ua));
  const isAndroid =
    /Android/i.test(ua) ||
    (!isIOS && maxTouch > 1 && /Linux/i.test(ua));
  const isMobile =
    /Android|iPhone|iPad|iPod/i.test(ua) ||
    (maxTouch > 1 && /Macintosh|Linux/i.test(ua));

  const isStandalone =
    (window.matchMedia &&
      window.matchMedia("(display-mode: standalone)").matches) ||
    window.navigator.standalone === true;

  let scenario = "none";
  if (isMobile && !isStandalone) {
    scenario = isIOS ? "ios" : "android";
  }

  return {
    isIOS,
    isAndroid,
    isMobile,
    isStandalone,
    scenario,
  };
}

function getStaffInstallDict() {
  const lang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  if (typeof translations !== "undefined" && translations) {
    return translations[lang] || translations.ru || {};
  }
  return {};
}

function syncStaffInstallLangButtons() {
  const lang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const ruBtn = document.getElementById("staff-install-lang-ru");
  const kzBtn = document.getElementById("staff-install-lang-kz");
  if (ruBtn) ruBtn.classList.toggle("active", lang !== "kz");
  if (kzBtn) kzBtn.classList.toggle("active", lang === "kz");
}

function syncStaffInstallThemeButton() {
  const btn = document.getElementById("staff-install-theme-btn");
  if (!btn) return;
  const isLight =
    document.body && document.body.classList.contains("light-theme");
  const dict = getStaffInstallDict();
  const label = dict.theme_toggle || "Смена темы";

  btn.innerHTML = isLight
    ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>'
    : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></svg>';
  btn.setAttribute("aria-label", label);
  btn.setAttribute("title", label);
  btn.setAttribute("aria-pressed", isLight ? "true" : "false");
}

window.toggleStaffInstallTheme = function () {
  if (typeof toggleTheme === "function") {
    toggleTheme();
  }
  syncStaffInstallThemeButton();
};

function createStaffInstallStepEl(numText, descText, imgSrc, isPortrait, tagText) {
  const stepEl = document.createElement("div");
  stepEl.className = "staff-install-step";

  if (tagText) {
    const tagEl = document.createElement("div");
    tagEl.className = "staff-install-step-tag";
    tagEl.textContent = tagText;
    stepEl.appendChild(tagEl);
  }

  const headEl = document.createElement("div");
  headEl.className = "staff-install-step-head";

  if (numText) {
    const numEl = document.createElement("span");
    numEl.className = "staff-install-step-num";
    numEl.textContent = numText;
    headEl.appendChild(numEl);
  }

  const textEl = document.createElement("p");
  textEl.className = "staff-install-text";
  textEl.textContent = descText;
  headEl.appendChild(textEl);

  stepEl.appendChild(headEl);

  if (imgSrc) {
    const imgWrap = document.createElement("div");
    imgWrap.className = "staff-install-img-wrap";
    const imgEl = document.createElement("img");
    imgEl.src = imgSrc;
    imgEl.alt = descText;
    imgEl.className = isPortrait
      ? "staff-install-img staff-install-img--portrait"
      : "staff-install-img";
    imgWrap.appendChild(imgEl);
    stepEl.appendChild(imgWrap);
  }

  return stepEl;
}

async function triggerAndroidInstallPrompt(btnEl) {
  const deferredPrompt = window._deferredInstallPrompt;
  if (!deferredPrompt || typeof deferredPrompt.prompt !== "function") {
    renderStaffInstallScreen();
    return;
  }
  if (btnEl) btnEl.disabled = true;
  try {
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    window._deferredInstallPrompt = null;
    if (choice && choice.outcome === "accepted") {
      showStaffInstalledSuccessScreen();
      return;
    }
  } catch (e) {
    window._deferredInstallPrompt = null;
  }
  if (btnEl) btnEl.disabled = false;
  renderStaffInstallScreen();
}

function renderStaffInstallScreen() {
  const state = window._staffInstallState || {};
  const dict = getStaffInstallDict();
  const storeEl = document.getElementById("staff-install-store");
  const badgeEl = document.getElementById("staff-install-badge");
  const titleEl = document.getElementById("staff-install-title");
  const bodyEl = document.getElementById("staff-install-body");

  syncStaffInstallLangButtons();
  syncStaffInstallThemeButton();

  if (storeEl) {
    if (state.storeName) {
      storeEl.textContent = state.storeName;
      storeEl.style.display = "block";
    } else {
      storeEl.textContent = "";
      storeEl.style.display = "none";
    }
  }

  const cardEl = document.querySelector("#staff-install-screen .staff-install-card");
  const scenario = state.scenario || "none";
  const isInstalledScenario = scenario === "installed";
  const wasSpoilerOpen = Boolean(
    scenario === "ios" &&
      state._preserveSpoiler &&
      bodyEl &&
      bodyEl.querySelector(".staff-install-spoiler[open]"),
  );
  if (state._preserveSpoiler) {
    state._preserveSpoiler = false;
  }

  if (window._staffInstallCopyResetTimer) {
    clearTimeout(window._staffInstallCopyResetTimer);
    window._staffInstallCopyResetTimer = null;
  }

  if (cardEl) {
    cardEl.classList.toggle("staff-install-card--success", isInstalledScenario);
    cardEl.classList.toggle("staff-install-card--ios", scenario === "ios");
  }

  if (!bodyEl || !titleEl) return;
  bodyEl.textContent = "";

  if (isInstalledScenario) {
    if (badgeEl) {
      badgeEl.style.display = "none";
    }
    const iconEl = document.createElement("div");
    iconEl.className = "staff-install-success-icon";
    iconEl.setAttribute("aria-hidden", "true");
    iconEl.textContent = "✓";

    titleEl.textContent =
      dict.staff_inst_done_title || "Иконка кассы установлена!";

    const descEl = document.createElement("p");
    descEl.className = "staff-install-success-desc";
    descEl.textContent =
      dict.staff_inst_done_desc ||
      "Закройте это окно и откройте Trade Control с главного экрана устройства.";

    const waitEl = document.createElement("p");
    waitEl.className = "staff-install-success-note";
    waitEl.textContent =
      dict.staff_inst_done_wait ||
      "Иконка появится на главном экране в течение 5–10 секунд.";

    bodyEl.appendChild(iconEl);
    bodyEl.appendChild(descEl);
    bodyEl.appendChild(waitEl);
    return;
  }

  if (badgeEl) {
    badgeEl.style.display = "inline-block";
    badgeEl.classList.remove("staff-install-badge--warn");
    badgeEl.textContent = dict.staff_inst_badge_ready || "Магазин подключён";
  }

  if (scenario === "ios") {
    const isThirdParty = isIosThirdPartyBrowser();
    const isRealSafari = isRealIosSafari();
    const manualConfirmed =
      Boolean(state.iosManualSafari) || isIosSafariConfirmedInSession();
    const showScreen2 =
      !isThirdParty &&
      (isRealSafari || hasSafariStepParam() || manualConfirmed);

    if (!showScreen2) {
      // ЭКРАН 1: Скопировать ссылку и открыть в Safari
      titleEl.textContent =
        dict.staff_inst_ios_s1_title || "Откройте ссылку в Safari";

      const subtitleEl = document.createElement("p");
      subtitleEl.className = "staff-install-ios-subtitle";
      subtitleEl.textContent =
        dict.staff_inst_ios_s1_subtitle ||
        "Для установки кассы на iPhone нужен браузер Safari.";
      bodyEl.appendChild(subtitleEl);

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = state.iosLinkCopied
        ? "staff-install-ios-copy-primary is-copied"
        : "staff-install-ios-copy-primary";
      copyBtn.textContent = state.iosLinkCopied
        ? dict.staff_inst_ios_copied_full ||
          "Ссылка скопирована! Откройте Safari и вставьте её"
        : dict.staff_inst_ios_copy_btn || "Скопировать ссылку";
      copyBtn.addEventListener("click", () => {
        copyCurrentUrlOnInstallScreen(copyBtn);
      });
      bodyEl.appendChild(copyBtn);

      if (!isThirdParty) {
        const alreadySafariBtn = document.createElement("button");
        alreadySafariBtn.type = "button";
        alreadySafariBtn.className = "staff-install-ios-safari-link";
        alreadySafariBtn.textContent =
          dict.staff_inst_ios_already_safari_btn || "Я уже в Safari →";
        alreadySafariBtn.addEventListener("click", () => {
          markIosSafariConfirmedInSession();
          if (window._staffInstallState) {
            window._staffInstallState.iosManualSafari = true;
          }
          renderStaffInstallScreen();
        });
        bodyEl.appendChild(alreadySafariBtn);
      }
    } else {
      // ЭКРАН 2: Добавить на экран Домой (2 чистых шага + кнопка продолжения в браузере)
      titleEl.textContent =
        dict.staff_inst_safari_title || "Выведите иконку кассы на экран";

      bodyEl.appendChild(createIosQuickStepsCard(dict));

      const noteEl = document.createElement("p");
      noteEl.className = "staff-install-note";
      noteEl.textContent =
        dict.staff_inst_safari_note ||
        "После этого открывайте кассу через иконку на рабочем столе";
      bodyEl.appendChild(noteEl);

      const openBrowserBtn = document.createElement("button");
      openBrowserBtn.type = "button";
      openBrowserBtn.className = "staff-install-ios-safari-link";
      openBrowserBtn.textContent =
        dict.staff_inst_ios_open_browser_btn ||
        "Открыть кассу сейчас (в браузере)";
      openBrowserBtn.addEventListener("click", () => {
        dismissIosInstallScreen();
      });
      bodyEl.appendChild(openBrowserBtn);
    }
  } else if (scenario === "android") {
    titleEl.textContent =
      dict.staff_inst_chrome_title || "Выведите иконку кассы на экран";

    if (window._deferredInstallPrompt) {
      const installBtn = document.createElement("button");
      installBtn.type = "button";
      installBtn.className = "staff-install-primary-btn";
      installBtn.textContent = dict.pwa_banner_install_btn || "Установить";
      installBtn.addEventListener("click", () => {
        triggerAndroidInstallPrompt(installBtn);
      });
      bodyEl.appendChild(installBtn);

      const hintEl = document.createElement("p");
      hintEl.className = "staff-install-text";
      hintEl.textContent =
        dict.staff_inst_chrome_prompt_desc ||
        "Нажмите кнопку, подтвердите «Установить» — иконка появится на главном экране через 5–10 секунд";
      bodyEl.appendChild(hintEl);
    } else {
      const fallbackCard = document.createElement("div");
      fallbackCard.className = "staff-install-ios-scheme";

      const row = document.createElement("div");
      row.className = "staff-install-ios-row";

      const iconBox = document.createElement("div");
      iconBox.className = "staff-install-ios-icon staff-install-ios-icon--lg";
      iconBox.setAttribute("aria-hidden", "true");
      iconBox.innerHTML =
        '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">' +
        '<circle cx="12" cy="5.5" r="2" />' +
        '<circle cx="12" cy="12" r="2" />' +
        '<circle cx="12" cy="18.5" r="2" />' +
        "</svg>";

      const hintText = document.createElement("p");
      hintText.className = "staff-install-ios-step-text";
      hintText.textContent =
        dict.staff_inst_android_short_hint ||
        "Нажмите ⋮ в углу → Установить приложение";

      row.appendChild(iconBox);
      row.appendChild(hintText);
      fallbackCard.appendChild(row);
      bodyEl.appendChild(fallbackCard);

      const noteEl = document.createElement("p");
      noteEl.className = "staff-install-note";
      noteEl.textContent =
        dict.staff_inst_safari_note ||
        "После этого открывайте кассу через иконку на рабочем столе";
      bodyEl.appendChild(noteEl);
    }
  }
}

function showStaffInstallScreen(scenario, storeName) {
  window._staffInstallState = {
    active: true,
    scenario: scenario || "none",
    storeName: String(storeName || "").trim(),
  };

  const joinScreen = document.getElementById("join-screen");
  const googleScreen = document.getElementById("google-screen");
  const pinScreen = document.getElementById("pin-screen");
  const installScreen = document.getElementById("staff-install-screen");

  if (joinScreen) joinScreen.style.display = "none";
  if (googleScreen) googleScreen.style.display = "none";
  if (pinScreen) pinScreen.style.display = "none";

  renderStaffInstallScreen();

  if (installScreen) {
    installScreen.style.display = "block";
    installScreen.scrollTop = 0;
  }
}

window.setStaffInstallLang = function (lang) {
  const safeLang = lang === "kz" ? "kz" : "ru";
  if (typeof window.applyLanguage === "function") {
    window.applyLanguage(safeLang);
  } else if (typeof applyLanguage === "function") {
    applyLanguage(safeLang);
  } else {
    currentLang = safeLang;
    window.safeLocalStorageSet("pos_lang", safeLang);
  }
  syncStaffInstallLangButtons();
  syncStaffInstallThemeButton();
  if (window._staffInstallState && window._staffInstallState.active) {
    window._staffInstallState._preserveSpoiler = true;
    renderStaffInstallScreen();
  }
};

window.onStaffInstallPromptReady = function () {
  if (window._deferredInstallPrompt) {
    deferredInstallPrompt_ = window._deferredInstallPrompt;
  }
  syncAndroidPwaInstallUi_();
  if (
    window._staffInstallState &&
    window._staffInstallState.active &&
    window._staffInstallState.scenario === "android"
  ) {
    renderStaffInstallScreen();
  }
};

function showStaffInstalledSuccessScreen() {
  const prevStoreName =
    (window._staffInstallState && window._staffInstallState.storeName) || "";
  showStaffInstallScreen("installed", prevStoreName);
}

window.onStaffAppInstalled = function () {
  deferredInstallPrompt_ = null;
  window._staffAppInstalled = true;
  syncAndroidPwaInstallUi_();
  if (window._staffInstallState && window._staffInstallState.active) {
    showStaffInstalledSuccessScreen();
  }
};

function showJoinLoadingState() {
  const joinScreen = document.getElementById("join-screen");
  const loadingBox = document.getElementById("join-loading-box");
  const errorBox = document.getElementById("join-error-box");
  const googleScreen = document.getElementById("google-screen");
  const pinScreen = document.getElementById("pin-screen");
  const installScreen = document.getElementById("staff-install-screen");

  if (window._staffInstallState) window._staffInstallState.active = false;
  if (installScreen) installScreen.style.display = "none";
  if (googleScreen) googleScreen.style.display = "none";
  if (pinScreen) pinScreen.style.display = "none";
  if (joinScreen) joinScreen.style.display = "flex";
  if (loadingBox) loadingBox.style.display = "flex";
  if (errorBox) errorBox.style.display = "none";
}

function clearStaffBindingAndReloadToGoogle() {
  if (typeof window.clearAllStoreBindingData === "function") {
    window.clearAllStoreBindingData();
  }

  const cleanUrl =
    window.location.origin && window.location.origin !== "null"
      ? window.location.origin + window.location.pathname
      : window.location.href.split("?")[0].split("#")[0];
  window.location.replace(cleanUrl);
}

function exitJoinScreenToFallback() {
  window._pendingJoinKey = "";
  if (window._staffInstallState) window._staffInstallState.active = false;
  if (document.documentElement) {
    document.documentElement.classList.remove("is-joining");
  }
  const joinScreen = document.getElementById("join-screen");
  const googleScreen = document.getElementById("google-screen");
  const pinScreen = document.getElementById("pin-screen");
  const installScreen = document.getElementById("staff-install-screen");
  if (joinScreen) joinScreen.style.display = "none";
  if (installScreen) installScreen.style.display = "none";

  const savedKey =
    localStorage.getItem("CLIENT_API_KEY") ||
    (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "");
  if (savedKey) {
    if (window.location.search) {
      try {
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
      } catch (e) {}
    }
    if (googleScreen) googleScreen.style.display = "none";
    if (pinScreen) pinScreen.style.display = "flex";
    syncPinDefaultHint_();
    checkBlockTimer();
  } else {
    clearStaffBindingAndReloadToGoogle();
  }
}

function showJoinErrorState(titleKey, descKey, options = {}) {
  const dict =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const joinScreen = document.getElementById("join-screen");
  const loadingBox = document.getElementById("join-loading-box");
  const errorBox = document.getElementById("join-error-box");
  const iconEl = document.getElementById("join-error-icon");
  const titleEl = document.getElementById("join-error-title");
  const descEl = document.getElementById("join-error-desc");
  const actionsEl = document.getElementById("join-error-actions");

  if (joinScreen) joinScreen.style.display = "flex";
  if (loadingBox) loadingBox.style.display = "none";
  if (errorBox) errorBox.style.display = "flex";

  if (iconEl) iconEl.textContent = options.icon || "⚠️";
  if (titleEl) {
    titleEl.setAttribute("data-i18n", titleKey);
    titleEl.textContent = dict[titleKey] || "";
  }
  if (descEl) {
    descEl.setAttribute("data-i18n", descKey);
    descEl.textContent = dict[descKey] || "";
  }

  if (actionsEl) {
    actionsEl.textContent = "";
    if (options.retryKey || typeof options.onRetry === "function") {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "join-btn join-btn--primary";
      retryBtn.setAttribute("data-i18n", "join_btn_retry");
      retryBtn.textContent = dict.join_btn_retry || "Повторить";
      retryBtn.addEventListener("click", () => {
        if (typeof options.onRetry === "function") {
          options.onRetry();
        } else {
          handleJoinLinkOnStartup(options.retryKey);
        }
      });
      actionsEl.appendChild(retryBtn);
    }

    const forceGoogleOnly = Boolean(options.forceGoogleOnly);
    const hasBoundStore =
      !forceGoogleOnly &&
      Boolean(
        localStorage.getItem("CLIENT_API_KEY") ||
          (typeof CLIENT_API_KEY !== "undefined" && CLIENT_API_KEY),
      );
    const backBtnKey = hasBoundStore ? "join_btn_go_pin" : "join_btn_go_google";
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className =
      options.retryKey || typeof options.onRetry === "function"
        ? "join-btn join-btn--secondary"
        : "join-btn join-btn--primary";
    backBtn.setAttribute("data-i18n", backBtnKey);
    backBtn.textContent =
      dict[backBtnKey] ||
      (hasBoundStore
        ? "Перейти ко входу по PIN"
        : "Войти через Google (для владельца)");
    backBtn.addEventListener(
      "click",
      forceGoogleOnly
        ? clearStaffBindingAndReloadToGoogle
        : exitJoinScreenToFallback,
    );
    actionsEl.appendChild(backBtn);
  }
}

function clearStaleCachesOnTenantSwitch() {
  resetPosSessionWorkspace_();
  const staleKeys = [
    "session_token",
    "DRIVE_DATA",
    "offline_user",
    "offline_pin",
    "offline_pins_map",
    "user_role",
    "user_uid",
    "db_cache",
    "db_timestamp",
    "db_catalog_sig",
    "kaspiTemplatesCache",
    "suppliersCache",
    "suppliers_cache",
    "staff_cache",
    "pos_fails",
    "pos_block",
    "pos_block_source",
    "pos_pin_logged_in_once",
    "pos_show_default_pin_hint",
  ];
  staleKeys.forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  });
  try {
    Object.keys(localStorage).forEach((k) => {
      if (
        k.startsWith("report_") ||
        k.startsWith("totals_cache_") ||
        k.startsWith("shift_totals_")
      ) {
        localStorage.removeItem(k);
      }
    });
  } catch (e) {}
  failedAttempts = 0;
  blockUntil = 0;
  window._staffJoinKeyEpoch = (window._staffJoinKeyEpoch || 0) + 1;
  window._userSessionEpoch = (window._userSessionEpoch || 0) + 1;
  window._reportRenderSeq = (window._reportRenderSeq || 0) + 1;
  if (typeof abortPosDataLoad_ === "function") {
    abortPosDataLoad_();
  }
  if (typeof resetItemLongPressState_ === "function") {
    resetItemLongPressState_();
  }
  if (typeof abortTodayReportPreload_ === "function") {
    abortTodayReportPreload_();
  }
  const catalogElClear = document.getElementById("catalog");
  if (catalogElClear) catalogElClear.innerHTML = "";
  window._activeShiftTotalsRam = null;
  window._lastTodayReportPreloadAt = 0;
  window._lastTodayReportPreloadScope = "";
  window._currentStaffJoinKey = "";
  window._currentStaffJoinKeyApiKey = "";
  window._lastSyncWarning = null;
  if (typeof window.resetDriveBaseCache === "function") {
    window.resetDriveBaseCache();
  }
  if (typeof resetReportModalDom_ === "function") {
    resetReportModalDom_(true);
  }
  if (typeof renderBottomTotalsDom_ === "function") {
    renderBottomTotalsDom_(createEmptyTotalsObj_());
  }
}

async function handleJoinLinkOnStartup(joinKey) {
  const cleanKey = String(joinKey || "").trim();
  if (!cleanKey) {
    exitJoinScreenToFallback();
    return;
  }

  // Мгновенный старт из локального кэша: если ?k= совпадает с уже привязанным STAFF_JOIN_KEY
  // и CLIENT_API_KEY уже есть, не блокируем запуск сетевым запросом resolveJoinKey
  let savedApiKey = "";
  try {
    savedApiKey = String(
      localStorage.getItem("CLIENT_API_KEY") ||
        (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
    ).trim();
  } catch (e) {
    savedApiKey =
      typeof CLIENT_API_KEY !== "undefined"
        ? String(CLIENT_API_KEY).trim()
        : "";
  }
  const savedJoinKey =
    typeof window.getStaffJoinKey === "function"
      ? window.getStaffJoinKey()
      : "";

  if (savedApiKey && savedJoinKey && savedJoinKey === cleanKey) {
    CLIENT_API_KEY = savedApiKey;
    window._pendingJoinKey = "";

    const installEnv = detectStaffInstallEnv();
    if (installEnv.isStandalone && window.location.search) {
      try {
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
      } catch (e) {}
    }

    if (document.documentElement) {
      document.documentElement.classList.remove("is-joining");
    }

    const joinScreen = document.getElementById("join-screen");
    const googleScreen = document.getElementById("google-screen");
    const pinScreen = document.getElementById("pin-screen");
    const installScreen = document.getElementById("staff-install-screen");
    if (window._staffInstallState) window._staffInstallState.active = false;
    if (installScreen) installScreen.style.display = "none";
    if (joinScreen) joinScreen.style.display = "none";
    if (googleScreen) googleScreen.style.display = "none";
    if (pinScreen) pinScreen.style.display = "flex";

    syncPinDefaultHint_();
    checkBlockTimer();
    displayAppVersion();
    // Тихая фоновая проверка/обновление ключа (при офлайне или таймауте просто продолжаем на кэше)
    validateBoundStaffJoinKeyOnStartup();
    return;
  }

  showJoinLoadingState();

  if (!navigator.onLine) {
    showJoinErrorState("join_net_err_title", "join_net_err_desc", {
      icon: "📡",
      retryKey: cleanKey,
    });
    return;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "resolveJoinKey",
        k: cleanKey,
      }),
      redirect: "follow",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    const text = await response.text();
    if (text.trim().startsWith("<")) {
      throw new Error("SERVER_HTML");
    }

    const data = JSON.parse(text);

    if (data && data.success && data.api_key) {
      const nextApiKey = String(data.api_key).trim();
      let prevApiKey = "";
      try {
        prevApiKey = String(
          localStorage.getItem("CLIENT_API_KEY") ||
            (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
        ).trim();
      } catch (e) {
        prevApiKey =
          typeof CLIENT_API_KEY !== "undefined"
            ? String(CLIENT_API_KEY).trim()
            : "";
      }

      if (prevApiKey && prevApiKey !== nextApiKey) {
        clearStaleCachesOnTenantSwitch();
      }

      window.safeLocalStorageSet("CLIENT_API_KEY", nextApiKey, {
        critical: true,
      });
      window.safeLocalStorageSet("STAFF_JOIN_KEY", cleanKey, {
        critical: true,
      });
      CLIENT_API_KEY = nextApiKey;
      window._pendingJoinKey = "";

      // Очищаем адресную строку только в установленном ярлыке (standalone),
      // а в обычном браузере оставляем ?k=... для корректного «На экран "Домой"»
      const installEnv = detectStaffInstallEnv();
      if (installEnv.isStandalone && window.location.search) {
        try {
          window.history.replaceState(
            {},
            document.title,
            window.location.pathname,
          );
        } catch (e) {}
      }

      if (document.documentElement) {
        document.documentElement.classList.remove("is-joining");
      }

      // На мобильных устройствах вне режима PWA строго требуем установку ярлыка до #pin-screen
      if (shouldRequirePwaInstallScreen()) {
        showStaffInstallScreen(installEnv.scenario, data.store_name || "");
        displayAppVersion();
        return;
      }

      const joinScreen = document.getElementById("join-screen");
      const googleScreen = document.getElementById("google-screen");
      const pinScreen = document.getElementById("pin-screen");
      const installScreen = document.getElementById("staff-install-screen");
      if (window._staffInstallState) window._staffInstallState.active = false;
      if (installScreen) installScreen.style.display = "none";
      if (joinScreen) joinScreen.style.display = "none";
      if (googleScreen) googleScreen.style.display = "none";
      if (pinScreen) pinScreen.style.display = "flex";

      syncPinDefaultHint_();
      checkBlockTimer();
      displayAppVersion();
      return;
    }

    if (data && data.error === "TENANT_BLOCKED") {
      window.clearAllStoreBindingData();
      showJoinErrorState("join_blocked_title", "join_blocked_desc", {
        icon: "🚫",
        forceGoogleOnly: true,
      });
      return;
    }

    window.clearAllStoreBindingData();
    showJoinErrorState("staff_key_revoked_title", "staff_key_revoked_desc", {
      icon: "🔒",
      forceGoogleOnly: true,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    console.error("Ошибка подключения по ссылке магазина:", err);
    showJoinErrorState("join_net_err_title", "join_net_err_desc", {
      icon: "📡",
      retryKey: cleanKey,
    });
  }
}

async function validateBoundStaffJoinKeyOnStartup() {
  const staffJk = window.getStaffJoinKey();
  if (!staffJk || !navigator.onLine) return;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "resolveJoinKey",
        k: staffJk,
      }),
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    const text = await response.text();
    if (text.trim().startsWith("<")) return;
    const data = JSON.parse(text);
    if (
      data &&
      data.success === false &&
      (data.error === "INVALID_JOIN_KEY" || data.error === "TENANT_BLOCKED")
    ) {
      window.handleStaffKeyRevoked(data.message);
      return;
    }
    if (data && data.success && data.api_key) {
      const nextApiKey = String(data.api_key).trim();
      let prevApiKey = "";
      try {
        prevApiKey = String(
          localStorage.getItem("CLIENT_API_KEY") ||
            (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
        ).trim();
      } catch (e) {
        prevApiKey =
          typeof CLIENT_API_KEY !== "undefined"
            ? String(CLIENT_API_KEY).trim()
            : "";
      }
      if (nextApiKey && nextApiKey !== prevApiKey) {
        if (prevApiKey) {
          clearStaleCachesOnTenantSwitch();
        }
        window.safeLocalStorageSet("CLIENT_API_KEY", nextApiKey, {
          critical: true,
        });
        CLIENT_API_KEY = nextApiKey;
      }
    }
  } catch (e) {
    clearTimeout(timeoutId);
  }
}

async function handleStoreKeyOnStartup(storeKey) {
  const cleanKey = String(storeKey || "").trim();
  const installEnv = detectStaffInstallEnv();
  const isStandalone = Boolean(installEnv.isStandalone);

  if (!cleanKey) {
    window._pendingStoreKey = "";
    if (document.documentElement) {
      document.documentElement.classList.remove("is-joining");
    }
    exitJoinScreenToFallback();
    return;
  }

  let prevApiKey = "";
  try {
    prevApiKey = String(
      localStorage.getItem("CLIENT_API_KEY") ||
        (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
    ).trim();
  } catch (e) {
    prevApiKey =
      typeof CLIENT_API_KEY !== "undefined"
        ? String(CLIENT_API_KEY).trim()
        : "";
  }

  // Standalone PWA:
  // 1) если CLIENT_API_KEY уже есть — игнорируем ?s= из ярлыка, стираем query и запускаемся как обычно;
  // 2) если CLIENT_API_KEY пуст и ?s= в pos_unlinked_keys — игнорируем ?s=, стираем query и открываем #google-screen.
  if (isStandalone) {
    if (prevApiKey) {
      window._pendingStoreKey = "";
      CLIENT_API_KEY = prevApiKey;
      try {
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
      } catch (e) {}
      if (document.documentElement) {
        document.documentElement.classList.remove("is-joining");
      }
      const joinScreen = document.getElementById("join-screen");
      const googleScreen = document.getElementById("google-screen");
      const pinScreen = document.getElementById("pin-screen");
      const installScreen = document.getElementById("staff-install-screen");
      if (window._staffInstallState) window._staffInstallState.active = false;
      if (installScreen) installScreen.style.display = "none";
      if (joinScreen) joinScreen.style.display = "none";
      if (googleScreen) googleScreen.style.display = "none";
      if (pinScreen) pinScreen.style.display = "flex";
      syncPinDefaultHint_();
      checkBlockTimer();
      displayAppVersion();
      validateBoundStaffJoinKeyOnStartup();
      validateBoundClientApiKeyOnStartup();
      return;
    }
    if (isStoreKeyUnlinked_(cleanKey)) {
      window._pendingStoreKey = "";
      try {
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
      } catch (e) {}
      if (document.documentElement) {
        document.documentElement.classList.remove("is-joining");
        document.documentElement.classList.remove("has-saved-store");
      }
      const joinScreen = document.getElementById("join-screen");
      const googleScreen = document.getElementById("google-screen");
      const pinScreen = document.getElementById("pin-screen");
      const installScreen = document.getElementById("staff-install-screen");
      if (window._staffInstallState) window._staffInstallState.active = false;
      if (installScreen) installScreen.style.display = "none";
      if (joinScreen) joinScreen.style.display = "none";
      if (pinScreen) pinScreen.style.display = "none";
      if (googleScreen) googleScreen.style.display = "flex";
      if (typeof syncGoogleScreenControls_ === "function") {
        syncGoogleScreenControls_();
      }
      renderGoogleScreenNotice_();
      displayAppVersion();
      return;
    }
  }

  showJoinLoadingState();

  if (!navigator.onLine) {
    showJoinErrorState("join_net_err_title", "join_net_err_desc", {
      icon: "📡",
      onRetry: () => handleStoreKeyOnStartup(cleanKey),
    });
    return;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "checkLicense",
        api_key: cleanKey,
      }),
      redirect: "follow",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    const text = await response.text();
    if (!text || text.trim().startsWith("<")) {
      throw new Error("SERVER_HTML");
    }

    const data = JSON.parse(text);
    const isValid = Boolean(
      data &&
        (data.status === "success" || data.success === true) &&
        data.subscription === "active",
    );

    if (isValid) {
      window._pendingStoreKey = "";
      removeUnlinkedStoreKey_(cleanKey);

      try {
        localStorage.removeItem("STAFF_JOIN_KEY");
      } catch (e) {}

      const isDifferentStore = Boolean(prevApiKey && prevApiKey !== cleanKey);
      if (isDifferentStore) {
        clearStaleCachesOnTenantSwitch();
      }

      window._staffJoinKeyEpoch = (window._staffJoinKeyEpoch || 0) + 1;
      window._currentStaffJoinKey = "";
      window._currentStaffJoinKeyApiKey = "";
      window.safeLocalStorageSet("CLIENT_API_KEY", cleanKey, {
        critical: true,
      });
      CLIENT_API_KEY = cleanKey;

      if (data.has_default_pin === true) {
        window.safeLocalStorageSet("pos_show_default_pin_hint", "1");
        if (!prevApiKey || isDifferentStore) {
          try {
            localStorage.removeItem("pos_pin_logged_in_once");
          } catch (e) {}
        }
      } else {
        try {
          localStorage.removeItem("pos_show_default_pin_hint");
        } catch (e) {}
      }

      if (document.documentElement) {
        document.documentElement.classList.remove("is-joining");
      }

      if (isStandalone) {
        try {
          window.history.replaceState(
            {},
            document.title,
            window.location.pathname,
          );
        } catch (e) {}
        const joinScreen = document.getElementById("join-screen");
        const googleScreen = document.getElementById("google-screen");
        const pinScreen = document.getElementById("pin-screen");
        const installScreen = document.getElementById("staff-install-screen");
        if (window._staffInstallState) window._staffInstallState.active = false;
        if (installScreen) installScreen.style.display = "none";
        if (joinScreen) joinScreen.style.display = "none";
        if (googleScreen) googleScreen.style.display = "none";
        if (pinScreen) pinScreen.style.display = "flex";
        syncPinDefaultHint_();
        checkBlockTimer();
        displayAppVersion();
        return;
      }

      // Явный возврат из Установщика в обычном браузере (!isStandalone):
      // сбрасываем сессионный флаг скрытия, чтобы на мобильном всегда показать #staff-install-screen
      window._iosInstallDismissedRam = false;
      try {
        sessionStorage.removeItem(IOS_INSTALL_DISMISSED_KEY);
      } catch (e) {}

      if (shouldRequirePwaInstallScreen()) {
        // Оставляем ?s=&lang=&theme= в адресной строке для добавления на экран «Домой»
        showStaffInstallScreen(installEnv.scenario, data.store_name || "");
        displayAppVersion();
        return;
      }

      // На ПК стираем ?s= и сразу открываем #pin-screen
      try {
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
      } catch (e) {}

      const joinScreen = document.getElementById("join-screen");
      const googleScreen = document.getElementById("google-screen");
      const pinScreen = document.getElementById("pin-screen");
      const installScreen = document.getElementById("staff-install-screen");
      if (window._staffInstallState) window._staffInstallState.active = false;
      if (installScreen) installScreen.style.display = "none";
      if (joinScreen) joinScreen.style.display = "none";
      if (googleScreen) googleScreen.style.display = "none";
      if (pinScreen) pinScreen.style.display = "flex";
      syncPinDefaultHint_();
      checkBlockTimer();
      displayAppVersion();
      return;
    }

    const errCombined = String(
      ((data && data.error) || "") + " " + ((data && data.message) || ""),
    );
    window._pendingStoreKey = "";
    if (document.documentElement) {
      document.documentElement.classList.remove("is-joining");
    }

    if (/\bTENANT_BLOCKED\b/i.test(errCombined)) {
      window.handleInvalidStoreBinding("auth_blocked");
      return;
    }

    // Ключ невалиден или база удалена
    if (isStandalone) {
      addUnlinkedStoreKey_(cleanKey);
    }
    window.handleInvalidStoreBinding("auth_notice_invalid_binding");
  } catch (err) {
    clearTimeout(timeoutId);
    console.error("Ошибка проверки ключа магазина (?s=):", err);
    showJoinErrorState("join_net_err_title", "join_net_err_desc", {
      icon: "📡",
      onRetry: () => handleStoreKeyOnStartup(cleanKey),
    });
  }
}

async function validateBoundClientApiKeyOnStartup() {
  // Устройства сотрудников проверяются через validateBoundStaffJoinKeyOnStartup
  if (window.getStaffJoinKey() || !navigator.onLine) return;
  let activeApiKey = "";
  try {
    activeApiKey = String(
      localStorage.getItem("CLIENT_API_KEY") ||
        (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
    ).trim();
  } catch (e) {
    activeApiKey =
      typeof CLIENT_API_KEY !== "undefined"
        ? String(CLIENT_API_KEY).trim()
        : "";
  }
  if (!activeApiKey) return;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "checkLicense",
        api_key: activeApiKey,
      }),
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    const text = await response.text();
    if (!text || text.trim().startsWith("<")) return;
    const data = JSON.parse(text);
    if (isInvalidStoreBindingError_(data)) {
      window.handleInvalidStoreBinding("auth_notice_invalid_binding");
    } else if (
      data &&
      (data.status === "success" || data.success === true) &&
      data.has_default_pin !== true
    ) {
      try {
        localStorage.removeItem("pos_show_default_pin_hint");
      } catch (e) {}
      if (typeof syncPinDefaultHint_ === "function") syncPinDefaultHint_();
    }
  } catch (e) {
    clearTimeout(timeoutId);
  }
}

let _appStartupExecuted = false;
function runAppStartup_() {
  if (_appStartupExecuted) return;
  _appStartupExecuted = true;

  displayAppVersion();
  checkBlockTimer();
  applyLanguage(currentLang);
  if (!window.tokenClient && typeof initGoogleAuth === "function") {
    initGoogleAuth();
  }

  // 1. Возврат из POS Installer с переключением на другой Google-аккаунт (?switch_account=...)
  //    Обрабатываем СТРОГО ДО shouldRequirePwaInstallScreen(), чтобы на iOS не перехватывал экран иконки
  //    (только если нет ?s=, который теперь является основным способом возврата из Установщика)
  const hasPendingStoreKeyOnLoad = Boolean(
    String(
      window._pendingStoreKey ||
        new URLSearchParams(window.location.search).get("s") ||
        "",
    ).trim(),
  );
  const switchAccEmail = hasPendingStoreKeyOnLoad
    ? ""
    : String(
        window._pendingSwitchAccountEmail ||
          new URLSearchParams(window.location.search).get("switch_account") ||
          "",
      )
        .trim()
        .toLowerCase();
  if (switchAccEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(switchAccEmail)) {
    window._pendingSwitchAccountEmail = "";
    if (typeof window.clearAllStoreBindingData === "function") {
      window.clearAllStoreBindingData();
    }
    disableGoogleAutoSelectSafe_();
    window._pendingLoginHintEmail = switchAccEmail;
    try {
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (e) {}
    const installScreen = document.getElementById("staff-install-screen");
    const joinScreen = document.getElementById("join-screen");
    const pinScreen = document.getElementById("pin-screen");
    const googleScreen = document.getElementById("google-screen");
    if (installScreen) installScreen.style.display = "none";
    if (joinScreen) joinScreen.style.display = "none";
    if (pinScreen) pinScreen.style.display = "none";
    if (googleScreen) googleScreen.style.display = "flex";
    if (document.documentElement) {
      document.documentElement.classList.remove("has-saved-store");
    }
    window.setGoogleScreenNotice_(
      "auth_notice_switch_account",
      { email: switchAccEmail },
      "info",
    );
    syncGoogleScreenControls_();
    setTimeout(displayAppVersion, 500);
    return;
  }

  // Восстановление отложенного уведомления на #google-screen (после перезагрузки при автосбросе)
  try {
    const rawSavedNotice = sessionStorage.getItem(
      GOOGLE_SCREEN_NOTICE_SESSION_KEY,
    );
    if (rawSavedNotice) {
      sessionStorage.removeItem(GOOGLE_SCREEN_NOTICE_SESSION_KEY);
      const parsedNotice = JSON.parse(rawSavedNotice);
      if (parsedNotice && parsedNotice.key) {
        window.setGoogleScreenNotice_(
          parsedNotice.key,
          parsedNotice.params || null,
          parsedNotice.tone || "warn",
        );
      }
    }
  } catch (e) {}

  // === ИСТИННЫЙ SAAS: ПРОВЕРКА ССЫЛКИ МАГАЗИНА, КЛЮЧА ИЗ УСТАНОВЩИКА (?s=) ИЛИ ЛОКАЛЬНОГО КЛЮЧА ===
  if (window._pendingJoinKey) {
    handleJoinLinkOnStartup(window._pendingJoinKey);
  } else if (window._pendingStoreKey) {
    handleStoreKeyOnStartup(window._pendingStoreKey);
  } else if (CLIENT_API_KEY) {
    if (shouldRequirePwaInstallScreen()) {
      const installEnv = detectStaffInstallEnv();
      showStaffInstallScreen(installEnv.scenario, "");
    } else {
      // Если ключ уже есть в памяти телефона, пропускаем Google и сразу показываем ПИН-код
      document.getElementById("google-screen").style.display = "none";
      document.getElementById("pin-screen").style.display = "flex";
      syncPinDefaultHint_();
    }
    // Тихая проверка актуальности привязки: для сотрудников по JoinKey, для владельцев по api_key
    validateBoundStaffJoinKeyOnStartup();
    validateBoundClientApiKeyOnStartup();
  } else {
    // Если ключа нет, требуем вход через Google
    document.getElementById("google-screen").style.display = "flex";
    document.getElementById("pin-screen").style.display = "none";
    if (typeof syncGoogleScreenControls_ === "function") {
      syncGoogleScreenControls_();
    }
    renderGoogleScreenNotice_();
  }
  if (document.documentElement) {
    document.documentElement.classList.remove("has-saved-store");
  }
  if (!currentUser) {
    setPosAuthLocked_(true);
    clearPosCartDraftStorage_();
  }
  setTimeout(displayAppVersion, 500);
  if (currentUser) {
    load();
  }

  // === НАЧАЛО: ФИКС ДЛЯ КЛАВИАТУРЫ iOS SAFARI / CHROME / ЯНДЕКС (УМНЫЙ ФОКУС) ===
  if (window.visualViewport) {
    // Динамически отслеживаем базовую высоту видимой области, чтобы адресная строка не ломала 100dvh
    let baseHeight = Math.max(
      window.innerHeight || 0,
      window.visualViewport.height || 0,
    );
    let wasKeyboardOpen = false;

    const syncViewportLayout = () => {
      const currentHeight = window.visualViewport.height || window.innerHeight;
      const layoutHeight = window.innerHeight || currentHeight;
      const csEl = document.getElementById("cs");

      if (layoutHeight > baseHeight) {
        baseHeight = layoutHeight;
      }

      // Клавиатура считается открытой, если visualViewport заметно сжался (более 25% или > 150px)
      const isKeyboardOpen =
        baseHeight > 0 &&
        currentHeight < baseHeight * 0.75 &&
        baseHeight - currentHeight > 140;

      if (isKeyboardOpen) {
        document.body.style.height = currentHeight + "px";
        document.body.classList.add("keyboard-open");
        if (csEl) csEl.style.maxHeight = "65%";
        wasKeyboardOpen = true;
        window.scrollTo(0, 0);
      } else {
        // Клавиатура скрыта — возвращаем управление CSS 100dvh, чтобы адресная строка браузера работала корректно
        document.body.style.height = "";
        document.body.classList.remove("keyboard-open");
        if (csEl) csEl.style.maxHeight = "";
        baseHeight = Math.max(layoutHeight, currentHeight);
        if (wasKeyboardOpen) {
          wasKeyboardOpen = false;
          window.scrollTo(0, 0);
        }
      }
    };

    window.visualViewport.addEventListener("resize", syncViewportLayout);
    window.addEventListener("orientationchange", () => {
      setTimeout(() => {
        baseHeight = Math.max(
          window.innerHeight || 0,
          (window.visualViewport && window.visualViewport.height) || 0,
        );
        syncViewportLayout();
      }, 250);
    });
  }
  // === КОНЕЦ ФИКСА ===
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", runAppStartup_, { once: true });
} else {
  setTimeout(runAppStartup_, 0);
}

window.addEventListener("pageshow", (ev) => {
  if (ev && ev.persisted && !currentUser) {
    setPosAuthLocked_(true);
    resetPosSessionWorkspace_();
  }
});

let selectedItemId = null,
  tempBase64 = null;

function showPhotoNotice(icon, textKey, detailText = "") {
  const dict = translations[currentLang] || translations.ru || {};
  const baseText = dict[textKey] || "";
  const message = detailText ? `${baseText}: ${detailText}` : baseText;
  if (typeof Swal !== "undefined" && Swal && typeof Swal.fire === "function") {
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: icon,
      title: message,
      showConfirmButton: false,
      timer: icon === "error" || icon === "info" ? 5000 : 3500,
      timerProgressBar: true,
      background: "var(--bg-modal)",
      color: "var(--text-main)",
    });
  } else if (message) {
    alert(message);
  }
}

window.buildInstallerLaunchUrl = function (optionsOrExpectedEmail) {
  const baseUrl =
    typeof INSTALLER_URL !== "undefined"
      ? String(INSTALLER_URL || "").trim()
      : "";
  if (!baseUrl) return "";
  let savedLang = "ru";
  try {
    savedLang = localStorage.getItem("pos_lang") || "ru";
  } catch (e) {}
  const activeLang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    savedLang;
  const lang = activeLang === "kz" ? "kz" : "ru";
  const theme =
    typeof window.getCurrentPosTheme === "function"
      ? window.getCurrentPosTheme()
      : document.body && document.body.classList.contains("light-theme")
        ? "light"
        : "dark";

  const opts =
    optionsOrExpectedEmail && typeof optionsOrExpectedEmail === "object"
      ? optionsOrExpectedEmail
      : { expectedEmail: optionsOrExpectedEmail || "" };
  const rawFlow = String(opts.flow || "").trim().toLowerCase();
  const flow =
    rawFlow === "new" || rawFlow === "install" || rawFlow === "manage"
      ? rawFlow
      : window._setupEmail
        ? "install"
        : "manage";

  // Первичный переход идёт напрямую на чистый INSTALLER_URL (без AccountChooser и authuser)
  let url =
    baseUrl +
    (baseUrl.indexOf("?") === -1 ? "?" : "&") +
    "flow=" +
    encodeURIComponent(flow) +
    "&lang=" +
    encodeURIComponent(lang) +
    "&theme=" +
    encodeURIComponent(theme);

  if (flow === "new") {
    return url;
  }

  const rawExpected = String(
    opts.expectedEmail ||
      (flow === "install"
        ? window._setupEmail || ""
        : typeof getTenantGoogleEmail_ === "function"
          ? getTenantGoogleEmail_()
          : "") ||
      "",
  )
    .trim()
    .toLowerCase();
  if (rawExpected && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawExpected)) {
    url += "&expectedEmail=" + encodeURIComponent(rawExpected);
  }

  if (flow === "install") {
    const rawHandoff = String(
      opts.handoffToken || window._setupHandoffToken || "",
    ).trim();
    if (/^[A-Za-z0-9_-]{16,64}$/.test(rawHandoff)) {
      url += "&h=" + encodeURIComponent(rawHandoff);
    }
  }
  return url;
};

window.openPosInstallerWindow = function () {
  const url = window.buildInstallerLaunchUrl({ flow: "manage" });
  if (!url) return;
  window.open(url, "_blank", "noopener,noreferrer");
};

window.renderSettingsBgSyncStatus = function () {
  const groupEl = document.getElementById("settings-bg-sync-group");
  const dotEl = document.getElementById("bg-sync-status-dot");
  const textEl = document.getElementById("bg-sync-status-text");
  const subEl = document.getElementById("bg-sync-status-sub");
  const openBtn = document.getElementById("btn-open-installer-settings");
  if (!groupEl || !dotEl || !textEl) return;

  if (!isCurrentUserManager()) {
    groupEl.style.display = "none";
    return;
  }

  const installerUrl = window.buildInstallerLaunchUrl({ flow: "manage" });
  groupEl.style.display = "block";
  if (openBtn) openBtn.style.display = installerUrl ? "flex" : "none";

  const dict =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const sw = window._lastSyncWarning || null;
  const kaspi = sw && sw.kaspi ? sw.kaspi : null;

  let tone = "idle";
  let mainText = dict.bg_sync_status_loading || "Статус обновляется...";
  let subText = "";

  if (kaspi) {
    if (kaspi.status === "auth_error") {
      tone = "err";
      mainText = dict.bg_sync_status_kaspi_auth_err || "Ошибка токена Kaspi (401)";
      const cabs = (Array.isArray(kaspi.failed_cabinets) ? kaspi.failed_cabinets : [])
        .map((c) => (c && (c.name || c.id)) || "")
        .filter(Boolean)
        .join(", ");
      subText = cabs || kaspi.error_msg || "";
    } else if (kaspi.status === "api_error") {
      tone = "err";
      mainText = dict.bg_sync_status_kaspi_api_err || "Ошибка синхронизации Kaspi";
      subText = kaspi.error_msg || "";
    } else if (kaspi.status === "not_activated") {
      tone = "warn";
      mainText =
        dict.bg_sync_status_kaspi_not_activated ||
        "Синхронизация Kaspi не активирована";
    } else if (kaspi.status === "stale") {
      tone = "warn";
      const minStr = String(Math.max(1, Number(kaspi.stale_min) || 45));
      mainText = String(
        dict.bg_sync_status_kaspi_stale || "Kaspi не обновлялся {min} мин",
      ).replace("{min}", minStr);
    } else if (kaspi.status === "ok") {
      tone = sw && sw.pull_inactive ? "warn" : "ok";
      const ageMin = Math.max(
        0,
        Math.round((Date.now() - (Number(kaspi.last_sync_ts) || Date.now())) / 60000),
      );
      if (sw && sw.pull_inactive) {
        mainText = String(
          dict.bg_sync_status_pull_pending ||
            "Очередь файлов ждёт синхронизации ({count})",
        ).replace("{count}", String(Number(sw.pending_count) || 1));
      } else if (ageMin <= 0) {
        mainText =
          dict.bg_sync_status_ok_kaspi_now ||
          "Активна (Диск + Kaspi · только что)";
      } else {
        mainText = String(
          dict.bg_sync_status_ok_kaspi ||
            "Активна (Диск + Kaspi · {min} мин назад)",
        ).replace("{min}", String(ageMin));
      }
    }
  } else if (sw) {
    if (sw.pull_inactive) {
      tone = "warn";
      mainText = String(
        dict.bg_sync_status_pull_pending ||
          "Очередь файлов ждёт синхронизации ({count})",
      ).replace("{count}", String(Number(sw.pending_count) || 1));
    } else if (sw.pull_activated === true) {
      tone = "ok";
      mainText =
        dict.bg_sync_status_ok_drive || "Активна (Google Диск и бэкапы)";
    } else if (sw.pull_activated === false) {
      tone = "warn";
      mainText =
        dict.bg_sync_status_not_activated || "Фоновый агент не активирован";
    }
  }

  dotEl.className = "bg-sync-dot bg-sync-dot--" + tone;
  textEl.removeAttribute("data-i18n");
  textEl.textContent = mainText;
  if (subEl) {
    if (subText) {
      subEl.textContent = subText;
      subEl.style.display = "block";
    } else {
      subEl.textContent = "";
      subEl.style.display = "none";
    }
  }
};

window.maybeShowPullSyncWarning = function (syncWarning, forceShow = false) {
  try {
    if (!syncWarning || typeof syncWarning !== "object") return;
    window._lastSyncWarning = syncWarning;
    if (typeof window.renderSettingsBgSyncStatus === "function") {
      window.renderSettingsBgSyncStatus();
    }

    const role =
      (currentUser && currentUser.role) ||
      localStorage.getItem("user_role") ||
      "";
    if (String(role).trim().toLowerCase() !== "manager") return;

    const kaspi = syncWarning.kaspi || null;
    const hasKaspiProblem = Boolean(
      kaspi &&
        (kaspi.status === "auth_error" ||
          kaspi.status === "not_activated" ||
          kaspi.status === "stale" ||
          kaspi.status === "api_error"),
    );
    const hasPullProblem = Boolean(syncWarning.pull_inactive);

    if (!hasKaspiProblem && !hasPullProblem) return;

    const now = Date.now();
    const lastShown = Number(window._lastPullSyncWarningAt) || 0;
    if (!forceShow && now - lastShown < 30 * 60 * 1000) return;
    window._lastPullSyncWarningAt = now;

    const dict = translations[currentLang] || translations.ru || {};
    const installerUrl = window.buildInstallerLaunchUrl({ flow: "manage" });
    const okLabel = dict.pull_sync_btn_ok || dict.btn_close || "OK";
    const laterLabel = dict.kaspi_sync_btn_later || okLabel;
    const activateLabel =
      dict.kaspi_sync_btn_activate || "🛡️ Открыть активацию";

    let icon = "warning";
    let title = "";
    let body = "";
    let offerInstallerBtn = false;

    if (kaspi && kaspi.status === "auth_error") {
      icon = "error";
      title =
        dict.kaspi_sync_warn_auth_title || "Ошибка доступа к Kaspi API (401)";
      const cabNames = (
        Array.isArray(kaspi.failed_cabinets) ? kaspi.failed_cabinets : []
      )
        .map((c) => (c && (c.name || c.id)) || "")
        .filter(Boolean)
        .join(", ");
      body = String(dict.kaspi_sync_warn_auth_body || "").replace(
        "{cabinets}",
        cabNames || "Kaspi",
      );
    } else if (kaspi && kaspi.status === "not_activated") {
      title =
        dict.kaspi_sync_warn_not_act_title || "Активируйте синхронизацию Kaspi";
      body = dict.kaspi_sync_warn_not_act_body || "";
      offerInstallerBtn = Boolean(installerUrl);
    } else if (kaspi && kaspi.status === "stale") {
      title =
        dict.kaspi_sync_warn_stale_title || "Опрос Kaspi давно не обновлялся";
      body = String(dict.kaspi_sync_warn_stale_body || "").replace(
        "{min}",
        String(Math.max(1, Number(kaspi.stale_min) || 45)),
      );
      offerInstallerBtn = Boolean(installerUrl);
    } else if (kaspi && kaspi.status === "api_error") {
      title = dict.kaspi_sync_warn_api_title || "Сбой синхронизации Kaspi";
      body = String(dict.kaspi_sync_warn_api_body || "").replace(
        "{error}",
        String(kaspi.error_msg || kaspi.error_code || "API error"),
      );
      offerInstallerBtn = Boolean(installerUrl);
    } else if (hasPullProblem) {
      title = dict.pull_sync_warning_title || "";
      const count = Number(syncWarning.pending_count) || 1;
      body = String(dict.pull_sync_warning_body || "").replace(
        "{count}",
        String(count),
      );
      offerInstallerBtn = Boolean(installerUrl);
    }

    if (typeof Swal !== "undefined" && Swal && typeof Swal.fire === "function") {
      const swalOpts = {
        icon: icon,
        title: title,
        text: body,
        confirmButtonText: offerInstallerBtn ? activateLabel : okLabel,
        confirmButtonColor: "var(--accent-blue)",
        background: "var(--bg-modal)",
        color: "var(--text-main)",
      };
      if (offerInstallerBtn) {
        swalOpts.showCancelButton = true;
        swalOpts.cancelButtonText = laterLabel;
      }
      Swal.fire(swalOpts).then((res) => {
        if (offerInstallerBtn && res && res.isConfirmed) {
          window.openPosInstallerWindow();
        }
      });
    } else if (body) {
      alert(body);
    }
  } catch (ignore) {}
};

function renderPhotoPreviewImg(previewEl, safeSrc) {
  previewEl.innerHTML = "";
  const imgEl = document.createElement("img");
  imgEl.src = safeSrc;
  imgEl.style.cssText =
    "max-width: 100%; max-height: 250px; border-radius: 8px; border: 1px solid var(--border-focus); margin-top: 10px; cursor: zoom-in;";
  imgEl.addEventListener("click", () => openFullscreen(safeSrc));
  previewEl.appendChild(imgEl);
}

function persistDbAfterPhotoOp(updatedAt) {
  window.safeLocalStorageSet("db_cache", JSON.stringify(db));
  if (
    updatedAt !== undefined &&
    updatedAt !== null &&
    String(updatedAt).trim() !== ""
  ) {
    const nextTs = Number(updatedAt);
    let currTs = 0;
    try {
      currTs = Number(localStorage.getItem("db_timestamp") || "0");
    } catch (e) {}
    if (!Number.isFinite(currTs) || (Number.isFinite(nextTs) && nextTs >= currTs)) {
      window.safeLocalStorageSet("db_timestamp", String(updatedAt).trim());
    }
  }
}

function refreshItemModalIfOpen(itemKey) {
  const modal = document.getElementById("item-menu-modal");
  if (
    modal &&
    modal.style.display !== "none" &&
    String(selectedItemId) === itemKey &&
    !tempBase64
  ) {
    openItemMenu(itemKey);
  }
}

function openItemMenu(id) {
  const targetId = id && typeof id === "object" ? id.id : id;
  const itemKey = String(targetId || "");
  if (typeof isBulkSelectActive_ === "function" && isBulkSelectActive_()) {
    if (typeof toggleBulkItemSelection_ === "function") {
      toggleBulkItemSelection_(itemKey);
    }
    return;
  }
  selectedItemId = targetId;
  tempBase64 = null;
  const item = db.find((x) => String(x.id) === itemKey);
  if (!item) {
    console.error("openItemMenu: товар не найден в db по id:", id);
    return;
  }
  const menuNameEl = document.getElementById("menu-item-name");
  if (menuNameEl) {
    menuNameEl.innerText = item.name;
    menuNameEl.scrollLeft = 0;
  }
  const preview = document.getElementById("photo-preview");
  document.getElementById("btn-add-cart").style.display = "block";
  document.getElementById("btn-save-db").style.display = "none";

  // 1. Сначала проверяем оперативный RAM-кэш (мгновенный показ без get_photo)
  const cachedSrc = photoRamCache.get(itemKey);
  if (cachedSrc && window.isSafeImageDataUrl(cachedSrc)) {
    renderPhotoPreviewImg(preview, cachedSrc.trim());
    document.getElementById("btn-take-photo").style.display = "none";
    document.getElementById("btn-retake-photo").style.display = "block";
    document.getElementById("btn-delete-photo").style.display = "block";
  } else if (item.img && item.img.length > 5) {
    const match = item.img.match(/[-\w]{25,}/);
    if (match) {
      const fileId = match[0];
      const fetchSeq = photoOpSeq.get(itemKey) || 0;
      const fetchEpoch = photoSessionEpoch;

      // Показываем статус загрузки
      preview.innerHTML = `<div style="color:var(--text-muted); font-size:12px; padding:20px;">⏳ ${translations[currentLang].msg_loading_photo}</div>`;

      // Настраиваем кнопки
      document.getElementById("btn-take-photo").style.display = "none";
      document.getElementById("btn-retake-photo").style.display = "block";
      document.getElementById("btn-delete-photo").style.display = "block";

      // Запрашиваем фото напрямую через наш сервер (в обход блокировок браузера)
      const getPhotoPayload = {
        api_key: CLIENT_API_KEY,
        session_token: window.getSessionToken(),
        action: "get_photo",
        file_id: fileId,
      };
      const getPhotoJk = window.getStaffJoinKey();
      if (getPhotoJk) {
        getPhotoPayload.join_key = getPhotoJk;
      }
      fetch(APPS_SCRIPT_URL, {
        method: "POST",
        body: JSON.stringify(getPhotoPayload),
      })
        .then((res) => res.json())
        .then((data) => {
          if (
            fetchEpoch !== photoSessionEpoch ||
            (photoOpSeq.get(itemKey) || 0) !== fetchSeq ||
            pendingPhotoOps.has(itemKey)
          ) {
            return;
          }
          if (data && data.error === "STAFF_KEY_REVOKED") {
            window.handleStaffKeyRevoked(data.message);
            return;
          }
          if (data && data.error === "AUTH_EXPIRED") {
            window.handleAuthExpired(data.message);
            return;
          }
          if (data.success && data.base64 && window.isSafeImageDataUrl(data.base64)) {
            const safeSrc = data.base64.trim();
            photoRamCache.set(itemKey, safeSrc);
            if (data.updated_url && typeof data.updated_url === "string") {
              item.img = data.updated_url;
              persistDbAfterPhotoOp();
            }
            if (String(selectedItemId) === itemKey && !tempBase64) {
              renderPhotoPreviewImg(preview, safeSrc);
            }
          } else {
            throw new Error("Server rejected photo");
          }
        })
        .catch((e) => {
          console.error("Ошибка загрузки фото (get_photo):", e);
          if (
            fetchEpoch === photoSessionEpoch &&
            String(selectedItemId) === itemKey &&
            !tempBase64 &&
            (photoOpSeq.get(itemKey) || 0) === fetchSeq &&
            !pendingPhotoOps.has(itemKey)
          ) {
            preview.innerHTML = `<div style="color:var(--accent-yellow); padding: 15px; border: 1px dashed var(--accent-yellow); border-radius: 8px; font-size: 11px; font-weight: bold;">${translations[currentLang].photo_err}</div>`;
          }
        });
    } else {
      preview.innerHTML = "";
      document.getElementById("btn-take-photo").style.display = "block";
      document.getElementById("btn-retake-photo").style.display = "none";
      document.getElementById("btn-delete-photo").style.display = "none";
    }
  } else {
    preview.innerHTML = "";
    document.getElementById("btn-take-photo").style.display = "block";
    document.getElementById("btn-retake-photo").style.display = "none";
    document.getElementById("btn-delete-photo").style.display = "none";
  }
  document.getElementById("btn-cancel-modal").innerText =
    translations[currentLang].btn_close;
  const itemMenuModal = document.getElementById("item-menu-modal");
  if (itemMenuModal) {
    itemMenuModal.style.display = "flex";
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(itemMenuModal);
    }
  }
}

function handleCancelModal() {
  if (tempBase64) openItemMenu(selectedItemId);
  else document.getElementById("item-menu-modal").style.display = "none";
}
function confirmAddFromMenu() {
  add(selectedItemId);
  document.getElementById("item-menu-modal").style.display = "none";
}
function triggerCamera() {
  document.getElementById("camera-input").click();
}
function triggerGallery() {
  document.getElementById("gallery-input").click();
}

async function handlePhoto(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    const img = new Image();
    img.onload = function () {
      const canvas = document.getElementById("resize-canvas");
      let width = img.width,
        height = img.height;
      if (width > 800) {
        height *= 800 / width;
        width = 800;
      }
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(img, 0, 0, width, height);
      tempBase64 = canvas.toDataURL("image/jpeg", 0.7);
      const previewEl = document.getElementById("photo-preview");
      previewEl.innerHTML = "";
      if (window.isSafeImageDataUrl(tempBase64)) {
        renderPhotoPreviewImg(previewEl, tempBase64);
      }
      document.getElementById("btn-add-cart").style.display = "none";
      const btnSaveDbEl = document.getElementById("btn-save-db");
      btnSaveDbEl.innerHTML =
        '💾 <span data-i18n="btn_save_db">' +
        translations[currentLang].btn_save_db +
        "</span>";
      btnSaveDbEl.disabled = false;
      btnSaveDbEl.style.display = "block";
      document.getElementById("btn-take-photo").style.display = "none";
      document.getElementById("btn-retake-photo").style.display = "block";
      document.getElementById("btn-cancel-modal").innerText =
        translations[currentLang].btn_cancel;
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
  event.target.value = "";
}

async function confirmUpload() {
  if (!navigator.onLine) {
    showPhotoNotice("warning", "photo_offline_required");
    return;
  }

  const targetId = selectedItemId;
  const itemKey = String(targetId || "");
  const base64ToUpload = typeof tempBase64 === "string" ? tempBase64.trim() : "";

  if (!itemKey || !base64ToUpload || !window.isSafeImageDataUrl(base64ToUpload)) {
    showPhotoNotice("error", "photo_invalid_error");
    return;
  }

  const item = db.find((x) => String(x.id) === itemKey);
  const prevImg = item ? item.img || "" : "";
  const prevRamBase64 = photoRamCache.has(itemKey)
    ? photoRamCache.get(itemKey)
    : null;

  // Защита от гонок: фиксируем номер операции и эпоху сессии
  const seq = (photoOpSeq.get(itemKey) || 0) + 1;
  const opEpoch = photoSessionEpoch;
  photoOpSeq.set(itemKey, seq);
  pendingPhotoOps.set(itemKey, { seq, type: "upload" });

  // Сбрасываем временный буфер (защита от повторного клика) и обновляем UI мгновенно
  tempBase64 = null;
  photoRamCache.set(itemKey, base64ToUpload);

  const btnSaveDb = document.getElementById("btn-save-db");
  if (btnSaveDb) {
    btnSaveDb.innerHTML =
      '💾 <span data-i18n="btn_save_db">' +
      translations[currentLang].btn_save_db +
      "</span>";
    btnSaveDb.disabled = false;
  }

  render();
  if (typeof openItemMenu === "function") {
    openItemMenu(targetId);
  }

  const isCurrentOp = () =>
    opEpoch === photoSessionEpoch && photoOpSeq.get(itemKey) === seq;

  const rollbackUpload = () => {
    if (prevRamBase64 !== null) {
      photoRamCache.set(itemKey, prevRamBase64);
    } else {
      photoRamCache.delete(itemKey);
    }
    const curItem = db.find((x) => String(x.id) === itemKey);
    if (curItem) curItem.img = prevImg;
    if (pendingPhotoOps.get(itemKey)?.seq === seq) {
      pendingPhotoOps.delete(itemKey);
    }
    persistDbAfterPhotoOp();
    render();
    refreshItemModalIfOpen(itemKey);
  };

  // Фоновая отправка через общий индикатор #sync-icon
  window.beginBgSyncIndicator();
  try {
    const sessTok = window.getSessionToken();
    if (!sessTok) {
      if (isCurrentOp()) {
        rollbackUpload();
        window.handleAuthExpired();
      }
      return;
    }

    const uploadPhotoPayload = {
      api_key: CLIENT_API_KEY,
      session_token: sessTok,
      action: "upload_photo",
      item_id: targetId,
      base64: base64ToUpload,
    };
    const uploadPhotoJk = window.getStaffJoinKey();
    if (uploadPhotoJk) {
      uploadPhotoPayload.join_key = uploadPhotoJk;
    }

    const res = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify(uploadPhotoPayload),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText || ""}`.trim());
    }

    const text = await res.text();
    if (text.trim().startsWith("<")) {
      throw new Error("Server returned HTML instead of JSON");
    }
    const responseData = JSON.parse(text);

    if (!isCurrentOp()) return;

    if (responseData && responseData.error === "STAFF_KEY_REVOKED") {
      rollbackUpload();
      window.handleStaffKeyRevoked(responseData.message);
      return;
    }

    if (responseData && responseData.error === "AUTH_EXPIRED") {
      rollbackUpload();
      window.handleAuthExpired(responseData.message);
      return;
    }

    if (responseData && responseData.success && responseData.url) {
      const curItem = db.find((x) => String(x.id) === itemKey);
      if (curItem) curItem.img = responseData.url;
      if (pendingPhotoOps.get(itemKey)?.seq === seq) {
        pendingPhotoOps.delete(itemKey);
      }
      persistDbAfterPhotoOp(responseData.updated_at);
      render();
      if (responseData.sync_warning && typeof window.maybeShowPullSyncWarning === "function") {
        window.maybeShowPullSyncWarning(responseData.sync_warning);
      }
    } else if (responseData && responseData.error === "BUFFER_QUOTA_EXCEEDED") {
      rollbackUpload();
      showPhotoNotice("warning", "buffer_quota_exceeded");
    } else {
      console.error("Сервер вернул ошибку при фоновом сохранении фото:", responseData);
      rollbackUpload();
      showPhotoNotice(
        "error",
        "photo_bg_upload_error",
        responseData && responseData.error ? String(responseData.error) : "",
      );
    }
  } catch (e) {
    console.error("Ошибка фонового сохранения фото (confirmUpload):", e);
    if (isCurrentOp()) {
      rollbackUpload();
      showPhotoNotice("error", "photo_bg_upload_error");
    }
  } finally {
    window.endBgSyncIndicator();
  }
}

async function deletePhoto() {
  if (!navigator.onLine) {
    showPhotoNotice("warning", "photo_offline_required");
    return;
  }

  const targetId = selectedItemId;
  const itemKey = String(targetId || "");
  if (!itemKey) return;

  // Единое окно подтверждения на выбранном языке
  if (!confirm(translations[currentLang].confirm_delete_photo)) return;

  const item = db.find((x) => String(x.id) === itemKey);
  const prevImg = item ? item.img || "" : "";
  const prevRamBase64 = photoRamCache.has(itemKey)
    ? photoRamCache.get(itemKey)
    : null;

  // Защита от гонок: фиксируем номер операции и эпоху сессии
  const seq = (photoOpSeq.get(itemKey) || 0) + 1;
  const opEpoch = photoSessionEpoch;
  photoOpSeq.set(itemKey, seq);
  pendingPhotoOps.set(itemKey, { seq, type: "delete" });

  // Оптимистично очищаем RAM-кэш, ссылку и мгновенно обновляем UI
  tempBase64 = null;
  photoRamCache.delete(itemKey);
  if (item) item.img = "";

  const btnDelete = document.getElementById("btn-delete-photo");
  const textSpan = document.getElementById("delete-photo-text");
  if (textSpan) textSpan.innerText = translations[currentLang].btn_delete_photo;
  if (btnDelete) btnDelete.disabled = false;

  render();
  if (typeof openItemMenu === "function") {
    openItemMenu(targetId);
  }

  const isCurrentOp = () =>
    opEpoch === photoSessionEpoch && photoOpSeq.get(itemKey) === seq;

  const rollbackDelete = () => {
    if (prevRamBase64 !== null) {
      photoRamCache.set(itemKey, prevRamBase64);
    }
    const curItem = db.find((x) => String(x.id) === itemKey);
    if (curItem) curItem.img = prevImg;
    if (pendingPhotoOps.get(itemKey)?.seq === seq) {
      pendingPhotoOps.delete(itemKey);
    }
    persistDbAfterPhotoOp();
    render();
    refreshItemModalIfOpen(itemKey);
  };

  // Фоновое удаление через общий индикатор #sync-icon
  window.beginBgSyncIndicator();
  try {
    const sessTok = window.getSessionToken();
    if (!sessTok) {
      if (isCurrentOp()) {
        rollbackDelete();
        window.handleAuthExpired();
      }
      return;
    }

    const deletePhotoPayload = {
      api_key: CLIENT_API_KEY,
      session_token: sessTok,
      action: "delete_photo",
      item_id: targetId,
    };
    const deletePhotoJk = window.getStaffJoinKey();
    if (deletePhotoJk) {
      deletePhotoPayload.join_key = deletePhotoJk;
    }

    const res = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify(deletePhotoPayload),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText || ""}`.trim());
    }

    const text = await res.text();
    if (text.trim().startsWith("<")) {
      throw new Error("Server returned HTML instead of JSON");
    }
    const responseData = JSON.parse(text);

    if (!isCurrentOp()) return;

    if (responseData && responseData.error === "STAFF_KEY_REVOKED") {
      rollbackDelete();
      window.handleStaffKeyRevoked(responseData.message);
      return;
    }

    if (responseData && responseData.error === "AUTH_EXPIRED") {
      rollbackDelete();
      window.handleAuthExpired(responseData.message);
      return;
    }

    if (responseData && responseData.success) {
      const curItem = db.find((x) => String(x.id) === itemKey);
      if (curItem) curItem.img = "";
      if (pendingPhotoOps.get(itemKey)?.seq === seq) {
        pendingPhotoOps.delete(itemKey);
      }
      persistDbAfterPhotoOp(responseData.updated_at);
      render();
    } else {
      console.error("Сервер вернул ошибку при фоновом удалении фото:", responseData);
      rollbackDelete();
      showPhotoNotice(
        "error",
        "photo_bg_delete_error",
        responseData && responseData.error ? String(responseData.error) : "",
      );
    }
  } catch (e) {
    console.error("Ошибка фонового удаления фото (deletePhoto):", e);
    if (isCurrentOp()) {
      rollbackDelete();
      showPhotoNotice("error", "photo_bg_delete_error");
    }
  } finally {
    window.endBgSyncIndicator();
  }
}
let fsScale = 1,
  fsX = 0,
  fsY = 0,
  fsStartX = 0,
  fsStartY = 0,
  fsInitDist = 0,
  fsInitScale = 1,
  isDragging = false;

function openFullscreen(src) {
  const img = document.getElementById("fullscreen-img");
  img.src = src;
  fsScale = 1;
  fsX = 0;
  fsY = 0;
  img.style.transform = `translate(0px, 0px) scale(1)`;
  document.getElementById("fullscreen-photo").style.display = "flex";
  if (!img.dataset.gestures) {
    img.dataset.gestures = "true";
    img.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 2) {
          fsInitDist = Math.hypot(
            e.touches[0].pageX - e.touches[1].pageX,
            e.touches[0].pageY - e.touches[1].pageY,
          );
          fsInitScale = fsScale;
        } else if (e.touches.length === 1) {
          fsStartX = e.touches[0].pageX - fsX;
          fsStartY = e.touches[0].pageY - fsY;
        }
      },
      { passive: false },
    );
    img.addEventListener(
      "touchmove",
      (e) => {
        if (e.cancelable) e.preventDefault();
        if (e.touches.length === 2) {
          fsScale = Math.min(
            Math.max(
              1,
              fsInitScale *
                (Math.hypot(
                  e.touches[0].pageX - e.touches[1].pageX,
                  e.touches[0].pageY - e.touches[1].pageY,
                ) /
                  fsInitDist),
            ),
            5,
          );
          img.style.transform = `translate(${fsX}px, ${fsY}px) scale(${fsScale})`;
        } else if (e.touches.length === 1 && fsScale > 1) {
          fsX = e.touches[0].pageX - fsStartX;
          fsY = e.touches[0].pageY - fsStartY;
          img.style.transform = `translate(${fsX}px, ${fsY}px) scale(${fsScale})`;
        }
      },
      { passive: false },
    );
    img.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const zoomAmount = e.deltaY > 0 ? 0.9 : 1.1;
        fsScale = Math.min(Math.max(1, fsScale * zoomAmount), 5);
        if (fsScale === 1) {
          fsX = 0;
          fsY = 0;
        }
        img.style.transform = `translate(${fsX}px, ${fsY}px) scale(${fsScale})`;
      },
      { passive: false },
    );
    img.addEventListener("mousedown", (e) => {
      if (fsScale > 1) {
        isDragging = true;
        fsStartX = e.pageX - fsX;
        fsStartY = e.pageY - fsY;
      }
    });
    window.addEventListener("mousemove", (e) => {
      if (isDragging && fsScale > 1) {
        fsX = e.pageX - fsStartX;
        fsY = e.pageY - fsStartY;
        img.style.transform = `translate(${fsX}px, ${fsY}px) scale(${fsScale})`;
      }
    });
    window.addEventListener("mouseup", () => {
      isDragging = false;
    });
  }
}
function closeFullscreen(e) {
  if (e && e.target.id === "fullscreen-img" && fsScale > 1) return;
  forceCloseFs();
}
function forceCloseFs() {
  document.getElementById("fullscreen-photo").style.display = "none";
  fsScale = 1;
  fsX = 0;
  fsY = 0;
  isDragging = false;
}

let barcodeBuffer = "";
let lastKeyTime = Date.now();
document.addEventListener("keypress", function (e) {
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
  const currentTime = Date.now();
  if (currentTime - lastKeyTime > 50) barcodeBuffer = "";
  if (e.key === "Enter") {
    if (barcodeBuffer.length > 2) {
      e.preventDefault();
      const item = db.find((i) => String(i.barcode) === String(barcodeBuffer));
      if (item) {
        add(item.id);
        if (navigator.vibrate) navigator.vibrate(50);
      }
      barcodeBuffer = "";
    }
  } else barcodeBuffer += e.key;
  lastKeyTime = currentTime;
});



document.addEventListener("click", function (event) {
  if (!event.target.closest(".currency-minimal-container")) {
    const list = document.getElementById("dropdownList");
    if (list) list.classList.remove("show");
    const header = document.getElementById("dropdownHeader");
    if (header) header.classList.remove("active");
  }
  // 4. Кнопка "Внести приход" (Связываем с главной функцией сохранения)
  // Обработка кнопки "Внести приход" (Защита от потери ID на мобилках)
  if (event.target && event.target.closest("#btn-submit-receive")) {
    event.preventDefault();

    let itemId = null;
    // Ищем все кнопки сохранения (включая скрытые)
    const saveBtns = document.querySelectorAll('[data-i18n="qe_save"]');

    for (let btn of saveBtns) {
      const onclickText = btn.getAttribute("onclick");
      if (onclickText) {
        // Вытаскиваем ID товара прямо из текста функции
        const match = onclickText.match(
          /saveQuickEdit\(\s*['"]?([^'"\)]+)['"]?\s*\)/,
        );
        if (match && match[1]) {
          itemId = match[1];
          break;
        }
      }
    }

    if (typeof window.saveQuickEdit === "function") {
      if (itemId) {
        window.saveQuickEdit(itemId);
      } else {
        alert("Ошибка: Не удалось найти ID товара для оформления прихода!");
      }
    }
  }
});

// 3. ОКНО УМНОГО СПРАВОЧНИКА (С автономным микро-переводчиком)
let currentModalColIndex = -1;

// Вспомогательная функция перевода "на лету"
function t(key) {
  let lang = "ru";
  if (typeof currentLang !== "undefined") lang = currentLang;
  else if (localStorage.getItem("lang")) lang = localStorage.getItem("lang");
  else if (localStorage.getItem("language"))
    lang = localStorage.getItem("language");

  if (
    typeof translations !== "undefined" &&
    translations[lang] &&
    translations[lang][key]
  ) {
    return translations[lang][key];
  }

  const localDict = {
    ru: {
      dict_title: "Выберите значение",
      dict_placeholder: "Поиск или ввод вручную...",
      dict_total: "Всего доступно вариантов:",
      dict_search_in: "Поиск среди:",
      dict_not_found: "В справочнике не найдено.",
      dict_use_custom: "Использовать",
      dict_start_typing: "Начните вводить текст",
      dict_and_more: "...и ещё",
      dict_options: "вариантов",
    },
    kz: {
      dict_title: "Мәнді таңдаңыз",
      dict_placeholder: "Іздеу немесе қолмен енгізу...",
      dict_total: "Барлық қолжетімді нұсқалар:",
      dict_search_in: "Ішінен іздеу:",
      dict_not_found: "Анықтамалықтан табылмады.",
      dict_use_custom: "Қолдану",
      dict_start_typing: "Мәтінді енгізуді бастаңыз",
      dict_and_more: "...және тағы",
      dict_options: "нұсқа",
    },
  };
  return localDict[lang] && localDict[lang][key]
    ? localDict[lang][key]
    : localDict["ru"][key];
}

// Глобальное хранилище состояния (чтобы передать данные от Фазы 1 к Фазе 2)
let tempInvoiceState = null;

// ========================================================
// МАППЕР 2.0: РЕВЕРСИВНЫЙ ИМПОРТ И СПЛИТТЕР
// ========================================================
// === БАЗА ДЛЯ МАТРЕШКИ (СТЕК ИСТОРИИ) ===
window.mapper2State = window.mapper2State || {};
window.mapper2State.history = []; // Тот самый пустой список шагов

window.mapper2State = {
  invoiceRows: [],
  invoiceHeaders: [],
  colMap: {}, // Привязки: sysKey -> colIndex
  splitRules: {}, // Правила сплиттера: sysKey -> [токен1, токен2]
  dictValues: {}, // Единые значения (Словарь): sysKey -> "Value"
  docNo: "UNKNOWN",
  supplier: "UNKNOWN",
  history: [],
};

// =======================================================
// УДЕРЖАНИЕ КНОПКИ "С" (Сброс кэша / Очистка ввода)
// =======================================================
let pinHoldTimer = null;
let pinHoldStart = null;
let pinHoldTriggered = false;
let pinHoldTouchStartX = 0;
let pinHoldTouchStartY = 0;
let pinHoldLastTouchAt = 0;
const HOLD_DURATION = 2000; // 2 секунды

function resetPinHoldVisual_(btn) {
  if (!btn) return;
  btn.style.transition = "background-color 0.2s ease, color 0.2s ease";
  btn.style.backgroundColor = "";
  btn.style.color = "";
}

function startResetHold(btn, e) {
  if (pinHoldTriggered) return;

  const evType = e && e.type ? String(e.type) : "";
  if (evType === "mousedown" && Date.now() - pinHoldLastTouchAt < 700) {
    return;
  }
  if (evType === "touchstart") {
    pinHoldLastTouchAt = Date.now();
    if (e.touches && e.touches.length > 1) {
      cancelResetHold(btn, e);
      return;
    }
    if (e.touches && e.touches[0]) {
      pinHoldTouchStartX = e.touches[0].clientX;
      pinHoldTouchStartY = e.touches[0].clientY;
    }
    if (e.cancelable) {
      e.preventDefault();
    }
  }

  if (pinHoldTimer) {
    clearTimeout(pinHoldTimer);
    pinHoldTimer = null;
  }

  pinHoldStart = Date.now();

  // Плавная заливка кнопки красным цветом
  if (btn) {
    btn.style.transition = `background-color ${HOLD_DURATION}ms linear, color ${HOLD_DURATION}ms linear`;
    btn.style.backgroundColor = "var(--accent-red)";
    btn.style.color = "#ffffff";
  }

  pinHoldTimer = setTimeout(() => {
    // === ПРОШЛО 2 СЕКУНДЫ: УСИЛЕННЫЙ АВАРИЙНЫЙ СБРОС ===
    pinHoldTimer = null;
    pinHoldStart = null;
    pinHoldTriggered = true;

    if (navigator.vibrate) {
      try {
        navigator.vibrate([100, 50, 100, 50, 200]);
      } catch (vibErr) {}
    }

    // Сохраняем язык, тему и список отвязанных ключей (включая текущий CLIENT_API_KEY) до полной очистки localStorage
    let preservedLang = "ru";
    let preservedTheme = "dark";
    let preservedUnlinkedKeys = [];
    try {
      const prevBoundKey = String(
        localStorage.getItem("CLIENT_API_KEY") ||
          (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : ""),
      ).trim();
      preservedUnlinkedKeys = readUnlinkedStoreKeys_().filter(
        (k) => k !== prevBoundKey,
      );
      if (prevBoundKey) {
        preservedUnlinkedKeys.push(prevBoundKey);
      }
      preservedUnlinkedKeys = preservedUnlinkedKeys.slice(
        -POS_UNLINKED_KEYS_MAX,
      );
      const storedLang = String(localStorage.getItem("pos_lang") || "")
        .trim()
        .toLowerCase();
      preservedLang =
        storedLang === "kz" || storedLang === "ru"
          ? storedLang
          : currentLang === "kz"
            ? "kz"
            : "ru";
      const storedTheme = String(localStorage.getItem("pos_theme") || "")
        .trim()
        .toLowerCase();
      preservedTheme =
        storedTheme === "light" || storedTheme === "dark"
          ? storedTheme
          : typeof window.getCurrentPosTheme === "function"
            ? window.getCurrentPosTheme()
            : "dark";
    } catch (prefErr) {}

    const resetDict =
      (typeof translations !== "undefined" &&
        (translations[preservedLang] || translations.ru)) ||
      {};
    const resettingTitle =
      resetDict.pin_resetting_data || "Сброс данных...";

    document.body.style.transition = "background-color 0.1s ease";
    document.body.style.backgroundColor = "var(--accent-red)";

    document.body.innerHTML = `
            <div style="height: 100vh; height: 100dvh; display: flex; flex-direction: column; justify-content: center; align-items: center; color: white;">
                <div style="font-size: 60px; margin-bottom: 20px;">🔄</div>
                <h2 style="font-family: sans-serif;">${window.escapeHtml(resettingTitle)}</h2>
            </div>
        `;

    if (document.documentElement) {
      document.documentElement.classList.remove("has-saved-store");
    }
    if (typeof window.clearAllStoreBindingData === "function") {
      try {
        window.clearAllStoreBindingData();
      } catch (clrErr) {}
    }
    try {
      localStorage.clear();
    } catch (lsErr) {}
    try {
      sessionStorage.clear();
    } catch (ssErr) {}
    try {
      localStorage.setItem("pos_lang", preservedLang);
      localStorage.setItem("pos_theme", preservedTheme);
      if (preservedUnlinkedKeys.length > 0) {
        localStorage.setItem(
          POS_UNLINKED_KEYS_STORAGE_KEY,
          JSON.stringify(preservedUnlinkedKeys),
        );
      }
    } catch (restoreErr) {}

    disableGoogleAutoSelectSafe_();

    const cleanRootUrl = getCleanAppRootUrl_();
    setTimeout(() => {
      window.location.replace(cleanRootUrl);
    }, 450);
  }, HOLD_DURATION);
}

function handleResetHoldMove(btn, e) {
  if (!pinHoldStart || pinHoldTriggered) return;
  if (e && e.touches && e.touches[0]) {
    const dx = Math.abs(e.touches[0].clientX - pinHoldTouchStartX);
    const dy = Math.abs(e.touches[0].clientY - pinHoldTouchStartY);
    if (dx > 28 || dy > 28) {
      if (pinHoldTimer) {
        clearTimeout(pinHoldTimer);
        pinHoldTimer = null;
      }
      pinHoldStart = null;
      resetPinHoldVisual_(btn);
    }
  }
}

function cancelResetHold(btn, e) {
  const evType = e && e.type ? String(e.type) : "";
  if (evType === "touchend" || evType === "touchcancel") {
    pinHoldLastTouchAt = Date.now();
    if (e.cancelable) {
      e.preventDefault();
    }
  } else if (
    (evType === "mouseup" || evType === "mouseleave") &&
    Date.now() - pinHoldLastTouchAt < 700
  ) {
    return;
  }

  if (pinHoldTriggered) return;
  if (!pinHoldStart) {
    resetPinHoldVisual_(btn);
    return;
  }

  if (pinHoldTimer) {
    clearTimeout(pinHoldTimer);
    pinHoldTimer = null;
  }
  const holdTime = Date.now() - pinHoldStart;
  pinHoldStart = null;

  // Короткий тап (не отмена по touchcancel/mouseleave) — очищаем введённый PIN
  if (
    holdTime < HOLD_DURATION &&
    evType !== "touchcancel" &&
    evType !== "mouseleave"
  ) {
    if (typeof clearPin === "function") {
      clearPin();
    }
  }

  resetPinHoldVisual_(btn);
}

// --- ЛОГИКА МАССОВОЙ НАЦЕНКИ ---
let targetMarkupCategory = null;
let catHoldTimer = null;
let isCatHold = false;

// Перехватываем таймер
function startCatHold(catName, e) {
  if (!currentUser || currentUser.role !== "manager") return;

  isCatHold = false;
  catHoldTimer = setTimeout(() => {
    isCatHold = true;
    if (navigator.vibrate) navigator.vibrate([50, 50, 50]);
    
    // Вместо openCategoryMarkup теперь открываем Action Menu
    openCategoryActionMenu(catName);
  }, 1000);
}

function cancelCatHold() {
  if (catHoldTimer) {
    clearTimeout(catHoldTimer);
    catHoldTimer = null;
  }
}

function handleCatClick(catName) {
  if (isCatHold) {
    isCatHold = false;
    return;
  }
  setCategory(catName);
}

function openCategoryMarkup(catName) {
  window._bulkMarkupActive = false;
  targetMarkupCategory = catName;
  const dict = translations[currentLang] || translations.ru || {};
  const titleEl = document.getElementById("markup-modal-title");
  if (titleEl) {
    titleEl.setAttribute("data-i18n", "markup_title");
    titleEl.innerText = dict.markup_title || "НАЦЕНКА КАТЕГОРИИ";
  }
  const markupNameEl = document.getElementById("markup-category-name");
  if (markupNameEl) {
    markupNameEl.innerText =
      catName === "all"
        ? dict.cat_all || "Все"
        : catName === "Без категории"
          ? dict.cat_uncategorized || "Без категории"
          : catName;
    markupNameEl.scrollLeft = 0;
  }

  const pctRadio = document.getElementById("catTypePercent");
  if (pctRadio) pctRadio.checked = true;
  const setLabel = document.getElementById("catTypeSetLabel");
  if (setLabel) setLabel.style.display = "none";
  const baseWrap = document.getElementById("bulk-price-base-wrap");
  if (baseWrap) baseWrap.style.display = "none";
  const signBtn = document.getElementById("btn-markup-sign");
  if (signBtn) signBtn.style.display = "none";
  const hintEl = document.getElementById("bulk-price-hint");
  if (hintEl) {
    hintEl.style.display = "none";
    hintEl.textContent = "";
  }
  const unitBadge = document.getElementById("markup-unit-badge");
  if (unitBadge) unitBadge.textContent = "%";
  const valInput = document.getElementById("catMarkupValue");
  if (valInput) {
    valInput.value = "";
    valInput.readOnly = window.matchMedia("(pointer: coarse)").matches;
    valInput.setAttribute("data-i18n-placeholder", "markup_placeholder");
    valInput.placeholder = dict.markup_placeholder || "Значение...";
  }
  const applyBtn = document.getElementById("btn-markup-apply");
  if (applyBtn) applyBtn.disabled = false;

  const markupModal = document.getElementById("category-markup-modal");
  if (markupModal) {
    markupModal.style.display = "flex";
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(markupModal);
    }
  }
}

function closeCategoryMarkup() {
  const modal = document.getElementById("category-markup-modal");
  if (modal) modal.style.display = "none";
  targetMarkupCategory = null;
  window._bulkMarkupActive = false;
}

function applyCategoryMarkup() {
  if (window._bulkMarkupActive === true) {
    if (typeof window.applyBulkPriceChange === "function") {
      window.applyBulkPriceChange();
    }
    return;
  }
  const isPercent = document.getElementById("catTypePercent").checked;
  const rawValue = document.getElementById("catMarkupValue").value;
  // Умный парсинг: убираем пробелы-разделители, запятую меняем на точку
  const value = parseFloat(
    String(rawValue || "").replace(/[\s\u00A0]+/g, "").replace(",", "."),
  );

  if (isNaN(value) || value <= 0)
    return alert(translations[currentLang].markup_err_val);

  let changedCount = 0;

  // 1. ОПТИМИСТИЧНЫЙ ИНТЕРФЕЙС: Мгновенно пересчитываем цены локально
  db.forEach((item) => {
    if (
      targetMarkupCategory === "all" ||
      item.category === targetMarkupCategory
    ) {
      let cost = parseFloat(item.cost) || 0;

      if (cost > 0) {
        let newPrice = isPercent ? cost + cost * (value / 100) : cost + value;
        newPrice = Math.ceil(newPrice / 100) * 100; // Округление до 100 тенге

        item.price = newPrice;
        changedCount++;
      }
    }
  });

  if (changedCount > 0) {
    // Мгновенно перерисовываем каталог, сохраняем кэш и закрываем окно!
    window.safeLocalStorageSet("db_cache", JSON.stringify(db));
    render();
    closeCategoryMarkup();

    // 2. ФОНОВАЯ ОЧЕРЕДЬ: Создаем "команду" вместо тяжелого массива
    const now = new Date();
    const localTime =
      now.toLocaleDateString("ru-RU") + " " + now.toLocaleTimeString("ru-RU");
    const cmdId = "BM-" + Math.random().toString(36).substring(7).toUpperCase();

    const commandTx = {
      action: "bulk_markup", // Тот самый ключ для бэкенда
      tx_id: cmdId,
      created_at: localTime,
      category: targetMarkupCategory,
      markup_type: isPercent ? "percent" : "fix",
      value: value,
    };

    // Отправляем команду в новый кузов диспетчера
    if (typeof window.addToOfflineQueue === "function") {
      window.addToOfflineQueue(commandTx);
    }

    // Легкая вибрация, подтверждающая успех (для мобилок)
    if (navigator.vibrate) navigator.vibrate([30, 50, 30]);
  } else {
    alert(translations[currentLang].markup_no_cost);
  }
}

// ========================================================
// МУЛЬТИВЫБОР ТОВАРОВ, БЕЙДЖИ ПЛОЩАДОК И МАССОВЫЕ ОПЕРАЦИИ
// ========================================================
const bulkSelectedIds = new Set();
window._bulkSelectMode = false;
window._bulkOpInFlight = false;
window._bulkMarkupActive = false;
window._bulkSuppressRowClickUntil = 0;
window._bulkCategoryChoice = "";

function getBulkDict_() {
  const lang =
    (typeof currentLang !== "undefined" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  if (typeof translations !== "undefined" && translations) {
    return translations[lang] || translations.ru || {};
  }
  return {};
}

function canUseBulkSelect_() {
  const isMgr =
    typeof isCurrentUserManager === "function" ? isCurrentUserManager() : false;
  if (!isMgr) return false;
  if (typeof cart !== "undefined" && Array.isArray(cart) && cart.length > 0) {
    return false;
  }
  return true;
}

function isBulkSelectActive_() {
  return bulkSelectedIds.size > 0 && canUseBulkSelect_();
}

function normalizeKaspiReserveClient_(rawVal) {
  if (rawVal === null || rawVal === undefined) return "";
  const str = String(rawVal).trim();
  if (!str) return "";
  if (str.toUpperCase() === "OFF") return "OFF";
  const cleaned = str.replace(/[\s\u00A0]+/g, "").replace(",", ".");
  const num = parseFloat(cleaned);
  if (Number.isFinite(num) && Math.floor(num) >= 1) {
    return Math.floor(num);
  }
  return "";
}

function buildItemChannelBadgesHtml_(item, kaspiEnabledNow, hasAnyKaspiSkuInDb) {
  if (!item) return "";
  const badges = [];

  // Бейдж Kaspi (Вариант Б: только товары isItemLinkedToKaspi_ при kaspi_enabled && price > 0)
  const itemPrice = Number(item.price) || 0;
  const isLinked = hasAnyKaspiSkuInDb
    ? String(item.kaspi_sku || "").trim() !== ""
    : true;

  if (kaspiEnabledNow && itemPrice > 0 && isLinked) {
    const tr = getBulkDict_();
    const resNorm = normalizeKaspiReserveClient_(item.kaspi_reserve);
    const rawStock = Math.max(0, Math.floor(Number(item.stock) || 0));

    if (resNorm === "OFF") {
      const offTitle =
        tr.bulk_kaspi_badge_off_title || "Временно отключён от Kaspi (OFF)";
      badges.push(
        `<span class="ch-badge ch-badge--kaspi-off" title="${window.escapeHtml(offTitle)}">K</span>`,
      );
    } else {
      const reserveNum = typeof resNorm === "number" && resNorm > 0 ? resNorm : 0;
      const effectiveQty = Math.max(0, rawStock - reserveNum);
      if (effectiveQty > 0) {
        const label = reserveNum > 0 ? `K·${reserveNum}` : "K";
        const tipTpl =
          reserveNum > 0
            ? tr.bulk_kaspi_badge_reserve_title ||
              "Kaspi: резерв {reserve} шт., на витрине {qty} шт."
            : tr.bulk_kaspi_badge_active_title ||
              "Активен на Kaspi (остаток: {qty})";
        const tip = String(tipTpl)
          .replace("{reserve}", String(reserveNum))
          .replace("{qty}", String(effectiveQty));
        badges.push(
          `<span class="ch-badge ch-badge--kaspi-on" title="${window.escapeHtml(tip)}">${label}</span>`,
        );
      } else {
        const zeroTitle =
          tr.bulk_kaspi_badge_zero_title || "Kaspi: на витрине 0 шт.";
        badges.push(
          `<span class="ch-badge ch-badge--kaspi-zero" title="${window.escapeHtml(zeroTitle)}">K·0</span>`,
        );
      }
    }
  }

  if (badges.length === 0) return "";
  return `<div class="item-channel-badges">${badges.join("")}</div>`;
}

function getVisibleCatalogItemRows_() {
  const catalog = document.getElementById("catalog");
  if (!catalog) return [];
  return Array.from(
    catalog.querySelectorAll(".c-item:not(.is-filtered-out)"),
  );
}

function updateRowBulkSelectedDom_(itemId, isSelected) {
  const catalog = document.getElementById("catalog");
  if (!catalog) return;
  const targetId = String(itemId);
  const rows = catalog.querySelectorAll(".c-item");
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i].getAttribute("data-item-id")) === targetId) {
      rows[i].classList.toggle("is-bulk-selected", isSelected);
      const cap = rows[i].querySelector(".i-stock");
      if (cap) cap.classList.toggle("is-selected", isSelected);
      break;
    }
  }
}

function syncBulkSelectUI_() {
  const canUse = canUseBulkSelect_();
  if (!canUse && bulkSelectedIds.size > 0) {
    bulkSelectedIds.clear();
  }

  const active = canUse && bulkSelectedIds.size > 0;
  window._bulkSelectMode = active;

  if (document.body) {
    document.body.classList.toggle("bulk-select-active", active);
  }
  const catalogEl = document.getElementById("catalog");
  if (catalogEl) {
    catalogEl.classList.toggle("bulk-capsule-ready", canUse);
  }
  const csEl = document.getElementById("cs");
  if (csEl) {
    csEl.classList.toggle("is-bulk-mode", active);
  }
  const payFooter = document.getElementById("pos-pay-footer");
  const bulkBar = document.getElementById("bulk-action-bar");
  if (payFooter) {
    payFooter.style.display = active ? "none" : "";
  }
  if (bulkBar) {
    bulkBar.style.display = active ? "flex" : "none";
  }

  const tr = getBulkDict_();
  const counterEl = document.getElementById("bulk-selected-counter");
  if (counterEl) {
    counterEl.textContent = String(
      tr.bulk_selected_count || "Выбрано: {count}",
    ).replace("{count}", String(bulkSelectedIds.size));
  }

  const selectAllBtn = document.getElementById("btn-bulk-select-all");
  if (selectAllBtn) {
    const visibleRows = getVisibleCatalogItemRows_();
    const allVisibleSelected =
      visibleRows.length > 0 &&
      visibleRows.every((row) =>
        bulkSelectedIds.has(String(row.getAttribute("data-item-id") || "")),
      );
    const lblKey = allVisibleSelected ? "bulk_unselect_all" : "bulk_select_all";
    selectAllBtn.setAttribute("data-i18n", lblKey);
    selectAllBtn.textContent =
      tr[lblKey] || (allVisibleSelected ? "Снять все" : "Выбрать все");
    selectAllBtn.classList.toggle("is-all-selected", allVisibleSelected);
  }

  if (!active && catalogEl) {
    catalogEl.querySelectorAll(".c-item.is-bulk-selected").forEach((el) => {
      el.classList.remove("is-bulk-selected");
      const cap = el.querySelector(".i-stock");
      if (cap) cap.classList.remove("is-selected");
    });
  }
}

function setBulkItemSelected_(itemId, shouldSelect, rowElHint) {
  if (!canUseBulkSelect_()) return false;
  const key = String(itemId || "").trim();
  if (!key) return false;

  const had = bulkSelectedIds.has(key);
  if (shouldSelect === had) return false;

  if (shouldSelect) {
    bulkSelectedIds.add(key);
  } else {
    bulkSelectedIds.delete(key);
  }

  if (rowElHint) {
    rowElHint.classList.toggle("is-bulk-selected", shouldSelect);
    const cap = rowElHint.querySelector(".i-stock");
    if (cap) cap.classList.toggle("is-selected", shouldSelect);
  } else {
    updateRowBulkSelectedDom_(key, shouldSelect);
  }

  syncBulkSelectUI_();
  return true;
}

function toggleBulkItemSelection_(itemId, rowElHint) {
  if (!canUseBulkSelect_()) return;
  const key = String(itemId || "").trim();
  if (!key) return;
  const nextState = !bulkSelectedIds.has(key);
  setBulkItemSelected_(key, nextState, rowElHint);
  if (navigator.vibrate) {
    try {
      navigator.vibrate(15);
    } catch (e) {}
  }
}

window.toggleBulkSelectAllVisible = function () {
  if (!canUseBulkSelect_()) return;
  const visibleRows = getVisibleCatalogItemRows_();
  if (visibleRows.length === 0) return;

  const allSelected = visibleRows.every((row) =>
    bulkSelectedIds.has(String(row.getAttribute("data-item-id") || "")),
  );

  visibleRows.forEach((row) => {
    const idStr = String(row.getAttribute("data-item-id") || "").trim();
    if (!idStr) return;
    if (allSelected) {
      bulkSelectedIds.delete(idStr);
    } else {
      bulkSelectedIds.add(idStr);
    }
    row.classList.toggle("is-bulk-selected", !allSelected);
    const cap = row.querySelector(".i-stock");
    if (cap) cap.classList.toggle("is-selected", !allSelected);
  });

  syncBulkSelectUI_();
};

window.exitBulkSelectMode = function (silent) {
  if (bulkSelectedIds.size > 0) {
    bulkSelectedIds.clear();
  }
  const catalogEl = document.getElementById("catalog");
  if (catalogEl) {
    catalogEl.querySelectorAll(".c-item.is-bulk-selected").forEach((el) => {
      el.classList.remove("is-bulk-selected");
      const cap = el.querySelector(".i-stock");
      if (cap) cap.classList.remove("is-selected");
    });
  }
  syncBulkSelectUI_();
  if (!silent && navigator.vibrate) {
    try {
      navigator.vibrate(12);
    } catch (e) {}
  }
};

// --- POINTER EVENTS: ТАП И ПРОТЯЖКА ПО КОЛОНКЕ КАПСУЛ ОСТАТКА С АВТОСКРОЛЛОМ ---
(function initBulkSelectPointerHandlers_() {
  if (window._bulkPointerHandlersBound) return;
  window._bulkPointerHandlersBound = true;

  let drag = null;
  let autoScrollRaf = 0;

  const EDGE_ZONE_PX = 54;
  const MAX_SCROLL_STEP = 13;

  const stopAutoScroll = () => {
    if (autoScrollRaf) {
      cancelAnimationFrame(autoScrollRaf);
      autoScrollRaf = 0;
    }
  };

  const applyRangeToIndex = (targetIdx) => {
    if (!drag || targetIdx < 0 || targetIdx >= drag.rows.length) return;
    const fromIdx = Math.min(drag.lastIndex, targetIdx);
    const toIdx = Math.max(drag.lastIndex, targetIdx);
    const wantSelect = drag.action === "select";
    let anyChanged = false;

    for (let i = fromIdx; i <= toIdx; i++) {
      const row = drag.rows[i];
      if (!row) continue;
      const idStr = String(row.getAttribute("data-item-id") || "").trim();
      if (!idStr) continue;
      const had = bulkSelectedIds.has(idStr);
      if (had !== wantSelect) {
        if (wantSelect) bulkSelectedIds.add(idStr);
        else bulkSelectedIds.delete(idStr);
        row.classList.toggle("is-bulk-selected", wantSelect);
        const cap = row.querySelector(".i-stock");
        if (cap) cap.classList.toggle("is-selected", wantSelect);
        anyChanged = true;
      }
    }
    drag.lastIndex = targetIdx;
    if (anyChanged) {
      syncBulkSelectUI_();
    }
  };

  const findRowIndexAtPoint = (clientX, clientY) => {
    if (!drag || !drag.rows.length) return -1;
    // Проверяем, что палец остаётся в зоне правой колонки капсул остатка (с небольшим допуском 28px влево)
    if (clientX < drag.capsuleMinX) return -1;

    for (let i = 0; i < drag.rows.length; i++) {
      const rect = drag.rows[i].getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        return i;
      }
    }
    return -1;
  };

  const runAutoScrollTick = () => {
    autoScrollRaf = 0;
    if (!drag || !drag.active || !drag.catalogEl) return;

    const catRect = drag.catalogEl.getBoundingClientRect();
    let delta = 0;

    if (drag.clientY < catRect.top + EDGE_ZONE_PX) {
      const ratio = Math.min(
        1,
        Math.max(0, (catRect.top + EDGE_ZONE_PX - drag.clientY) / EDGE_ZONE_PX),
      );
      delta = -Math.max(2, Math.round(ratio * MAX_SCROLL_STEP));
    } else if (drag.clientY > catRect.bottom - EDGE_ZONE_PX) {
      const ratio = Math.min(
        1,
        Math.max(
          0,
          (drag.clientY - (catRect.bottom - EDGE_ZONE_PX)) / EDGE_ZONE_PX,
        ),
      );
      delta = Math.max(2, Math.round(ratio * MAX_SCROLL_STEP));
    }

    if (delta !== 0) {
      const prevTop = drag.catalogEl.scrollTop;
      drag.catalogEl.scrollTop = prevTop + delta;
      if (drag.catalogEl.scrollTop !== prevTop) {
        const clampedY = Math.min(
          catRect.bottom - 4,
          Math.max(catRect.top + 4, drag.clientY),
        );
        const hitIdx = findRowIndexAtPoint(drag.clientX, clampedY);
        if (hitIdx !== -1 && hitIdx !== drag.lastIndex) {
          applyRangeToIndex(hitIdx);
        }
        autoScrollRaf = requestAnimationFrame(runAutoScrollTick);
      }
    }
  };

  const finishDrag = (e) => {
    if (!drag) return;
    if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) {
      return;
    }
    stopAutoScroll();
    if (drag.catalogEl && drag.pointerId !== undefined) {
      try {
        if (drag.catalogEl.hasPointerCapture(drag.pointerId)) {
          drag.catalogEl.releasePointerCapture(drag.pointerId);
        }
      } catch (_) {}
    }
    window._bulkSuppressRowClickUntil = Date.now() + 360;
    window._bulkSuppressClickItemId = drag.startItemId || "";
    drag = null;
  };

  const bindCatalogPointerEvents = () => {
    const catalogEl = document.getElementById("catalog");
    if (!catalogEl || catalogEl._bulkPointerBound) return;
    catalogEl._bulkPointerBound = true;

    catalogEl.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!canUseBulkSelect_()) return;
      const cap =
        e.target && e.target.closest ? e.target.closest(".i-stock") : null;
      if (!cap || !catalogEl.contains(cap)) return;
      const rowEl = cap.closest(".c-item");
      if (!rowEl) return;

      e.preventDefault();
      e.stopPropagation();

      if (typeof window.cancelItemHold === "function") {
        window.cancelItemHold();
      }
      window.isItemLongPress = false;

      const itemId = String(rowEl.getAttribute("data-item-id") || "").trim();
      if (!itemId) return;

      const visibleRows = getVisibleCatalogItemRows_();
      const startIndex = visibleRows.indexOf(rowEl);
      if (startIndex === -1) return;

      const capRect = cap.getBoundingClientRect();
      const action = bulkSelectedIds.has(itemId) ? "deselect" : "select";

      setBulkItemSelected_(itemId, action === "select", rowEl);
      if (navigator.vibrate) {
        try {
          navigator.vibrate(18);
        } catch (_) {}
      }

      drag = {
        active: true,
        pointerId: e.pointerId,
        action: action,
        startItemId: itemId,
        rows: visibleRows,
        lastIndex: startIndex,
        catalogEl: catalogEl,
        capsuleMinX: capRect.left - 28,
        clientX: e.clientX,
        clientY: e.clientY,
      };
      window._bulkSuppressRowClickUntil = Date.now() + 500;
      window._bulkSuppressClickItemId = itemId;

      try {
        catalogEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    catalogEl.addEventListener("pointermove", (e) => {
      if (!drag || !drag.active || e.pointerId !== drag.pointerId) return;
      e.preventDefault();
      drag.clientX = e.clientX;
      drag.clientY = e.clientY;

      const hitIdx = findRowIndexAtPoint(e.clientX, e.clientY);
      if (hitIdx !== -1 && hitIdx !== drag.lastIndex) {
        applyRangeToIndex(hitIdx);
      }

      const catRect = catalogEl.getBoundingClientRect();
      const nearEdge =
        e.clientY < catRect.top + EDGE_ZONE_PX ||
        e.clientY > catRect.bottom - EDGE_ZONE_PX;
      if (nearEdge && !autoScrollRaf) {
        autoScrollRaf = requestAnimationFrame(runAutoScrollTick);
      } else if (!nearEdge && autoScrollRaf) {
        stopAutoScroll();
      }
    });

    catalogEl.addEventListener("pointerup", finishDrag);
    catalogEl.addEventListener("pointercancel", finishDrag);
    window.addEventListener("blur", () => finishDrag(null));
  };

  // Закрытие модалок и сброс мультивыбора по клавише Escape на десктопе
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const bulkCatModal = document.getElementById("bulk-category-modal");
    if (bulkCatModal && bulkCatModal.style.display === "flex") {
      window.closeBulkCategoryModal();
      return;
    }
    const bulkKaspiModal = document.getElementById("bulk-kaspi-modal");
    if (bulkKaspiModal && bulkKaspiModal.style.display === "flex") {
      window.closeBulkKaspiModal();
      return;
    }
    const markupModal = document.getElementById("category-markup-modal");
    if (
      markupModal &&
      markupModal.style.display === "flex" &&
      window._bulkMarkupActive === true
    ) {
      closeCategoryMarkup();
      return;
    }
    if (isBulkSelectActive_()) {
      window.exitBulkSelectMode();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindCatalogPointerEvents, {
      once: true,
    });
  } else {
    bindCatalogPointerEvents();
  }
})();

function showBulkToast_(icon, text) {
  if (!text) return;
  if (typeof Swal !== "undefined" && Swal && typeof Swal.fire === "function") {
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: icon || "info",
      title: text,
      showConfirmButton: false,
      timer: icon === "error" || icon === "warning" ? 4500 : 2800,
      timerProgressBar: true,
      background: "var(--bg-modal)",
      color: "var(--text-main)",
      didOpen: (toastEl) => {
        const container = toastEl && toastEl.closest(".swal2-container");
        if (container) container.style.zIndex = "2147483640";
      },
    });
  } else {
    alert(text);
  }
}

function setBulkModalBusy_(modalId, isBusy) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.querySelectorAll("button, input, select").forEach((el) => {
    if (isBusy) {
      el.dataset.prevDisabled = el.disabled ? "1" : "0";
      el.disabled = true;
    } else {
      if (el.dataset.prevDisabled === "0") {
        el.disabled = false;
      }
      delete el.dataset.prevDisabled;
    }
  });
}

function isProtectedSheetErrorText_(rawText) {
  const s = String(rawText || "");
  return /защищен|protected/i.test(s);
}

function formatBulkServerErrorMessage_(rawText, tr) {
  const dict = tr || getBulkDict_();
  if (isProtectedSheetErrorText_(rawText)) {
    return (
      dict.bulk_err_protected_sheet ||
      "Нет прав на изменение защищённой области таблицы. Обратитесь к владельцу таблицы."
    );
  }
  return String(rawText || "").trim() || dict.bulk_err_server || "Не удалось применить изменения";
}

async function executeBulkUpdateRequest_(operation, params, modalId) {
  const tr = getBulkDict_();
  if (window._bulkOpInFlight) return null;
  if (!canUseBulkSelect_() || bulkSelectedIds.size === 0) return null;

  if (!navigator.onLine) {
    showBulkToast_(
      "warning",
      tr.bulk_err_offline ||
        "Для массовых изменений требуется подключение к интернету",
    );
    return null;
  }

  const skus = Array.from(bulkSelectedIds);
  window._bulkOpInFlight = true;
  if (modalId) setBulkModalBusy_(modalId, true);
  if (typeof window.showLoading === "function") {
    window.showLoading(tr.bulk_saving || "Применяем изменения...", "bulk_saving");
  }

  try {
    const res = await window.smartFetch(
      GATEWAY_URL,
      {
        action: "batch_update_items",
        api_key: CLIENT_API_KEY,
        skus: skus,
        operation: operation,
        params: params,
      },
      null,
      1,
    );

    if (!res) {
      showBulkToast_(
        "error",
        tr.err_network || tr.bulk_err_server || "Ошибка сети",
      );
      return null;
    }

    if (
      res.error === "STAFF_KEY_REVOKED" ||
      res.error === "AUTH_EXPIRED" ||
      res.error === "INVALID_API_KEY"
    ) {
      return null;
    }

    if (!res.success) {
      let errMsg = formatBulkServerErrorMessage_(
        res.message || res.error || "",
        tr,
      );
      if (res.error === "PRICE_NON_POSITIVE") {
        const sampleStr = Array.isArray(res.sample_names) && res.sample_names.length > 0
          ? res.sample_names.join(", ")
          : "—";
        errMsg = String(
          tr.bulk_price_err_non_positive ||
            "Нельзя применить: у {count} поз. итоговая цена станет ≤ 0 (напр.: {samples})",
        )
          .replace("{count}", String(res.invalid_count || 1))
          .replace("{samples}", sampleStr);
      }
      showBulkToast_("error", errMsg);
      return null;
    }

    // Немедленно обновляем db и db_cache из ответа сервера
    if (Array.isArray(res.updated_items) && res.updated_items.length > 0) {
      const byId = new Map(db.map((it) => [String(it.id), it]));
      res.updated_items.forEach((upd) => {
        const target = byId.get(String(upd.id));
        if (!target) return;
        if (upd.category !== undefined) target.category = upd.category;
        if (upd.price !== undefined) target.price = upd.price;
        if (upd.kaspi_reserve !== undefined) {
          target.kaspi_reserve = upd.kaspi_reserve;
        }
      });
      window.safeLocalStorageSet("db_cache", JSON.stringify(db));
    }

    if (res.updated_at) {
      window.safeLocalStorageSet("db_timestamp", String(res.updated_at));
    }

    // Если при активном фильтре категории товары перенесли в другую категорию —
    // снимаем с них выделение, чтобы не держать скрытые товары выделенными
    if (
      operation === "category" &&
      currentCategory !== "all" &&
      params &&
      normalizeCategory(params.category) !== normalizeCategory(currentCategory)
    ) {
      skus.forEach((id) => bulkSelectedIds.delete(String(id)));
    }

    render();

    const updatedCount = Number(res.updated_count) || 0;
    const skippedNoCost = Number(res.skipped_no_cost) || 0;
    if (skippedNoCost > 0) {
      const msg = String(
        tr.bulk_done_updated_skipped_cost ||
          "Обновлено: {count} (пропущено без себестоимости: {skipped})",
      )
        .replace("{count}", String(updatedCount))
        .replace("{skipped}", String(skippedNoCost));
      showBulkToast_(updatedCount > 0 ? "success" : "warning", msg);
    } else {
      const msg = String(
        tr.bulk_done_updated || "Обновлено товаров: {count}",
      ).replace("{count}", String(updatedCount));
      showBulkToast_("success", msg);
    }

    if (navigator.vibrate) {
      try {
        navigator.vibrate([25, 40, 25]);
      } catch (_) {}
    }

    return res;
  } catch (err) {
    console.error("executeBulkUpdateRequest_ error:", err);
    const rawErrMsg = err && err.message ? String(err.message) : "";
    const toastMsg = isProtectedSheetErrorText_(rawErrMsg)
      ? formatBulkServerErrorMessage_(rawErrMsg, tr)
      : (tr.bulk_err_server || "Не удалось применить изменения") +
        (rawErrMsg ? `: ${rawErrMsg}` : "");
    showBulkToast_("error", toastMsg);
    return null;
  } finally {
    window._bulkOpInFlight = false;
    if (modalId) setBulkModalBusy_(modalId, false);
    if (typeof window.hideLoading === "function") {
      window.hideLoading();
    }
  }
}

// --- 1. МАССОВАЯ СМЕНА КАТЕГОРИИ (<select>, единый стиль с переименованием) ---
window.openBulkCategoryModal = function () {
  if (!isBulkSelectActive_()) return;
  const tr = getBulkDict_();
  const modal = document.getElementById("bulk-category-modal");
  const subEl = document.getElementById("bulk-cat-subtitle");
  const selectEl = document.getElementById("bulk-cat-select");
  const newWrap = document.getElementById("bulk-cat-new-wrap");
  const newInput = document.getElementById("bulk-cat-new-input");
  if (!modal || !selectEl) return;

  if (subEl) {
    subEl.textContent = String(
      tr.bulk_selected_count || "Выбрано: {count}",
    ).replace("{count}", String(bulkSelectedIds.size));
  }

  // Проверяем, есть ли у всех выбранных товаров одна общая категория
  const selectedItems = db.filter((it) => bulkSelectedIds.has(String(it.id)));
  const selectedCats = new Set(
    selectedItems.map((it) => normalizeCategory(it.category)),
  );
  const preselectedCat =
    selectedCats.size === 1 ? Array.from(selectedCats)[0] : "";
  window._bulkCategoryChoice = preselectedCat;

  const uniqueCats = Array.from(
    new Set(
      db
        .map((it) => normalizeCategory(it.category))
        .filter((c) => c && c !== "Без категории"),
    ),
  ).sort((a, b) => a.localeCompare(b, "ru"));

  selectEl.innerHTML = "";

  const addOpt = (val, label, opts) => {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = label;
    if (opts && opts.disabled) opt.disabled = true;
    if (opts && opts.selected) opt.selected = true;
    selectEl.appendChild(opt);
  };

  if (!preselectedCat) {
    addOpt("", tr.cat_rename_not_selected || "Не выбрано", {
      disabled: true,
      selected: true,
    });
  }

  addOpt("Без категории", tr.cat_uncategorized || "Без категории", {
    selected: preselectedCat === "Без категории",
  });
  uniqueCats.forEach((cat) => {
    addOpt(cat, cat, { selected: preselectedCat === cat });
  });
  addOpt(
    "__new__",
    tr.cat_rename_new_btn || tr.qe_new_category || "+ Новая категория",
  );

  selectEl.style.display = "block";
  if (newWrap) newWrap.style.display = "none";
  if (newInput) newInput.value = "";

  modal.style.display = "flex";
};

window.onBulkCategorySelectChange_ = function (val) {
  window._bulkCategoryChoice = String(val || "").trim();
  const selectEl = document.getElementById("bulk-cat-select");
  const newWrap = document.getElementById("bulk-cat-new-wrap");
  const newInput = document.getElementById("bulk-cat-new-input");
  const isNew = window._bulkCategoryChoice === "__new__";

  if (selectEl) selectEl.style.display = isNew ? "none" : "block";
  if (newWrap) newWrap.style.display = isNew ? "flex" : "none";
  if (isNew && newInput) {
    newInput.value = "";
    setTimeout(() => {
      try {
        newInput.focus({ preventScroll: true });
      } catch (_) {
        try {
          newInput.focus();
        } catch (__) {}
      }
    }, 30);
  }
};

window.cancelBulkNewCategory_ = function () {
  const selectEl = document.getElementById("bulk-cat-select");
  const newWrap = document.getElementById("bulk-cat-new-wrap");
  const newInput = document.getElementById("bulk-cat-new-input");
  if (newWrap) newWrap.style.display = "none";
  if (newInput) newInput.value = "";
  if (selectEl) {
    selectEl.style.display = "block";
    selectEl.value = selectEl.options.length > 0 ? selectEl.options[0].value : "";
    window._bulkCategoryChoice =
      selectEl.value === "__new__" ? "" : String(selectEl.value || "").trim();
  } else {
    window._bulkCategoryChoice = "";
  }
};

window.closeBulkCategoryModal = function () {
  const modal = document.getElementById("bulk-category-modal");
  if (modal) modal.style.display = "none";
};

window.applyBulkCategoryChange = async function () {
  if (!isBulkSelectActive_() || window._bulkOpInFlight) return;
  const tr = getBulkDict_();
  let chosen = String(window._bulkCategoryChoice || "").trim();
  if (chosen === "__new__") {
    const inp = document.getElementById("bulk-cat-new-input");
    chosen = inp ? String(inp.value || "").trim() : "";
  }
  if (!chosen) {
    showBulkToast_(
      "warning",
      tr.bulk_cat_err_empty || "Выберите категорию или введите название новой",
    );
    return;
  }

  const res = await executeBulkUpdateRequest_(
    "category",
    { category: normalizeCategory(chosen) },
    "bulk-category-modal",
  );
  if (res && res.success) {
    window.closeBulkCategoryModal();
  }
};

// --- 2. МАССОВОЕ ИЗМЕНЕНИЕ ЦЕНЫ (ПЕРЕИСПОЛЬЗОВАНИЕ #category-markup-modal + КАСТОМНЫЙ NUMPAD) ---
function getSelectedBulkPriceMode_() {
  const setR = document.getElementById("catTypeSet");
  const fixR = document.getElementById("catTypeFix");
  if (setR && setR.checked) return "set";
  if (fixR && fixR.checked) return "fix";
  return "percent";
}

function getSelectedBulkPriceBase_() {
  const costR = document.getElementById("bulkPriceBaseCost");
  return costR && costR.checked ? "cost" : "price";
}

function formatMarkupDisplayVal_(rawStr, formatSpaces) {
  const str = String(rawStr || "").replace(/[\s\u00A0]+/g, "");
  if (!str) return "";
  if (str === "-") return "-";
  const isNeg = str.startsWith("-");
  const digits = (isNeg ? str.slice(1) : str).replace(/\D/g, "");
  if (!digits) return isNeg ? "-" : "";
  const formatted = formatSpaces
    ? Number(digits).toLocaleString("ru-RU").replace(/,/g, " ")
    : digits;
  return isNeg ? "-" + formatted : formatted;
}

window.markupNumpadInput_ = function (key, ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  const valInput = document.getElementById("catMarkupValue");
  if (!valInput || valInput.disabled) return;

  const isBulk = window._bulkMarkupActive === true;
  const priceMode = isBulk
    ? getSelectedBulkPriceMode_()
    : document.getElementById("catTypeFix") &&
        document.getElementById("catTypeFix").checked
      ? "fix"
      : "percent";
  const allowNeg = isBulk && priceMode !== "set";
  const useSpaces = priceMode !== "percent";

  let clean = String(valInput.value || "").replace(/[\s\u00A0]+/g, "");
  const isNeg = allowNeg && clean.startsWith("-");
  let digits = (clean.startsWith("-") ? clean.slice(1) : clean).replace(
    /\D/g,
    "",
  );

  if (key === "C") {
    valInput.value = "";
  } else if (key === "DEL") {
    if (digits.length > 0) {
      digits = digits.slice(0, -1);
      valInput.value = formatMarkupDisplayVal_(
        (isNeg ? "-" : "") + digits,
        useSpaces,
      );
    } else if (isNeg) {
      valInput.value = "";
    }
  } else if (/^\d$/.test(String(key))) {
    if (digits === "0") digits = "";
    if (digits.length < 9) {
      digits += String(key);
    }
    valInput.value = formatMarkupDisplayVal_(
      (isNeg ? "-" : "") + digits,
      useSpaces,
    );
  }

  if (isBulk) {
    window.updateBulkPricePreview_();
  }
};

window.onMarkupModeChange_ = function () {
  const tr = getBulkDict_();
  const isBulk = window._bulkMarkupActive === true;
  const priceMode = isBulk
    ? getSelectedBulkPriceMode_()
    : document.getElementById("catTypeFix") &&
        document.getElementById("catTypeFix").checked
      ? "fix"
      : "percent";
  const isSet = isBulk && priceMode === "set";

  const unitBadge = document.getElementById("markup-unit-badge");
  if (unitBadge) {
    unitBadge.textContent = priceMode === "percent" ? "%" : "₸";
  }

  if (!isBulk) {
    const valInputCat = document.getElementById("catMarkupValue");
    if (valInputCat && valInputCat.value) {
      valInputCat.value = formatMarkupDisplayVal_(
        valInputCat.value.replace(/^-+/, ""),
        priceMode === "fix",
      );
    }
    return;
  }

  const baseWrap = document.getElementById("bulk-price-base-wrap");
  if (baseWrap) baseWrap.style.display = isSet ? "none" : "block";

  const signBtn = document.getElementById("btn-markup-sign");
  if (signBtn) signBtn.style.display = isSet ? "none" : "flex";

  const valInput = document.getElementById("catMarkupValue");
  if (valInput) {
    let phKey = "bulk_price_ph_percent";
    let phFallback = "Напр. 15 или -10 (%)";
    if (priceMode === "fix") {
      phKey = "bulk_price_ph_fix";
      phFallback = "Напр. 500 или -500 (₸)";
    } else if (priceMode === "set") {
      phKey = "bulk_price_ph_set";
      phFallback = "Напр. 25 000 ₸";
    }
    valInput.setAttribute("data-i18n-placeholder", phKey);
    valInput.placeholder = tr[phKey] || phFallback;

    let curVal = String(valInput.value || "").trim();
    if (isSet && curVal.startsWith("-")) {
      curVal = curVal.replace(/^-+/, "");
    }
    if (curVal) {
      valInput.value = formatMarkupDisplayVal_(curVal, priceMode !== "percent");
    }
  }

  window.updateBulkPricePreview_();
};

window.toggleMarkupInputSign_ = function () {
  const valInput = document.getElementById("catMarkupValue");
  if (!valInput) return;
  const raw = String(valInput.value || "").trim();
  if (!raw) {
    valInput.value = "-";
  } else if (raw.startsWith("-")) {
    valInput.value = raw.slice(1);
  } else {
    valInput.value = "-" + raw.replace(/^\+/, "");
  }
  window.updateBulkPricePreview_();
};

function computeBulkPriceValidation_() {
  const priceMode = getSelectedBulkPriceMode_();
  const baseType = getSelectedBulkPriceBase_();
  // Округление до 100 ₸ включено автоматически в расчётных режимах (% и ₸),
  // а для вкладки «Новая цена» сохраняется точная введённая цена без принудительного округления.
  const roundTo100 = priceMode !== "set";
  const valInput = document.getElementById("catMarkupValue");
  const rawStr = valInput
    ? String(valInput.value || "").replace(/[\s\u00A0]+/g, "").replace(",", ".")
    : "";
  const hasVal = rawStr !== "" && rawStr !== "-" && rawStr !== "+";
  const numVal = hasVal ? parseFloat(rawStr) : NaN;

  const selectedItems = db.filter((it) => bulkSelectedIds.has(String(it.id)));
  let noCostCount = 0;
  let eligibleCount = 0;
  const invalidNames = [];

  for (let i = 0; i < selectedItems.length; i++) {
    const it = selectedItems[i];
    if (priceMode !== "set" && baseType === "cost") {
      const cVal = Number(it.cost) || 0;
      if (cVal <= 0) {
        noCostCount++;
        continue;
      }
    }
    eligibleCount++;
    if (!Number.isFinite(numVal)) continue;

    let rawNew = 0;
    if (priceMode === "set") {
      rawNew = numVal;
    } else {
      const baseVal =
        baseType === "cost" ? Number(it.cost) || 0 : Number(it.price) || 0;
      rawNew =
        priceMode === "percent"
          ? baseVal + baseVal * (numVal / 100)
          : baseVal + numVal;
    }

    if (!Number.isFinite(rawNew) || rawNew <= 0) {
      invalidNames.push(it.name || String(it.id));
      continue;
    }
    const finalP = roundTo100
      ? Math.ceil(rawNew / 100) * 100
      : Math.round(rawNew);
    if (!Number.isFinite(finalP) || finalP <= 0) {
      invalidNames.push(it.name || String(it.id));
    }
  }

  return {
    priceMode,
    baseType,
    roundTo100,
    hasVal,
    numVal,
    selectedCount: selectedItems.length,
    noCostCount,
    eligibleCount,
    invalidNames,
  };
}

window.updateBulkPricePreview_ = function () {
  if (window._bulkMarkupActive !== true) return;
  const tr = getBulkDict_();
  const hintEl = document.getElementById("bulk-price-hint");
  const applyBtn = document.getElementById("btn-markup-apply");
  if (!hintEl) return;

  const st = computeBulkPriceValidation_();
  hintEl.className = "bulk-price-hint";
  hintEl.style.display = "none";
  hintEl.textContent = "";
  let blockApply = false;

  if (st.priceMode !== "set" && st.baseType === "cost" && st.eligibleCount === 0) {
    hintEl.classList.add("bulk-price-hint--err");
    hintEl.textContent =
      tr.bulk_price_err_all_no_cost ||
      "Ни у одного выбранного товара не указана себестоимость";
    hintEl.style.display = "block";
    blockApply = true;
  } else if (st.hasVal && (!Number.isFinite(st.numVal) || (st.priceMode === "set" && st.numVal <= 0))) {
    hintEl.classList.add("bulk-price-hint--err");
    hintEl.textContent =
      st.priceMode === "set"
        ? tr.bulk_price_err_set_positive || "Новая цена должна быть больше 0"
        : tr.bulk_price_err_val || "Введите корректное числовое значение";
    hintEl.style.display = "block";
    blockApply = true;
  } else if (st.hasVal && st.invalidNames.length > 0) {
    hintEl.classList.add("bulk-price-hint--err");
    hintEl.textContent = String(
      tr.bulk_price_err_non_positive ||
        "Нельзя применить: у {count} поз. итоговая цена станет ≤ 0 (напр.: {samples})",
    )
      .replace("{count}", String(st.invalidNames.length))
      .replace("{samples}", st.invalidNames.slice(0, 3).join(", "));
    hintEl.style.display = "block";
    blockApply = true;
  } else if (st.priceMode !== "set" && st.baseType === "cost" && st.noCostCount > 0) {
    hintEl.classList.add("bulk-price-hint--warn");
    hintEl.textContent = String(
      tr.bulk_price_warn_no_cost ||
        "У {count} из выбранных товаров нет себестоимости — они будут пропущены",
    ).replace("{count}", String(st.noCostCount));
    hintEl.style.display = "block";
  }

  if (applyBtn && !window._bulkOpInFlight) {
    applyBtn.disabled = blockApply;
  }
};

window.openBulkPriceModal = function () {
  if (!isBulkSelectActive_()) return;
  window._bulkMarkupActive = true;
  targetMarkupCategory = null;

  const tr = getBulkDict_();
  const titleEl = document.getElementById("markup-modal-title");
  if (titleEl) {
    titleEl.setAttribute("data-i18n", "bulk_price_title");
    titleEl.innerText = tr.bulk_price_title || "ИЗМЕНЕНИЕ ЦЕНЫ";
  }
  const subEl = document.getElementById("markup-category-name");
  if (subEl) {
    subEl.innerText = String(
      tr.bulk_selected_count || "Выбрано: {count}",
    ).replace("{count}", String(bulkSelectedIds.size));
    subEl.scrollLeft = 0;
  }

  const pctRadio = document.getElementById("catTypePercent");
  if (pctRadio) pctRadio.checked = true;
  const setLabel = document.getElementById("catTypeSetLabel");
  if (setLabel) setLabel.style.display = "";
  const basePriceRadio = document.getElementById("bulkPriceBasePrice");
  if (basePriceRadio) basePriceRadio.checked = true;
  const valInput = document.getElementById("catMarkupValue");
  if (valInput) {
    valInput.value = "";
    valInput.readOnly = window.matchMedia("(pointer: coarse)").matches;
  }

  window.onMarkupModeChange_();

  const markupModal = document.getElementById("category-markup-modal");
  if (markupModal) {
    markupModal.style.display = "flex";
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(markupModal);
    }
  }
};

window.applyBulkPriceChange = async function () {
  if (!isBulkSelectActive_() || window._bulkOpInFlight) return;
  const tr = getBulkDict_();
  const st = computeBulkPriceValidation_();

  if (st.priceMode !== "set" && st.baseType === "cost" && st.eligibleCount === 0) {
    showBulkToast_(
      "warning",
      tr.bulk_price_err_all_no_cost ||
        "Ни у одного выбранного товара не указана себестоимость",
    );
    return;
  }
  if (!st.hasVal || !Number.isFinite(st.numVal)) {
    showBulkToast_(
      "warning",
      tr.bulk_price_err_val || "Введите корректное числовое значение",
    );
    return;
  }
  if (st.priceMode === "set" && st.numVal <= 0) {
    showBulkToast_(
      "warning",
      tr.bulk_price_err_set_positive || "Новая цена должна быть больше 0",
    );
    return;
  }
  if (st.invalidNames.length > 0) {
    window.updateBulkPricePreview_();
    return;
  }

  const res = await executeBulkUpdateRequest_(
    "price",
    {
      mode: st.priceMode,
      base: st.baseType,
      value: st.numVal,
      roundTo100: st.roundTo100,
    },
    "category-markup-modal",
  );
  if (res && res.success) {
    closeCategoryMarkup();
  }
};

// --- 3. МАССОВОЕ УПРАВЛЕНИЕ KASPI (РЕЗЕРВ / OFF / ВЕСЬ ОСТАТОК + КАСТОМНЫЙ NUMPAD) ---
window.bulkKaspiNumpadInput_ = function (key, ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  const inp = document.getElementById("bulk-kaspi-reserve-input");
  if (!inp || inp.disabled) return;
  let digits = String(inp.value || "").replace(/\D/g, "");
  if (key === "C") {
    digits = "";
  } else if (key === "DEL") {
    digits = digits.slice(0, -1);
  } else if (/^\d$/.test(String(key))) {
    if (digits === "0") digits = "";
    if (digits.length < 6) {
      digits += String(key);
    }
  }
  inp.value = digits;
};

window.onBulkKaspiModeChange_ = function () {
  const modeRes = document.getElementById("bulkKaspiModeReserve");
  const modeOff = document.getElementById("bulkKaspiModeOff");
  const modeAll = document.getElementById("bulkKaspiModeAll");
  const wrap = document.getElementById("bulk-kaspi-reserve-wrap");
  const inp = document.getElementById("bulk-kaspi-reserve-input");

  const isReserve = Boolean(modeRes && modeRes.checked);
  const isOff = Boolean(modeOff && modeOff.checked);
  if (wrap) wrap.style.display = isReserve ? "block" : "none";

  const offDelayNote = document.getElementById("bulk-kaspi-off-delay-note");
  if (offDelayNote) offDelayNote.style.display = isOff ? "block" : "none";

  const optAll = document.getElementById("bulk-kaspi-opt-all");
  const optRes = document.getElementById("bulk-kaspi-opt-reserve");
  const optOff = document.getElementById("bulk-kaspi-opt-off");
  if (optAll) optAll.classList.toggle("is-active", Boolean(modeAll && modeAll.checked));
  if (optRes) optRes.classList.toggle("is-active", isReserve);
  if (optOff) optOff.classList.toggle("is-active", isOff);

  if (isReserve && inp) {
    inp.readOnly = window.matchMedia("(pointer: coarse)").matches;
    if (!inp.readOnly) {
      setTimeout(() => {
        try {
          inp.focus();
        } catch (_) {}
      }, 30);
    }
  }
};

window.openBulkKaspiModal = function () {
  if (!isBulkSelectActive_()) return;
  const tr = getBulkDict_();
  const modal = document.getElementById("bulk-kaspi-modal");
  const subEl = document.getElementById("bulk-kaspi-subtitle");
  const inp = document.getElementById("bulk-kaspi-reserve-input");
  if (!modal) return;

  if (subEl) {
    subEl.textContent = String(
      tr.bulk_selected_count || "Выбрано: {count}",
    ).replace("{count}", String(bulkSelectedIds.size));
  }

  // Если у всех выбранных товаров одинаковое текущее значение Kaspi_Reserve — подставляем его
  const selectedItems = db.filter((it) => bulkSelectedIds.has(String(it.id)));
  const normVals = new Set(
    selectedItems.map((it) => normalizeKaspiReserveClient_(it.kaspi_reserve)),
  );
  const commonVal = normVals.size === 1 ? Array.from(normVals)[0] : "";

  const rAll = document.getElementById("bulkKaspiModeAll");
  const rRes = document.getElementById("bulkKaspiModeReserve");
  const rOff = document.getElementById("bulkKaspiModeOff");

  if (commonVal === "OFF" && rOff) {
    rOff.checked = true;
    if (inp) inp.value = "";
  } else if (typeof commonVal === "number" && commonVal >= 1 && rRes) {
    rRes.checked = true;
    if (inp) inp.value = String(commonVal);
  } else if (rAll) {
    rAll.checked = true;
    if (inp) inp.value = "";
  }

  window.onBulkKaspiModeChange_();
  modal.style.display = "flex";
};

window.closeBulkKaspiModal = function () {
  const modal = document.getElementById("bulk-kaspi-modal");
  if (modal) modal.style.display = "none";
};

window.applyBulkKaspiReserve = async function () {
  if (!isBulkSelectActive_() || window._bulkOpInFlight) return;
  const tr = getBulkDict_();
  const rRes = document.getElementById("bulkKaspiModeReserve");
  const rOff = document.getElementById("bulkKaspiModeOff");

  let modeVal = "all";
  let reserveVal = 0;

  if (rOff && rOff.checked) {
    modeVal = "off";
  } else if (rRes && rRes.checked) {
    modeVal = "reserve";
    const inp = document.getElementById("bulk-kaspi-reserve-input");
    const rawStr = inp ? String(inp.value || "").replace(/[\s\u00A0]+/g, "") : "";
    if (!/^\d+$/.test(rawStr)) {
      showBulkToast_(
        "warning",
        tr.bulk_kaspi_err_reserve || "Введите целое число резерва от 1 и выше",
      );
      return;
    }
    reserveVal = parseInt(rawStr, 10);
    if (!Number.isFinite(reserveVal) || reserveVal < 1) {
      showBulkToast_(
        "warning",
        tr.bulk_kaspi_err_reserve || "Введите целое число резерва от 1 и выше",
      );
      return;
    }
  }

  const res = await executeBulkUpdateRequest_(
    "kaspiReserve",
    { mode: modeVal, value: reserveVal },
    "bulk-kaspi-modal",
  );
  if (res && res.success) {
    window.closeBulkKaspiModal();
  }
};

// === НОВЫЙ БЛОК ЛОГИКИ МЕНЮ ДЕЙСТВИЙ ===
let actionMenuTargetCategory = "";

function openCategoryActionMenu(catName) {
  actionMenuTargetCategory = catName;
  
  const t = typeof translations !== 'undefined' && translations[currentLang] ? translations[currentLang] : {};
  
  // 1. Имя категории
  const actionCatNameEl = document.getElementById("action-menu-category-name");
  if (actionCatNameEl) {
    actionCatNameEl.innerText =
      catName === "all" ? t.cat_all || "Все" : catName;
    actionCatNameEl.scrollLeft = 0;
  }
    
  // 2. Переводим заголовок окна
  const title = document.getElementById("action-menu-title");
  if (title) title.innerText = t.cat_manage_title || "УПРАВЛЕНИЕ КАТЕГОРИЕЙ";

  // 3. Переводим "Наценка" (сохраняем иконку)
  const markupBtn = document.getElementById("btn-action-markup");
  if (markupBtn) markupBtn.innerHTML = `💰 ${t.cat_manage_markup || "НАЦЕНКА"}`;

  // 4. Переводим кнопку "Переименовать" (сохраняем иконку)
  const renameBtn = document.getElementById("btn-action-rename");
  if (renameBtn) renameBtn.innerHTML = `✏️ ${t.cat_manage_rename || "ПЕРЕИМЕНОВАТЬ"}`;

  // 5. Переводим кнопку "Отмена"
  const cancelBtn = document.getElementById("btn-action-cancel");
  if (cancelBtn) cancelBtn.innerText = t.cat_manage_cancel || "ОТМЕНА";
    
  document.getElementById("btn-action-rename").style.display = catName === "all" ? "none" : "block";
  const actionMenuModal = document.getElementById("category-action-menu-modal");
  if (actionMenuModal) {
    actionMenuModal.style.display = "flex";
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(actionMenuModal);
    }
  }
}

function closeCategoryActionMenu() {
  document.getElementById("category-action-menu-modal").style.display = "none";
}

function triggerCategoryMarkup() {
  closeCategoryActionMenu();
  // Передаем эстафету старой функции
  openCategoryMarkup(actionMenuTargetCategory);
}

window.triggerCategoryRename = function() {
    // 1. СНАЧАЛА читаем имя категории
    const oldName = typeof actionMenuTargetCategory !== 'undefined' ? actionMenuTargetCategory : window.actionMenuTargetCategory;
    
    // Если категории нет или это "all", тихо выходим
    if (!oldName || oldName === 'all') {
        console.warn("Категория не найдена, прерываем.");
        return; 
    }
    
    // 2. ТОЛЬКО ПОТОМ закрываем предыдущее окно
    if (typeof closeCategoryActionMenu === 'function') {
        closeCategoryActionMenu();
    }
    
    window.targetCategoryToRename = oldName; 
    const t = typeof translations !== 'undefined' && translations[currentLang] ? translations[currentLang] : {};
    
    // БЕЗОПАСНАЯ ПРИВЯЗКА (проверяем наличие элементов)
    // Название текущей категории всегда выводим с новой строки, чтобы оно не разрывалось
    const titleEl = document.getElementById("rename-modal-title");
    if (titleEl) {
        const actionLabel = t.cat_rename_title || "ПЕРЕИМЕНОВАНИЕ";
        const displayOldName =
            oldName === "Без категории"
                ? (t.cat_uncategorized || "Без категории")
                : oldName;
        titleEl.innerHTML =
            `<span class="rename-modal-title-main">${window.escapeHtml(actionLabel)}</span>` +
            `<span class="rename-modal-title-cat">&laquo;${window.escapeHtml(displayOldName)}&raquo;</span>`;
    }
    
    const saveBtn = document.getElementById("btn-rename-save");
    if (saveBtn) saveBtn.innerText = t.cat_rename_save || "СОХРАНИТЬ";
    
    const cancelBtn = document.getElementById("btn-rename-cancel");
    if (cancelBtn) cancelBtn.innerText = t.cat_manage_cancel || "ОТМЕНА";
    
    const inputEl = document.getElementById("rename-new-category-input");
    if (inputEl) inputEl.placeholder = t.cat_rename_new_ph || "Введите название...";
    
    // Сброс состояния с проверками
    const dropdownWrap = document.getElementById("rename-category-dropdown");
    if (dropdownWrap) dropdownWrap.style.display = "none";
    
    const newCatWrap = document.getElementById("rename-new-category-wrapper");
    if (newCatWrap) newCatWrap.style.display = "none";
    
    const triggerBtn = document.getElementById("rename-category-trigger");
    if (triggerBtn) triggerBtn.style.display = "flex";
    
    const hiddenVal = document.getElementById("rename-category-hidden");
    if (hiddenVal) hiddenVal.value = "";
    
    const displaySpan = document.getElementById("rename-category-display");
    if (displaySpan) displaySpan.innerText = t.cat_rename_not_selected || "Не выбрано";
    
    if (inputEl) inputEl.value = "";
    
    const arrowSpan = document.getElementById("rename-category-arrow");
    if (arrowSpan) arrowSpan.style.transform = "rotate(0deg)";
    
    const modalEl = document.getElementById("category-rename-modal");
    if (!modalEl) {
        console.error("ОШИБКА: HTML-разметка окна category-rename-modal не найдена на странице!");
        return; // Выходим, чтобы не было ошибок дальше
    }

    // Собираем категории для выпадающего списка
    if (dropdownWrap) {
        let html = `<div data-val="0" data-text="${t.cat_rename_not_selected || "Не выбрано"}" onclick="handleRenameCatClick(this)" style="padding: 10px; cursor: pointer; border-bottom: 1px solid var(--border-light); color: var(--text-main);">${t.cat_rename_not_selected || "Не выбрано"}</div>`;
        
        let categories = new Set();
        // Собираем категории ИЗ БАЗЫ ТОВАРОВ, а не с экрана
        if (typeof db !== 'undefined' && Array.isArray(db)) {
            db.forEach(item => {
                if (item.category && item.category.trim() !== "") {
                    categories.add(item.category.trim());
                }
            });
        }
        // Удаляем из списка текущую категорию (чтобы нельзя было переименовать в саму себя)
        categories.delete(oldName);
        
        categories.forEach(cat => {
            const safeCat = window.escapeHtml(cat);
            html += `<div data-val="${safeCat}" data-text="${safeCat}" onclick="handleRenameCatClick(this)" style="padding: 10px; cursor: pointer; border-bottom: 1px solid var(--border-light); color: var(--text-main);">${safeCat}</div>`;
        });
        
        const safeNewCatBtn = window.escapeHtml(t.cat_rename_new_btn || "+ Новая категория");
        html += `<div data-val="new" data-text="${safeNewCatBtn}" onclick="handleRenameCatClick(this)" style="padding: 10px; cursor: pointer; color: var(--accent-green, #4caf50); font-weight: bold;">${safeNewCatBtn}</div>`;
        
        dropdownWrap.innerHTML = html;
    }

    modalEl.style.display = "flex";
};

window.closeCategoryRenameModal = function() {
    document.getElementById("category-rename-modal").style.display = "none";
};

// --- Логика кастомного выпадающего списка ---
window.toggleRenameDropdown = function() {
    const dropdown = document.getElementById("rename-category-dropdown");
    const arrow = document.getElementById("rename-category-arrow");
    if (dropdown.style.display === "none") {
        dropdown.style.display = "block";
        arrow.style.transform = "rotate(180deg)";
    } else {
        dropdown.style.display = "none";
        arrow.style.transform = "rotate(0deg)";
    }
};

window.handleRenameCatClick = function(elem) {
    const val = elem.getAttribute("data-val");
    const text = elem.getAttribute("data-text");
    
    // Прячем выпадающий список
    document.getElementById("rename-category-dropdown").style.display = "none";
    document.getElementById("rename-category-arrow").style.transform = "rotate(0deg)";
    
    // Скрываем кнопку-селектор и показываем поле для ввода
    document.getElementById("rename-category-trigger").style.display = "none";
    document.getElementById("rename-new-category-wrapper").style.display = "flex";
    
    // Всегда переводим систему в режим чтения из поля ввода
    document.getElementById("rename-category-hidden").value = "new"; 
    
    const inputEl = document.getElementById("rename-new-category-input");
    
    // Если нажали на существующую категорию (например "Шины 1") - подставляем её текст
    if (val !== "new" && val !== "0") {
        inputEl.value = text;
    } else {
        inputEl.value = "";
    }
    
    try {
        inputEl.focus({ preventScroll: true }); // Сразу ставим курсор для редактирования без прыжка экрана
    } catch (_) {
        inputEl.focus();
    }
};

window.cancelRenameNewCategory = function() {
    const t = typeof translations !== 'undefined' && translations[currentLang] ? translations[currentLang] : {};
    document.getElementById("rename-new-category-wrapper").style.display = "none";
    document.getElementById("rename-category-trigger").style.display = "flex";
    document.getElementById("rename-category-hidden").value = "0";
    document.getElementById("rename-category-display").innerText = t.cat_rename_not_selected || "Не выбрано";
    document.getElementById("rename-new-category-input").value = "";
};

// --- Отправка на сервер ---
window.confirmCategoryRename = async function() {
    const oldName = window.targetCategoryToRename;
    let newName = "";
    const hiddenVal = document.getElementById("rename-category-hidden").value;
    
    if (hiddenVal === "new") {
        newName = document.getElementById("rename-new-category-input").value.trim();
    } else if (hiddenVal !== "0" && hiddenVal !== "") {
        newName = hiddenVal;
    }
    
    const t = typeof translations !== 'undefined' && translations[currentLang] ? translations[currentLang] : {};
    
    if (!newName) {
        alert(t.cat_rename_err || "Укажите новое название категории");
        return;
    }
    if (oldName === newName) {
        closeCategoryRenameModal();
        return;
    }
    
    closeCategoryRenameModal();
    window.showLoading(t.loading_wait || "Подождите...");
    
    try {
        const payload = {
            action: "rename_category",
            api_key: typeof CLIENT_API_KEY !== 'undefined' ? CLIENT_API_KEY : "",
            old_name: oldName,
            new_name: newName
        };
        
        const res = await window.smartFetch(typeof APPS_SCRIPT_URL !== 'undefined' ? APPS_SCRIPT_URL : "", payload);
        
        if (res.success) {
            // Если мы находились в переименованной категории, переключаем фокус на новое имя
            if (window.currentCategory === oldName) {
                window.currentCategory = newName;
            }
            
            // Загружаем свежую базу с сервера
            if (typeof window.load === 'function') {
                await window.load(true);
            } else if (typeof load === 'function') {
                await load(true);
            }
            
            // ПРИНУДИТЕЛЬНО перерисовываем панель кнопок и список товаров
            if (typeof renderCategories === 'function') renderCategories();
            if (typeof render === 'function') render();
            
        } else {
            const rawRenameErr = (res && (res.error || res.message)) || "";
            if (typeof isProtectedSheetErrorText_ === "function" && isProtectedSheetErrorText_(rawRenameErr)) {
                alert(formatBulkServerErrorMessage_(rawRenameErr, t));
            } else {
                alert((t.cat_rename_fail || "Ошибка:") + " " + rawRenameErr);
            }
        }
    } catch(e) {
        const rawCatchErr = (e && e.message) ? e.message : String(e || "");
        if (typeof isProtectedSheetErrorText_ === "function" && isProtectedSheetErrorText_(rawCatchErr)) {
            alert(formatBulkServerErrorMessage_(rawCatchErr, t));
        } else {
            alert((t.cat_rename_fail || "Ошибка:") + " " + rawCatchErr);
        }
    } finally {
        window.hideLoading();
    }
};

// --- ГЛОБАЛЬНАЯ ГЛУШИЛКА КОНТЕКСТНОГО МЕНЮ ДЛЯ КНОПОК ---
document.addEventListener("contextmenu", function (e) {
  if (
    e.target.closest(".cat-btn") ||
    e.target.closest(".c-item") ||
    e.target.closest("#btn-clear-pin")
  ) {
    e.preventDefault(); // Запрещаем Андроиду показывать меню "Download/Share"
  }
});

// ==========================================
// ЛОГИКА КАСТОМНОГО NUMPAD ДЛЯ QUICK EDIT
// ==========================================

let activeQeFieldId = "qe-price";

function setQeActiveField(fieldId) {
  activeQeFieldId = fieldId;

  // Сбрасываем стили у всех 3-х полей
  const fields = ["qe-title", "qe-price", "qe-barcode"];
  fields.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.border = "1px solid #444";
  });

  // Подсвечиваем активное
  const activeEl = document.getElementById(activeQeFieldId);
  if (activeEl) {
    activeEl.style.border = "2px solid #007bff";

    // Позволяем вводить текст с системной клавиатуры ТОЛЬКО в поле "Наименование"
    if (fieldId === "qe-title") {
      activeEl.removeAttribute("readonly");
      activeEl.focus();
    } else {
      document.getElementById("qe-title").setAttribute("readonly", "true");
    }
  }
}

function qeAddDigit(digit, e) {
  if (e) e.preventDefault();
  if (activeQeFieldId === "qe-title") return;
  const input = document.getElementById(activeQeFieldId);
  if (input) {
    input.value += digit;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

function qeDelDigit(e) {
  if (e) e.preventDefault();
  if (activeQeFieldId === "qe-title") return;
  const input = document.getElementById(activeQeFieldId);
  if (input && input.value.length > 0) {
    input.value = input.value.slice(0, -1);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

function qeClearField(e) {
  if (e) e.preventDefault();
  if (activeQeFieldId === "qe-title") return;
  const input = document.getElementById(activeQeFieldId);
  if (input) {
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

let tokenClient;
let clientAccessToken = "";

function syncSetupInstallerHref_() {
  const linkEl = document.getElementById("btn-open-installer-setup");
  if (!linkEl || typeof window.buildInstallerLaunchUrl !== "function") return;
  const href = window.buildInstallerLaunchUrl({
    flow: "install",
    expectedEmail: window._setupEmail || "",
    handoffToken: window._setupHandoffToken || "",
  });
  if (href) {
    linkEl.setAttribute("href", href);
  }
}

function pushOnboardingPrefsToMaster_() {
  if (!clientAccessToken || typeof GATEWAY_URL === "undefined" || !GATEWAY_URL) {
    return;
  }
  const activeLang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang === "kz") ||
    currentLang === "kz"
      ? "kz"
      : "ru";
  const activeTheme =
    typeof window.getCurrentPosTheme === "function"
      ? window.getCurrentPosTheme()
      : document.body && document.body.classList.contains("light-theme")
        ? "light"
        : "dark";
  try {
    fetch(GATEWAY_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "save_onboarding_prefs",
        google_access_token: clientAccessToken,
        lang: activeLang,
        theme: activeTheme,
      }),
    }).catch(() => {});
  } catch (e) {}
}

function syncSetupScreenControls_() {
  const isLight =
    document.body && document.body.classList.contains("light-theme");
  const lang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const dict =
    (typeof translations !== "undefined" &&
      (translations[lang === "kz" ? "kz" : "ru"] || translations.ru)) ||
    {};

  const themeBtn = document.getElementById("setup-btn-theme");
  if (themeBtn) {
    const label = dict.theme_toggle || "Смена темы";
    themeBtn.innerHTML = isLight
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></svg>';
    themeBtn.setAttribute("aria-label", label);
    themeBtn.setAttribute("title", label);
    themeBtn.setAttribute("aria-pressed", isLight ? "true" : "false");
  }

  const ruBtn = document.getElementById("setup-lang-ru");
  const kzBtn = document.getElementById("setup-lang-kz");
  if (ruBtn) ruBtn.classList.toggle("active", lang !== "kz");
  if (kzBtn) kzBtn.classList.toggle("active", lang === "kz");
}

function showInstallerForm(email) {
  const googleScreen = document.getElementById("google-screen");
  const activeLang = currentLang === "kz" ? "kz" : "ru";
  const dict =
    (typeof translations !== "undefined" &&
      (translations[activeLang] || translations.ru)) ||
    {};
  window._setupEmail = email;

  const installerHref =
    typeof window.buildInstallerLaunchUrl === "function"
      ? window.buildInstallerLaunchUrl({
          flow: "install",
          expectedEmail: email,
          handoffToken: window._setupHandoffToken || "",
        })
      : "";
  const isAndroid =
    typeof isAndroidDevice_ === "function" && isAndroidDevice_();
  const isIosDevice =
    typeof window.isIosBrowserDevice === "function"
      ? window.isIosBrowserDevice()
      : /iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
        ((Number(navigator.maxTouchPoints) || 0) > 1 &&
          /Macintosh/i.test(navigator.userAgent || ""));
  const step1Key = isAndroid
    ? "setup_install_guide_step1_android"
    : "setup_install_guide_step1";
  const platformHintHtml = isIosDevice
    ? `
            <details class="setup-ios-private-hint">
                <summary class="setup-ios-private-hint-summary">
                    <span data-i18n="setup_ios_private_hint_title">${window.escapeHtml(dict.setup_ios_private_hint_title || "Не открывается вход Google?")}</span>
                    <span class="setup-ios-private-hint-chevron" aria-hidden="true">▾</span>
                </summary>
                <p class="setup-ios-private-hint-body" data-i18n="setup_ios_private_hint_body">
                    ${window.escapeHtml(dict.setup_ios_private_hint_body || "")}
                </p>
            </details>`
    : isAndroid
      ? `
            <details class="setup-ios-private-hint android-chrome-guide-details" style="margin: 0 0 10px 0;">
                <summary class="android-chrome-guide-summary">
                    <span data-i18n="android_need_other_account_title">${window.escapeHtml(dict.android_need_other_account_title || "Нужен другой аккаунт?")}</span>
                    <span class="android-chrome-guide-chevron" aria-hidden="true">▾</span>
                </summary>
                <div class="android-chrome-guide-body">
                    ${
                      typeof isStandalonePwa_ === "function" && isStandalonePwa_()
                        ? `<p class="android-chrome-standalone-intro" data-i18n-html="android_chrome_standalone_intro">${dict.android_chrome_standalone_intro || ""}</p>`
                        : ""
                    }
                    <ol class="android-chrome-guide-list">
                        <li>
                            <span data-i18n-html="android_chrome_step1">${dict.android_chrome_step1 || ""}</span>
                            <img src="./assets/guide/chrome-1.png" loading="lazy" class="android-chrome-guide-img" onerror="this.style.display='none'" alt="" />
                        </li>
                        <li>
                            <span data-i18n-html="android_chrome_step2">${dict.android_chrome_step2 || ""}</span>
                            <img src="./assets/guide/chrome-2.png" loading="lazy" class="android-chrome-guide-img" onerror="this.style.display='none'" alt="" />
                        </li>
                        <li>
                            <span data-i18n-html="android_chrome_step3">${dict.android_chrome_step3 || ""}</span>
                            <img src="./assets/guide/chrome-3.png" loading="lazy" class="android-chrome-guide-img" onerror="this.style.display='none'" alt="" />
                        </li>
                        <li>
                            <span data-i18n-html="android_chrome_step4">${dict.android_chrome_step4 || ""}</span>
                            <img src="./assets/guide/chrome-4.png" loading="lazy" class="android-chrome-guide-img" onerror="this.style.display='none'" alt="" />
                        </li>
                        <li>
                            <span data-i18n-html="android_chrome_step5">${dict.android_chrome_step5 || ""}</span>
                            <img src="./assets/guide/chrome-5.png" loading="lazy" class="android-chrome-guide-img" onerror="this.style.display='none'" alt="" />
                        </li>
                        <li>
                            <span data-i18n-html="android_chrome_step6_setup">${dict.android_chrome_step6_setup || ""}</span>
                        </li>
                    </ol>
                </div>
            </details>`
      : "";

  googleScreen.style.overflowY = "auto";
  googleScreen.style.padding = "20px 0";
  googleScreen.style.boxSizing = "border-box";

  googleScreen.innerHTML = `
        <div id="setup-screen" style="margin: auto; max-width: 440px; width: 92%; background: var(--bg-panel); padding: 22px 22px 26px; border-radius: 14px; border: 1px solid var(--border-light); text-align: left; box-shadow: 0 10px 30px rgba(0,0,0,0.45); position: relative; box-sizing: border-box;">
            
            <div style="display: flex; justify-content: flex-end; align-items: center; margin-bottom: 16px;">
                <div class="staff-install-controls">
                    <button
                        type="button"
                        id="setup-btn-theme"
                        class="staff-install-theme-btn"
                        onclick="toggleSetupTheme()"
                        data-i18n-aria="theme_toggle"
                        data-i18n-title="theme_toggle"
                        aria-label="${window.escapeHtml(dict.theme_toggle || "Смена темы")}"
                        title="${window.escapeHtml(dict.theme_toggle || "Смена темы")}"
                    ></button>
                    <div class="staff-install-lang-switch" role="group" aria-label="Language">
                        <button
                            type="button"
                            id="setup-lang-ru"
                            class="staff-install-lang-btn ${activeLang !== "kz" ? "active" : ""}"
                            onclick="setSetupScreenLang('ru')"
                        >RU</button>
                        <button
                            type="button"
                            id="setup-lang-kz"
                            class="staff-install-lang-btn ${activeLang === "kz" ? "active" : ""}"
                            onclick="setSetupScreenLang('kz')"
                        >KZ</button>
                    </div>
                </div>
            </div>

            <h2 style="margin: 0 0 8px 0; color: var(--accent-yellow); text-align: center; font-size: 21px; font-weight: 800;" data-i18n="setup_install_title">
                ${window.escapeHtml(dict.setup_install_title || "Установка Trade Control")}
            </h2>
            <p style="margin: 0 0 16px 0; color: var(--text-muted); text-align: center; font-size: 13px; line-height: 1.45;" data-i18n="setup_install_desc">
                ${window.escapeHtml(dict.setup_install_desc || "")}
            </p>
            
            <div style="background: var(--bg-hover); padding: 11px 12px; border-radius: 8px; text-align: center; margin-bottom: 16px; border: 1px solid var(--border-main); font-size: 13px; word-break: break-word;">
                <span style="color: var(--text-muted);" data-i18n="setup_account">${window.escapeHtml(dict.setup_account || "Аккаунт:")}</span>
                <strong style="color: var(--text-main); margin-left: 5px;">${window.escapeHtml(email)}</strong>
            </div>

            <div style="background: var(--bg-card); border: 1px solid var(--border-main); border-radius: 10px; padding: 13px 14px; margin-bottom: 18px;">
                <div data-i18n="setup_install_guide_title" style="color: var(--text-main); font-size: 13px; font-weight: 700; margin-bottom: 8px;">
                    ${window.escapeHtml(dict.setup_install_guide_title || "")}
                </div>
                <ol style="margin: 0; padding-left: 18px; color: var(--text-muted); font-size: 12.5px; line-height: 1.5;">
                    <li data-i18n="${step1Key}" style="margin-bottom: 5px;">${window.escapeHtml(dict[step1Key] || "")}</li>
                    <li data-i18n="setup_install_guide_step2" style="margin-bottom: 5px;">${window.escapeHtml(dict.setup_install_guide_step2 || "")}</li>
                    <li data-i18n="setup_install_guide_step3">${window.escapeHtml(dict.setup_install_guide_step3 || "")}</li>
                </ol>
            </div>

            <a id="btn-open-installer-setup" href="${window.escapeHtml(installerHref)}" target="_blank" rel="noopener noreferrer" onclick="syncSetupInstallerHref_(); pushOnboardingPrefsToMaster_(); return typeof openGooglePermsGuideModal_ === 'function' ? openGooglePermsGuideModal_(event, { flow: 'install' }) : true;" data-i18n="setup_btn_open_installer"
                style="display: block; width: 100%; box-sizing: border-box; text-align: center; text-decoration: none; padding: 15px 16px; background-color: var(--accent-green, #2ecc71); color: #ffffff; border-radius: 8px; font-weight: 800; font-size: 15px; box-shadow: 0 4px 14px rgba(46, 204, 113, 0.3); margin-bottom: 10px;">
                ${window.escapeHtml(dict.setup_btn_open_installer || "🚀 Установить базу и активировать систему")}
            </a>${platformHintHtml}

            <button type="button" id="btn-recheck-installed" onclick="recheckClientStatusAfterInstall()" data-i18n="setup_btn_already_installed"
                style="width: 100%; padding: 13px 16px; background: transparent; color: var(--text-main); border: 1px solid var(--border-light, var(--border-main)); border-radius: 8px; cursor: pointer; font-weight: 700; font-size: 14px; transition: opacity 0.2s;">
                ${window.escapeHtml(dict.setup_btn_already_installed || "Я уже установил — войти")}
            </button>

            <div style="text-align: center; margin-top: 8px;">
                <button type="button" onclick="switchGoogleAccountFromSetup()" data-i18n="setup_btn_switch_google"
                    style="background: transparent; border: none; color: var(--accent-blue, #3498db); font-size: 13px; font-weight: 700; padding: 6px 10px; cursor: pointer; text-decoration: underline;">
                    ${window.escapeHtml(dict.setup_btn_switch_google || "Сменить Google-аккаунт")}
                </button>
            </div>

            <div id="setup-recheck-status" style="display: none; margin-top: 12px; padding: 10px 12px; border-radius: 8px; font-size: 12.5px; line-height: 1.45;"></div>

            <div style="text-align: center; font-size: 11.5px; color: var(--text-muted); margin-top: 14px; line-height: 1.4;" data-i18n="setup_install_footer">
                ${window.escapeHtml(dict.setup_install_footer || "")}
            </div>
        </div>
    `;

  if (typeof applyLanguage === "function") {
    applyLanguage(activeLang);
  }
  syncSetupScreenControls_();
  syncSetupInstallerHref_();
}

function toggleSetupTheme() {
  if (typeof toggleTheme === "function") {
    toggleTheme();
  }
  syncSetupScreenControls_();
  syncSetupInstallerHref_();
  pushOnboardingPrefsToMaster_();
}

window.setSetupScreenLang = function (lang) {
  const safeLang = lang === "kz" ? "kz" : "ru";
  currentLang = safeLang;
  window.appCurrentLang = safeLang;
  window.safeLocalStorageSet("pos_lang", safeLang);

  if (typeof window.applyLanguage === "function") {
    window.applyLanguage(safeLang);
  } else if (typeof applyLanguage === "function") {
    applyLanguage(safeLang);
  }
  syncSetupScreenControls_();
  syncSetupInstallerHref_();
  pushOnboardingPrefsToMaster_();
};

function toggleSetupLang() {
  window.setSetupScreenLang(currentLang === "ru" ? "kz" : "ru");
}

function switchGoogleAccountFromSetup() {
  disableGoogleAutoSelectSafe_();
  window._pendingLoginHintEmail = "";
  window._setupHandoffToken = "";
  loginWithGoogle(null, false, "select_account");
}

async function recheckClientStatusAfterInstall() {
  const btn = document.getElementById("btn-recheck-installed");
  const statusBox = document.getElementById("setup-recheck-status");
  const activeLang = currentLang === "kz" ? "kz" : "ru";
  const dict =
    (typeof translations !== "undefined" &&
      (translations[activeLang] || translations.ru)) ||
    {};

  if (!clientAccessToken) {
    loginWithGoogle();
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.style.opacity = "0.65";
    btn.removeAttribute("data-i18n");
    btn.textContent =
      "⏳ " + (dict.setup_recheck_checking || "Проверяем установку...");
  }
  if (statusBox) {
    statusBox.style.display = "none";
    statusBox.textContent = "";
  }

  const showNotice = (tone, key, fallback) => {
    if (!statusBox) return;
    const isErr = tone === "err";
    statusBox.style.display = "block";
    statusBox.style.background = isErr
      ? "rgba(231, 76, 60, 0.12)"
      : "rgba(241, 196, 15, 0.1)";
    statusBox.style.border = isErr
      ? "1px solid rgba(231, 76, 60, 0.45)"
      : "1px solid rgba(241, 196, 15, 0.4)";
    statusBox.style.color = isErr
      ? "var(--accent-red, #e74c3c)"
      : "var(--accent-yellow, #f1c40f)";
    if (key) {
      statusBox.setAttribute("data-i18n", key);
      statusBox.textContent = dict[key] || fallback || "";
    } else {
      statusBox.removeAttribute("data-i18n");
      statusBox.textContent = fallback || "";
    }
  };

  try {
    const checkBody = {
      action: "check_status",
      email: window._setupEmail || "",
      google_access_token: clientAccessToken,
    };
    if (window._setupHandoffToken) {
      checkBody.handoff_token = window._setupHandoffToken;
    }
    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(checkBody),
    });
    const text = await res.text();
    let serverResult = null;
    try {
      serverResult = JSON.parse(text);
    } catch (parseErr) {
      throw new Error("INVALID_JSON");
    }

    if (
      serverResult &&
      serverResult.success === false &&
      (serverResult.error === "INVALID_GOOGLE_TOKEN" ||
        serverResult.error === "GOOGLE_TOKEN_MISSING")
    ) {
      clientAccessToken = "";
      loginWithGoogle();
      return;
    }

    if (serverResult && serverResult.status === "EXISTING_CLIENT") {
      handleCheckStatusResult_(serverResult, window._setupEmail || "");
      return;
    }

    if (
      serverResult &&
      (serverResult.status === "NEW_USER" ||
        serverResult.status === "NEW_CLIENT")
    ) {
      if (serverResult.handoff_token) {
        window._setupHandoffToken = String(serverResult.handoff_token).trim();
        syncSetupInstallerHref_();
      }
      showNotice(
        "warn",
        "setup_recheck_not_found",
        "База ещё не найдена. Завершите установку в открывшейся вкладке Установщика и нажмите кнопку снова.",
      );
      return;
    }

    if (serverResult && serverResult.status === "BLOCKED") {
      showNotice(
        "err",
        "auth_blocked",
        "Доступ приостановлен. Обратитесь в поддержку.",
      );
      return;
    }

    showNotice(
      "err",
      "setup_recheck_error",
      "Не удалось проверить статус. Проверьте интернет и повторите попытку.",
    );
  } catch (err) {
    showNotice(
      "err",
      "setup_recheck_error",
      "Не удалось проверить статус. Проверьте интернет и повторите попытку.",
    );
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.style.opacity = "1";
      btn.setAttribute("data-i18n", "setup_btn_already_installed");
      btn.textContent =
        dict.setup_btn_already_installed || "Я уже установил — войти";
    }
  }
}
// ===================================================================

let isAuthPending = false;
let lastLoginClickTime = 0; // НОВОЕ: переменная для фиксации времени клика

// Детектор возврата из кэша браузера (bfcache)
window.addEventListener("pageshow", (event) => {
  if (!event || !event.persisted) return;
  isAuthPending = false;
  // Не перезагружаем активную кассовую сессию или открытую модалку выгрузки Excel:
  // возврат из системного окна iOS (Share Sheet / QuickLook / Скачать файл) не должен сбрасывать сессию на ПИН-код
  const isExportActive =
    Boolean(window._iosExportModalActive) ||
    Date.now() < (Number(window._iosExportInteractionUntil) || 0) ||
    Boolean(document.getElementById("ios-excel-download-modal"));
  if (isExportActive || (typeof currentUser !== "undefined" && currentUser)) {
    return;
  }
});

// Детектор видимости (оставляем, он спасает при выходе из фона)
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    isAuthPending = false;
  }
});

// Сброс фокуса при сканировании штрихкода внутри модального окна
document.addEventListener("keydown", function (e) {
  if (e.target && e.target.id === "qe-barcode" && e.key === "Enter") {
    e.preventDefault();
    e.target.blur(); // Убираем курсор из поля, чтобы разблокировать экранную клавиатуру
  }
});
// =========================================================
// ЖЕСТКИЙ СБРОС BLUETOOTH-КЛАВИАТУРЫ В SAFARI (БЕЗ ТАЙМЕРОВ)
// =========================================================

document.addEventListener("click", function (e) {
  const el = e.target;

  // Работаем только с полями ввода в модальном окне
  if (el && el.tagName === "INPUT" && el.closest("#quickEditModal")) {
    // 1. Убираем курсор
    el.blur();

    // 2. Секретный трюк iOS: временно делаем поле "только для чтения".
    // Это заставляет Safari полностью забыть про то, что к телефону
    // подключен Bluetooth-сканер (аппаратная клавиатура).
    el.readOnly = true;

    // 3. Возвращаем нормальный режим и бьем фокусом.
    // Так как всё происходит синхронно в момент реального касания пальцем (click),
    // Safari не блокирует команду и 100% выводит виртуальную клавиатуру.
    el.readOnly = false;
    el.focus();
  }
});

// === ЛОГИКА БЛОКА ОФОРМЛЕНИЯ ПРИХОДА ===
document.addEventListener("click", function (e) {
  // 1. Открытие блока прихода (предположим, у кнопки открытия id="btn-open-receive")
  // ЗАМЕНИ 'btn-open-receive' на реальный ID твоей кнопки!
  if (e.target && e.target.closest("#btn-open-receive")) {
    document.getElementById("qe-receive-block").style.display = "block";
    document.getElementById("qe-top-section").classList.add("form-disabled"); // Затемняем верх
  }

  // 2. Клик по полям Количество или Цена закупа
  if (
    e.target &&
    (e.target.id === "qe-receive-qty" || e.target.id === "qe-receive-price")
  ) {
    // Передаем управление твоей системной переменной из меморандума
    window.activeQeFieldId = e.target.id;

    // Показываем твою системную клавиатуру
    const numpad = document.getElementById("custom-numpad");
    if (numpad) numpad.style.display = "grid";

    // Подсвечиваем активное поле
    document
      .querySelectorAll("#modal-quick-edit input")
      .forEach((inp) => (inp.style.borderColor = "#444"));
    e.target.style.borderColor = "#4CAF50";
  }

  // 3. Кнопка "Назад" в блоке прихода
  // --- ЕДИНЫЙ БЛОК ДЛЯ КНОПКИ "НАЗАД" В ПРИХОДЕ ---
  if (e.target && e.target.closest("#btn-cancel-receive")) {
    e.preventDefault();
    document.getElementById("qe-receive-block").style.display = "none";

    // Прячем нижнюю клавиатуру
    const numpad = document.getElementById("custom-numpad");
    if (numpad) numpad.style.display = "none";

    // Возвращаем футер с кнопками
    const bottomButtons = document.getElementById("qe-bottom-buttons");
    if (bottomButtons) bottomButtons.style.display = "flex";

    document.getElementById("qe-top-section").classList.remove("form-disabled");
    window.activeQeFieldId = null;
  }
});

// === ЛОГИКА ДЛЯ НОВОГО БЛОКА ПРИХОДА ===

// Добавляем глобальный флаг для подмодального окна
window.receiveNeedsClear = false;

// 1. Активация полей (Количество / Цена)
window.activateReceiveField = function (el, event) {
  // 1. Блокируем всплытие клика, но НЕ блокируем работу самого инпута!
  if (event) {
    // Удалили event.preventDefault(); — именно он убивал значения на ПК
    event.stopPropagation();
  }

  // Прячем основную нижнюю клаву
  const mainNumpad = document.getElementById("custom-numpad");
  if (mainNumpad) mainNumpad.style.display = "none";

  window.activeQeFieldId = el.id;
  window.receiveNeedsClear = true; // Команда стереть при первом вводе

  // Показываем внутреннюю клаву прихода ТОЛЬКО на мобилках
  const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
  if (isTouchDevice) {
    const receiveNumpad = document.getElementById("receive-numpad");
    if (receiveNumpad) receiveNumpad.style.display = "grid";
  }

  // Подсветка активного поля
  document
    .querySelectorAll("#qe-receive-block input")
    .forEach((inp) => (inp.style.borderColor = "#333"));
  el.style.borderColor = "#4CAF50";

  // Выделение текста синим цветом для ПК
  setTimeout(() => {
    if (el.value) {
      el.setSelectionRange(0, el.value.length);
    }
  }, 10);
};

// 2. Ввод цифр с разделением на тысячи
window.receiveNumpad = function (val, e) {
  if (e && e.preventDefault) e.preventDefault(); // Добавил проверку на наличие e, на всякий случай
  if (!window.activeQeFieldId) return;

  const targetInput = document.getElementById(window.activeQeFieldId);
  if (!targetInput) return;

  // Убираем пробелы, чтобы работать с чистыми цифрами
  let currentVal = targetInput.value.replace(/\s/g, "");

  // <-- ДОБАВЛЕНО: Если это первое нажатие (и это не удаление), сбрасываем старое значение
  if (window.receiveNeedsClear && val !== "C" && val !== "DEL") {
    currentVal = "0";
  }
  window.receiveNeedsClear = false; // <-- ДОБАВЛЕНО: Сразу выключаем флаг, чтобы следующие цифры дописывались

  if (val === "C") {
    currentVal = "0";
  } else if (val === "DEL") {
    currentVal = currentVal.length > 1 ? currentVal.slice(0, -1) : "0";
  } else {
    currentVal = currentVal === "0" ? val : currentVal + val;
  }

  // Форматируем обратно с пробелами по стандартам
  targetInput.value = Number(currentVal)
    .toLocaleString("ru-RU")
    .replace(/,/g, " ");
};

// 3. Логика кастомного списка поставщиков
// 4. Глобальный перехват открытия/закрытия блока для управления футером
document.addEventListener("click", function (e) {
  // Если нажали ПРИХОД (открываем блок)
  if (e.target && e.target.id === "btn-open-receive") {
    document.getElementById("qe-receive-block").style.display = "block";
    document.getElementById("qe-bottom-buttons").style.display = "none"; // ПРЯЧЕМ ФУТЕР
    document.getElementById("qe-top-section").classList.add("form-disabled");
  }
});

// ==========================================
// ЛОГИКА ПОИСКА ПОСТАВЩИКА И ФИКС ДЛЯ iOS
// ==========================================

let vvRaf = 0;

function updateViewport() {
  const modalEl = document.getElementById("supplier-fullscreen-modal");
  if (!window.visualViewport || !modalEl || modalEl.style.display === "none")
    return;

  const vv = window.visualViewport;
  modalEl.style.setProperty("--vv-offset", vv.offsetTop + "px");
  modalEl.style.height = vv.height + "px";
}

function scheduleUpdate() {
  cancelAnimationFrame(vvRaf);
  vvRaf = requestAnimationFrame(updateViewport);
}

if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", scheduleUpdate);
  window.visualViewport.addEventListener("scroll", scheduleUpdate);
}

// ==========================================
// 1. ОТКРЫТИЕ ОКНА ПОСТАВЩИКОВ
// ==========================================
window.openFullscreenSupplier = function () {
  if (typeof window.closeNtCategoryDropdown === "function") {
    window.closeNtCategoryDropdown();
  }
  document.documentElement.classList.add("lock");
  document.body.classList.add("lock");

  // МГНОВЕННО открываем ВСЕ копии окна (и для ПК, и для телефона)
  document.querySelectorAll("#supplier-fullscreen-modal").forEach((modal) => {
    modal.style.display = "flex";
  });

  // Очищаем ВСЕ поля поиска
  document.querySelectorAll("#fullscreen-supplier-search").forEach((input) => {
    input.value = "";
  });

  // Устанавливаем переводы
  try {
    document.querySelectorAll("#qe-supplier-input").forEach((input) => {
      input.placeholder = translations[currentLang].modal_choose_supplier;
    });
    document
      .querySelectorAll("#fullscreen-supplier-search")
      .forEach((input) => {
        input.placeholder = translations[currentLang].modal_search_supplier;
      });
  } catch (e) {}

  // Запускаем фильтр
  window.filterFullscreenSuppliers();
  if (typeof scheduleUpdate === "function") scheduleUpdate();

  setTimeout(() => {
    // Умно ставим фокус только в то поле поиска, которое сейчас видимо на экране
    const visibleSearch = Array.from(
      document.querySelectorAll("#fullscreen-supplier-search"),
    ).find((i) => i.offsetParent !== null);
    if (visibleSearch) visibleSearch.focus();
  }, 100);
};

// ==========================================
// 2. ФИЛЬТРАЦИЯ И ОТРИСОВКА СПИСКА
// ==========================================
window.filterFullscreenSuppliers = function () {
  const listContainers = document.querySelectorAll("#fullscreen-supplier-list");
  const searchInputs = document.querySelectorAll("#fullscreen-supplier-search");
  const addNewBtns = document.querySelectorAll("#fullscreen-add-new-btn");

  if (listContainers.length === 0) {
    return;
  }

  // Читаем текст только из видимого поля поиска
  let filterText = "";
  for (let input of searchInputs) {
    if (input.offsetParent !== null) {
      filterText = input.value.trim();
      break;
    }
  }

  const lowerFilter = filterText.toLowerCase();
  const suppliers = (window.suppliers || []).map(String);

  const filtered = suppliers.filter((s) =>
    s.toLowerCase().includes(lowerFilter),
  );
  filtered.sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );

  // Генерируем HTML списка (экранирование от XSS + data-val вместо inline JS-строки)
  const htmlStr = filtered
    .map((s) => {
      const safeStr = window.escapeHtml(s);
      return `<div class="supp-list-item hscroll-text" data-val="${safeStr}" onclick="window.selectFullscreenSupplier(this.dataset.val, false)" style="padding: 12px 0; font-size: 15px; cursor: pointer;">${safeStr}</div>`;
    })
    .join("");

  // Вставляем список во ВСЕ контейнеры
  listContainers.forEach((container) => {
    container.innerHTML = htmlStr;
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(container);
    }
  });

  // Настраиваем ВСЕ кнопки добавления нового поставщика
  addNewBtns.forEach((btn) => {
    if (filterText.length > 0) {
      btn.style.display = "block";
      const addText =
        typeof translations !== "undefined" && translations[currentLang]
          ? translations[currentLang].modal_add_supplier
          : "Добавить";
      btn.innerHTML = `${window.escapeHtml(addText)} "<b>${window.escapeHtml(filterText)}</b>"`;
      btn.onclick = function () {
        window.selectFullscreenSupplier(filterText, true);
      };
    } else {
      btn.style.display = "none";
    }
  });
};

// ==========================================
// 3. ВЫБОР ПОСТАВЩИКА И ЗАКРЫТИЕ
// ==========================================
window.selectFullscreenSupplier = function (val, isAddingNew) {
  val = val ? val.trim() : "";
  if (!val) return;

  // Вписываем поставщика во ВСЕ инпуты карточки товара
  document.querySelectorAll("#qe-supplier-input").forEach((targetInput) => {
    targetInput.value = val;
    targetInput.dispatchEvent(new Event("input"));
    targetInput.dispatchEvent(new Event("change"));
  });

  const searchInputs = document.querySelectorAll("#fullscreen-supplier-search");

  if (isAddingNew === true) {
    // Если добавляем нового - очищаем поиск и закрываем все окна
    searchInputs.forEach((input) => (input.value = ""));

    if (typeof window.closeFullscreenSupplier === "function") {
      window.closeFullscreenSupplier();
    } else {
      document
        .querySelectorAll("#supplier-fullscreen-modal")
        .forEach((modal) => {
          modal.style.display = "none";
        });
    }
  } else {
    // Если просто кликнули по списку - подставляем в строку поиска
    searchInputs.forEach((input) => (input.value = val));
    window.filterFullscreenSuppliers();
  }
};
// ==========================================
// 4. ЗАКРЫТИЕ ОКНА ПОСТАВЩИКОВ
// ==========================================
window.closeFullscreenSupplier = function () {
  // Разблокируем фон экрана
  document.documentElement.classList.remove("lock");
  document.body.classList.remove("lock");

  // Прячем ВСЕ копии окна (и мобильные, и десктопные)
  document.querySelectorAll("#supplier-fullscreen-modal").forEach((modal) => {
    modal.style.display = "none";
  });
};
// --- ДИНАМИЧЕСКОЕ ФОРМАТИРОВАНИЕ ТЫСЯЧ ПРИ ВВОДЕ С ПК ---
document.addEventListener("input", function (e) {
  // Проверяем, что ввод происходит именно в наших числовых полях
  const isNumberField =
    e.target &&
    (e.target.id === "qe-price" ||
      e.target.id === "qe-minstock" ||
      e.target.id === "qe-receive-price" ||
      e.target.id === "qe-receive-qty");

  if (isNumberField) {
    // Вырезаем всё, кроме цифр
    let rawDigits = e.target.value.replace(/\D/g, "");

    if (rawDigits) {
      // Форматируем красивыми пробелами (например, 1 500 000)
      e.target.value = Number(rawDigits)
        .toLocaleString("ru-RU")
        .replace(/,/g, " ");
    } else {
      e.target.value = "";
    }
  }
});
// --- ПРИНУДИТЕЛЬНАЯ ОЧИСТКА ПРИ ПЕРВОМ ВВОДЕ С ФИЗИЧЕСКОЙ КЛАВИАТУРЫ ---
document.addEventListener("keydown", function (e) {
  // Проверяем, что клик в инпуте, и что пользователь нажал цифру
  if (e.target && e.target.tagName === "INPUT" && /\d/.test(e.key)) {
    // Если стоит команда стереть при первом вводе
    if (window.qeNeedsClear || window.receiveNeedsClear) {
      e.target.value = ""; // Стираем старое значение
      window.qeNeedsClear = false;
      window.receiveNeedsClear = false;
    }
  }
});

window.switchIncomeTab = function (tabName) {
  if (typeof window.closeNtCategoryDropdown === "function") {
    window.closeNtCategoryDropdown();
  }
  const btnImport = document.getElementById("tab-btn-import");
  const btnNew = document.getElementById("tab-btn-new");
  const tabImport = document.getElementById("tab-import");
  const tabNew = document.getElementById("tab-new-product");

  if (tabName === "import") {
    // ИЗМЕНЕНИЕ: Используем flex вместо block
    if (tabImport) tabImport.style.display = "flex";
    if (tabNew) tabNew.style.display = "none";

    // Меняем классы
    if (btnImport) btnImport.className = "modal-tab active";
    if (btnNew) btnNew.className = "modal-tab inactive";
  } else {
    if (tabImport) tabImport.style.display = "none";
    // ИЗМЕНЕНИЕ: Используем flex вместо block
    if (tabNew) tabNew.style.display = "flex";

    // Меняем классы
    if (btnImport) btnImport.className = "modal-tab inactive";
    if (btnNew) btnNew.className = "modal-tab active";
  }
};

window.closeNtCategoryDropdown = function () {
  const dropdown = document.getElementById("nt-category-dropdown");
  const arrow = document.getElementById("nt-category-arrow");
  if (dropdown) dropdown.style.display = "none";
  if (arrow) arrow.style.transform = "translateY(-50%) rotate(0deg)";
};

function positionNtCategoryDropdown_() {
  const dropdown = document.getElementById("nt-category-dropdown");
  const input = document.getElementById("nt-category-input");
  if (!dropdown || !input) return;

  if (dropdown.parentElement !== document.body) {
    document.body.appendChild(dropdown);
  }

  const rect = input.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return;

  const vv = window.visualViewport;
  const vw = vv ? vv.width : window.innerWidth;
  const vh = vv ? vv.height : window.innerHeight;
  const vTop = vv ? vv.offsetTop : 0;
  const vLeft = vv ? vv.offsetLeft : 0;

  const dropWidth = Math.min(Math.max(rect.width, 160), vw - 16);
  const clampedLeft = Math.max(
    vLeft + 8,
    Math.min(rect.left, vLeft + vw - dropWidth - 8),
  );

  const spaceBelow = Math.floor(vTop + vh - rect.bottom - 12);
  const spaceAbove = Math.floor(rect.top - vTop - 12);

  dropdown.style.left = clampedLeft + "px";
  dropdown.style.width = dropWidth + "px";

  if (spaceBelow >= 170 || spaceBelow >= spaceAbove) {
    dropdown.style.top = rect.bottom + 4 + "px";
    dropdown.style.bottom = "auto";
    dropdown.style.maxHeight = Math.max(110, Math.min(260, spaceBelow)) + "px";
  } else {
    dropdown.style.top = "auto";
    dropdown.style.bottom =
      Math.max(8, Math.round(window.innerHeight - rect.top + 4)) + "px";
    dropdown.style.maxHeight = Math.max(110, Math.min(260, spaceAbove)) + "px";
  }
}

// Функция открытия/закрытия списка (с вращением стрелки и фиксированным позиционированием поверх модалки)
window.toggleNtCategoryDropdown = function (event) {
  if (event) event.stopPropagation();

  const dropdown = document.getElementById("nt-category-dropdown");
  const arrow = document.getElementById("nt-category-arrow");
  if (!dropdown) return;

  if (dropdown.style.display === "block") {
    window.closeNtCategoryDropdown();
  } else {
    window.renderNtCategories();
    positionNtCategoryDropdown_();
    dropdown.style.display = "block";
    if (arrow) arrow.style.transform = "translateY(-50%) rotate(180deg)";
  }
};

// Сброс списка и стрелки при тапе вне списка, ресайзе или прокрутке страницы/формы (кроме прокрутки внутри самого списка!)
document.addEventListener("click", function (e) {
  const dropdown = document.getElementById("nt-category-dropdown");
  const input = document.getElementById("nt-category-input");
  const arrow = document.getElementById("nt-category-arrow");

  if (dropdown && dropdown.style.display === "block") {
    if (
      e.target !== dropdown &&
      !dropdown.contains(e.target) &&
      e.target !== input &&
      e.target !== arrow
    ) {
      window.closeNtCategoryDropdown();
    }
  }
});

window.addEventListener(
  "scroll",
  function (e) {
    const dropdown = document.getElementById("nt-category-dropdown");
    if (!dropdown || dropdown.style.display !== "block") return;
    if (
      e &&
      e.target &&
      (e.target === dropdown ||
        (e.target.nodeType === 1 && dropdown.contains(e.target)))
    ) {
      return;
    }
    window.closeNtCategoryDropdown();
  },
  true,
);

window.addEventListener("resize", function () {
  const dropdown = document.getElementById("nt-category-dropdown");
  if (dropdown && dropdown.style.display === "block") {
    window.closeNtCategoryDropdown();
  }
});

window.renderNtCategories = function () {
  const dropdown = document.getElementById("nt-category-dropdown");
  if (!dropdown) return;

  if (typeof db === "undefined" || !Array.isArray(db)) {
    dropdown.innerHTML = `<div style="padding: 12px; color: #ff5252; text-align: center;">Данные загружаются...</div>`;
    return;
  }

  let uniqueCategories = [
    ...new Set(db.map((i) => normalizeCategory(i.category)).filter(Boolean)),
  ];
  // Убираем системные пустышки (в т.ч. «Без категории» и «Санатсыз»)
  uniqueCategories = uniqueCategories.filter(
    (cat) => normalizeCategory(cat) !== "Без категории",
  );
  uniqueCategories.sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );

  let html = "";

  // 1. КНОПКА "НОВАЯ КАТЕГОРИЯ"
  const newCatText =
    typeof t === "function"
      ? t("qe_new_category") || "+ Новая категория"
      : "+ Новая категория";
  html += `
        <div class="nt-cat-option nt-cat-option--new" onclick="window.selectNtNewCategory(event)">
            ${window.escapeHtml(newCatText)}
        </div>
    `;

  // Пункт "Без категории" удален.

  // 2. ОСТАЛЬНЫЕ КАТЕГОРИИ
  if (uniqueCategories.length > 0) {
    html += uniqueCategories
      .map((cat) => {
        const safeCat = window.escapeHtml(cat);
        return `
                <div class="nt-cat-option" data-val="${safeCat}" onclick="window.selectNtCategory(event, this.dataset.val)">
                    ${safeCat}
                </div>
            `;
      })
      .join("");
  }

  dropdown.innerHTML = html;
};

// Выбор "Новая категория"
window.selectNtNewCategory = function (event) {
  if (event) event.stopPropagation(); // Блокируем всплытие клика

  const input = document.getElementById("nt-category-input");

  if (input) {
    input.readOnly = false;
    input.value = "";
    input.placeholder = "Введите название...";
    input.focus();
  }

  window.closeNtCategoryDropdown();
};

// Обновленная функция выбора существующей категории
window.selectNtCategory = function (event, catName) {
  if (event) event.stopPropagation(); // Блокируем всплытие клика

  const input = document.getElementById("nt-category-input");

  if (input) {
    input.readOnly = true;
    input.value = catName; // Теперь сюда точно попадет текст, а не событие
    input.dispatchEvent(new Event("input"));
    input.dispatchEvent(new Event("change"));
  }

  window.closeNtCategoryDropdown();
};

// Перехватываем оригинальную функцию поставщика
const originalSelectSupplier = window.selectFullscreenSupplier;

window.selectFullscreenSupplier = function (val, isAddingNew) {
  // 1. СНАЧАЛА забираем значение в наше новое окно (если оно открыто)
  const incomeModal = document.getElementById("income-modal");
  const ntInput = document.getElementById("nt-supplier-input");

  if (incomeModal && incomeModal.style.display !== "none" && ntInput) {
    // Убеждаемся, что пришел текст
    let finalVal =
      typeof val === "string" ? val.trim() : String(val || "").trim();

    if (finalVal) {
      ntInput.value = finalVal;
      ntInput.dispatchEvent(new Event("input"));
      ntInput.dispatchEvent(new Event("change"));
    }
  }

  // 2. ЗАТЕМ вызываем твою старую логику (чтобы она закрыла окно)
  // Оборачиваем в try-catch: если она не найдет свое старое поле,
  // касса не зависнет и продолжит работать.
  try {
    if (typeof originalSelectSupplier === "function") {
      originalSelectSupplier(val, isAddingNew);
    }
  } catch (e) {
    console.warn(
      "Оригинальная функция поставщика проигнорировала отсутствие старого окна.",
    );
  }
};

// ==========================================
// НЕЗАВИСИМЫЕ МОДУЛИ ДЛЯ ОКНА "НОВЫЙ ТОВАР"
// ==========================================

// 1. Вызов встроенной клавиатуры
window.setNtActive = function (el, event) {
  if (event) event.stopPropagation();
  if (typeof window.closeNtCategoryDropdown === "function") {
    window.closeNtCategoryDropdown();
  }

  // Снимаем подсветку со всех полей и ставим на текущее
  document
    .querySelectorAll(".qe-active-input")
    .forEach((input) => input.classList.remove("qe-active-input"));
  window.currentQeInput = el; // Привязываем родную функцию qeNumpad к нашему полю
  el.classList.add("qe-active-input");

  setTimeout(() => {
    el.setSelectionRange(0, el.value.length);
  }, 10);
  window.qeNeedsClear = true;

  // Вызываем нашу встроенную клаву
  const numpad = document.getElementById("nt-custom-numpad");
  const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;

  if (numpad && isTouchDevice) {
    numpad.style.display = "grid";
  }
};

// 2. Вызов встроенного сканера (переиспользует единое ядро Quagga2)
window.startNtScanner = function () {
  window.startSharedQuaggaScanner({
    containerId: "nt-scanner-container",
    targetId: "nt-video-target",
    inputId: "nt-barcode",
    displayMode: "block",
    onDetected: function (code) {
      const barcodeInput = document.getElementById("nt-barcode");
      if (barcodeInput) {
        barcodeInput.value = code;
        barcodeInput.dispatchEvent(new Event("input"));
        barcodeInput.dispatchEvent(new Event("change"));
      }
    },
  });
};

// 3. Остановка камеры
window.stopNtScanner = function () {
  window.stopSharedQuaggaScanner("nt-scanner-container");
};
// Фильтр и форматирование полей "Нового товара"
window.formatNtInput = function (el) {
  if (!el) return;

  // Оставляем только цифры
  let rawDigits = String(el.value).replace(/\D/g, "");

  // Программный ограничитель на 13 символов (страховка для быстрых сканеров)
  if (rawDigits.length > 13) {
    rawDigits = rawDigits.slice(0, 13);
  }

  // Логика зависит от поля, в котором мы находимся
  if (el.id === "nt-barcode" || el.id === "qe-barcode") {
    // === ЛОГИКА ДЛЯ ШТРИХКОДА (Светофор) ===
    el.value = rawDigits; // Возвращаем чистые цифры без пробелов

    if (rawDigits.length === 8 || rawDigits.length === 13) {
      el.style.setProperty(
        "border-color",
        "var(--accent-green, #4CAF50)",
        "important",
      );
      el.style.setProperty(
        "background-color",
        "var(--bg-success-dim, rgba(76, 175, 80, 0.15))",
        "important",
      );
    } else {
      el.style.setProperty(
        "border-color",
        "var(--border-main, #ccc)",
        "important",
      );
      el.style.setProperty(
        "background-color",
        "var(--bg-card, #fff)",
        "important",
      );
    }
  } else {
    // === ЛОГИКА ДЛЯ ДЕНЕГ И КОЛИЧЕСТВА (Тысячные пробелы) ===
    if (rawDigits !== "") {
      // Превращаем '1000' в '1 000'
      el.value = Number(rawDigits).toLocaleString("ru-RU").replace(/,/g, " ");
    } else {
      el.value = "";
    }
  }
};

// Перехват старой клавиатуры, чтобы она тоже форматировала наши новые поля
if (!window.qeNumpadPatchedForNt) {
  const originalQeNumpad = window.qeNumpad;
  if (originalQeNumpad) {
    window.qeNumpad = function (val, event) {
      originalQeNumpad(val, event); // Выполняем стандартный ввод цифры

      // Если сейчас активно наше новое поле - сразу применяем к нему форматирование
      if (window.currentQeInput && window.currentQeInput.id.startsWith("nt-")) {
        window.formatNtInput(window.currentQeInput);
      }
    };
    window.qeNumpadPatchedForNt = true; // Защита от двойного перехвата
  }
}
// ========================================================
// РАДАР ОБНОВЛЕНИЙ
// ========================================================

// 1. "Мозг" - Радар, который ищет обновления
async function checkForAppUpdates() {
  try {
    const response = await fetch(`config.js?t=${Date.now()}`);
    if (!response.ok) return;

    const text = await response.text();
    // Ищем версию в файле
    const match = text.match(/const\s+APP_VERSION\s*=\s*["']([^"']+)["']/);

    if (match && match[1]) {
      const serverVersion = match[1];

      // Сравниваем с текущей
      if (serverVersion !== APP_VERSION) {
        showUpdatePrompt(serverVersion); // Даем команду показать плашку
      }
    }
  } catch (error) {
    console.warn("Радар обновлений: ошибка проверки файла.", error);
  }
}

// 2. "Руки" - Отрисовка плашки
function showUpdatePrompt(newVersion) {
  if (document.getElementById("update-prompt-banner")) return;

  const banner = document.createElement("div");
  banner.id = "update-prompt-banner";
  banner.style.cssText = `
        position: relative; width: 100%; 
        background: var(--accent-blue, #38bdf8); 
        color: #ffffff; 
        text-align: center; padding: 10px; font-size: 14px; z-index: 9999;
        display: flex; justify-content: center; align-items: center; gap: 15px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    `;

  banner.innerHTML = `
        <div>
            <span>🚀 ${translations[currentLang]["update_available"] || "Доступна новая версия системы"}</span> 
            <b>(${newVersion})</b>
        </div>
        <button onclick="window.location.reload(true)" style="
            background: var(--bg-panel); 
            color: var(--text-main); 
            border: 1px solid var(--border-light); 
            padding: 6px 14px; border-radius: 6px; cursor: pointer; 
            font-weight: bold; font-size: 13px; transition: 0.2s;">
            <span>${translations[currentLang]["update_btn"] || "Обновить кассу"}</span>
        </button>
    `;
  applyLanguage(currentLang);

  document.body.prepend(banner);
}

setInterval(checkForAppUpdates, 15 * 60 * 1000);

function openDriveBase() {
  // ЗАХЛОПЫВАЕМ МЕНЮ НАСТРОЕК ПЕРЕД ОТКРЫТИЕМ
  if (typeof closeSettings === "function") closeSettings();

  let driveStr = localStorage.getItem("DRIVE_DATA");

  if (!driveStr) {
    alert(
      "Данные базы не найдены. Пожалуйста, перезайдите в кассу (введите ПИН-код).",
    );
    return;
  }

  if (typeof window.preloadDriveBaseUrls === "function") {
    window.preloadDriveBaseUrls(false);
  }

  // Ждем 50мс, чтобы закрытие настроек не перебило открытие базы
  setTimeout(() => {
    const modal = document.getElementById("drive-base-modal");
    modal.style.display = "flex";
    modal.style.zIndex = "10005"; // Принудительно поверх всего остального

    // Блокируем фон, чтобы главный экран не скроллился
    document.documentElement.classList.add("lock");
    document.body.classList.add("lock");
  }, 50);
}

// Открывает окно менеджера шаблонов
// === ГЛОБАЛЬНЫЙ ФЛАГ ИСТОЧНИКА ===
window.kaspiModalSource = "";
window.kaspiTemplatesList = window.kaspiTemplatesList || [];
window._pendingKaspiUpdateTarget = null;

function getKaspiManagerText(key, fallback) {
  const lang = typeof currentLang !== "undefined" ? currentLang : "ru";
  if (
    typeof translations !== "undefined" &&
    translations[lang] &&
    translations[lang][key] !== undefined
  ) {
    return translations[lang][key];
  }
  if (
    typeof translations !== "undefined" &&
    translations.ru &&
    translations.ru[key] !== undefined
  ) {
    return translations.ru[key];
  }
  return fallback || key;
}

function getKaspiTemplatesEndpointUrl() {
  if (typeof APPS_SCRIPT_URL !== "undefined" && APPS_SCRIPT_URL) {
    return APPS_SCRIPT_URL;
  }
  if (window.APPS_SCRIPT_URL) return window.APPS_SCRIPT_URL;
  if (typeof GATEWAY_URL !== "undefined" && GATEWAY_URL) return GATEWAY_URL;
  return "";
}

function getKaspiClientApiKey() {
  if (typeof CLIENT_API_KEY !== "undefined" && CLIENT_API_KEY) {
    return CLIENT_API_KEY;
  }
  return window.CLIENT_API_KEY || "";
}

function clearKaspiClientTemplateCaches(oldHash, categoryName) {
  if (window.kaspiTemplateCache && typeof window.kaspiTemplateCache === "object") {
    if (oldHash) delete window.kaspiTemplateCache[oldHash];
    if (categoryName) delete window.kaspiTemplateCache[categoryName];
  }
  try {
    localStorage.removeItem("kaspiTemplatesCache");
  } catch (e) {}
  if (window.rawKaspiTemplateBuffer) {
    window.rawKaspiTemplateBuffer = null;
  }
}

function getKaspiTemplatesSnapshot() {
  if (Array.isArray(window.kaspiTemplatesList) && window.kaspiTemplatesList.length > 0) {
    return window.kaspiTemplatesList;
  }
  const select = document.getElementById("kaspiTemplateSelect");
  if (!select) return [];
  const items = [];
  Array.from(select.options).forEach((opt) => {
    const val = (opt.value || "").trim();
    if (!val || val === "new_template" || opt.disabled) return;
    const name = (opt.getAttribute("data-name") || opt.text || "").trim();
    if (!name) return;
    items.push({
      name: name,
      hash: (opt.getAttribute("data-hash") || val).trim(),
      logisticsBlock: (opt.getAttribute("data-logistics") || "").trim(),
    });
  });
  return items;
}

async function parseKaspiTemplateExcelFile(file) {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const getSafeText = (cell) => {
    if (!cell || cell.value === null || cell.value === undefined) return "";
    if (typeof cell.value === "object") {
      if (cell.value.richText) {
        return cell.value.richText
          .map((rt) => rt.text)
          .join("")
          .trim();
      }
      if (cell.value.result !== undefined) {
        return String(cell.value.result).trim();
      }
    }
    return String(cell.value).trim();
  };

  let targetSheet = workbook.worksheets.find(
    (s) => s.name.toLowerCase() === "attributes",
  );
  if (!targetSheet) {
    targetSheet =
      workbook.worksheets.length > 1
        ? workbook.worksheets[1]
        : workbook.worksheets[0];
  }

  const jsonData = [];
  targetSheet.eachRow((row, rowNumber) => {
    if (rowNumber > 20) return;
    const rowData = [];
    const maxCols =
      targetSheet.columnCount > 0 ? targetSheet.columnCount : 100;
    for (let i = 1; i <= maxCols; i++) {
      rowData.push(getSafeText(row.getCell(i)));
    }
    jsonData.push(rowData);
  });

  let requirements = [];
  let systemKeys = [];
  let humanNames = [];
  const humMarkers = ["артикул", "модель", "бренд", "цена"];
  const sysMarkers = ["merchant_sku", "model", "brand", "price"];

  for (let i = 0; i < Math.min(jsonData.length, 20); i++) {
    const rowText = jsonData[i].join(" ").toLowerCase();
    if (!rowText.trim()) continue;

    let humMatch = 0;
    humMarkers.forEach((m) => {
      if (rowText.includes(m)) humMatch++;
    });
    if (humMatch >= 2) {
      humanNames = jsonData[i];
      continue;
    }

    let sysMatch = 0;
    sysMarkers.forEach((m) => {
      if (rowText.includes(m)) sysMatch++;
    });
    if (sysMatch >= 2) {
      systemKeys = jsonData[i];
      continue;
    }

    if (rowText.includes("обязательное") || rowText.includes("обязат.")) {
      requirements = jsonData[i];
      continue;
    }
  }

  if (humanNames.length === 0 || systemKeys.length === 0) {
    throw new Error(
      getKaspiManagerText(
        "kaspi_tpl_parse_err",
        "Не удалось распознать структуру шаблона.",
      ),
    );
  }

  while (humanNames.length > 0 && !humanNames[humanNames.length - 1]) {
    humanNames.pop();
  }
  while (systemKeys.length > 0 && !systemKeys[systemKeys.length - 1]) {
    systemKeys.pop();
  }
  while (requirements.length > 0 && !requirements[requirements.length - 1]) {
    requirements.pop();
  }

  // === ГЕНЕРАЦИЯ ХЭША ===
  const hashData = new TextEncoder().encode(systemKeys.join("|"));
  const hashBuffer = await crypto.subtle.digest("SHA-256", hashData);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const templateHash =
    "hash_" +
    hashArray
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .substring(0, 12);

  const dictionary = {};
  const valueSheet = workbook.worksheets.find(
    (s) =>
      s.name.toLowerCase() === "values" ||
      s.name.toLowerCase() === "value" ||
      s.name.toLowerCase() === "значения",
  );

  let kaspiTemplateCategory = "";
  if (valueSheet) {
    const rowsData = [];
    valueSheet.eachRow((row) => {
      const rData = [];
      const maxCols = valueSheet.columnCount > 0 ? valueSheet.columnCount : 50;
      for (let i = 1; i <= maxCols; i++) {
        rData.push(getSafeText(row.getCell(i)));
      }
      rowsData.push(rData);
    });

    if (typeof window.extractKaspiTemplateCategory === "function") {
      kaspiTemplateCategory = window.extractKaspiTemplateCategory(rowsData);
    }

    if (rowsData.length > 0) {
      const headersRow = rowsData[0];
      headersRow.forEach((header, colIndex) => {
        if (!header) return;
        const colName = String(header).trim();
        const colValues = [];
        for (let i = 1; i < rowsData.length; i++) {
          const cellValue = rowsData[i][colIndex];
          if (
            cellValue !== undefined &&
            cellValue !== null &&
            cellValue !== ""
          ) {
            colValues.push(String(cellValue).trim());
          }
        }
        const uniqueValues = [...new Set(colValues)];
        if (uniqueValues.length > 0) {
          dictionary[colName] = uniqueValues;
        }
      });
    }
  }

  const base64String = await new Promise((resolve, reject) => {
    const b64Reader = new FileReader();
    b64Reader.onload = () => {
      const parts = String(b64Reader.result || "").split(",");
      resolve(parts[1] || "");
    };
    b64Reader.onerror = () =>
      reject(new Error(getKaspiManagerText("kaspi_err_file", "Ошибка чтения файла")));
    b64Reader.readAsDataURL(file);
  });

  return {
    templateHash: templateHash,
    kaspiTemplateCategory: kaspiTemplateCategory,
    base64String: base64String,
    extractedHeaders: {
      templateHash: templateHash,
      humanNames: humanNames,
      systemKeys: systemKeys,
      requirements: requirements,
      dictionary: dictionary,
      kaspiCategory: kaspiTemplateCategory,
    },
  };
}

window.renderKaspiManagerList = function (isLoading = false) {
  const listEl = document.getElementById("kaspi-templates-list");
  if (!listEl) return;

  const templates = getKaspiTemplatesSnapshot();
  listEl.textContent = "";

  if (isLoading && templates.length === 0) {
    const loadingDiv = document.createElement("div");
    loadingDiv.className = "kaspi-tpl-empty";
    loadingDiv.setAttribute("data-i18n", "loading_templates");
    loadingDiv.textContent = getKaspiManagerText(
      "loading_templates",
      "Обновляем список шаблонов...",
    );
    listEl.appendChild(loadingDiv);
    return;
  }

  if (templates.length === 0) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "kaspi-tpl-empty";
    emptyDiv.setAttribute("data-i18n", "kaspi_tpl_empty");
    emptyDiv.textContent = getKaspiManagerText(
      "kaspi_tpl_empty",
      "Шаблоны ещё не загружены",
    );
    listEl.appendChild(emptyDiv);
    return;
  }

  const updateTitle = getKaspiManagerText(
    "kaspi_tpl_btn_update",
    "Обновить файл шаблона",
  );
  const deleteTitle = getKaspiManagerText(
    "kaspi_tpl_btn_delete",
    "Удалить шаблон",
  );

  templates.forEach((tpl) => {
    const row = document.createElement("div");
    row.className = "kaspi-tpl-row";

    const nameSpan = document.createElement("span");
    nameSpan.className = "kaspi-tpl-row-name hscroll-text";
    nameSpan.textContent = tpl.name;
    nameSpan.title = tpl.name;

    const actions = document.createElement("div");
    actions.className = "kaspi-tpl-row-actions";

    const updateBtn = document.createElement("button");
    updateBtn.type = "button";
    updateBtn.className = "kaspi-tpl-action-btn kaspi-tpl-action-btn--update";
    updateBtn.title = updateTitle;
    updateBtn.setAttribute("aria-label", updateTitle);
    updateBtn.textContent = "🔄";
    updateBtn.addEventListener("click", () => {
      window.triggerKaspiTemplateUpdate(tpl);
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "kaspi-tpl-action-btn kaspi-tpl-action-btn--delete";
    deleteBtn.title = deleteTitle;
    deleteBtn.setAttribute("aria-label", deleteTitle);
    deleteBtn.textContent = "🗑️";
    deleteBtn.addEventListener("click", () => {
      window.deleteKaspiTemplateFromManager(tpl);
    });

    actions.appendChild(updateBtn);
    actions.appendChild(deleteBtn);

    row.appendChild(nameSpan);
    row.appendChild(actions);
    listEl.appendChild(row);
  });
  if (typeof window.scheduleHScrollRefresh === "function") {
    window.scheduleHScrollRefresh(listEl);
  }
};

window.triggerKaspiTemplateUpdate = function (tpl) {
  if (!tpl || !tpl.name) return;
  const updateInput = document.getElementById("kaspi-template-update-file");
  if (!updateInput) return;

  if (!updateInput._kaspiUpdateBound) {
    updateInput._kaspiUpdateBound = true;
    updateInput.addEventListener("change", async function (ev) {
      const file = ev.target.files && ev.target.files[0];
      const target = window._pendingKaspiUpdateTarget;
      window._pendingKaspiUpdateTarget = null;
      ev.target.value = "";
      if (!file || !target) return;
      await window.executeKaspiTemplateUpdate(target, file);
    });
  }

  window._pendingKaspiUpdateTarget = {
    name: tpl.name,
    hash: tpl.hash || "",
    logisticsBlock: tpl.logisticsBlock || "",
  };
  updateInput.value = "";
  updateInput.click();
};

window.executeKaspiTemplateUpdate = async function (target, file) {
  const statusDiv = document.getElementById("kaspi-status");
  const saveBtn = document.getElementById("btn-save-kaspi");
  const templateSelect = document.getElementById("kaspiTemplateSelect");

  if (statusDiv) {
    statusDiv.innerText = "";
    statusDiv.style.color = "";
  }

  if (typeof window.showLoading === "function") {
    window.showLoading(null, "kaspi_tpl_updating");
  }
  if (saveBtn) saveBtn.disabled = true;

  try {
    const parsed = await parseKaspiTemplateExcelFile(file);
    const newHash = parsed.templateHash;

    // Проверяем совпадение хэша только с ДРУГИМИ шаблонами (саму обновляемую категорию пропускаем)
    const snapshot = getKaspiTemplatesSnapshot();
    const otherDup = snapshot.find((item) => {
      const isSame =
        item.name.trim().toLowerCase() === target.name.trim().toLowerCase() ||
        (target.hash && item.hash === target.hash);
      if (isSame) return false;
      return item.hash && item.hash === newHash;
    });

    if (otherDup) {
      if (typeof window.hideLoading === "function") window.hideLoading();
      if (statusDiv) {
        statusDiv.innerText =
          "⚠️ " +
          getKaspiManagerText(
            "kaspi_dup_hash_front",
            'Шаблон уже загружен под именем "{name}"!',
          ).replace("{name}", otherDup.name);
        statusDiv.style.color = "var(--accent-red)";
      }
      return;
    }

    const wasSelectedInReceiving =
      templateSelect &&
      target.hash &&
      templateSelect.value === target.hash;

    const payload = {
      action: "saveKaspiTemplate",
      api_key: getKaspiClientApiKey(),
      category: target.name,
      replaceHash: target.hash || "",
      isUpdate: true,
      headersJson: JSON.stringify(parsed.extractedHeaders),
      fileBase64: parsed.base64String,
      logisticsBlock: target.logisticsBlock || "",
    };

    const res = await window.smartFetch(
      getKaspiTemplatesEndpointUrl(),
      payload,
    );

    if (res && res.success) {
      clearKaspiClientTemplateCaches(target.hash, target.name);

      window.kaspiTemplateCache = window.kaspiTemplateCache || {};
      const freshCached = Object.assign({}, parsed.extractedHeaders);
      if (res.memoryJson) {
        freshCached.memoryJson = res.memoryJson;
      } else if (target.logisticsBlock) {
        freshCached.memoryJson = JSON.stringify({
          _logisticsBlock: target.logisticsBlock,
        });
      }
      window.kaspiTemplateCache[newHash] = freshCached;

      // Мгновенно обновляем хэш в локальном списке шаблонов (до завершения повторного запроса)
      if (Array.isArray(window.kaspiTemplatesList)) {
        const idx = window.kaspiTemplatesList.findIndex(
          (item) =>
            item.name === target.name ||
            (target.hash && item.hash === target.hash),
        );
        const updatedEntry = {
          name: target.name,
          hash: newHash,
          logisticsBlock: target.logisticsBlock || "",
        };
        if (idx !== -1) window.kaspiTemplatesList[idx] = updatedEntry;
        else window.kaspiTemplatesList.push(updatedEntry);
      }

      // Обновляем список шаблонов с сервера и синхронизируем Приёмку + Настройки
      if (typeof window.loadKaspiTemplatesFromServer === "function") {
        await window.loadKaspiTemplatesFromServer(true);
      }

      if (wasSelectedInReceiving && templateSelect) {
        templateSelect.value = newHash;
      }

      if (statusDiv) {
        statusDiv.innerText =
          "✅ " +
          getKaspiManagerText(
            "kaspi_tpl_updated",
            "Шаблон «{name}» обновлён!",
          ).replace("{name}", target.name);
        statusDiv.style.color = "var(--accent-green)";
      }
    } else if (res && res.error === "kaspi_dup_hash") {
      throw new Error(
        "⚠️ " +
          getKaspiManagerText(
            "kaspi_dup_hash_back",
            'Дубликат шаблона! Эта структура уже сохранена как "{name}".',
          ).replace("{name}", res.existingName || ""),
      );
    } else {
      throw new Error(
        (res && res.error) ||
          getKaspiManagerText(
            "kaspi_tpl_update_err",
            "Не удалось обновить шаблон",
          ),
      );
    }
  } catch (err) {
    console.error("Ошибка обновления шаблона Kaspi:", err);
    if (statusDiv) {
      statusDiv.innerText =
        err && err.message && err.message.includes("⚠️")
          ? err.message
          : "❌ " +
            (err && err.message
              ? err.message
              : getKaspiManagerText(
                  "kaspi_tpl_update_err",
                  "Не удалось обновить шаблон",
                ));
      statusDiv.style.color = "var(--accent-red)";
    }
  } finally {
    if (typeof window.hideLoading === "function") window.hideLoading();
    if (saveBtn) saveBtn.disabled = false;
  }
};

window.deleteKaspiTemplateFromManager = async function (tpl) {
  if (!tpl || (!tpl.name && !tpl.hash)) return;

  const confirmTitle = getKaspiManagerText(
    "kaspi_tpl_delete_title",
    "Удаление шаблона",
  );
  const confirmText = getKaspiManagerText(
    "kaspi_tpl_delete_confirm",
    "Удалить шаблон «{name}»?",
  ).replace("{name}", tpl.name || "");
  const confirmBtnText = getKaspiManagerText("kaspi_tpl_delete_btn", "Удалить");
  const cancelBtnText = getKaspiManagerText("btn_cancel", "ОТМЕНА");

  let confirmed = false;
  if (typeof Swal !== "undefined") {
    const isLight = document.body.classList.contains("light-theme");
    const modalRes = await Swal.fire({
      title: confirmTitle,
      text: confirmText,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: confirmBtnText,
      cancelButtonText: cancelBtnText,
      confirmButtonColor: "#e74c3c",
      cancelButtonColor: isLight ? "#8e8e93" : "#444",
      background: isLight ? "#ffffff" : "#1c1c1e",
      color: isLight ? "#000000" : "#ffffff",
    });
    confirmed = Boolean(modalRes && modalRes.isConfirmed);
  } else {
    confirmed = window.confirm(confirmText);
  }

  if (!confirmed) return;

  const statusDiv = document.getElementById("kaspi-status");
  const saveBtn = document.getElementById("btn-save-kaspi");
  const templateSelect = document.getElementById("kaspiTemplateSelect");

  if (statusDiv) {
    statusDiv.innerText = "";
    statusDiv.style.color = "";
  }
  if (typeof window.showLoading === "function") {
    window.showLoading(null, "kaspi_tpl_deleting");
  }
  if (saveBtn) saveBtn.disabled = true;

  try {
    const payload = {
      action: "deleteKaspiTemplate",
      api_key: getKaspiClientApiKey(),
      category: tpl.name || "",
      hash: tpl.hash || "",
    };

    const res = await window.smartFetch(
      getKaspiTemplatesEndpointUrl(),
      payload,
    );

    if (res && res.success) {
      clearKaspiClientTemplateCaches(tpl.hash, tpl.name);
      if (res.hash && res.hash !== tpl.hash) {
        clearKaspiClientTemplateCaches(res.hash, "");
      }

      // Сразу убираем из локального списка
      window.kaspiTemplatesList = (window.kaspiTemplatesList || []).filter(
        (item) =>
          item.name !== tpl.name && (!tpl.hash || item.hash !== tpl.hash),
      );

      // Если удалённый шаблон был выбран в Приёмке — сбрасываем выбор и блокируем загрузку
      if (
        templateSelect &&
        ((tpl.hash && templateSelect.value === tpl.hash) ||
          (tpl.name && templateSelect.value === tpl.name))
      ) {
        templateSelect.value = "";
        if (typeof window.setUploadButtonState === "function") {
          window.setUploadButtonState(
            false,
            "tpl_select_list",
            getKaspiManagerText("tpl_select_list", "Выберите шаблон из списка"),
            "🔒",
          );
        }
      }

      window.renderKaspiManagerList(false);

      if (typeof window.loadKaspiTemplatesFromServer === "function") {
        await window.loadKaspiTemplatesFromServer(true);
      }

      if (statusDiv) {
        statusDiv.innerText =
          "✅ " +
          getKaspiManagerText(
            "kaspi_tpl_deleted",
            "Шаблон «{name}» удалён",
          ).replace("{name}", tpl.name || "");
        statusDiv.style.color = "var(--accent-green)";
      }
    } else {
      throw new Error(
        (res && res.error) ||
          getKaspiManagerText(
            "kaspi_tpl_delete_err",
            "Не удалось удалить шаблон",
          ),
      );
    }
  } catch (err) {
    console.error("Ошибка удаления шаблона Kaspi:", err);
    if (statusDiv) {
      statusDiv.innerText =
        "❌ " +
        (err && err.message
          ? err.message
          : getKaspiManagerText(
              "kaspi_tpl_delete_err",
              "Не удалось удалить шаблон",
            ));
      statusDiv.style.color = "var(--accent-red)";
    }
  } finally {
    if (typeof window.hideLoading === "function") window.hideLoading();
    if (saveBtn) saveBtn.disabled = false;
  }
};

function updateKaspiFileNameUI(file) {
  const fileNameEl = document.getElementById("kaspi-file-name");
  const filePicker = document.getElementById("kaspi-file-picker");
  if (filePicker) filePicker.style.borderColor = "";
  if (!fileNameEl) return;

  if (file && file.name) {
    fileNameEl.removeAttribute("data-i18n");
    fileNameEl.textContent = file.name;
    fileNameEl.title = file.name;
    fileNameEl.classList.add("has-file");
  } else {
    fileNameEl.setAttribute("data-i18n", "kaspiNoFile");
    fileNameEl.textContent = getKaspiManagerText(
      "kaspiNoFile",
      "Файл не выбран",
    );
    fileNameEl.title = "";
    fileNameEl.classList.remove("has-file");
  }
  fileNameEl.scrollLeft = 0;
  if (typeof window.scheduleHScrollRefresh === "function") {
    window.scheduleHScrollRefresh(fileNameEl);
  }
}

window.openKaspiManager = function () {
  window.kaspiModalSource = "settings"; // Запоминаем, что пришли из Настроек

  // Очищаем поля при каждом новом открытии
  const nameEl = document.getElementById("kaspi-category-name");
  if (nameEl) {
    nameEl.value = "";
    nameEl.style.borderColor = "";
  }
  const fileEl = document.getElementById("kaspi-template-file");
  if (fileEl) {
    fileEl.value = "";
    fileEl.style.borderColor = "";
  }
  updateKaspiFileNameUI(null);
  const statusEl = document.getElementById("kaspi-status");
  if (statusEl) {
    statusEl.innerText = "";
    statusEl.style.color = "";
  }

  const logSel = document.getElementById("kaspiModalLogisticsSelect");
  const logHint = document.getElementById("kaspiModalLogisticsHint");
  if (logHint) logHint.style.display = "none";
  if (logSel && typeof window.populateLogisticsSelect === "function") {
    window.populateLogisticsSelect(logSel, "");
  }

  if (fileEl && !fileEl._logisticsAutoBound) {
    fileEl._logisticsAutoBound = true;
    fileEl.addEventListener("change", async function (ev) {
      const f = ev.target.files && ev.target.files[0];
      updateKaspiFileNameUI(f || null);
      if (!f || typeof ExcelJS === "undefined") return;
      try {
        const buf = await f.arrayBuffer();
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buf);

        const getCellTxt = (cell) => {
          if (!cell || cell.value === null || cell.value === undefined) return "";
          if (typeof cell.value === "object") {
            if (cell.value.richText)
              return cell.value.richText.map((rt) => rt.text).join("").trim();
            if (cell.value.result !== undefined)
              return String(cell.value.result).trim();
          }
          return String(cell.value).trim();
        };

        // === МГНОВЕННАЯ ПРОВЕРКА ДУБЛИКАТА ПО ХЭШУ ДО НАЖАТИЯ «СОХРАНИТЬ» ===
        let attrSheet = wb.worksheets.find(
          (s) => s.name.toLowerCase() === "attributes",
        );
        if (!attrSheet) {
          attrSheet =
            wb.worksheets.length > 1 ? wb.worksheets[1] : wb.worksheets[0];
        }
        if (attrSheet) {
          let sysKeys = [];
          const sysMarkers = ["merchant_sku", "model", "brand", "price"];
          attrSheet.eachRow((row, rNum) => {
            if (rNum > 20 || sysKeys.length > 0) return;
            const rVals = [];
            const maxC = attrSheet.columnCount > 0 ? attrSheet.columnCount : 100;
            for (let c = 1; c <= maxC; c++) {
              rVals.push(getCellTxt(row.getCell(c)));
            }
            const rowText = rVals.join(" ").toLowerCase();
            if (!rowText.trim()) return;
            let sysMatch = 0;
            sysMarkers.forEach((m) => {
              if (rowText.includes(m)) sysMatch++;
            });
            if (sysMatch >= 2) sysKeys = rVals;
          });
          while (sysKeys.length > 0 && !sysKeys[sysKeys.length - 1]) {
            sysKeys.pop();
          }
          if (sysKeys.length > 0 && window.crypto && window.crypto.subtle) {
            const hashData = new TextEncoder().encode(sysKeys.join("|"));
            const hashBuffer = await crypto.subtle.digest("SHA-256", hashData);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            const pickedHash =
              "hash_" +
              hashArray
                .map((b) => b.toString(16).padStart(2, "0"))
                .join("")
                .substring(0, 12);

            const dupItem = getKaspiTemplatesSnapshot().find(
              (item) => item && item.hash && item.hash === pickedHash,
            );
            if (dupItem) {
              ev.target.value = "";
              updateKaspiFileNameUI(null);
              const hintEl = document.getElementById("kaspiModalLogisticsHint");
              if (hintEl) hintEl.style.display = "none";
              const dupMsg = getKaspiManagerText(
                "kaspi_tpl_dup_exists_hint",
                "Этот шаблон уже есть в базе (категория: «{name}»). Чтобы обновить его, используйте кнопку 🔄 в Настройках → Шаблоны Kaspi.",
              ).replace("{name}", dupItem.name || "");
              if (typeof window.showKaspiNotice === "function") {
                window.showKaspiNotice(dupMsg, { type: "warning" });
              } else {
                const stEl = document.getElementById("kaspi-status");
                if (stEl) {
                  stEl.innerText = "⚠️ " + dupMsg;
                  stEl.style.color = "var(--accent-red)";
                }
              }
              return;
            }
          }
        }

        const valSheet = wb.worksheets.find((s) => {
          const n = s.name.toLowerCase();
          return n === "values" || n === "value" || n === "значения";
        });
        let kaspiCat = "";
        if (valSheet && typeof window.extractKaspiTemplateCategory === "function") {
          const rowsArr = [];
          valSheet.eachRow((row, rNum) => {
            if (rNum > 50) return;
            const rData = [];
            const maxC = valSheet.columnCount > 0 ? valSheet.columnCount : 50;
            for (let c = 1; c <= maxC; c++) {
              rData.push(getCellTxt(row.getCell(c)));
            }
            rowsArr.push(rData);
          });
          kaspiCat = window.extractKaspiTemplateCategory(rowsArr);
        }
        const suggested =
          typeof window.suggestLogisticsBlock === "function"
            ? window.suggestLogisticsBlock(
                kaspiCat,
                document.getElementById("kaspi-category-name")?.value || f.name,
              )
            : "";
        const sel = document.getElementById("kaspiModalLogisticsSelect");
        const hint = document.getElementById("kaspiModalLogisticsHint");
        if (sel && suggested) {
          sel.value = suggested;
          if (hint) hint.style.display = "block";
        } else if (hint) {
          hint.style.display = "none";
        }
      } catch (e) {}
    });
  }

  // Показываем окно и сразу рендерим список шаблонов + обновляем его с сервера
  const kaspiModal = document.getElementById("kaspi-modal");
  if (kaspiModal) {
    kaspiModal.style.display = "flex";
    const kaspiFileNameEl = document.getElementById("kaspi-file-name");
    if (kaspiFileNameEl) kaspiFileNameEl.scrollLeft = 0;
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(kaspiModal);
    }
  }
  const hasLocalTemplates = getKaspiTemplatesSnapshot().length > 0;
  window.renderKaspiManagerList(!hasLocalTemplates);
  if (typeof window.loadKaspiTemplatesFromServer === "function") {
    window.loadKaspiTemplatesFromServer(true);
  }
};

// 3. Закрытие модалки
window.closeKaspiManager = function () {
  const modal = document.getElementById("kaspi-modal");
  if (modal) modal.style.display = "none";
  const fileEl = document.getElementById("kaspi-template-file");
  if (fileEl) fileEl.value = "";
  updateKaspiFileNameUI(null);
};

window.processKaspiTemplate = async function () {
  const nameInput = document.getElementById("kaspi-category-name");
  const fileInput = document.getElementById("kaspi-template-file");
  const statusDiv = document.getElementById("kaspi-status");
  const saveBtn = document.getElementById("btn-save-kaspi");
  const categoryName = nameInput.value.trim();

  // === АВТО-ФИКС ДЛЯ ФАЙЛОВ .xlsm (Из версии 1.js) ===
  if (fileInput) {
    let acceptAttr = fileInput.getAttribute("accept") || "";
    if (!acceptAttr.includes(".xlsm")) {
      fileInput.setAttribute(
        "accept",
        acceptAttr ? acceptAttr + ", .xlsm, .xml" : ".xlsm, .xlsx, .xls, .xml",
      );
    }
  }

  // Сбрасываем стили статуса
  statusDiv.innerText = "";
  statusDiv.style.color = "";

  if (!categoryName || !fileInput.files[0]) {
    const filePicker = document.getElementById("kaspi-file-picker");
    if (!categoryName) nameInput.style.borderColor = "var(--accent-red)";
    if (!fileInput.files[0]) {
      if (filePicker) filePicker.style.borderColor = "var(--accent-red)";
      else fileInput.style.borderColor = "var(--accent-red)";
    }
    setTimeout(() => {
      nameInput.style.borderColor = "";
      if (filePicker) filePicker.style.borderColor = "";
      fileInput.style.borderColor = "";
    }, 2000);
    return;
  }

  const templateSelect = document.getElementById("kaspiTemplateSelect");
  const existingNames = getKaspiTemplatesSnapshot().map((item) =>
    item.name.trim().toLowerCase(),
  );
  if (existingNames.includes(categoryName.toLowerCase())) {
    statusDiv.innerText =
      "⚠️ " +
      getKaspiManagerText(
        "kaspi_dup_error",
        "Категория с таким именем уже существует!",
      );
    statusDiv.style.color = "var(--accent-red)";
    nameInput.style.borderColor = "var(--accent-red)";
    setTimeout(() => {
      nameInput.style.borderColor = "";
    }, 2000);
    return;
  }

  if (typeof window.showLoading === "function")
    window.showLoading(null, "kaspi_saving");
  saveBtn.disabled = true;

  try {
    const file = fileInput.files[0];
    const parsed = await parseKaspiTemplateExcelFile(file);
    const templateHash = parsed.templateHash;
    const extractedHeaders = parsed.extractedHeaders;
    const kaspiTemplateCategory = parsed.kaspiTemplateCategory;

    const matchingTemplate = getKaspiTemplatesSnapshot().find(
      (item) => item.hash && item.hash === templateHash,
    );
    if (matchingTemplate) {
      if (typeof window.hideLoading === "function") window.hideLoading();
      statusDiv.innerText =
        "⚠️ " +
        getKaspiManagerText(
          "kaspi_dup_hash_front",
          'Шаблон уже загружен под именем "{name}"!',
        ).replace("{name}", matchingTemplate.name);
      statusDiv.style.color = "var(--accent-red)";
      saveBtn.disabled = false;
      return;
    }

    const modalLogSelect = document.getElementById("kaspiModalLogisticsSelect");
    const chosenLogisticsBlock =
      modalLogSelect && modalLogSelect.value
        ? modalLogSelect.value.trim()
        : typeof window.suggestLogisticsBlock === "function"
          ? window.suggestLogisticsBlock(kaspiTemplateCategory, categoryName)
          : "";

    const payload = {
      action: "saveKaspiTemplate",
      api_key: getKaspiClientApiKey(),
      category: categoryName,
      headersJson: JSON.stringify(extractedHeaders),
      fileBase64: parsed.base64String,
      logisticsBlock: chosenLogisticsBlock,
    };

    const res = await window.smartFetch(
      getKaspiTemplatesEndpointUrl(),
      payload,
    );

    if (res && res.success) {
      try {
        localStorage.removeItem("kaspiTemplatesCache");
      } catch (e) {}

      window.kaspiTemplateCache = window.kaspiTemplateCache || {};
      const cachedObj = Object.assign({}, extractedHeaders);
      if (res.memoryJson) {
        cachedObj.memoryJson = res.memoryJson;
      } else if (chosenLogisticsBlock) {
        cachedObj.memoryJson = JSON.stringify({
          _logisticsBlock: chosenLogisticsBlock,
        });
      }
      window.kaspiTemplateCache[templateHash] = cachedObj;

      // Обновляем локальный список шаблонов и select в Приёмке
      const existsInList = (window.kaspiTemplatesList || []).some(
        (item) => item.name === categoryName || item.hash === templateHash,
      );
      if (!existsInList) {
        window.kaspiTemplatesList = (window.kaspiTemplatesList || []).concat([
          {
            name: categoryName,
            hash: templateHash,
            logisticsBlock: chosenLogisticsBlock,
          },
        ]);
      }

      if (templateSelect) {
        const newOption = document.createElement("option");
        newOption.value = templateHash;
        newOption.text = categoryName;
        newOption.setAttribute("data-hash", templateHash);
        newOption.setAttribute("data-name", categoryName);
        if (chosenLogisticsBlock) {
          newOption.setAttribute("data-logistics", chosenLogisticsBlock);
        }
        templateSelect.appendChild(newOption);
        templateSelect.value = templateHash;
      }

      window.renderKaspiManagerList(false);

      if (typeof window.hideLoading === "function") window.hideLoading();
      statusDiv.innerText =
        "✅ " + getKaspiManagerText("kaspi_success", "Успешно!");
      statusDiv.style.color = "var(--accent-green)";

      nameInput.value = "";
      fileInput.value = "";
      updateKaspiFileNameUI(null);

      setTimeout(async () => {
        if (typeof closeKaspiManager === "function") closeKaspiManager();

        if (typeof window.loadKaspiTemplatesFromServer === "function") {
          await window.loadKaspiTemplatesFromServer(true);
          if (window.kaspiModalSource === "income" && templateSelect) {
            templateSelect.value = templateHash;
            templateSelect.dispatchEvent(new Event("change"));
          }
        }
      }, 1000);
    } else {
      if (res && res.error === "kaspi_dup_hash") {
        throw new Error(
          "⚠️ " +
            getKaspiManagerText(
              "kaspi_dup_hash_back",
              'Дубликат шаблона! Эта структура уже сохранена как "{name}".',
            ).replace("{name}", res.existingName || ""),
        );
      }
      throw new Error(
        (res && res.error) ||
          getKaspiManagerText("kaspi_err_net", "Ошибка сети"),
      );
    }
  } catch (err) {
    console.error("Ошибка сохранения шаблона Kaspi:", err);
    if (typeof window.hideLoading === "function") window.hideLoading();
    if (err && err.message && err.message.includes("⚠️")) {
      statusDiv.innerText = err.message;
    } else {
      statusDiv.innerText =
        "❌ " +
        (err && err.message
          ? err.message
          : getKaspiManagerText("kaspi_err_net", "Ошибка сети"));
    }
    statusDiv.style.color = "var(--accent-red)";
  } finally {
    saveBtn.disabled = false;
  }
};

const RECOVERING_FOLDERS_STORAGE_KEY = "recoveringFolders";
const RECOVERING_FOLDER_TTL_MS = 5 * 60 * 1000;
window.recoveringFolders = window.recoveringFolders || {};

function loadRecoveringFolders() {
  const now = Date.now();
  const merged = Object.assign({}, window.recoveringFolders || {});
  try {
    const raw = sessionStorage.getItem(RECOVERING_FOLDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        Object.keys(parsed).forEach((k) => {
          const ts = Number(parsed[k]) || 0;
          if (ts > (Number(merged[k]) || 0)) merged[k] = ts;
        });
      }
    }
  } catch (e) {}

  const active = {};
  Object.keys(merged).forEach((k) => {
    const ts = Number(merged[k]) || 0;
    if (ts > 0 && now - ts < RECOVERING_FOLDER_TTL_MS) {
      active[k] = ts;
    }
  });
  window.recoveringFolders = active;
  try {
    sessionStorage.setItem(RECOVERING_FOLDERS_STORAGE_KEY, JSON.stringify(active));
  } catch (e) {}
  return active;
}

function isFolderRecovering(folderType) {
  const map = loadRecoveringFolders();
  return Boolean(map[folderType]);
}

function markFolderRecovering(folderType) {
  const map = loadRecoveringFolders();
  map[folderType] = Date.now();
  window.recoveringFolders = map;
  try {
    sessionStorage.setItem(RECOVERING_FOLDERS_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {}
}

function clearFolderRecovering(folderType) {
  const map = loadRecoveringFolders();
  if (map[folderType]) {
    delete map[folderType];
    window.recoveringFolders = map;
    try {
      sessionStorage.setItem(RECOVERING_FOLDERS_STORAGE_KEY, JSON.stringify(map));
    } catch (e) {}
  }
}

function getTenantGoogleEmail_(driveDataObj) {
  let data = driveDataObj;
  if (!data || typeof data !== "object") {
    try {
      data = JSON.parse(localStorage.getItem("DRIVE_DATA") || "{}");
    } catch (e) {
      data = {};
    }
  }
  return String((data && (data.google_email || data.googleEmail)) || "").trim();
}

function appendGoogleAuthUser_(rawUrl, driveDataObj) {
  const email = getTenantGoogleEmail_(driveDataObj);
  if (!email) return rawUrl;
  try {
    const parsedUrl = new URL(rawUrl);
    parsedUrl.searchParams.set("authuser", email);
    return parsedUrl.toString();
  } catch (e) {
    const sep = rawUrl.indexOf("?") === -1 ? "?" : "&";
    return `${rawUrl}${sep}authuser=${encodeURIComponent(email)}`;
  }
}

const DRIVE_BASE_FILE_KEYS_ = ["cashDbId", "configDbId"];
const DRIVE_BASE_FOLDER_KEYS_ = [
  "rootFolderId",
  "imagesFolderId",
  "invoicesFolderId",
  "backupsFolderId",
  "secretBackupsFolderId",
];

window._driveBaseEpoch = 0;
window._driveBaseCache = {
  apiKey: "",
  urls: {},
  broken: {},
  loaded: false,
  loadingPromise: null,
};

window.resetDriveBaseCache = function () {
  window._driveBaseEpoch = (window._driveBaseEpoch || 0) + 1;
  window._driveBaseCache = {
    apiKey: "",
    urls: {},
    broken: {},
    loaded: false,
    loadingPromise: null,
  };
};

function getActiveDriveApiKey_() {
  return String(
    localStorage.getItem("CLIENT_API_KEY") ||
      (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "") ||
      "",
  ).trim();
}

function buildDriveBaseUrl_(dataKey, targetId, driveDataObj) {
  const cleanId = String(targetId || "").trim();
  if (!cleanId) return "";
  const isFile = DRIVE_BASE_FILE_KEYS_.indexOf(dataKey) !== -1;
  const rawUrl = isFile
    ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cleanId)}/edit`
    : `https://drive.google.com/drive/folders/${encodeURIComponent(cleanId)}`;
  return appendGoogleAuthUser_(rawUrl, driveDataObj);
}

function populateDriveBaseCacheFromLocal_(driveDataObj, includeFolders) {
  const cache = window._driveBaseCache;
  if (!cache || !driveDataObj || typeof driveDataObj !== "object") return;
  DRIVE_BASE_FILE_KEYS_.forEach((key) => {
    const id = driveDataObj[key];
    if (id) {
      cache.urls[key] = buildDriveBaseUrl_(key, id, driveDataObj);
    }
  });
  if (includeFolders) {
    DRIVE_BASE_FOLDER_KEYS_.forEach((key) => {
      const id = driveDataObj[key];
      if (id && !cache.broken[key] && !isFolderRecovering(key)) {
        cache.urls[key] = buildDriveBaseUrl_(key, id, driveDataObj);
      }
    });
  }
}

function getCachedDriveBaseUrl_(dataKey) {
  const cache = window._driveBaseCache;
  if (!cache) return "";
  const activeApiKey = getActiveDriveApiKey_();
  if (!activeApiKey || cache.apiKey !== activeApiKey) {
    if (cache.apiKey && cache.apiKey !== activeApiKey) {
      window.resetDriveBaseCache();
    }
    return "";
  }
  if (cache.broken[dataKey] || isFolderRecovering(dataKey)) {
    return "";
  }
  return cache.urls[dataKey] || "";
}

window.preloadDriveBaseUrls = function (force = false) {
  if (typeof isCurrentUserManager === "function" && !isCurrentUserManager()) {
    return Promise.resolve(false);
  }
  const activeApiKey = getActiveDriveApiKey_();
  const sessTok =
    typeof window.getSessionToken === "function"
      ? window.getSessionToken()
      : "";
  if (!activeApiKey || !sessTok) return Promise.resolve(false);

  let driveData = {};
  try {
    driveData = JSON.parse(localStorage.getItem("DRIVE_DATA") || "{}");
  } catch (e) {
    driveData = {};
  }

  if (window._driveBaseCache.apiKey !== activeApiKey) {
    window.resetDriveBaseCache();
    window._driveBaseCache.apiKey = activeApiKey;
  }

  // Файлы (Google Таблицы) кэшируем сразу синхронно
  populateDriveBaseCacheFromLocal_(driveData, false);

  if (!force && window._driveBaseCache.loaded) {
    return Promise.resolve(true);
  }
  if (window._driveBaseCache.loadingPromise) {
    return window._driveBaseCache.loadingPromise;
  }
  if (!navigator.onLine) {
    return Promise.resolve(false);
  }

  const reqApiKey = activeApiKey;
  const reqEpoch = ++window._driveBaseEpoch;
  const reqPromise = (async () => {
    try {
      const checkPayload = {
        api_key: reqApiKey,
        session_token: sessTok,
        action: "checkDriveFolders",
      };
      const staffJk =
        typeof window.getStaffJoinKey === "function"
          ? window.getStaffJoinKey()
          : "";
      if (staffJk) {
        checkPayload.join_key = staffJk;
      }

      const response = await fetch(GATEWAY_URL, {
        method: "POST",
        body: JSON.stringify(checkPayload),
      });
      const text = await response.text();
      if (!text || text.trim().startsWith("<")) return false;
      const res = JSON.parse(text);

      // Если за время запроса сменили магазин, вышли или запущен более свежий запрос (напр. recoverFolder) — игнорируем
      if (
        reqEpoch !== window._driveBaseEpoch ||
        getActiveDriveApiKey_() !== reqApiKey ||
        !window._driveBaseCache ||
        window._driveBaseCache.apiKey !== reqApiKey
      ) {
        return false;
      }

      if (res && res.error === "STAFF_KEY_REVOKED") {
        if (typeof window.handleStaffKeyRevoked === "function") {
          window.handleStaffKeyRevoked(res.message);
        }
        return false;
      }

      if (res && res.error === "AUTH_EXPIRED") {
        return false;
      }

      let freshDriveData = {};
      try {
        freshDriveData = JSON.parse(localStorage.getItem("DRIVE_DATA") || "{}");
      } catch (e) {
        freshDriveData = { ...driveData };
      }

      if (res && res.success === true && res.folders) {
        let driveDataChanged = false;
        if (res.google_email && String(res.google_email).trim()) {
          const freshEmail = String(res.google_email).trim().toLowerCase();
          if (freshDriveData.google_email !== freshEmail) {
            freshDriveData.google_email = freshEmail;
            freshDriveData.googleEmail = freshEmail;
            driveDataChanged = true;
          }
        }
        if (res.files && typeof res.files === "object") {
          DRIVE_BASE_FILE_KEYS_.forEach((fKey) => {
            const liveFileId = String(res.files[fKey] || "").trim();
            if (liveFileId && freshDriveData[fKey] !== liveFileId) {
              freshDriveData[fKey] = liveFileId;
              driveDataChanged = true;
            }
          });
        }
        DRIVE_BASE_FOLDER_KEYS_.forEach((key) => {
          const info = res.folders[key];
          if (info && info.ok === true && info.id) {
            const liveId = String(info.id).trim();
            if (freshDriveData[key] !== liveId) {
              freshDriveData[key] = liveId;
              driveDataChanged = true;
            }
            delete window._driveBaseCache.broken[key];
            clearFolderRecovering(key);
            window._driveBaseCache.urls[key] = buildDriveBaseUrl_(
              key,
              liveId,
              freshDriveData,
            );
          } else {
            delete window._driveBaseCache.urls[key];
            window._driveBaseCache.broken[key] = true;
          }
        });
        if (driveDataChanged) {
          window.safeLocalStorageSet(
            "DRIVE_DATA",
            JSON.stringify(freshDriveData),
          );
        }
        // Перестраиваем URL файлов с учётом актуального google_email
        populateDriveBaseCacheFromLocal_(freshDriveData, false);
        window._driveBaseCache.loaded = true;
        return true;
      }

      // При сетевой/серверной ошибке НЕ помечаем кэш как loaded, чтобы следующий вызов повторил проверку
      return false;
    } catch (e) {
      return false;
    } finally {
      if (
        window._driveBaseCache &&
        window._driveBaseCache.loadingPromise === reqPromise
      ) {
        window._driveBaseCache.loadingPromise = null;
      }
    }
  })();

  window._driveBaseCache.loadingPromise = reqPromise;
  return reqPromise;
};

function closeFolderRecoverModal() {
  const modal = document.getElementById("folder-recover-modal");
  if (modal) modal.style.display = "none";
  if (window._folderRecoverEscHandler) {
    document.removeEventListener("keydown", window._folderRecoverEscHandler);
    window._folderRecoverEscHandler = null;
  }
}

function showFolderRecoverModal(mode, folderId = "") {
  const dict =
    (typeof translations !== "undefined" &&
      (translations[currentLang] || translations.ru)) ||
    {};
  const modal = document.getElementById("folder-recover-modal");
  if (!modal) {
    const fallbackText =
      mode === "ready"
        ? dict.folder_recover_ready_body || "Папка восстановлена."
        : dict.folder_recover_modal_body || dict.folder_recover_queued || "";
    if (fallbackText) alert(fallbackText);
    return;
  }

  const iconEl = document.getElementById("folderRecoverIcon");
  const titleEl = document.getElementById("folderRecoverTitle");
  const bodyEl = document.getElementById("folderRecoverBody");
  const openBtn = document.getElementById("folderRecoverOpenBtn");
  const closeBtn = document.getElementById("folderRecoverCloseBtn");
  const closeLabel = document.getElementById("folderRecoverCloseLabel");

  if ((mode === "ready" || mode === "open") && folderId) {
    const isRecovered = mode === "ready";
    const titleKey = isRecovered
      ? "folder_recover_ready_title"
      : "folder_open_ready_title";
    const bodyKey = isRecovered
      ? "folder_recover_ready_body"
      : "folder_open_ready_body";
    const fallbackTitle = isRecovered ? "Папка восстановлена" : "Папка готова";
    const fallbackBody = isRecovered
      ? "Папка снова доступна на вашем Google Диске. Нажмите кнопку ниже, чтобы открыть её."
      : "Нажмите кнопку ниже, чтобы открыть папку на вашем Google Диске.";
    const safeUrl = appendGoogleAuthUser_(
      `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`,
    );
    if (iconEl) {
      iconEl.textContent = isRecovered ? "✅" : "📂";
      iconEl.classList.add("is-ready");
    }
    if (titleEl) {
      titleEl.setAttribute("data-i18n", titleKey);
      titleEl.textContent = dict[titleKey] || fallbackTitle;
    }
    if (bodyEl) {
      bodyEl.setAttribute("data-i18n", bodyKey);
      bodyEl.textContent = dict[bodyKey] || fallbackBody;
    }
    if (openBtn) {
      openBtn.href = safeUrl;
      openBtn.className = "folder-recover-btn folder-recover-btn--success";
      openBtn.style.display = "inline-flex";
      const openSpan = openBtn.querySelector('[data-i18n="folder_recover_btn_open"]');
      if (openSpan) {
        openSpan.textContent = dict.folder_recover_btn_open || "Открыть папку";
      }
    }
    if (closeBtn) {
      closeBtn.className = "folder-recover-btn folder-recover-btn--secondary";
    }
    if (closeLabel) {
      closeLabel.setAttribute("data-i18n", "folder_recover_btn_close");
      closeLabel.textContent = dict.folder_recover_btn_close || "Закрыть";
    }
  } else {
    if (iconEl) {
      iconEl.textContent = "⏳";
      iconEl.classList.remove("is-ready");
    }
    if (titleEl) {
      titleEl.setAttribute("data-i18n", "folder_recover_modal_title");
      titleEl.textContent =
        dict.folder_recover_modal_title || "Восстановление папки";
    }
    if (bodyEl) {
      bodyEl.setAttribute("data-i18n", "folder_recover_modal_body");
      bodyEl.textContent =
        dict.folder_recover_modal_body ||
        dict.folder_recover_queued ||
        "Папка восстанавливается (до 5 минут). Вы можете закрыть это окно и продолжать работу в кассе.";
    }
    if (openBtn) {
      openBtn.href = "#";
      openBtn.style.display = "none";
    }
    if (closeBtn) {
      closeBtn.className = "folder-recover-btn folder-recover-btn--primary";
    }
    if (closeLabel) {
      closeLabel.setAttribute("data-i18n", "folder_recover_btn_close");
      closeLabel.textContent = dict.folder_recover_btn_close || "Закрыть";
    }
  }

  modal.style.display = "flex";
  if (window._folderRecoverEscHandler) {
    document.removeEventListener("keydown", window._folderRecoverEscHandler);
  }
  window._folderRecoverEscHandler = (ev) => {
    if (ev.key === "Escape") closeFolderRecoverModal();
  };
  document.addEventListener("keydown", window._folderRecoverEscHandler);
}

async function handleDriveClick(btnElement, dataKey, expectedName) {
  let driveData = JSON.parse(localStorage.getItem("DRIVE_DATA") || "{}");
  let targetId = driveData[dataKey];

  // Таблицы (Trade Control / POS Config) открываем синхронно в 1 клик (из кэша или DRIVE_DATA)
  if (expectedName === "file") {
    const cachedSheetUrl = getCachedDriveBaseUrl_(dataKey);
    const sheetUrl =
      cachedSheetUrl || buildDriveBaseUrl_(dataKey, targetId, driveData);
    if (sheetUrl) {
      window.open(sheetUrl, "_blank", "noopener,noreferrer");
    } else {
      alert(
        (translations[currentLang] && translations[currentLang].msg_no_data) ||
          "Данные базы не найдены. Перезайдите в кассу.",
      );
    }
    return;
  }

  const alreadyRecovering = isFolderRecovering(dataKey);

  // Если нет интернета: для восстанавливающейся папки показываем модалку, иначе сообщаем об офлайне
  if (!navigator.onLine) {
    if (alreadyRecovering) {
      showFolderRecoverModal("queued");
    } else {
      alert(
        (translations[currentLang] &&
          translations[currentLang].msg_no_internet) ||
          "НЕТ ИНТЕРНЕТА",
      );
    }
    return;
  }

  // Если ссылка папки уже предзагружена и проверена — открываем сразу синхронно в 1 клик (без модалки «Папка готова»)
  if (!alreadyRecovering) {
    const cachedFolderUrl = getCachedDriveBaseUrl_(dataKey);
    if (cachedFolderUrl) {
      window.open(cachedFolderUrl, "_blank", "noopener,noreferrer");
      return;
    }
  }

  const token =
    localStorage.getItem("CLIENT_API_KEY") ||
    (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "");
  const sessTok =
    typeof window.getSessionToken === "function" ? window.getSessionToken() : "";
  if (!sessTok) {
    if (typeof window.handleAuthExpired === "function") {
      window.handleAuthExpired();
    }
    return;
  }

  // Fallback: фоновая предзагрузка ещё не успела завершиться или папка требует восстановления
  const originalHtml = btnElement.innerHTML;
  const waitLabel =
    (translations[currentLang] && translations[currentLang].loading_wait) ||
    "Подождите...";
  btnElement.innerHTML = `⏳ <span style="font-size: 11px;">${window.escapeHtml(waitLabel)}</span>`;
  btnElement.style.pointerEvents = "none"; // Блокируем от двойного клика

  const reqEpoch = ++window._driveBaseEpoch;
  try {
    const recoverPayload = {
      api_key: token,
      session_token: sessTok,
      action: "recoverFolder",
      folder_type: dataKey,
    };
    const staffJk =
      typeof window.getStaffJoinKey === "function"
        ? window.getStaffJoinKey()
        : "";
    if (staffJk) {
      recoverPayload.join_key = staffJk;
    }

    const response = await fetch(GATEWAY_URL, {
      method: "POST",
      body: JSON.stringify(recoverPayload),
    });

    const text = await response.text();
    if (text.trim().startsWith("<")) {
      throw new Error("Сервер вернул некорректный ответ (HTML вместо JSON)");
    }
    const res = JSON.parse(text);

    if (res && res.error === "STAFF_KEY_REVOKED") {
      if (typeof window.handleStaffKeyRevoked === "function") {
        window.handleStaffKeyRevoked(res.message);
      }
      return;
    }

    if (res && res.error === "AUTH_EXPIRED") {
      window.handleAuthExpired(res.message);
      return;
    }

    if (
      reqEpoch !== window._driveBaseEpoch ||
      getActiveDriveApiKey_() !== String(token || "").trim()
    ) {
      return;
    }

    // Строгая проверка: открываем Google Диск ТОЛЬКО при res.success && res.status === 'ok' && res.folderId
    if (res && res.success === true && res.status === "ok" && res.folderId) {
      const liveFolderId = String(res.folderId).trim();
      let driveDataChanged = false;
      if (driveData[dataKey] !== liveFolderId) {
        driveData[dataKey] = liveFolderId;
        driveDataChanged = true;
      }
      if (res.google_email && String(res.google_email).trim()) {
        const freshEmail = String(res.google_email).trim().toLowerCase();
        if (driveData.google_email !== freshEmail) {
          driveData.google_email = freshEmail;
          driveData.googleEmail = freshEmail;
          driveDataChanged = true;
        }
      }
      if (driveDataChanged) {
        window.safeLocalStorageSet("DRIVE_DATA", JSON.stringify(driveData));
      }
      clearFolderRecovering(dataKey);

      const url = buildDriveBaseUrl_(dataKey, liveFolderId, driveData);
      const activeApiKey = getActiveDriveApiKey_();
      if (activeApiKey && activeApiKey === String(token || "").trim()) {
        if (window._driveBaseCache.apiKey !== activeApiKey) {
          window.resetDriveBaseCache();
          window._driveBaseCache.apiKey = activeApiKey;
        }
        delete window._driveBaseCache.broken[dataKey];
        window._driveBaseCache.urls[dataKey] = url;
      }

      if (alreadyRecovering) {
        showFolderRecoverModal("ready", liveFolderId);
      } else {
        const isIos =
          typeof window.isIosBrowserDevice === "function"
            ? window.isIosBrowserDevice()
            : /iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
              ((Number(navigator.maxTouchPoints) || 0) > 1 &&
                /Macintosh/i.test(navigator.userAgent || ""));
        // Редкий fallback на iOS после await: Safari блокирует window.open — показываем модалку с <a target="_blank" rel="noopener noreferrer">
        if (isIos) {
          showFolderRecoverModal("open", liveFolderId);
        } else {
          try {
            window.open(url, "_blank", "noopener,noreferrer");
          } catch (e) {
            showFolderRecoverModal("open", liveFolderId);
          }
        }
      }
    } else if (res && res.success === true && res.queued) {
      if (window._driveBaseCache && window._driveBaseCache.urls) {
        delete window._driveBaseCache.urls[dataKey];
        window._driveBaseCache.broken[dataKey] = true;
      }
      markFolderRecovering(dataKey);
      showFolderRecoverModal("queued");
    } else {
      alert(
        ((translations[currentLang] && translations[currentLang].msg_server_err) ||
          "Ошибка сервера: ") +
          ((res && (res.error || res.message)) || "Неизвестная ошибка сервера"),
      );
    }
  } catch (error) {
    console.error(error);
    alert(
      ((translations[currentLang] && translations[currentLang].msg_conn_err) ||
        "Ошибка связи с сервером: ") +
        (error && error.message ? error.message : ""),
    );
  } finally {
    // Возвращаем кнопку в исходное состояние
    btnElement.innerHTML = originalHtml;
    btnElement.style.pointerEvents = "auto";
  }
}

function closeDriveModal() {
  const driveModal = document.getElementById("drive-base-modal");
  if (driveModal) driveModal.style.display = "none";
  document.documentElement.classList.remove("lock");
  document.body.classList.remove("lock");
}

// ==========================================
// 1. КНОПКА ОЧИСТКИ БАЗЫ
// ==========================================
window.startDatabaseClear = function () {
  if (typeof closeDriveModal === "function") closeDriveModal();

  Swal.fire({
    title: translations[currentLang]["swal_clear_title"],
    text: translations[currentLang]["swal_clear_text"],
    background: "var(--bg-panel, #ffffff)",
    color: "var(--text-main, #333333)",
    showDenyButton: true,
    showCancelButton: true,
    confirmButtonText: translations[currentLang]["swal_clear_all_btn"],
    denyButtonText: translations[currentLang]["swal_clear_ops_btn"],
    cancelButtonText: translations[currentLang]["swal_cancel"],

    // НОВЫЕ ЦВЕТА
    confirmButtonColor: "#4285F4", // Синий (Главное действие)
    denyButtonColor: "#757575", // Серый (Вторичное действие)
    cancelButtonColor: "#EA4335", // Красный (Отмена)

    customClass: {
      actions: "swal-actions-vertical",
    },
  }).then((result) => {
    if (result.isConfirmed || result.isDenied) {
      const clearType = result.isConfirmed ? "all" : "ops";

      Swal.fire({
        title: "...",
        allowOutsideClick: false,
        background: "var(--bg-panel, #ffffff)",
        color: "var(--text-main, #333333)",
        didOpen: () => {
          Swal.showLoading();
        },
      });

      const payload = {
        action: "database_clear",
        type: clearType,
        api_key: typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "",
      };

      window
        .smartFetch(GATEWAY_URL, payload, null)
        .then((response) => {
          if (response && response.success) {
            db = [];
            currentCategory = "all";
            localStorage.removeItem("db_cache");
            localStorage.removeItem("db_timestamp");
            localStorage.removeItem("db_catalog_sig");
            if (typeof render === "function") render();
            if (typeof renderCategories === "function") renderCategories();
            Swal.fire({
              icon: "success",
              title: "OK",
              background: "var(--bg-panel, #ffffff)",
              color: "var(--text-main, #333333)",
              timer: 2000,
              showConfirmButton: false,
            });
          } else {
            Swal.fire("Error", response?.message || "Error", "error");
          }
        });
    }
  });
};

// ==========================================
// 2. КНОПКА ВОССТАНОВЛЕНИЯ БАЗЫ
// ==========================================
window.startDatabaseRestore = function () {
  if (typeof closeDriveModal === "function") closeDriveModal();

  // Настоящий, глубокий красный цвет (без ухода в оранжевый)
  const trueRed = "#D32F2F";

  // === ОКНО 1: ВЫБОР МЕТОДА ===
  Swal.fire({
    title:
      translations[currentLang]["swal_restore_title"] ||
      "ВОССТАНОВЛЕНИЕ ДАННЫХ",
    text:
      translations[currentLang]["swal_restore_text"] ||
      "Выберите, какие данные нужно вернуть из временного архива.",
    background: "var(--bg-panel, #ffffff)",
    color: "var(--text-main, #333333)",

    showDenyButton: true,
    showCancelButton: true,

    confirmButtonText:
      translations[currentLang]["swal_restore_all_btn"] ||
      "ВОССТАНОВИТЬ ВСЁ<br>(Чеки, Накладные, Товары)",
    denyButtonText:
      translations[currentLang]["swal_restore_catalog_btn"] ||
      "ТОЛЬКО КАТАЛОГ<br>(Товары и Накладные)",
    cancelButtonText: translations[currentLang]["swal_cancel"] || "Отмена",

    confirmButtonColor: "#4285F4", // Синий
    denyButtonColor: "#4285F4", // Синий
    cancelButtonColor: trueRed, // Истинный красный

    customClass: {
      actions: "swal-actions-vertical",
      confirmButton: "swal-btn-multiline",
      denyButton: "swal-btn-multiline",
    },
  }).then((result) => {
    if (result.isConfirmed) {
      executeRestoreRequest("all");
    } else if (result.isDenied) {
      // === ОКНО 2: ПРЕДУПРЕЖДЕНИЕ ===
      Swal.fire({
        title:
          translations[currentLang]["swal_catalog_warn_title"] || "Внимание!",
        text:
          translations[currentLang]["swal_catalog_warn_text"] ||
          "Старые чеки будут навсегда удалены из быстрого буфера. Вы уверены?",

        showDenyButton: false,
        showCancelButton: true,

        confirmButtonText:
          translations[currentLang]["swal_catalog_warn_confirm"] ||
          "Да, восстановить только каталог<br>(Накладные и Товары)",
        cancelButtonText: translations[currentLang]["swal_cancel"] || "Отмена",

        confirmButtonColor: "#4285F4", // Синий
        cancelButtonColor: trueRed, // Истинный красный

        background: "var(--bg-panel, #ffffff)",
        color: "var(--text-main, #333333)",
        customClass: {
          actions: "swal-actions-vertical",
          confirmButton: "swal-btn-multiline",
        },
        didOpen: () => {
          // Аппаратное уничтожение средней кнопки, если CSS пытается её показать
          const denyBtn = Swal.getDenyButton();
          if (denyBtn) {
            denyBtn.style.setProperty("display", "none", "important");
          }
        },
      }).then((warnResult) => {
        if (warnResult.isConfirmed) {
          executeRestoreRequest("catalog");
        }
      });
    }
  });

  // === ВНУТРЕННЯЯ ФУНКЦИЯ ЗАПРОСА ===
  function executeRestoreRequest(restoreType) {
    Swal.fire({
      title: "...",
      allowOutsideClick: false,
      background: "var(--bg-panel, #ffffff)",
      color: "var(--text-main, #333333)",
      didOpen: () => {
        Swal.showLoading();
      },
    });

    const payload = {
      action: "database_restore",
      type: restoreType,
      api_key: typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "",
    };

    window
      .smartFetch(GATEWAY_URL, payload, null)
      .then((response) => {
        if (response && response.success) {
          Swal.fire({
            icon: "success",
            title: "OK",
            background: "var(--bg-panel, #ffffff)",
            color: "var(--text-main, #333333)",
            timer: 2000,
            showConfirmButton: false,
          });
        } else {
          Swal.fire("Error", response?.message || "Error", "error");
        }
      });
  }
};

// --- 1. Открытие окна и запуск поиска ---
async function openDeepRestoreModal() {
  // 1. Управление модальными окнами
  const baseModal = document.getElementById("drive-base-modal");
  if (baseModal) baseModal.style.display = "none";

  const deepModal = document.getElementById("deep-restore-modal");
  if (deepModal) deepModal.style.display = "flex";

  // 2. Включаем спиннер, очищаем старый список
  document.getElementById("deep-restore-loader").style.display = "block";
  const listContainer = document.getElementById("deep-restore-list");
  listContainer.style.display = "none";
  listContainer.innerHTML = "";

  // 3. Получаем API ключ
  const token =
    localStorage.getItem("CLIENT_API_KEY") ||
    (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "");

  const backupsPayloadObj = {
    api_key: token,
    session_token: window.getSessionToken(),
    action: "get_available_backups",
  };
  const backupsStaffJk =
    typeof window.getStaffJoinKey === "function"
      ? window.getStaffJoinKey()
      : "";
  if (backupsStaffJk) {
    backupsPayloadObj.join_key = backupsStaffJk;
  }
  const payload = JSON.stringify(backupsPayloadObj);

  const maxRetries = 2; // Количество повторных попыток
  const timeoutMs = 5000; // Тайм-аут ожидания: 5 секунд
  let res = null;

  // 4-5. Цикл с защитой от таймаута и холодного старта + обработка результата внутри try/catch
  try {
    if (!navigator.onLine) {
      throw new Error("OFFLINE");
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(GATEWAY_URL, {
          method: "POST",
          body: payload,
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        const text = await response.text();

        // Проверка на HTML-ответ от Google (Cold Start)
        if (text.trim().startsWith("<")) {
          if (attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 500));
            continue;
          }
          throw new Error("Сервер вернул некорректный ответ (HTML вместо JSON)");
        }

        res = JSON.parse(text);
        if (res && res.error === "STAFF_KEY_REVOKED") {
          document.getElementById("deep-restore-loader").style.display = "none";
          window.handleStaffKeyRevoked(res.message);
          return;
        }
        if (res && res.error === "AUTH_EXPIRED") {
          document.getElementById("deep-restore-loader").style.display = "none";
          window.handleAuthExpired(res.message);
          return;
        }
        break; // Успешно получили и распарсили JSON — выходим из цикла
      } catch (err) {
        clearTimeout(timeoutId);

        if (!navigator.onLine) {
          throw err;
        }

        // Если сработал наш таймер на 5 секунд
        if (err && err.name === "AbortError") {
          if (attempt < maxRetries) {
            continue; // Пробуем снова
          }
          throw err;
        }

        // Если это последняя попытка или фатальная сетевая ошибка
        if (attempt === maxRetries) {
          throw err;
        }
      }
    }

    if (res && res.success) {
      renderBackupsList(res.data);
    } else {
      const dictErr = translations[currentLang] || translations.ru || {};
      throw new Error(
        (res && (res.message || res.error)) ||
          dictErr.deep_restore_err_unknown ||
          "Неизвестная ошибка сервера",
      );
    }
  } catch (error) {
    document.getElementById("deep-restore-loader").style.display = "none";
    listContainer.style.display = "flex";
    const dict = translations[currentLang] || translations.ru || {};
    const errPrefix =
      dict.deep_restore_err_access || "Ошибка доступа к архиву:";
    const rawMsg =
      error && error.message ? String(error.message) : String(error || "");
    const isNetworkErr =
      !navigator.onLine ||
      (error && error.name === "AbortError") ||
      /failed to fetch|load failed|networkerror|network request failed|aborterror|the internet connection appears to be offline|^offline$/i.test(
        rawMsg,
      );
    const displayMsg = isNetworkErr
      ? dict.deep_restore_err_no_internet || "Нет подключения к интернету"
      : rawMsg || dict.deep_restore_err_unknown || "Неизвестная ошибка сервера";
    listContainer.innerHTML = `<div style="color: #EA4335; text-align: center; padding: 15px;">❌ ${window.escapeHtml(errPrefix)} <br>${window.escapeHtml(displayMsg)}</div>`;
  }
}

// --- 2. Закрытие окна ---
function closeDeepRestoreModal() {
  const deepModal = document.getElementById("deep-restore-modal");
  if (deepModal) deepModal.style.display = "none";
  document.documentElement.classList.remove("lock");
  document.body.classList.remove("lock");
}

// --- 3. Отрисовка найденных файлов ---
function renderBackupsList(files) {
  document.getElementById("deep-restore-loader").style.display = "none";
  const listContainer = document.getElementById("deep-restore-list");
  listContainer.style.display = "flex";

  // Если папка пуста
  if (!files || files.length === 0) {
    listContainer.innerHTML =
      '<div style="text-align: center; color: var(--text-muted); padding: 15px;">Архив пуст. Резервные копии не найдены.</div>';
    return;
  }

  // Если файлы есть, собираем из них кнопки (экранирование + data-* без inline JS-строк)
  let html = "";
  files.forEach(function (file) {
    const safeFileId = window.escapeHtml(file.id);
    const safeCleanName = window.escapeHtml(file.cleanName);
    html += `
        <button data-file-id="${safeFileId}" data-file-name="${safeCleanName}" onclick="startSmartMerge(this.dataset.fileId, this.dataset.fileName)" style="background: var(--bg-panel); color: var(--text-main); padding: 14px 16px; border-radius: 10px; font-size: 13px; font-weight: 600; border: 1px solid var(--border-light); cursor: pointer; display: flex; align-items: center; justify-content: space-between; text-align: left; box-shadow: 0 2px 4px rgba(0,0,0,0.02); transition: background 0.2s;">
            <span style="display: flex; align-items: center; gap: 10px;">
                <span style="font-size: 18px;">📅</span> 
                ${safeCleanName}
            </span>
        </button>`;
  });

  listContainer.innerHTML = html;
}

// --- 4. Запуск умного слияния (Smart Merge) ---
window.startSmartMerge = function (fileId, fileDate) {
  if (typeof closeDeepRestoreModal === "function") closeDeepRestoreModal();

  Swal.fire({
    title: translations[currentLang]["smart_merge_title"],
    html: `${window.escapeHtml(translations[currentLang]["smart_merge_text1"])} <b>${window.escapeHtml(fileDate)}</b>.<br><br><span style="font-size: 13px; color: var(--text-muted, #999);">${window.escapeHtml(translations[currentLang]["smart_merge_text2"])}</span>`,
    background: "var(--bg-panel, #ffffff)",
    color: "var(--text-main, #333333)",
    showCancelButton: true,
    confirmButtonText: translations[currentLang]["smart_merge_btn"],
    cancelButtonText: translations[currentLang]["swal_cancel"] || "Отмена",
    confirmButtonColor: "#4285F4",
    cancelButtonColor: "#EA4335",
  }).then((result) => {
    if (result.isConfirmed) {
      Swal.fire({
        title: translations[currentLang]["smart_merge_loading_title"],
        html: translations[currentLang]["smart_merge_loading_text"],
        allowOutsideClick: false,
        background: "var(--bg-panel, #ffffff)",
        color: "var(--text-main, #333333)",
        didOpen: () => {
          Swal.showLoading();
        },
      });

      const token =
        localStorage.getItem("CLIENT_API_KEY") ||
        (typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "");

      const payload = {
        action: "smart_merge",
        file_id: fileId,
        api_key: token,
        session_token: window.getSessionToken(),
      };
      const mergeStaffJk =
        typeof window.getStaffJoinKey === "function"
          ? window.getStaffJoinKey()
          : "";
      if (mergeStaffJk) {
        payload.join_key = mergeStaffJk;
      }

      fetch(GATEWAY_URL, {
        method: "POST",
        body: JSON.stringify(payload),
      })
        .then((res) => res.json())
        .then((response) => {
          if (response && response.error === "STAFF_KEY_REVOKED") {
            Swal.close();
            window.handleStaffKeyRevoked(response.message);
            return;
          }
          if (response && response.error === "AUTH_EXPIRED") {
            Swal.close();
            window.handleAuthExpired(response.message);
            return;
          }
          if (response && response.success) {
            refreshPosData(true);
            Swal.fire({
              title: translations[currentLang]["smart_merge_success_title"],
              text: `${translations[currentLang]["smart_merge_success_text"]} ${response.restored_count}`,
              background: "var(--bg-panel, #ffffff)",
              color: "var(--text-main, #333333)",
              confirmButtonColor: "#4285F4",
            });
          } else {
            Swal.fire({
              title: "Error",
              text: response?.message || response?.error || "Server error",
              background: "var(--bg-panel, #ffffff)",
              color: "var(--text-main, #333333)",
            });
          }
        })
        .catch((error) => {
          Swal.fire({
            title: "Network Error",
            text: error.message,
            background: "var(--bg-panel, #ffffff)",
            color: "var(--text-main, #333333)",
          });
        });
    }
  });
};
// ===================================================================
// АВТОМАТИЗАЦИЯ СИНХРОНИЗАЦИИ (УМНЫЙ ГИБРИД)
// ===================================================================

// Добавляем переменную для хранения таймера
var backgroundPulseTimer = null;

function isIosExportTransitionActive_() {
  return (
    Boolean(window._iosExportModalActive) ||
    Date.now() < (Number(window._iosExportInteractionUntil) || 0) ||
    Boolean(document.getElementById("ios-excel-download-modal"))
  );
}

function startBackgroundPulse() {
  // На всякий случай очищаем старый таймер, чтобы не плодить двойников
  if (backgroundPulseTimer) clearInterval(backgroundPulseTimer);

  // Запускаем пульс
  backgroundPulseTimer = setInterval(() => {
    if (isIosExportTransitionActive_()) return;
    if (navigator.onLine && typeof currentUser !== "undefined" && currentUser) {
      console.log("⏳ Фоновый пульс: проверка обновлений...");
      refreshPosData(true);
    }
  }, 60000);
}

// Полезно вызывать при выходе кассира (logout)
function stopBackgroundPulse() {
  if (backgroundPulseTimer) {
    clearInterval(backgroundPulseTimer);
    backgroundPulseTimer = null;
  }
}

// 2. Пробуждение браузера: проверка при возврате на вкладку кассы
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    if (isIosExportTransitionActive_()) return;
    if (navigator.onLine && typeof currentUser !== "undefined" && currentUser) {
      console.log("👀 Кассир вернулся во вкладку: проверка обновлений...");
      refreshPosData(true);
    }
  }
});
// ===================================================================
// Кнопка ручной синхронизации (#btn-sync-data): полная синхронизация по обычному клику
document.addEventListener("click", (e) => {
  const syncBtn = e.target.closest("#btn-sync-data");
  if (!syncBtn) return;

  if (typeof refreshPosData === "function") {
    refreshPosData(false, true);
  }
});

// === ХЕЛПЕРЫ МУЛЬТИ-КАБИНЕТНОГО KASPI_SKU (СОВМЕСТИМОСТЬ С ЭТАПОМ 3А) ===
window.parseKaspiSkuCell = function (rawValue) {
  const str = String(rawValue === null || rawValue === undefined ? "" : rawValue).trim();
  const upper = str.toUpperCase();
  if (!str || upper === "AUTO" || upper === "UNKNOWN") {
    return { defaultSku: "", byCabinet: {}, allSkus: [] };
  }

  // Плоский формат (без пар <id>:<sku>)
  if (!/^\s*[^:;]+:[^;]+/.test(str)) {
    return {
      defaultSku: str,
      byCabinet: {},
      allSkus: [str],
    };
  }

  const byCabinet = {};
  const allSkus = [];
  const seenSkus = {};
  let defaultSku = "";

  const parts = str.split(";");
  for (let i = 0; i < parts.length; i++) {
    const seg = String(parts[i] || "").trim();
    if (!seg) continue;
    const colonIdx = seg.indexOf(":");
    if (colonIdx > 0) {
      const cabId = seg.substring(0, colonIdx).trim();
      const sku = seg.substring(colonIdx + 1).trim();
      const skuUpper = sku.toUpperCase();
      if (cabId && sku && skuUpper !== "AUTO" && skuUpper !== "UNKNOWN") {
        byCabinet[cabId] = sku;
        if (!seenSkus[sku]) {
          seenSkus[sku] = true;
          allSkus.push(sku);
        }
      }
    } else if (!defaultSku) {
      const segUpper = seg.toUpperCase();
      if (segUpper !== "AUTO" && segUpper !== "UNKNOWN") {
        defaultSku = seg;
        if (!seenSkus[seg]) {
          seenSkus[seg] = true;
          allSkus.push(seg);
        }
      }
    }
  }

  return {
    defaultSku: defaultSku,
    byCabinet: byCabinet,
    allSkus: allSkus,
  };
};

window.parseCleanSingleSku = function (rawValue, cabinetId) {
  const parsed = window.parseKaspiSkuCell(rawValue);
  const cab = cabinetId !== undefined && cabinetId !== null ? String(cabinetId).trim() : "";
  if (cab && parsed.byCabinet[cab]) {
    return parsed.byCabinet[cab];
  }
  if (parsed.defaultSku) {
    return parsed.defaultSku;
  }
  const cabKeys = Object.keys(parsed.byCabinet);
  if (cabKeys.length > 0) {
    return parsed.byCabinet[cabKeys[0]];
  }
  return "";
};

window.resolveExportMerchantSku = function (item, cabinetId) {
  if (!item || typeof item !== "object") return "";
  const cleanSingle = (val) => {
    const s = String(val || "").trim();
    const u = s.toUpperCase();
    if (!s || u === "AUTO" || u === "UNKNOWN") return "";
    return window.parseCleanSingleSku(s, cabinetId);
  };
  const cab = cabinetId !== undefined && cabinetId !== null ? String(cabinetId).trim() : "";
  if (cab && item.kaspi_sku_map && item.kaspi_sku_map.byCabinet && item.kaspi_sku_map.byCabinet[cab]) {
    const cabSku = cleanSingle(item.kaspi_sku_map.byCabinet[cab]);
    if (cabSku) return cabSku;
  }
  return (
    cleanSingle(item.primary_kaspi_sku) ||
    cleanSingle(item.kaspi_sku) ||
    cleanSingle(item.barcode)
  );
};

// Генерация итогового прайс-листа для Kaspi
window._iosExportModalActive = false;
window._iosExportInteractionUntil = 0;
window._iosExportModalCleanup = null;

window._closeIosExcelDownloadModalForReset_ = function () {
  if (typeof window._iosExportModalCleanup === "function") {
    try {
      window._iosExportModalCleanup(true);
    } catch (e) {}
  } else {
    const existing = document.getElementById("ios-excel-download-modal");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    window._iosExportModalActive = false;
    window._iosExportInteractionUntil = 0;
  }
};

window.downloadExcelBlobSmart = function (blob, fileName) {
  const safeName = String(fileName || "export.xlsx");
  const blobUrl = URL.createObjectURL(blob);
  let blobUrlRevoked = false;
  let revokeTimerId = null;

  const revokeBlobUrlNow = () => {
    if (revokeTimerId) {
      clearTimeout(revokeTimerId);
      revokeTimerId = null;
    }
    if (blobUrlRevoked) return;
    blobUrlRevoked = true;
    try {
      URL.revokeObjectURL(blobUrl);
    } catch (e) {}
  };

  const scheduleRevoke = (delayMs = 60000) => {
    if (blobUrlRevoked) return;
    if (revokeTimerId) clearTimeout(revokeTimerId);
    revokeTimerId = setTimeout(revokeBlobUrlNow, delayMs);
  };

  const triggerAnchorDownload = () => {
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = safeName;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isIos =
    typeof window.isIosBrowserDevice === "function"
      ? window.isIosBrowserDevice()
      : /iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
        ((Number(navigator.maxTouchPoints) || 0) > 1 &&
          /Macintosh/i.test(navigator.userAgent || ""));

  // На ПК и Android сохраняем мгновенное скачивание без модалки
  if (!isIos) {
    triggerAnchorDownload();
    scheduleRevoke(60000);
    return Promise.resolve(true);
  }

  // На iOS / iPadOS / iOS PWA НЕ запускаем автоматическое скачивание (a.click / window.open / XLSX.writeFile),
  // чтобы системный предпросмотр QuickLook не перекрывал модалку и не вызывал bfcache-сброс.
  // Сразу формируем File в памяти и открываем модалку «Файл готов к сохранению».
  let shareFile = null;
  let canShareFile = false;
  try {
    if (typeof File === "function") {
      shareFile = new File([blob], safeName, {
        type:
          blob.type ||
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      if (
        typeof navigator.share === "function" &&
        (!navigator.canShare || navigator.canShare({ files: [shareFile] }))
      ) {
        canShareFile = true;
      }
    }
  } catch (e) {
    canShareFile = false;
  }

  const lang =
    (typeof currentLang !== "undefined" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const dict =
    (typeof translations !== "undefined" &&
      translations &&
      (translations[lang] || translations.ru)) ||
    {};

  const titleText = dict.ios_export_modal_title || "Файл готов к сохранению";
  const descText =
    dict.ios_export_modal_desc ||
    "Нажмите кнопку ниже, чтобы скачать или сохранить Excel-файл на iPhone/iPad:";
  const shareText =
    dict.ios_export_btn_share || "Сохранить в Файлы / Поделиться";
  const downloadText = dict.ios_export_btn_download || "Скачать файл";
  const shareFallbackHintText =
    dict.ios_export_share_fallback_hint ||
    "Не удалось открыть системное меню — используйте кнопку «Скачать файл» ниже.";
  const doneText = dict.ios_export_btn_done || "Готово";

  return new Promise((resolve) => {
    if (typeof window._iosExportModalCleanup === "function") {
      try {
        window._iosExportModalCleanup(true);
      } catch (e) {}
    } else {
      const existing = document.getElementById("ios-excel-download-modal");
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
    }

    let settled = false;
    let downloadTriggeredAt = 0;

    const overlay = document.createElement("div");
    overlay.id = "ios-excel-download-modal";
    overlay.className = "ios-export-modal-overlay";

    const card = document.createElement("div");
    card.className = "ios-export-modal-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");

    const titleEl = document.createElement("h3");
    titleEl.className = "ios-export-modal-title";
    titleEl.textContent = titleText;

    const descEl = document.createElement("p");
    descEl.className = "ios-export-modal-desc";
    descEl.textContent = descText;

    const nameEl = document.createElement("div");
    nameEl.className = "ios-export-modal-filename";
    nameEl.textContent = safeName;

    const actionsEl = document.createElement("div");
    actionsEl.className = "ios-export-modal-actions";

    const finish = (isForcedReset = false) => {
      if (settled) return;
      settled = true;
      window._iosExportModalActive = false;
      if (window._iosExportModalCleanup === finish) {
        window._iosExportModalCleanup = null;
      }
      if (isForcedReset) {
        window._iosExportInteractionUntil = 0;
      } else {
        window._iosExportInteractionUntil = Math.max(
          Number(window._iosExportInteractionUntil) || 0,
          Date.now() + 1500,
        );
      }
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      // Если пользователь только что нажал «Скачать файл», даём WebKit короткое окно на завершение чтения blob:
      // иначе освобождаем Blob URL сразу при нажатии «Готово».
      if (!isForcedReset && downloadTriggeredAt > 0 && Date.now() - downloadTriggeredAt < 4000) {
        scheduleRevoke(4000);
      } else {
        revokeBlobUrlNow();
      }
      resolve(!isForcedReset);
    };

    window._iosExportModalActive = true;
    window._iosExportModalCleanup = finish;

    const isStandaloneIos =
      typeof window.isStandalonePwaMode === "function"
        ? window.isStandalonePwaMode()
        : Boolean(
            (window.matchMedia &&
              window.matchMedia("(display-mode: standalone)").matches) ||
              window.navigator.standalone === true,
          );

    const fallbackHintEl = document.createElement("div");
    fallbackHintEl.className = "ios-export-fallback-hint";
    fallbackHintEl.textContent = shareFallbackHintText;
    fallbackHintEl.style.display = "none";

    const downloadLink = document.createElement("a");
    downloadLink.href = blobUrl;
    downloadLink.download = safeName;
    if (isStandaloneIos) {
      downloadLink.target = "_blank";
    }
    downloadLink.rel = "noopener";
    downloadLink.className = canShareFile
      ? "ios-export-btn ios-export-btn--secondary"
      : "ios-export-btn ios-export-btn--primary";
    downloadLink.textContent = "⬇ " + downloadText;
    downloadLink.addEventListener("click", () => {
      downloadTriggeredAt = Date.now();
      window._iosExportInteractionUntil = Date.now() + 5000;
    });

    if (canShareFile && shareFile) {
      // На современных iOS / iOS PWA скрываем запасную кнопку «Скачать файл»,
      // чтобы не открывать QuickLook; показываем её только при реальном сбое navigator.share (не AbortError)
      downloadLink.style.display = "none";

      const shareBtn = document.createElement("button");
      shareBtn.type = "button";
      shareBtn.className = "ios-export-btn ios-export-btn--primary";
      shareBtn.textContent = "↗ " + shareText;
      shareBtn.addEventListener("click", async () => {
        window._iosExportInteractionUntil = Date.now() + 60000;
        try {
          await navigator.share({ files: [shareFile], title: safeName });
        } catch (err) {
          // Пользователь закрыл системный Share Sheet (AbortError) — не показываем ошибку,
          // не закрываем модалку и не сбрасываем сессию
          if (err && err.name !== "AbortError") {
            console.warn("iOS navigator.share fallback:", err);
            fallbackHintEl.style.display = "block";
            downloadLink.style.display = "flex";
          }
        } finally {
          window._iosExportInteractionUntil = Date.now() + 2500;
        }
      });
      actionsEl.appendChild(shareBtn);
      actionsEl.appendChild(fallbackHintEl);
      actionsEl.appendChild(downloadLink);
    } else {
      // На старых iOS/браузерах без Share Sheet для файлов показываем «Скачать файл» сразу
      actionsEl.appendChild(downloadLink);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ios-export-btn ios-export-btn--ghost";
    closeBtn.textContent = doneText;
    closeBtn.addEventListener("click", () => finish(false));
    actionsEl.appendChild(closeBtn);

    card.appendChild(titleEl);
    card.appendChild(descEl);
    card.appendChild(nameEl);
    card.appendChild(actionsEl);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  });
};

window.generateExportFile = async function (target = "local") {
  const formatTr = (key, params = {}) => {
    let text = typeof t === "function" ? t(key) : "";
    if (!text || text === key) {
      const lang =
        typeof currentLang !== "undefined"
          ? currentLang
          : localStorage.getItem("pos_lang") || "ru";
      const dict =
        typeof translations !== "undefined"
          ? translations[lang] || translations["ru"] || {}
          : {};
      text = dict[key] || key;
    }
    Object.keys(params).forEach((pKey) => {
      text = String(text).replace(
        new RegExp(`\\{${pKey}\\}`, "g"),
        String(params[pKey]),
      );
    });
    return text;
  };

  const notifyExport = async (msg, type = "info") => {
    if (typeof window.showKaspiNotice === "function") {
      await window.showKaspiNotice(msg, { type });
    } else {
      alert(msg);
    }
  };

  const cleanSkuVal = (val) => {
    const s = String(val || "").trim();
    const u = s.toUpperCase();
    return s && u !== "AUTO" && u !== "UNKNOWN" ? s : "";
  };

  const allRawItems = Array.isArray(window.parsedInvoiceData) && window.parsedInvoiceData.length > 0
    ? window.parsedInvoiceData
    : Array.isArray(window.kaspiExportItems)
      ? window.kaspiExportItems
      : [];

  const activeCtx = window.currentExportContext || {};
  const isFullStockOnly =
    window.isKaspiExportMode === true &&
    activeCtx.mode === "full_template" &&
    window._exportOnlyInStock !== false;

  // 1. Строгая фильтрация по чекбоксам (_exportSelected === true) и тумблеру остатка в full_template
  const selectedEntries = [];
  allRawItems.forEach((rawItem, origIdx) => {
    if (!rawItem) return;
    if (window.isKaspiExportMode === true && rawItem._exportSelected === false) {
      return;
    }
    if (isFullStockOnly && !(Number(rawItem.current_qty) > 0)) {
      return;
    }
    selectedEntries.push({ rawItem, origIdx });
  });

  if (selectedEntries.length === 0) {
    await notifyExport(formatTr("exp_nothing_selected"), "warning");
    return;
  }

  const selectedRawItems = selectedEntries.map((e) => e.rawItem);

  // 2. Предупреждение о значениях вне справочника — ТОЛЬКО по выбранным к выгрузке строкам
  if (
    selectedRawItems.length > 0 &&
    typeof window.confirmExportWithOutOfDictWarning === "function"
  ) {
    const allowExport = await window.confirmExportWithOutOfDictWarning(
      selectedRawItems,
    );
    if (!allowExport) return;
  }

  const btn = document.getElementById("generateExportBtn");
  const originalText = btn ? btn.textContent : "";

  if (btn) {
    btn.textContent = "⏳ " + formatTr("exp_building_excel");
    btn.disabled = true;
  }
  if (typeof window.showLoading === "function") {
    window.showLoading(formatTr("exp_building_excel"), "exp_building_excel");
  }

  try {
    // Переносим исходные rowIndexes с учётом реального origIdx (без смещения после фильтрации чекбоксами)
    const items = selectedEntries.map(({ rawItem, origIdx }) => {
      const cloned = Object.assign({}, rawItem);
      const rowSet = new Set();
      if (Array.isArray(cloned.sourceRowIndexes)) {
        cloned.sourceRowIndexes.forEach((r) => {
          const n = parseInt(r, 10);
          if (!isNaN(n) && n >= 3) rowSet.add(n);
        });
      }
      if (cloned.rowIndex !== undefined && cloned.rowIndex !== null) {
        const n = parseInt(cloned.rowIndex, 10);
        if (!isNaN(n) && n >= 3) rowSet.add(n);
      }
      if (rowSet.size === 0) {
        const refItem = window.kaspiExportItems && window.kaspiExportItems[origIdx];
        if (refItem && Array.isArray(refItem.sourceRowIndexes)) {
          refItem.sourceRowIndexes.forEach((r) => {
            const n = parseInt(r, 10);
            if (!isNaN(n) && n >= 3) rowSet.add(n);
          });
        }
        if (refItem && refItem.rowIndex !== undefined && refItem.rowIndex !== null) {
          const n = parseInt(refItem.rowIndex, 10);
          if (!isNaN(n) && n >= 3) rowSet.add(n);
        }
        if (
          rowSet.size === 0 &&
          Array.isArray(window.kaspiExportRowIndexes) &&
          allRawItems.length === window.kaspiExportRowIndexes.length &&
          window.kaspiExportRowIndexes[origIdx] !== undefined
        ) {
          const n = parseInt(window.kaspiExportRowIndexes[origIdx], 10);
          if (!isNaN(n) && n >= 3) rowSet.add(n);
        }
      }
      cloned.sourceRowIndexes = Array.from(rowSet).sort((a, b) => a - b);
      return cloned;
    });

    // ⚡ Актуализируем barcode и kaspi_sku из БД ПЕРЕД сборкой шаблона (каскад: hash -> barcode -> item_id -> cleanName)
    try {
      const url = typeof GATEWAY_URL !== "undefined" ? GATEWAY_URL : window.GATEWAY_URL;
      const apiKey = typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : window.CLIENT_API_KEY;

      const freshResponse = await window.smartFetch(url, {
        action: "getKaspiItemsData",
        api_key: apiKey,
      });

      if (freshResponse && freshResponse.success && Array.isArray(freshResponse.items)) {
        const normId = (v) => {
          const s = cleanSkuVal(v);
          return s ? s.toLowerCase() : "";
        };
        const normName = (v) =>
          String(v || "")
            .toLowerCase()
            .replace(/\s+/g, " ")
            .trim();

        const dbByHash = {};
        const dbByBarcode = {};
        const dbById = {};
        const dbByName = {};

        freshResponse.items.forEach((dbItem) => {
          const bc = cleanSkuVal(dbItem.barcode);
          const ks = cleanSkuVal(dbItem.kaspi_sku);
          const primaryKs =
            cleanSkuVal(dbItem.primary_kaspi_sku) ||
            window.parseCleanSingleSku(ks);
          const skuMap =
            dbItem.kaspi_sku_map && typeof dbItem.kaspi_sku_map === "object"
              ? dbItem.kaspi_sku_map
              : window.parseKaspiSkuCell(ks);
          if (!bc && !ks && !primaryKs) return;
          const entry = {
            barcode: bc,
            kaspi_sku: ks,
            primary_kaspi_sku: primaryKs,
            kaspi_sku_map: skuMap,
            cleanHash: String(dbItem.hash || dbItem.item_hash || "").trim(),
            cleanId: normId(dbItem.item_id || dbItem.id),
            cleanName: normName(dbItem.name || dbItem.item_name),
          };
          if (entry.cleanHash && !dbByHash[entry.cleanHash]) dbByHash[entry.cleanHash] = entry;
          if (bc && !dbByBarcode[bc]) dbByBarcode[bc] = entry;
          if (entry.cleanId && !dbById[entry.cleanId]) dbById[entry.cleanId] = entry;
          if (entry.cleanName) {
            if (!dbByName[entry.cleanName]) dbByName[entry.cleanName] = [];
            dbByName[entry.cleanName].push(entry);
          }
        });

        items.forEach((item) => {
          const itemHash = String(item.hash || item.item_hash || "").trim();
          const curBc = cleanSkuVal(item.barcode);
          const originalId = normId(item.item_id || item.id || item.code);
          const cleanName = normName(item.name || item.item_name);

          let dbMatch = null;
          if (itemHash && dbByHash[itemHash]) {
            dbMatch = dbByHash[itemHash];
          }
          if (!dbMatch && curBc && dbByBarcode[curBc]) {
            dbMatch = dbByBarcode[curBc];
          }
          if (!dbMatch && originalId && dbById[originalId]) {
            dbMatch = dbById[originalId];
          }
          if (!dbMatch && cleanName && dbByName[cleanName]) {
            const candidates = dbByName[cleanName];
            for (let c = 0; c < candidates.length; c++) {
              const cand = candidates[c];
              if (originalId && cand.cleanId && originalId !== cand.cleanId) {
                continue;
              }
              dbMatch = cand;
              break;
            }
          }

          if (dbMatch) {
            if (dbMatch.barcode) item.barcode = dbMatch.barcode;
            if (dbMatch.kaspi_sku) item.kaspi_sku = dbMatch.kaspi_sku;
            if (dbMatch.primary_kaspi_sku) item.primary_kaspi_sku = dbMatch.primary_kaspi_sku;
            if (dbMatch.kaspi_sku_map) item.kaspi_sku_map = dbMatch.kaspi_sku_map;
          } else {
            item.barcode = curBc;
            item.kaspi_sku = cleanSkuVal(item.kaspi_sku);
            item.primary_kaspi_sku =
              cleanSkuVal(item.primary_kaspi_sku) ||
              window.parseCleanSingleSku(item.kaspi_sku);
            if (!item.kaspi_sku_map) {
              item.kaspi_sku_map = window.parseKaspiSkuCell(item.kaspi_sku);
            }
          }
        });
      }
    } catch (e) {
      console.error("Не удалось обновить barcode/kaspi_sku из базы:", e);
    }

    // === СТРОГАЯ ПРОВЕРКА SKU (primary_kaspi_sku || parseCleanSingleSku(kaspi_sku) || barcode) И ДЕДУПЛИКАЦИЯ ===
    const missingBarcodeItems = [];
    const validSkuItems = [];

    items.forEach((item, idx) => {
      const strictBarcode = cleanSkuVal(item.barcode);
      const strictKaspiSku = cleanSkuVal(item.kaspi_sku);
      const cleanPrimaryKaspiSku =
        cleanSkuVal(item.primary_kaspi_sku) ||
        window.parseCleanSingleSku(strictKaspiSku);
      const resolvedMerchantSku = cleanPrimaryKaspiSku || strictBarcode;

      if (!resolvedMerchantSku) {
        missingBarcodeItems.push({
          row: idx + 1,
          item_id: item.item_id || item.id || "",
          name: item.name || item.item_name || formatTr("inc_unnamed_item"),
        });
        return;
      }

      item.barcode = strictBarcode;
      item.kaspi_sku = strictKaspiSku;
      item.primary_kaspi_sku = cleanPrimaryKaspiSku;
      if (!item.kaspi_sku_map) {
        item.kaspi_sku_map = window.parseKaspiSkuCell(strictKaspiSku);
      }
      validSkuItems.push(item);
    });

    const formatMissingPreview = (list) => {
      const previewList = list
        .slice(0, 5)
        .map((m) => `• #${m.row}: ${m.name}${m.item_id ? ` (${m.item_id})` : ""}`)
        .join("\n");
      const moreNote =
        list.length > 5
          ? formatTr("kaspi_exp_more_items", { count: list.length - 5 })
          : "";
      return { previewList, moreNote };
    };

    if (validSkuItems.length === 0) {
      const { previewList, moreNote } = formatMissingPreview(missingBarcodeItems);
      await notifyExport(
        formatTr("kaspi_exp_no_valid_barcodes", {
          count: missingBarcodeItems.length,
          list: previewList,
          more: moreNote,
        }),
        "warning",
      );
      return;
    }

    let exportItems = validSkuItems;
    let mergedDuplicatesCount = 0;

    if (typeof window.deduplicateKaspiExportItems === "function") {
      const dedupFinal = window.deduplicateKaspiExportItems(validSkuItems);
      exportItems = dedupFinal.items;
      mergedDuplicatesCount = dedupFinal.mergedCount || 0;
    } else {
      const seenBySku = new Map();
      exportItems = [];
      validSkuItems.forEach((it) => {
        const skuKey =
          window.resolveExportMerchantSku(it) || cleanSkuVal(it.barcode);
        if (!seenBySku.has(skuKey)) {
          seenBySku.set(skuKey, it);
          exportItems.push(it);
        } else {
          mergedDuplicatesCount++;
          const prev = seenBySku.get(skuKey);
          const mergedRows = new Set(
            (Array.isArray(prev.sourceRowIndexes) ? prev.sourceRowIndexes : []).concat(
              Array.isArray(it.sourceRowIndexes) ? it.sourceRowIndexes : [],
            ),
          );
          prev.sourceRowIndexes = Array.from(mergedRows);
        }
      });
    }

    // Собираем строго выбранные и реально попавшие в .xlsx rowIndexes, itemIds, barcodes
    const exportedRowIndexesSet = new Set();
    const exportedItemIdsSet = new Set();
    const exportedBarcodesSet = new Set();

    exportItems.forEach((it) => {
      if (Array.isArray(it.sourceRowIndexes)) {
        it.sourceRowIndexes.forEach((r) => {
          const n = parseInt(r, 10);
          if (!isNaN(n) && n >= 3) exportedRowIndexesSet.add(n);
        });
      }
      if (it.rowIndex !== undefined && it.rowIndex !== null) {
        const n = parseInt(it.rowIndex, 10);
        if (!isNaN(n) && n >= 3) exportedRowIndexesSet.add(n);
      }
      const cleanItemId = cleanSkuVal(it.item_id || it.id);
      if (cleanItemId) exportedItemIdsSet.add(cleanItemId);
      const bc = cleanSkuVal(it.barcode);
      const ks =
        cleanSkuVal(it.primary_kaspi_sku) ||
        window.parseCleanSingleSku(it.kaspi_sku);
      if (bc) exportedBarcodesSet.add(bc);
      if (ks) exportedBarcodesSet.add(ks);
      if (it.kaspi_sku_map && it.kaspi_sku_map.byCabinet) {
        Object.values(it.kaspi_sku_map.byCabinet).forEach((cabSku) => {
          const cleanCabSku = cleanSkuVal(cabSku);
          if (cleanCabSku) exportedBarcodesSet.add(cleanCabSku);
        });
      }
    });

    const exportedRowIndexes = Array.from(exportedRowIndexesSet).sort((a, b) => a - b);
    const exportedItemIds = Array.from(exportedItemIdsSet);
    const exportedBarcodes = Array.from(exportedBarcodesSet);

    // Экстренная догрузка буфера шаблона, если его нет в RAM
    if (!window.rawKaspiTemplateBuffer) {
      let b64Str = "";
      if (window.currentTemplateData && window.currentTemplateData.base64_part_1) {
        let i = 1;
        while (window.currentTemplateData[`base64_part_${i}`]) {
          b64Str += window.currentTemplateData[`base64_part_${i}`];
          i++;
        }
      }
      if (!b64Str) {
        const templateSelect = document.getElementById("kaspiTemplateSelect");
        const tName =
          (templateSelect && templateSelect.value) ||
          activeCtx.hash ||
          (window.currentTemplateData ? window.currentTemplateData.templateHash : null);

        if (tName) {
          const payload = {
            action: "getKaspiTemplate",
            api_key: typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : window.CLIENT_API_KEY,
            category: tName,
          };
          const url = typeof GATEWAY_URL !== "undefined" ? GATEWAY_URL : window.GATEWAY_URL;
          const res = await window.smartFetch(url, payload);
          if (res && res.base64_part_1) {
            let i = 1;
            while (res[`base64_part_${i}`]) {
              b64Str += res[`base64_part_${i}`];
              i++;
            }
          }
        }
      }
      if (b64Str) {
        const cleanB64 = b64Str.includes("base64,") ? b64Str.split("base64,")[1] : b64Str;
        const binaryString = atob(cleanB64);
        const bytes = new Uint8Array(binaryString.length);
        for (let j = 0; j < binaryString.length; j++) {
          bytes[j] = binaryString.charCodeAt(j);
        }
        window.rawKaspiTemplateBuffer = bytes.buffer;
      }
    }

    if (!window.rawKaspiTemplateBuffer) {
      throw new Error(formatTr("kaspi_tpl_parse_err"));
    }

    const getSafeText = (cell) => {
      if (!cell || cell.value === null || cell.value === undefined) return "";
      if (typeof cell.value === "object") {
        if (cell.value.richText) return cell.value.richText.map((rt) => rt.text).join("").trim();
        if (cell.value.result !== undefined) return String(cell.value.result).trim();
      }
      return String(cell.value).trim();
    };

    const parseCleanAttrsObj = (rawVal) => {
      let obj = {};
      try {
        const parsed = typeof rawVal === "string" ? JSON.parse(rawVal || "{}") : rawVal || {};
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          Object.keys(parsed).forEach((k) => {
            if (!k || k === "_kaspi" || String(k).startsWith("_")) return;
            obj[k] = parsed[k];
          });
        }
      } catch (_) {}
      return obj;
    };

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(window.rawKaspiTemplateBuffer);
    let worksheet = window.kaspiTargetSheetName ? workbook.getWorksheet(window.kaspiTargetSheetName) : null;

    let sysKeyRowIndex = -1;
    let startRow = 4;

    const findMerchantSkuRow = (ws) => {
      if (!ws) return -1;
      for (let i = 1; i <= 10; i++) {
        const row = ws.getRow(i);
        let found = false;
        if (row) {
          row.eachCell((cell) => {
            if (getSafeText(cell) === "merchant_sku") found = true;
          });
        }
        if (found) return i;
      }
      return -1;
    };

    if (worksheet) {
      sysKeyRowIndex = findMerchantSkuRow(worksheet);
      if (sysKeyRowIndex !== -1) startRow = sysKeyRowIndex + 2;
    }

    if (sysKeyRowIndex === -1) {
      for (const ws of workbook.worksheets) {
        const foundRow = findMerchantSkuRow(ws);
        if (foundRow !== -1) {
          worksheet = ws;
          sysKeyRowIndex = foundRow;
          startRow = foundRow + 2;
          break;
        }
      }
    }

    if (!worksheet) worksheet = workbook.worksheets[0];
    if (sysKeyRowIndex === -1) {
      throw new Error(formatTr("kaspi_tpl_parse_err"));
    }

    const sysKeyRow = worksheet.getRow(sysKeyRowIndex);
    const humanKeyRow = worksheet.getRow(sysKeyRowIndex + 1);

    let memory = {};
    if (window.mapper2State && window.mapper2State.colMap && Object.keys(window.mapper2State.colMap).length > 0) {
      memory = window.mapper2State.colMap;
    } else {
      const config = window.kaspiExportConfig || {};
      try {
        memory = typeof config.mapper_memory === "string" ? JSON.parse(config.mapper_memory) : config.mapper_memory || {};
      } catch (e) {}
    }

    let insertedCount = 0;

    exportItems.forEach((item, itemIdx) => {
      const targetRow = worksheet.getRow(startRow + itemIdx);
      let rowHasData = false;
      const itemCleanAttrs = parseCleanAttrsObj(item.attributes);
      const itemCleanLiveAttrs = parseCleanAttrsObj(item._attributesObj);

      sysKeyRow.eachCell((cell, colNumber) => {
        const kaspiKey = getSafeText(cell);
        const humanKey = getSafeText(humanKeyRow.getCell(colNumber));

        if (!kaspiKey || kaspiKey === "_kaspi" || kaspiKey.startsWith("_")) return;

        // ⚡ КРИТИЧНО: merchant_sku заполняется строго чистым primary_kaspi_sku / parseCleanSingleSku(kaspi_sku), и только при отсутствии — barcode
        if (kaspiKey === "merchant_sku") {
          const merchantSku = window.resolveExportMerchantSku(item);
          if (merchantSku) {
            targetRow.getCell(colNumber).value = merchantSku;
            rowHasData = true;
          }
          return;
        }

        let sourceDbField = "";

        if (memory[colNumber]) {
          sourceDbField = memory[colNumber];
        } else if (memory[String(colNumber)]) {
          sourceDbField = memory[String(colNumber)];
        } else if (memory[kaspiKey]) {
          sourceDbField = memory[kaspiKey];
        } else if (memory[humanKey]) {
          sourceDbField = memory[humanKey];
        } else {
          for (const [key, val] of Object.entries(memory)) {
            if (Array.isArray(val) && (val.includes(kaspiKey) || val.includes(humanKey))) {
              sourceDbField = key;
              break;
            } else if (val === kaspiKey || val === humanKey) {
              sourceDbField = key;
              break;
            }
          }
        }

        if (sourceDbField && !isNaN(sourceDbField)) {
          sourceDbField = kaspiKey || humanKey;
        }

        let value = "";

        const rawDictVal =
          window.mapper2State &&
          window.mapper2State.dictValues &&
          (typeof window.mapper2State.dictValues[kaspiKey] === "string"
            ? window.mapper2State.dictValues[kaspiKey]
            : typeof window.mapper2State.dictValues[humanKey] === "string"
              ? window.mapper2State.dictValues[humanKey]
              : "");
        const dictVal = String(rawDictVal || "").trim();

        const clearedSet = new Set(
          Array.isArray(item._clearedAttrs) ? item._clearedAttrs : [],
        );
        const isExplicitlyCleared =
          clearedSet.has(humanKey) || clearedSet.has(kaspiKey);

        if (sourceDbField === "barcode") {
          value = String(item.barcode || "").trim();
        } else if (sourceDbField === "name") {
          const explicitAttrVal =
            (itemCleanAttrs[humanKey] !== undefined && itemCleanAttrs[humanKey] !== null && String(itemCleanAttrs[humanKey]).trim() !== "" && itemCleanAttrs[humanKey]) ||
            (itemCleanAttrs[kaspiKey] !== undefined && itemCleanAttrs[kaspiKey] !== null && String(itemCleanAttrs[kaspiKey]).trim() !== "" && itemCleanAttrs[kaspiKey]) ||
            (itemCleanLiveAttrs[humanKey] !== undefined && itemCleanLiveAttrs[humanKey] !== null && String(itemCleanLiveAttrs[humanKey]).trim() !== "" && itemCleanLiveAttrs[humanKey]) ||
            (itemCleanLiveAttrs[kaspiKey] !== undefined && itemCleanLiveAttrs[kaspiKey] !== null && String(itemCleanLiveAttrs[kaspiKey]).trim() !== "" && itemCleanLiveAttrs[kaspiKey]) ||
            (!isExplicitlyCleared && dictVal ? dictVal : "");

          value = explicitAttrVal ? String(explicitAttrVal) : String(item.name || item.item_name || "");
        } else if (sourceDbField === "price") {
          value = Number(item.price || item.cost || item.retail_price) || 0;
        } else if (sourceDbField === "qty") {
          value = Number(item.qty || item.quantity) || 0;
        } else if (sourceDbField && String(sourceDbField).startsWith("static_")) {
          value = String(sourceDbField).replace("static_", "");
        } else {
          // 1. Приоритет — индивидуальные значения товара (attributes / _attributesObj, без _kaspi)
          if (itemCleanAttrs[humanKey] !== undefined && itemCleanAttrs[humanKey] !== null && String(itemCleanAttrs[humanKey]).trim() !== "") {
            value = itemCleanAttrs[humanKey];
          } else if (itemCleanAttrs[kaspiKey] !== undefined && itemCleanAttrs[kaspiKey] !== null && String(itemCleanAttrs[kaspiKey]).trim() !== "") {
            value = itemCleanAttrs[kaspiKey];
          } else if (itemCleanLiveAttrs[humanKey] !== undefined && itemCleanLiveAttrs[humanKey] !== null && String(itemCleanLiveAttrs[humanKey]).trim() !== "") {
            value = itemCleanLiveAttrs[humanKey];
          } else if (itemCleanLiveAttrs[kaspiKey] !== undefined && itemCleanLiveAttrs[kaspiKey] !== null && String(itemCleanLiveAttrs[kaspiKey]).trim() !== "") {
            value = itemCleanLiveAttrs[kaspiKey];
          }

          if ((value === "" || value === null || value === undefined) && sourceDbField && !String(sourceDbField).startsWith("_")) {
            if (itemCleanAttrs[sourceDbField] !== undefined && itemCleanAttrs[sourceDbField] !== null && String(itemCleanAttrs[sourceDbField]).trim() !== "") value = itemCleanAttrs[sourceDbField];
            else if (itemCleanLiveAttrs[sourceDbField] !== undefined && itemCleanLiveAttrs[sourceDbField] !== null && String(itemCleanLiveAttrs[sourceDbField]).trim() !== "") value = itemCleanLiveAttrs[sourceDbField];
            else if (item[sourceDbField] !== undefined && item[sourceDbField] !== null && String(item[sourceDbField]).trim() !== "") value = item[sourceDbField];
          }

          if (value === "" || value === null || value === undefined) {
            if (!isExplicitlyCleared && dictVal) {
              value = dictVal;
            } else if (kaspiKey !== "description" && kaspiKey !== "desc" && item[kaspiKey] !== undefined && item[kaspiKey] !== null && item[kaspiKey] !== "") {
              value = item[kaspiKey];
            } else if (humanKey !== "Описание" && humanKey !== "Описание (мин. 100 символов, макс. 7 000 символов)" && item[humanKey] !== undefined && item[humanKey] !== null && item[humanKey] !== "") {
              value = item[humanKey];
            }
          }
        }

        if (value !== "" && value !== undefined && value !== null) {
          targetRow.getCell(colNumber).value = value;
          rowHasData = true;
        }
      });

      if (rowHasData) insertedCount++;
    });

    if (insertedCount === 0) {
      await notifyExport(formatTr("exp_empty_excel_data"), "warning");
      return;
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `Kaspi_Export_${dateStr}.xlsx`;
    const apiUrl = typeof APPS_SCRIPT_URL !== "undefined" ? APPS_SCRIPT_URL : window.APPS_SCRIPT_URL;
    const apiKey = typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : window.CLIENT_API_KEY;
    const sessToken = typeof window.getSessionToken === "function"
      ? window.getSessionToken()
      : (localStorage.getItem("session_token") || "");

    // ШАГ 1 (строгий await): сохранение чистых атрибутов (без _kaspi) в БД
    if (window.isKaspiExportMode && exportItems.length > 0) {
      if (typeof window.showLoading === "function") {
        window.showLoading(formatTr("exp_saving_attrs"), "exp_saving_attrs");
      }

      const excludeKeys = new Set([
        "name",
        "price",
        "cost",
        "qty",
        "quantity",
        "current_qty",
        "barcode",
        "kaspi_sku",
        "kaspi_sku_map",
        "primary_kaspi_sku",
        "merchant_sku",
        "description",
        "desc",
        "item_name",
        "item_id",
        "id",
        "code",
        "sku",
        "артикул",
        "hash",
        "item_hash",
        "doc_no",
        "rowindex",
        "export_metadata",
        "supplier",
        "raw_logistics",
        "rawsourcebykey",
        "__raw_sources__",
        "staff_id",
        "category",
        "title",
        "cbm",
        "weight",
        "file_code",
        "market_category",
        "market_status",
        "template_hash",
        "logistics_block",
        "sourcerowindexes",
        "_sourcerowindexes",
        "attributes",
        "kaspi_attributes",
        "params",
        "_kaspi",
        "_exportselected",
        "_attributesobj",
        "_clearedattrs",
        "_hascollisions",
        "_collisionslist",
      ]);

      const itemsToUpdate = exportItems.map((item) => {
        const realId = item.item_id || item.id || "";
        const baseAttrs = parseCleanAttrsObj(item.attributes);
        const liveAttrs = parseCleanAttrsObj(item._attributesObj);
        const rawMerged = Object.assign({}, liveAttrs, baseAttrs);
        const clearedList = Array.isArray(item._clearedAttrs) ? item._clearedAttrs : [];
        clearedList.forEach((ck) => {
          delete rawMerged[ck];
        });

        Object.keys(item).forEach((key) => {
          const lk = String(key || "").trim().toLowerCase();
          if (
            !excludeKeys.has(lk) &&
            !lk.startsWith("_") &&
            !clearedList.includes(key) &&
            item[key] !== undefined &&
            item[key] !== null &&
            typeof item[key] !== "object" &&
            String(item[key]).trim() !== "" &&
            rawMerged[key] === undefined
          ) {
            rawMerged[key] = item[key];
          }
        });

        const merged = {};
        Object.keys(rawMerged).forEach((key) => {
          const cleanKey = String(key || "").trim();
          const lk = cleanKey.toLowerCase();
          if (!cleanKey || cleanKey.startsWith("_") || excludeKeys.has(lk)) return;
          const val = rawMerged[key];
          if (val === null || val === undefined || typeof val === "object") return;
          const strVal = String(val).trim();
          if (strVal !== "") merged[cleanKey] = strVal;
        });

        return {
          item_id: realId,
          barcode: item.barcode || "",
          attributes: JSON.stringify(merged),
        };
      });

      try {
        const attrPayload = {
          action: "silentUpdateAttributesBackend",
          api_key: apiKey,
          session_token: sessToken,
          items: itemsToUpdate,
        };
        const attrStaffJk =
          typeof window.getStaffJoinKey === "function"
            ? window.getStaffJoinKey()
            : "";
        if (attrStaffJk) {
          attrPayload.join_key = attrStaffJk;
        }
        const attrResp = await fetch(apiUrl, {
          method: "POST",
          body: JSON.stringify(attrPayload),
        });
        const attrRes = await attrResp.json();
        if (attrRes && attrRes.error === "STAFF_KEY_REVOKED") {
          if (typeof window.handleStaffKeyRevoked === "function") {
            window.handleStaffKeyRevoked(attrRes.message);
          }
          return;
        }
        if (attrRes && attrRes.error === "AUTH_EXPIRED") {
          if (typeof window.handleAuthExpired === "function") {
            window.handleAuthExpired(attrRes.message);
          }
          return;
        }
        if (attrRes && attrRes.success === false) {
          console.warn("silentUpdateAttributesBackend вернул ошибку:", attrRes);
        }
      } catch (attrErr) {
        console.error("Ошибка сети при сохранении параметров:", attrErr);
      }
    }

    if (target === "local") {
      // ШАГ 2: Скачиваем сформированный Excel-файл (на iOS сразу открываем модалку «Файл готов к сохранению» без авто-предпросмотра)
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      if (
        typeof window.isIosBrowserDevice === "function" &&
        window.isIosBrowserDevice() &&
        typeof window.hideLoading === "function"
      ) {
        window.hideLoading();
      }
      const downloadCompleted = await window.downloadExcelBlobSmart(blob, fileName);
      if (downloadCompleted === false) {
        return;
      }

      // ШАГ 3 (строгий await): Пометка выгруженных позиций в базе
      const exportMode = String(activeCtx.mode || "pending_batch").trim();
      const exportDocNo =
        exportMode === "full_template" ? "" : String(activeCtx.doc_no || "").trim();
      const exportTemplateHash = String(
        activeCtx.hash ||
          window.currentExportHash ||
          (window.currentTemplateData && window.currentTemplateData.templateHash) ||
          (window.kaspiExportConfig && window.kaspiExportConfig.templateHash) ||
          "",
      ).trim();

      let markFailed = false;
      let markErrorMsg = "";

      if (
        exportedRowIndexes.length > 0 ||
        exportedItemIds.length > 0 ||
        (exportTemplateHash && exportedBarcodes.length > 0)
      ) {
        if (typeof window.showLoading === "function") {
          window.showLoading(formatTr("exp_marking_status"), "exp_marking_status");
        }
        try {
          let activeMarkToken =
            typeof window.getSessionToken === "function"
              ? window.getSessionToken()
              : localStorage.getItem("session_token") || sessToken;
          const sendMarkRequest = async (tok) => {
            const markPayload = {
              action: "markKaspiExportedBackend",
              api_key: apiKey,
              session_token: tok,
              mode: exportMode,
              doc_no: exportDocNo,
              templateHash: exportTemplateHash,
              rowIndexes: exportedRowIndexes,
              exportedItemIds: exportedItemIds,
              exportedBarcodes: exportedBarcodes,
            };
            const markStaffJk =
              typeof window.getStaffJoinKey === "function"
                ? window.getStaffJoinKey()
                : "";
            if (markStaffJk) {
              markPayload.join_key = markStaffJk;
            }
            const markResp = await fetch(apiUrl, {
              method: "POST",
              body: JSON.stringify(markPayload),
            });
            return markResp.json();
          };

          let markRes = await sendMarkRequest(activeMarkToken);
          if (
            markRes &&
            markRes.error === "AUTH_EXPIRED" &&
            typeof window.ensureSilentSessionReauth === "function"
          ) {
            const reauth = await window.ensureSilentSessionReauth(true);
            if (reauth && reauth.ok && reauth.token) {
              activeMarkToken = reauth.token;
              markRes = await sendMarkRequest(activeMarkToken);
            }
          }
          if (markRes && markRes.error === "STAFF_KEY_REVOKED") {
            if (typeof window.handleStaffKeyRevoked === "function") {
              window.handleStaffKeyRevoked(markRes.message);
            }
            return;
          }
          if (markRes && markRes.error === "AUTH_EXPIRED") {
            if (typeof window.handleAuthExpired === "function") {
              window.handleAuthExpired(markRes.message);
            }
            return;
          }
          if (!markRes || !markRes.success) {
            markFailed = true;
            markErrorMsg =
              (markRes && (markRes.error || markRes.message)) ||
              formatTr("err_server");
          }
        } catch (markErr) {
          console.error("Ошибка при обновлении статусов выгрузки:", markErr);
          markFailed = true;
          markErrorMsg = markErr.message || formatTr("err_network");
        }
      }

      if (typeof window.hideLoading === "function") window.hideLoading();

      if (markFailed) {
        await notifyExport(
          formatTr("exp_mark_failed_downloaded", { error: markErrorMsg }),
          "warning",
        );
        return;
      }

      const dupsNote =
        mergedDuplicatesCount > 0
          ? formatTr("kaspi_exp_merged_dups_note", { count: mergedDuplicatesCount })
          : "";

      if (missingBarcodeItems.length > 0) {
        const { previewList, moreNote } = formatMissingPreview(missingBarcodeItems);
        await notifyExport(
          formatTr("kaspi_exp_skipped_no_barcode", {
            exported: exportItems.length,
            count: missingBarcodeItems.length,
            list: previewList,
            more: moreNote,
          }) + dupsNote,
          "warning",
        );
      } else {
        await notifyExport(
          formatTr("kaspi_exp_success", {
            exported: exportItems.length,
          }) + dupsNote,
          "success",
        );
      }

      // Закрываем предпросмотр и обновляем #export-modal с актуальным состоянием с сервера
      const prevTab =
        (window.exportModalState && window.exportModalState.activeTab) ||
        "pending";

      const idsToHide = [
        "exportMapperArea",
        "mapper2Area",
        "invoicePreviewArea",
        "exportActionButtons",
        "income-modal",
      ];
      idsToHide.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.style.display = "none";
      });

      window.currentExportHash = null;
      window.currentExportContext = null;
      window.parsedInvoiceData = [];
      window.kaspiExportItems = [];
      window.kaspiExportRowIndexes = [];

      if (typeof refreshPosData === "function") {
        refreshPosData(true, false, { showSpinner: true });
      } else if (typeof load === "function") {
        load();
      }

      if (typeof window.openExportModal === "function") {
        await window.openExportModal({ tab: prevTab, keepFilter: true });
      } else {
        window.isKaspiExportMode = false;
      }
    }
  } catch (err) {
    console.error("Ошибка при генерации прайса:", err);
    await notifyExport(formatTr("export_error") + (err.message || ""), "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      if (window.isKaspiExportMode === true && typeof window.updateExportSelectionUI === "function") {
        window.updateExportSelectionUI();
      } else if (originalText) {
        btn.textContent = originalText;
      }
    }
    if (typeof window.hideLoading === "function") window.hideLoading();
  }
};

// Глобальная переменная для отслеживания режима
window.currentImportMode = "internal";

window.setUploadButtonState = function (
  isEnabled,
  i18nKey,
  defaultText,
  emoji,
) {
  const wrapper = document.getElementById("invoiceUploadWrapper");
  const labelSpan = document.getElementById("fileNameTextCompact");

  // Включаем или выключаем рамку
  if (wrapper) {
    wrapper.style.opacity = isEnabled ? "1" : "0.5";
    wrapper.style.pointerEvents = isEnabled ? "auto" : "none";
  }

  if (labelSpan) {
    const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
    const tr =
      typeof translations !== "undefined" && translations[lang]
        ? translations[lang]
        : {};

    if (i18nKey) {
      // Если это системная фраза - ВЕШАЕМ атрибут, чтобы она переводилась при клике на язык
      labelSpan.setAttribute("data-i18n", i18nKey);
      labelSpan.innerText = tr[i18nKey] || defaultText;
    } else {
      // Если это имя файла - УДАЛЯЕМ атрибут, чтобы переводчик не стер имя файла
      labelSpan.removeAttribute("data-i18n");
      labelSpan.innerText = defaultText;
    }

    // Меняем эмодзи в соседнем span (если он есть)
    const emojiSpan = labelSpan.previousElementSibling;
    if (emojiSpan && emoji) {
      emojiSpan.innerText = emoji;
    }
  }
};

window.selectImportMode = function (mode) {
  window.currentImportMode = mode;
  const btnInternal = document.getElementById("btnModeInternal");
  const btnKaspi = document.getElementById("btnModeKaspi");
  const templateBlock = document.getElementById("kaspiTemplateBlock");
  const internalLogBlock = document.getElementById("internalLogisticsBlock");
  const internalLogSelect = document.getElementById("internalLogisticsSelect");

  if (mode === "internal") {
    btnInternal.style.borderColor = "var(--accent-green)";
    btnKaspi.style.borderColor = "var(--border-main)";
    if (templateBlock) templateBlock.style.display = "none";
    if (internalLogBlock) {
      internalLogBlock.style.display = "block";
      if (
        internalLogSelect &&
        typeof window.populateLogisticsSelect === "function"
      ) {
        window.populateLogisticsSelect(
          internalLogSelect,
          internalLogSelect.value || "",
        );
      }
    }

    window.setUploadButtonState(
      true,
      "inc_upload_excel",
      "Загрузите файл Excel",
      "📁",
    );
  } else {
    btnKaspi.style.borderColor = "var(--accent-green)";
    btnInternal.style.borderColor = "var(--border-main)";
    if (templateBlock) templateBlock.style.display = "block";
    if (internalLogBlock) internalLogBlock.style.display = "none";

    const select = document.getElementById("kaspiTemplateSelect");

    // === ИСПРАВЛЕНИЕ 1: Железобетонный замок на загрузку списка шаблонов ===
    // Запрашиваем список с сервера ровно один раз за сессию
    if (
      !window.kaspiTemplatesLoaded &&
      typeof window.loadKaspiTemplatesFromServer === "function"
    ) {
      window.kaspiTemplatesLoaded = true;
      window.loadKaspiTemplatesFromServer();
    }

    const hasSelectedTemplate =
      select &&
      select.value !== "" &&
      select.value !== "new" &&
      select.value !== "new_template";

    if (hasSelectedTemplate) {
      window.setUploadButtonState(
        true,
        "inc_upload_excel",
        "Загрузите файл Excel",
        "📁",
      );
    } else {
      window.setUploadButtonState(
        false,
        "tpl_select_list",
        "Выберите шаблон из списка",
        "🔒",
      );
    }
  }
};

window.handleTemplateChange = function (event) {
  const val = event.target.value;

  if (val === "new_template" || val === "new") {
    const fileInput = document.getElementById("templateFileInput");
    if (fileInput) fileInput.click();
    event.target.value = "";

    window.setUploadButtonState(
      false,
      "tpl_select_list",
      "Выберите шаблон из списка",
      "🔒",
    );
  } else if (val !== "") {
    window.setUploadButtonState(
      true,
      "inc_upload_excel",
      "Загрузите файл Excel",
      "📁",
    );

    // === ИСПРАВЛЕНИЕ 2: Фоновая загрузка структуры шаблона ===
    // Как только выбран шаблон, незаметно качаем его в кэш.
    window.kaspiTemplateCache = window.kaspiTemplateCache || {};
    if (!window.kaspiTemplateCache[val]) {
      const payload = {
        action: "getKaspiTemplate",
        api_key: typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "",
        category: val,
      };

      window
        .smartFetch(
          typeof GATEWAY_URL !== "undefined" ? GATEWAY_URL : "",
          payload,
        )
        .then((res) => {
          const headersRaw = res.headersJson || res.headers_json || res.headers;
          if (res && res.success && headersRaw) {
            let templateData =
              typeof headersRaw === "string"
                ? JSON.parse(headersRaw)
                : headersRaw;
            if (res.memoryJson) templateData.memoryJson = res.memoryJson;
            window.kaspiTemplateCache[val] = templateData; // Сохраняем результат
          }
        })
        .catch((e) =>
          console.log(
            "Фоновая загрузка шаблона не удалась, будет скачан при загрузке файла",
            e,
          ),
        );
    }
  } else {
    window.setUploadButtonState(
      false,
      "tpl_select_list",
      "Выберите шаблон из списка",
      "🔒",
    );
  }
};

window.updateFileNameCompactUI = function (input) {
  if (input && input.files && input.files.length > 0) {
    // ФАЙЛ ВЫБРАН: Сохраняем исходное имя файла и отключаем ключ перевода (null)
    window.currentImportFileName = input.files[0].name || "";
    window.setUploadButtonState(true, null, input.files[0].name, "✅");

    const labelSpan = document.getElementById("fileNameTextCompact");
    if (labelSpan) labelSpan.style.color = "var(--accent-green)";
  } else {
    // ФАЙЛ СБРОШЕН: Очищаем имя файла и возвращаем системную фразу
    window.currentImportFileName = "";
    window.setUploadButtonState(
      true,
      "inc_upload_excel",
      "Загрузите файл Excel",
      "📁",
    );

    const labelSpan = document.getElementById("fileNameTextCompact");
    if (labelSpan) labelSpan.style.color = "var(--text-main)";
  }
};

// 3. Закрытие модального окна iOS
window.closeTemplateModal = function () {
  const modal = document.getElementById("newTemplateModal");
  if (modal) {
    modal.style.display = "none";
  }
};

// Закрываем окно автоматически, когда файл выбран
const templateFileInput = document.getElementById("templateFileInput");
if (templateFileInput) {
  templateFileInput.addEventListener("change", function (event) {
    if (event.target.files && event.target.files.length > 0) {
      window.closeTemplateModal();
      // Дальше пойдет ваша существующая логика загрузки файла
    }
  });
}

window.showImportHelp = function () {
  // Удаляем старое окно, если оно есть
  if (document.getElementById("custom-help-modal")) {
    document.getElementById("custom-help-modal").remove();
  }

  // Создаем HTML с твоими атрибутами data-i18n и дефолтным русским текстом
  const modalHTML = `
        <div id="custom-help-modal" class="custom-help-overlay" role="dialog" aria-modal="true" onclick="if (event.target === this) this.remove();">
            <div class="custom-help-card">
                <div class="custom-help-header">
                    <h3 class="custom-help-title" data-i18n="help_modal_title">Режимы приёмки</h3>
                    <button type="button" class="modal-close-btn" onclick="document.getElementById('custom-help-modal').remove()" aria-label="Close">×</button>
                </div>

                <div style="margin-bottom: 15px;">
                    <strong style="display: block; margin-bottom: 5px; font-size: 15px;" data-i18n="help_modal_internal_title">📥 ТОЛЬКО В БАЗУ (Быстрая приёмка):</strong>
                    <span style="font-size: 13px; color: var(--text-muted, #aaa); line-height: 1.4; display: block;" data-i18n="help_modal_internal_desc">Товар не пойдет на маркетплейс. Отличный вариант для обычных продаж.</span>
                </div>

                <div>
                    <strong style="display: block; margin-bottom: 5px; font-size: 15px; color: var(--accent-green, #2ecc71);" data-i18n="help_modal_kaspi_title">🛒 БАЗА + KASPI (Умный импорт):</strong>
                    <span style="font-size: 13px; color: var(--text-muted, #aaa); line-height: 1.4; display: block;" data-i18n="help_modal_kaspi_desc">Умная приёмка. Потребуется указать Бренд, Размеры и другие обязательные атрибуты.</span>
                </div>
            </div>
        </div>
    `;

  // Вставляем окно в конец body
  document.body.insertAdjacentHTML("beforeend", modalHTML);

  // Вызываем твою системную функцию перевода, чтобы она нашла новые атрибуты data-i18n и перевела их
  if (
    typeof applyLanguage === "function" &&
    typeof currentLang !== "undefined"
  ) {
    applyLanguage(currentLang);
  }
};

// === УНИВЕРСАЛЬНАЯ КОНТЕКСТНАЯ СПРАВКА (?) ===
window.isInternalHelpUrl = function (rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  const baseUrl =
    typeof HELP_BASE_URL !== "undefined" && HELP_BASE_URL
      ? String(HELP_BASE_URL)
      : "";
  if (baseUrl && trimmed.indexOf(baseUrl) === 0) return true;

  try {
    const parsed = new URL(trimmed, window.location.href);
    const isHtml = /\.html?$/i.test(parsed.pathname);
    if (!isHtml) return false;
    if (window.location.protocol === "file:") {
      return parsed.protocol === "file:";
    }
    if (parsed.origin === window.location.origin) return true;
    if (baseUrl) {
      const baseParsed = new URL(baseUrl, window.location.href);
      if (parsed.origin === baseParsed.origin) return true;
    }
  } catch (e) {}
  return false;
};

window.appendHelpThemeParam = function (rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return rawUrl;
  const theme =
    typeof window.getHelpViewerTheme === "function"
      ? window.getHelpViewerTheme()
      : typeof window.getCurrentPosTheme === "function"
        ? window.getCurrentPosTheme()
        : document.body && document.body.classList.contains("light-theme")
          ? "light"
          : "dark";

  try {
    const isRelative = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawUrl);
    const parsed = new URL(rawUrl, window.location.href);
    parsed.searchParams.set("theme", theme);
    if (isRelative) {
      const basePath = rawUrl.split("?")[0].split("#")[0];
      return basePath + parsed.search + parsed.hash;
    }
    return parsed.toString();
  } catch (e) {
    const hashIdx = rawUrl.indexOf("#");
    const hashPart = hashIdx >= 0 ? rawUrl.slice(hashIdx) : "";
    const beforeHash = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;
    const sep = beforeHash.indexOf("?") === -1 ? "?" : "&";
    return beforeHash + sep + "theme=" + encodeURIComponent(theme) + hashPart;
  }
};

window.openContextHelp = function (sectionKey) {
  const key = String(sectionKey || "").trim();
  if (!key) return;

  const existing = document.getElementById("context-help-modal");
  if (existing) existing.remove();
  if (window._ctxHelpEscHandler) {
    document.removeEventListener("keydown", window._ctxHelpEscHandler);
    window._ctxHelpEscHandler = null;
  }

  const rawLang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  let modalLang = rawLang === "kz" ? "kz" : "ru";

  const fallbackSections = {
    income: { ru: "income-ru.html", kz: "income-kz.html" },
    kaspi: { ru: "kaspi-ru.html", kz: "kaspi-kz.html" },
    kaspi_reserve: {
      ru: "kaspi-ru.html#block-reserve",
      kz: "kaspi-kz.html#block-reserve",
    },
    reports: { ru: "reports-ru.html", kz: "reports-kz.html" },
    database: { ru: "database-ru.html", kz: "database-kz.html" },
    faq: { ru: "faq-ru.html", kz: "faq-kz.html" },
  };
  const sectionEntry =
    typeof HELP_LINKS !== "undefined" &&
    HELP_LINKS &&
    typeof HELP_LINKS[key] === "object" &&
    HELP_LINKS[key] !== null
      ? HELP_LINKS[key]
      : fallbackSections[key] || null;
  const baseUrl =
    typeof HELP_BASE_URL !== "undefined" && HELP_BASE_URL
      ? String(HELP_BASE_URL)
      : "";
  const appVer =
    typeof APP_VERSION !== "undefined" && APP_VERSION
      ? String(APP_VERSION)
      : "";

  const resolveGuideUrlForLang = (targetLang) => {
    const safeLang = targetLang === "kz" ? "kz" : "ru";
    const fileSlug = sectionEntry
      ? String(sectionEntry[safeLang] || sectionEntry.ru || "").trim()
      : "";
    if (!fileSlug) return "";
    const isFullOrPrefixedUrl =
      /^https?:\/\//i.test(fileSlug) ||
      fileSlug.startsWith("/") ||
      fileSlug.startsWith("./") ||
      fileSlug.startsWith("../");
    let rawGuideUrl = isFullOrPrefixedUrl ? fileSlug : baseUrl + fileSlug;
    if (rawGuideUrl && appVer) {
      const hashIdx = rawGuideUrl.indexOf("#");
      const basePart =
        hashIdx >= 0 ? rawGuideUrl.slice(0, hashIdx) : rawGuideUrl;
      const hashPart = hashIdx >= 0 ? rawGuideUrl.slice(hashIdx) : "";
      if (!/[?&]v=/.test(basePart)) {
        rawGuideUrl =
          basePart +
          (basePart.indexOf("?") === -1 ? "?" : "&") +
          "v=" +
          encodeURIComponent(appVer) +
          hashPart;
      }
    }
    return rawGuideUrl ? window.appendHelpThemeParam(rawGuideUrl) : "";
  };

  let currentGuideUrl = "";
  let currentBackLabel = "";

  const overlay = document.createElement("div");
  overlay.id = "context-help-modal";
  overlay.className = "ctx-help-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");

  const card = document.createElement("div");
  card.className = "ctx-help-card";

  const closeModal = () => {
    overlay.remove();
    if (window._ctxHelpEscHandler) {
      document.removeEventListener("keydown", window._ctxHelpEscHandler);
      window._ctxHelpEscHandler = null;
    }
  };

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeModal();
  });

  window._ctxHelpEscHandler = (e) => {
    if (e.key === "Escape") closeModal();
  };
  document.addEventListener("keydown", window._ctxHelpEscHandler);

  const header = document.createElement("div");
  header.className = "ctx-help-header";

  const titleWrap = document.createElement("div");
  titleWrap.className = "ctx-help-title-wrap";

  const badge = document.createElement("span");
  badge.className = "ctx-help-badge";
  badge.setAttribute("aria-hidden", "true");
  badge.textContent = "?";

  const titleEl = document.createElement("h3");
  titleEl.className = "ctx-help-title";

  titleWrap.appendChild(badge);
  titleWrap.appendChild(titleEl);

  const headerActions = document.createElement("div");
  headerActions.className = "ctx-help-header-actions";

  const langGroup = document.createElement("div");
  langGroup.className = "ctx-help-lang-group ctx-help-modal-lang-group";
  langGroup.setAttribute("role", "group");

  const ruBtn = document.createElement("button");
  ruBtn.type = "button";
  ruBtn.className = "ctx-help-lang-btn";
  ruBtn.textContent = "RU";
  ruBtn.addEventListener("click", () => renderModalContent("ru"));

  const langSep = document.createElement("span");
  langSep.className = "ctx-help-lang-sep";
  langSep.setAttribute("aria-hidden", "true");
  langSep.textContent = "|";

  const kzBtn = document.createElement("button");
  kzBtn.type = "button";
  kzBtn.className = "ctx-help-lang-btn";
  kzBtn.textContent = "KZ";
  kzBtn.addEventListener("click", () => renderModalContent("kz"));

  langGroup.appendChild(ruBtn);
  langGroup.appendChild(langSep);
  langGroup.appendChild(kzBtn);

  const closeXBtn = document.createElement("button");
  closeXBtn.type = "button";
  closeXBtn.className = "modal-close-btn";
  closeXBtn.textContent = "×";
  closeXBtn.addEventListener("click", closeModal);

  headerActions.appendChild(langGroup);
  headerActions.appendChild(closeXBtn);

  header.appendChild(titleWrap);
  header.appendChild(headerActions);

  const bodyEl = document.createElement("div");
  bodyEl.className = "ctx-help-body";

  const actions = document.createElement("div");
  actions.className = "ctx-help-actions";

  const guideBtn = document.createElement("button");
  guideBtn.type = "button";
  guideBtn.className = "ctx-help-btn ctx-help-btn--guide";
  guideBtn.addEventListener("click", () => {
    if (!currentGuideUrl) return;
    if (!navigator.onLine) {
      showOfflineHelpNotice(modalLang);
      return;
    }
    closeModal();
    window.openContextHelpViewer(currentGuideUrl, currentBackLabel);
  });
  actions.appendChild(guideBtn);

  const renderModalContent = (targetLang) => {
    modalLang = targetLang === "kz" ? "kz" : "ru";
    const dict =
      typeof translations !== "undefined" && translations
        ? translations[modalLang] || translations.ru || {}
        : {};
    const fallbackDict =
      typeof translations !== "undefined" && translations && translations.ru
        ? translations.ru
        : {};

    titleEl.textContent =
      dict[`help_${key}_title`] || fallbackDict[`help_${key}_title`] || "";
    bodyEl.innerHTML =
      dict[`help_${key}_body`] || fallbackDict[`help_${key}_body`] || "";
    const closeLabel =
      dict.help_viewer_close_aria ||
      dict.help_close ||
      fallbackDict.help_close ||
      "Close";
    const langAria =
      dict.help_lang_switch_aria ||
      fallbackDict.help_lang_switch_aria ||
      "Выбор языка справки";
    closeXBtn.setAttribute("aria-label", closeLabel);
    closeXBtn.setAttribute("title", closeLabel);
    langGroup.setAttribute("aria-label", langAria);

    ruBtn.classList.toggle("active", modalLang === "ru");
    ruBtn.setAttribute("aria-pressed", modalLang === "ru" ? "true" : "false");
    kzBtn.classList.toggle("active", modalLang === "kz");
    kzBtn.setAttribute("aria-pressed", modalLang === "kz" ? "true" : "false");

    currentGuideUrl = resolveGuideUrlForLang(modalLang);
    currentBackLabel =
      dict.help_back_to_pos || fallbackDict.help_back_to_pos || "← Назад";
    guideBtn.textContent =
      dict.help_open_full_guide || fallbackDict.help_open_full_guide || "";
    actions.style.display = currentGuideUrl ? "" : "none";
  };

  renderModalContent(modalLang);

  card.appendChild(header);
  card.appendChild(bodyEl);
  card.appendChild(actions);
  overlay.appendChild(card);

  document.body.appendChild(overlay);
};

let helpHistoryStack = [];
let isHelpGoingBack = false;
let helpViewerBaseUrl = "";
let currentHelpViewerHash = "";
let helpViewerLocalLang = "ru";
let pendingHelpRestoreFile = "";
let pendingHelpRestoreScrollY = null;
let pendingHelpRestoreDetails = null;
let pendingHelpNavReceived = false;
let pendingHelpIframeLoaded = false;
let pendingHelpLangLoadCleanup = null;

function clearPendingHelpLangLoad() {
  if (typeof pendingHelpLangLoadCleanup === "function") {
    try {
      pendingHelpLangLoadCleanup();
    } catch (e) {}
    pendingHelpLangLoadCleanup = null;
  }
}

function normalizeHelpHash(rawHash) {
  if (!rawHash || typeof rawHash !== "string") return "";
  const trimmed = rawHash.trim();
  if (!trimmed || trimmed === "#") return "";
  return trimmed.charAt(0) === "#" ? trimmed : "#" + trimmed;
}

function extractHelpHash(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  const hashIdx = trimmed.indexOf("#");
  if (hashIdx === -1) return "";
  return normalizeHelpHash(trimmed.slice(hashIdx));
}

function normalizeHelpOpenDetails(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const idx = Number(raw[i]);
    if (Number.isFinite(idx) && idx >= 0 && Math.floor(idx) === idx) {
      if (!out.includes(idx)) out.push(idx);
    }
  }
  return out;
}

function resetPendingHelpRestore() {
  clearPendingHelpLangLoad();
  isHelpGoingBack = false;
  pendingHelpRestoreFile = "";
  pendingHelpRestoreScrollY = null;
  pendingHelpRestoreDetails = null;
  pendingHelpNavReceived = false;
  pendingHelpIframeLoaded = false;
}

function extractHelpFileName(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const cleaned = rawUrl.trim();
  if (!cleaned) return "";
  let pathPart = "";
  try {
    const parsed = new URL(cleaned, window.location.href);
    pathPart = parsed.pathname || "";
  } catch (e) {
    pathPart = cleaned.split("?")[0].split("#")[0];
  }
  const file = (pathPart.replace(/\/+$/, "").split("/").pop() || "").trim();
  if (/^[a-z0-9._-]+\.html?$/i.test(file)) return file;
  if (/^[a-z0-9._-]+-(ru|kz)$/i.test(file)) return file + ".html";
  if (/^index$/i.test(file)) return "index.html";
  return "";
}

function extractHelpBaseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const beforeQuery = rawUrl.trim().split("?")[0].split("#")[0];
  const lastSlash = beforeQuery.lastIndexOf("/");
  if (lastSlash >= 0) {
    return beforeQuery.slice(0, lastSlash + 1);
  }
  return typeof HELP_BASE_URL !== "undefined" && HELP_BASE_URL
    ? String(HELP_BASE_URL)
    : "help/";
}

function isHelpIndexFile(fileName) {
  return /^index(-(ru|kz))?\.html?$/i.test(String(fileName || "").trim());
}

function getHelpIndexFile(lang) {
  return lang === "kz" ? "index-kz.html" : "index-ru.html";
}

function detectHelpFileLang(fileName, fallbackLang) {
  const lower = String(fileName || "").trim().toLowerCase();
  if (/-kz\.html?$/i.test(lower)) return "kz";
  if (/-ru\.html?$/i.test(lower)) return "ru";
  return fallbackLang === "kz" ? "kz" : "ru";
}

function getHelpArticleBase(fileName) {
  return String(fileName || "")
    .trim()
    .toLowerCase()
    .replace(/-(ru|kz)\.html?$/i, "");
}

function applyLangToHelpFile(fileName, lang) {
  const safeLang = lang === "kz" ? "kz" : "ru";
  const cleaned = extractHelpFileName(fileName) || String(fileName || "").trim();
  if (!cleaned || /^index(\.html?)?$/i.test(cleaned)) {
    return getHelpIndexFile(safeLang);
  }
  if (/-(ru|kz)(\.html?)$/i.test(cleaned)) {
    return cleaned.replace(/-(ru|kz)(\.html?)$/i, "-" + safeLang + "$2");
  }
  if (/-(ru|kz)$/i.test(cleaned)) {
    return cleaned.replace(/-(ru|kz)$/i, "-" + safeLang + ".html");
  }
  return cleaned;
}

function buildHelpViewerUrl(fileName, hash = "") {
  const base =
    helpViewerBaseUrl ||
    (typeof HELP_BASE_URL !== "undefined" && HELP_BASE_URL
      ? String(HELP_BASE_URL)
      : "help/");
  const appVer =
    typeof APP_VERSION !== "undefined" && APP_VERSION
      ? String(APP_VERSION)
      : "";
  let targetUrl = base + fileName;
  if (appVer) {
    targetUrl += "?v=" + encodeURIComponent(appVer);
  }
  const normalizedHash = normalizeHelpHash(hash);
  if (normalizedHash) {
    targetUrl += normalizedHash;
  }
  return typeof window.appendHelpThemeParam === "function"
    ? window.appendHelpThemeParam(targetUrl)
    : targetUrl;
}

function updateHelpViewerLangButtons(lang) {
  const safeLang = lang === "kz" ? "kz" : "ru";
  const ruBtn = document.getElementById("help-viewer-lang-ru");
  const kzBtn = document.getElementById("help-viewer-lang-kz");
  if (ruBtn) {
    ruBtn.classList.toggle("active", safeLang === "ru");
    ruBtn.setAttribute("aria-pressed", safeLang === "ru" ? "true" : "false");
  }
  if (kzBtn) {
    kzBtn.classList.toggle("active", safeLang === "kz");
    kzBtn.setAttribute("aria-pressed", safeLang === "kz" ? "true" : "false");
  }
}

function captureHelpViewerReadingState(iframe) {
  if (!iframe) return null;
  try {
    const win = iframe.contentWindow;
    if (
      win &&
      win.__TC_HELP_READING &&
      typeof win.__TC_HELP_READING.capture === "function"
    ) {
      const exactState = win.__TC_HELP_READING.capture(0);
      if (exactState) return exactState;
    }
    const doc = iframe.contentDocument || (win && win.document);
    if (!win || !doc || !doc.documentElement) return null;

    const scrollY = Math.max(
      0,
      Math.round(
        Number(
          win.scrollY !== undefined
            ? win.scrollY
            : doc.documentElement.scrollTop || 0,
        ) || 0,
      ),
    );
    const maxScroll = Math.max(
      1,
      (doc.documentElement.scrollHeight || 0) - (win.innerHeight || 0),
    );
    const scrollRatio = Math.min(1, Math.max(0, scrollY / maxScroll));

    const openDetails = [];
    const detailsList = doc.querySelectorAll("details");
    for (let i = 0; i < detailsList.length; i++) {
      if (detailsList[i] && detailsList[i].open) {
        openDetails.push(i);
      }
    }

    return {
      scrollY,
      scrollRatio,
      openDetails,
    };
  } catch (e) {
    return null;
  }
}

function restoreHelpViewerReadingState(iframe, state) {
  if (!iframe || !state) return;
  try {
    const win = iframe.contentWindow;
    if (
      win &&
      win.__TC_HELP_READING &&
      typeof win.__TC_HELP_READING.restore === "function"
    ) {
      win.__TC_HELP_READING.restore(state, 0);
      return;
    }
    if (win && typeof win.postMessage === "function") {
      win.postMessage({ type: "tc-help-restore-reading", state }, "*");
    }
  } catch (e) {}
}

function updateHelpViewerLocalChrome_(lang) {
  const safeLang = lang === "kz" ? "kz" : "ru";
  helpViewerLocalLang = safeLang;
  updateHelpViewerLangButtons(safeLang);

  const dict =
    typeof translations !== "undefined" && translations
      ? translations[safeLang] || translations.ru || {}
      : {};
  const fallbackDict =
    typeof translations !== "undefined" && translations && translations.ru
      ? translations.ru
      : {};

  const backBtn = document.getElementById("help-viewer-back-btn");
  if (backBtn) {
    backBtn.textContent =
      dict.help_back_to_pos || fallbackDict.help_back_to_pos || "← Назад";
  }

  const closeAria =
    dict.help_viewer_close_aria ||
    fallbackDict.help_viewer_close_aria ||
    "Закрыть";
  const closeBtn = document.getElementById("help-viewer-close-btn");
  if (closeBtn) {
    closeBtn.setAttribute("aria-label", closeAria);
    closeBtn.setAttribute("title", closeAria);
  }

  const langGroup = document.querySelector(
    "#context-help-viewer .ctx-help-lang-group",
  );
  if (langGroup) {
    langGroup.setAttribute(
      "aria-label",
      dict.help_lang_switch_aria ||
        fallbackDict.help_lang_switch_aria ||
        "Выбор языка справки",
    );
  }

  const viewerFrame = document.querySelector("#context-help-viewer iframe");
  if (viewerFrame) {
    viewerFrame.setAttribute("title", closeAria);
  }

  if (typeof updateHelpViewerThemeBtn === "function") {
    updateHelpViewerThemeBtn(window.getHelpViewerTheme(), safeLang);
  }
}

function scrollHelpViewerToHash_(iframe, hash) {
  const normalized = normalizeHelpHash(hash);
  if (!iframe || !normalized) return;
  const targetId = normalized.slice(1);
  if (!targetId) return;
  try {
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument || (win && win.document);
    if (!win || !doc) return;
    const targetEl = doc.getElementById(targetId);
    if (!targetEl) return;
    let parent = targetEl;
    while (parent && parent.nodeType === 1) {
      if (parent.tagName === "DETAILS" && !parent.open) {
        parent.open = true;
      }
      parent = parent.parentElement;
    }
    const doScroll = () => {
      try {
        targetEl.scrollIntoView({ block: "start", behavior: "instant" });
      } catch (e) {
        try {
          targetEl.scrollIntoView(true);
        } catch (ignore) {}
      }
    };
    doScroll();
    if (typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(doScroll);
    }
  } catch (e) {}
}

function switchHelpViewerLang(targetLang) {
  const safeLang = targetLang === "kz" ? "kz" : "ru";
  const iframe = document.querySelector("#context-help-viewer iframe");
  if (!iframe) return;

  let currentFile =
    helpHistoryStack.length > 0
      ? helpHistoryStack[helpHistoryStack.length - 1].file
      : "";
  let liveHash = "";

  try {
    if (
      iframe.contentWindow &&
      iframe.contentWindow.__TC_HELP_READING &&
      typeof iframe.contentWindow.__TC_HELP_READING.getPageFile === "function"
    ) {
      const apiFile = extractHelpFileName(
        iframe.contentWindow.__TC_HELP_READING.getPageFile(),
      );
      if (apiFile) currentFile = apiFile;
    }
    if (iframe.contentWindow && iframe.contentWindow.location) {
      const livePath = String(iframe.contentWindow.location.pathname || "");
      const liveFile = extractHelpFileName(livePath);
      if (liveFile) currentFile = liveFile;
      liveHash = normalizeHelpHash(iframe.contentWindow.location.hash || "");
    }
  } catch (e) {}

  if (!currentFile) {
    currentFile = extractHelpFileName(iframe.src) || getHelpIndexFile(safeLang);
  }

  const savedReadingState = captureHelpViewerReadingState(iframe);
  const useSavedReadingPos = Boolean(
    savedReadingState && Number(savedReadingState.scrollY) > 4,
  );
  const preservedHash = useSavedReadingPos
    ? ""
    : liveHash ||
      normalizeHelpHash(currentHelpViewerHash) ||
      extractHelpHash(iframe.src);

  const nextFile = applyLangToHelpFile(currentFile, safeLang);
  updateHelpViewerLocalChrome_(safeLang);

  if (nextFile.toLowerCase() === String(currentFile || "").toLowerCase()) {
    return;
  }

  resetPendingHelpRestore();
  currentHelpViewerHash = preservedHash;
  if (helpHistoryStack.length > 0) {
    helpHistoryStack[helpHistoryStack.length - 1].file = nextFile;
  } else {
    helpHistoryStack.push({ file: nextFile, scrollY: 0, openDetails: [] });
  }
  updateHelpViewerBackBtn();

  if (savedReadingState && (useSavedReadingPos || !preservedHash)) {
    const onLangSwitchLoad = () => {
      pendingHelpLangLoadCleanup = null;
      restoreHelpViewerReadingState(iframe, savedReadingState);
    };
    iframe.addEventListener("load", onLangSwitchLoad, { once: true });
    pendingHelpLangLoadCleanup = () => {
      iframe.removeEventListener("load", onLangSwitchLoad);
    };
  } else if (preservedHash) {
    const onLangSwitchHashLoad = () => {
      pendingHelpLangLoadCleanup = null;
      scrollHelpViewerToHash_(iframe, preservedHash);
    };
    iframe.addEventListener("load", onLangSwitchHashLoad, { once: true });
    pendingHelpLangLoadCleanup = () => {
      iframe.removeEventListener("load", onLangSwitchHashLoad);
    };
  }

  replaceHelpViewerIframeUrl(iframe, buildHelpViewerUrl(nextFile, preservedHash));
}
window.switchHelpViewerLang = switchHelpViewerLang;

function replaceHelpViewerIframeUrl(iframe, url) {
  if (!iframe || !url) return;
  try {
    if (
      iframe.contentWindow &&
      iframe.contentWindow.location &&
      typeof iframe.contentWindow.location.replace === "function"
    ) {
      const currentHref = String(iframe.contentWindow.location.href || "");
      if (currentHref && currentHref !== "about:blank") {
        iframe.contentWindow.location.replace(url);
        return;
      }
    }
  } catch (e) {}
  iframe.src = url;
}

function sendHelpRestoreScroll(
  iframe,
  scrollY,
  openDetails = null,
  samePage = false,
) {
  if (!iframe || !iframe.contentWindow) return;
  const y = Math.max(0, Math.round(Number(scrollY) || 0));
  const payload = {
    type: "tc-help-restore-scroll",
    scrollY: y,
    samePage: Boolean(samePage),
  };
  const normalizedDetails = normalizeHelpOpenDetails(openDetails);
  if (normalizedDetails !== null) {
    payload.openDetails = normalizedDetails;
  }
  try {
    iframe.contentWindow.postMessage(payload, "*");
  } catch (e) {}
}

function isHelpViewerRootIndex() {
  return (
    helpHistoryStack.length > 0 && isHelpIndexFile(helpHistoryStack[0].file)
  );
}

function closeContextHelpViewer() {
  const viewer = document.getElementById("context-help-viewer");
  if (viewer) viewer.remove();
  const helpModal = document.getElementById("context-help-modal");
  if (helpModal) helpModal.remove();
  helpHistoryStack = [];
  currentHelpViewerHash = "";
  resetPendingHelpRestore();
  if (window._ctxHelpViewerEscHandler) {
    document.removeEventListener("keydown", window._ctxHelpViewerEscHandler);
    window._ctxHelpViewerEscHandler = null;
  }
  if (window._ctxHelpEscHandler) {
    document.removeEventListener("keydown", window._ctxHelpEscHandler);
    window._ctxHelpEscHandler = null;
  }
}
window.closeContextHelpViewer = closeContextHelpViewer;

function updateHelpViewerBackBtn() {
  const backBtn = document.getElementById("help-viewer-back-btn");
  if (!backBtn) return;
  if (helpHistoryStack.length === 0) {
    backBtn.hidden = true;
    return;
  }
  backBtn.hidden = isHelpViewerRootIndex() && helpHistoryStack.length <= 1;
}

function goHelpBack() {
  if (helpHistoryStack.length === 0) {
    updateHelpViewerBackBtn();
    return;
  }

  if (helpHistoryStack.length === 1) {
    if (isHelpViewerRootIndex()) {
      updateHelpViewerBackBtn();
      return;
    }
    closeContextHelpViewer();
    return;
  }

  const poppedEntry = helpHistoryStack.pop();
  const prevEntry = helpHistoryStack[helpHistoryStack.length - 1];
  const activeLang =
    helpViewerLocalLang === "kz" || helpViewerLocalLang === "ru"
      ? helpViewerLocalLang
      : (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
        (typeof currentLang === "string" && currentLang) ||
        localStorage.getItem("pos_lang") ||
        "ru";
  const localizedFile = applyLangToHelpFile(prevEntry.file, activeLang);
  prevEntry.file = localizedFile;

  const targetScrollY = Math.max(
    0,
    Math.round(Number(prevEntry.scrollY) || 0),
  );
  const targetOpenDetails = normalizeHelpOpenDetails(prevEntry.openDetails);
  const iframe = document.querySelector("#context-help-viewer iframe");

  if (
    iframe &&
    poppedEntry &&
    String(poppedEntry.file || "").toLowerCase() === localizedFile.toLowerCase()
  ) {
    currentHelpViewerHash = "";
    resetPendingHelpRestore();
    sendHelpRestoreScroll(iframe, targetScrollY, targetOpenDetails, true);
    updateHelpViewerBackBtn();
    return;
  }

  currentHelpViewerHash = "";
  isHelpGoingBack = true;
  pendingHelpRestoreFile = localizedFile;
  pendingHelpRestoreScrollY = targetScrollY;
  pendingHelpRestoreDetails = targetOpenDetails;
  pendingHelpNavReceived = false;
  pendingHelpIframeLoaded = false;
  updateHelpViewerBackBtn();
  updateHelpViewerLocalChrome_(detectHelpFileLang(localizedFile, activeLang));

  if (iframe) {
    replaceHelpViewerIframeUrl(iframe, buildHelpViewerUrl(localizedFile));
  } else {
    resetPendingHelpRestore();
  }
}
window.goHelpBack = goHelpBack;

window.openContextHelpViewer = function (url, backLabel) {
  if (!url) return;
  if (!navigator.onLine) {
    showOfflineHelpNotice();
    return;
  }

  const existing = document.getElementById("context-help-viewer");
  if (existing) existing.remove();
  if (window._ctxHelpViewerEscHandler) {
    document.removeEventListener("keydown", window._ctxHelpViewerEscHandler);
    window._ctxHelpViewerEscHandler = null;
  }

  const activeLang =
    (typeof window.appCurrentLang === "string" && window.appCurrentLang) ||
    (typeof currentLang === "string" && currentLang) ||
    localStorage.getItem("pos_lang") ||
    "ru";
  const langKey = activeLang === "kz" ? "kz" : "ru";

  const initialFile = extractHelpFileName(url);
  const initialHash = extractHelpHash(url);
  const initialDocLang = detectHelpFileLang(initialFile, langKey);
  helpViewerLocalLang = initialDocLang;
  const activeHelpTheme =
    typeof window.getHelpViewerTheme === "function"
      ? window.getHelpViewerTheme()
      : "dark";
  helpViewerBaseUrl = extractHelpBaseUrl(url);
  currentHelpViewerHash = initialHash;

  helpHistoryStack = initialFile
    ? [{ file: initialFile, scrollY: 0, openDetails: [] }]
    : [];
  resetPendingHelpRestore();

  const dict =
    typeof translations !== "undefined" && translations
      ? translations[initialDocLang] || translations.ru || {}
      : {};
  const fallbackDict =
    typeof translations !== "undefined" && translations && translations.ru
      ? translations.ru
      : {};

  const resolvedBackLabel =
    backLabel || dict.help_back_to_pos || fallbackDict.help_back_to_pos || "← Назад";
  const resolvedCloseAria =
    dict.help_viewer_close_aria ||
    fallbackDict.help_viewer_close_aria ||
    "Закрыть";
  const resolvedLangAria =
    dict.help_lang_switch_aria ||
    fallbackDict.help_lang_switch_aria ||
    "Выбор языка справки";

  const viewer = document.createElement("div");
  viewer.id = "context-help-viewer";
  viewer.className = "ctx-help-viewer";
  viewer.setAttribute("role", "dialog");
  viewer.setAttribute("aria-modal", "true");
  viewer.setAttribute("data-theme", activeHelpTheme);

  window._ctxHelpViewerEscHandler = (e) => {
    if (e.key === "Escape") closeContextHelpViewer();
  };
  document.addEventListener("keydown", window._ctxHelpViewerEscHandler);

  const header = document.createElement("div");
  header.className = "ctx-help-viewer-header";

  const leftSlot = document.createElement("div");
  leftSlot.className = "ctx-help-viewer-left";

  const backBtn = document.createElement("button");
  backBtn.type = "button";
  backBtn.id = "help-viewer-back-btn";
  backBtn.className = "ctx-help-viewer-back";
  backBtn.textContent = resolvedBackLabel;
  backBtn.hidden =
    helpHistoryStack.length === 0 ||
    (isHelpViewerRootIndex() && helpHistoryStack.length <= 1);
  backBtn.addEventListener("click", goHelpBack);
  leftSlot.appendChild(backBtn);
  header.appendChild(leftSlot);

  const rightSlot = document.createElement("div");
  rightSlot.className = "ctx-help-viewer-right";

  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.id = "help-viewer-theme-btn";
  themeBtn.className = "ctx-help-theme-btn";
  themeBtn.addEventListener("click", () => window.toggleHelpViewerTheme());
  rightSlot.appendChild(themeBtn);

  const langGroup = document.createElement("div");
  langGroup.className = "ctx-help-lang-group";
  langGroup.setAttribute("role", "group");
  langGroup.setAttribute("aria-label", resolvedLangAria);

  const ruBtn = document.createElement("button");
  ruBtn.type = "button";
  ruBtn.id = "help-viewer-lang-ru";
  ruBtn.className = "ctx-help-lang-btn";
  ruBtn.textContent = "RU";
  ruBtn.addEventListener("click", () => switchHelpViewerLang("ru"));

  const langSep = document.createElement("span");
  langSep.className = "ctx-help-lang-sep";
  langSep.setAttribute("aria-hidden", "true");
  langSep.textContent = "|";

  const kzBtn = document.createElement("button");
  kzBtn.type = "button";
  kzBtn.id = "help-viewer-lang-kz";
  kzBtn.className = "ctx-help-lang-btn";
  kzBtn.textContent = "KZ";
  kzBtn.addEventListener("click", () => switchHelpViewerLang("kz"));

  langGroup.appendChild(ruBtn);
  langGroup.appendChild(langSep);
  langGroup.appendChild(kzBtn);
  rightSlot.appendChild(langGroup);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.id = "help-viewer-close-btn";
  closeBtn.className = "modal-close-btn ctx-help-viewer-close";
  closeBtn.setAttribute("aria-label", resolvedCloseAria);
  closeBtn.setAttribute("title", resolvedCloseAria);
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", closeContextHelpViewer);
  rightSlot.appendChild(closeBtn);
  header.appendChild(rightSlot);

  const frameWrap = document.createElement("div");
  frameWrap.className = "ctx-help-viewer-frame-wrap";

  const iframe = document.createElement("iframe");
  iframe.className = "ctx-help-viewer-frame";
  iframe.addEventListener("load", () => {
    notifyHelpViewerTheme(window.getHelpViewerTheme(), false);
    if (!isHelpGoingBack) return;
    pendingHelpIframeLoaded = true;
    if (pendingHelpRestoreScrollY !== null) {
      sendHelpRestoreScroll(
        iframe,
        pendingHelpRestoreScrollY,
        pendingHelpRestoreDetails,
        false,
      );
    }
    if (pendingHelpNavReceived) {
      resetPendingHelpRestore();
      updateHelpViewerBackBtn();
    }
  });
  iframe.src =
    typeof window.appendHelpThemeParam === "function"
      ? window.appendHelpThemeParam(url)
      : url;
  iframe.setAttribute("title", resolvedCloseAria || "Help");
  iframe.setAttribute("referrerpolicy", "no-referrer");
  frameWrap.appendChild(iframe);

  viewer.appendChild(header);
  viewer.appendChild(frameWrap);
  document.body.appendChild(viewer);
  updateHelpViewerBackBtn();
  updateHelpViewerLocalChrome_(initialDocLang);
  updateHelpViewerThemeBtn(activeHelpTheme, initialDocLang);
};

// Синхронизация языка, истории переходов и позиции прокрутки из встроенного справочника (iframe)
if (!window._tcHelpLangListenerBound) {
  window._tcHelpLangListenerBound = true;
  window.addEventListener("message", function (event) {
    if (!event || !event.data || typeof event.data !== "object") return;

    const msgType = event.data.type;
    if (
      msgType !== "tc-help-lang" &&
      msgType !== "tc-help-nav" &&
      msgType !== "tc-help-leave" &&
      msgType !== "tc-help-anchor" &&
      msgType !== "tc-help-hash"
    ) {
      return;
    }

    const viewerFrame = document.querySelector("#context-help-viewer iframe");
    const isFromHelpFrame = Boolean(
      viewerFrame &&
        viewerFrame.contentWindow &&
        event.source === viewerFrame.contentWindow,
    );
    if (!isFromHelpFrame && event.origin !== window.location.origin) return;

    if (msgType === "tc-help-hash") {
      currentHelpViewerHash = normalizeHelpHash(event.data.hash);
      return;
    }

    if (msgType === "tc-help-anchor") {
      currentHelpViewerHash = normalizeHelpHash(event.data.hash);
      if (isHelpGoingBack && pendingHelpNavReceived) {
        resetPendingHelpRestore();
      }
      return;
    }

    if (msgType === "tc-help-leave") {
      if (helpHistoryStack.length === 0) return;
      if (isHelpGoingBack && !pendingHelpNavReceived) return;
      const leavingFile = extractHelpFileName(event.data.file);
      const y = Math.max(0, Math.round(Number(event.data.scrollY) || 0));
      const openDetails = normalizeHelpOpenDetails(event.data.openDetails);
      const topEntry = helpHistoryStack[helpHistoryStack.length - 1];
      if (
        !leavingFile ||
        getHelpArticleBase(topEntry.file) === getHelpArticleBase(leavingFile)
      ) {
        topEntry.scrollY = y;
        if (openDetails !== null) {
          topEntry.openDetails = openDetails;
        }
      }
      return;
    }

    if (msgType === "tc-help-nav") {
      const incomingFile = extractHelpFileName(event.data.file);
      if (!incomingFile) return;
      const navHash = normalizeHelpHash(event.data.hash);
      const prevTopFile =
        helpHistoryStack.length > 0
          ? helpHistoryStack[helpHistoryStack.length - 1].file
          : "";
      const isSameArticle =
        Boolean(prevTopFile) &&
        getHelpArticleBase(prevTopFile) === getHelpArticleBase(incomingFile);
      if (navHash || !isSameArticle) {
        currentHelpViewerHash = navHash;
      }
      updateHelpViewerLocalChrome_(
        detectHelpFileLang(incomingFile, helpViewerLocalLang || "ru"),
      );

      if (isHelpGoingBack) {
        const matchesExpected =
          !pendingHelpRestoreFile ||
          getHelpArticleBase(incomingFile) ===
            getHelpArticleBase(pendingHelpRestoreFile);

        if (!matchesExpected) {
          // Если ожидаемый файл уже успел прислать tc-help-nav, значит пользователь
          // перешёл дальше по новой ссылке ещё до iframe.onload — завершаем режим возврата
          // и обрабатываем это как обычный переход вперёд.
          if (pendingHelpNavReceived) {
            resetPendingHelpRestore();
          } else {
            // Иначе это запоздалый сигнал от уходящей страницы — игнорируем
            return;
          }
        } else {
          pendingHelpNavReceived = true;
          if (pendingHelpRestoreScrollY !== null && viewerFrame) {
            sendHelpRestoreScroll(
              viewerFrame,
              pendingHelpRestoreScrollY,
              pendingHelpRestoreDetails,
              false,
            );
          }
          if (pendingHelpIframeLoaded) {
            resetPendingHelpRestore();
          }
          updateHelpViewerBackBtn();
          return;
        }
      }

      if (isHelpIndexFile(incomingFile)) {
        if (
          helpHistoryStack.length === 0 ||
          isHelpIndexFile(helpHistoryStack[0].file)
        ) {
          helpHistoryStack = [
            { file: incomingFile, scrollY: 0, openDetails: [] },
          ];
        } else {
          const lastEntry = helpHistoryStack[helpHistoryStack.length - 1];
          if (lastEntry.file.toLowerCase() !== incomingFile.toLowerCase()) {
            if (isHelpIndexFile(lastEntry.file)) {
              lastEntry.file = incomingFile;
              lastEntry.scrollY = 0;
              lastEntry.openDetails = [];
            } else {
              helpHistoryStack.push({
                file: incomingFile,
                scrollY: 0,
                openDetails: [],
              });
            }
          }
        }
      } else if (helpHistoryStack.length === 0) {
        helpHistoryStack.push({
          file: incomingFile,
          scrollY: 0,
          openDetails: [],
        });
      } else {
        const lastEntry = helpHistoryStack[helpHistoryStack.length - 1];
        if (lastEntry.file.toLowerCase() !== incomingFile.toLowerCase()) {
          if (
            getHelpArticleBase(lastEntry.file) ===
            getHelpArticleBase(incomingFile)
          ) {
            lastEntry.file = incomingFile;
            lastEntry.scrollY = 0;
            lastEntry.openDetails = [];
          } else {
            helpHistoryStack.push({
              file: incomingFile,
              scrollY: 0,
              openDetails: [],
            });
          }
        }
      }
      updateHelpViewerBackBtn();
      return;
    }

    const incomingLang =
      typeof event.data.lang === "string"
        ? event.data.lang.trim().toLowerCase()
        : "";
    if (incomingLang !== "ru" && incomingLang !== "kz") return;

    // Локальное переключение языка только внутри просмотрщика справки (НЕ меняем язык кассы)
    updateHelpViewerLocalChrome_(incomingLang);
  });
}

// --- ФАЙЛ app.js (КЛИЕНТСКАЯ ЧАСТЬ) ---

// Функция запроса списка шаблонов
// Добавили параметр isSilent (по умолчанию false)
window.loadKaspiTemplatesFromServer = async function (isSilent = false) {
  const select = document.getElementById("kaspiTemplateSelect");
  const prevSelectedValue =
    select && select.value && select.value !== "new_template"
      ? select.value
      : "";

  const t = translations[currentLang] || translations["ru"];

  if (select) {
    select.innerHTML = `<option value="" disabled selected data-i18n="loading_templates">⏳ ${t.loading_templates || "Обновляем список шаблонов..."}</option>`;

    if (
      typeof applyLanguage === "function" &&
      typeof currentLang !== "undefined"
    ) {
      applyLanguage(currentLang);
    }
    select.disabled = true;
  }

  try {
    if (!isSilent && typeof window.showLoading === "function")
      window.showLoading(null, "loading_templates");

    const payload = {
      action: "getKaspiTemplateListBackend",
      api_key: typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "",
    };
    const targetUrl =
      typeof APPS_SCRIPT_URL !== "undefined"
        ? APPS_SCRIPT_URL
        : typeof GATEWAY_URL !== "undefined"
          ? GATEWAY_URL
          : "";
    const result = await window.smartFetch(
      targetUrl,
      payload,
      "kaspiTemplatesCache",
      1,
    );

    let optionsHTML = `
            <option value="" disabled selected data-i18n="tpl_select">${t.tpl_select || "-- Выберите шаблон --"}</option>
            <option value="new_template" data-i18n="tpl_new" style="font-weight: bold; color: #2ecc71;">➕ ${t.tpl_new || "Новый шаблон"}</option>
        `;

    const normalizedList = [];
    if (
      result &&
      result.success &&
      Array.isArray(result.templates)
    ) {
      result.templates.forEach((tpl) => {
        if (typeof tpl === "object" && tpl !== null) {
          const tplName = String(tpl.name || "").trim();
          const tplHash = String(tpl.hash || "").trim();
          const tplLogistics = String(tpl.logisticsBlock || "").trim();
          if (!tplName) return;

          normalizedList.push({
            name: tplName,
            hash: tplHash || tplName,
            logisticsBlock: tplLogistics,
          });

          // === ГЛАВНОЕ ИЗМЕНЕНИЕ: value теперь берет хэш (с экранированием от XSS) ===
          const optValue = window.escapeHtml(tplHash ? tplHash : tplName);
          const safeTplName = window.escapeHtml(tplName);
          const safeLogistics = window.escapeHtml(tplLogistics);
          optionsHTML += `<option value="${optValue}" data-hash="${optValue}" data-name="${safeTplName}" data-logistics="${safeLogistics}">${safeTplName}</option>`;
        } else if (tpl) {
          const tplName = String(tpl).trim();
          if (!tplName) return;
          normalizedList.push({ name: tplName, hash: tplName, logisticsBlock: "" });
          const safeTpl = window.escapeHtml(tplName);
          optionsHTML += `<option value="${safeTpl}" data-name="${safeTpl}">${safeTpl}</option>`;
        }
      });
      window.kaspiTemplatesList = normalizedList;
      window.kaspiTemplatesLoaded = true;
    } else if (!result || !result.success) {
      throw new Error("Пустой ответ или ошибка от сервера/кэша");
    }

    if (select) {
      select.innerHTML = optionsHTML;
      if (prevSelectedValue) {
        const stillExists = Array.from(select.options).some(
          (opt) => opt.value === prevSelectedValue,
        );
        if (stillExists) {
          select.value = prevSelectedValue;
        } else if (
          window.currentImportMode === "market" &&
          typeof window.setUploadButtonState === "function"
        ) {
          window.setUploadButtonState(
            false,
            "tpl_select_list",
            t.tpl_select_list || "Выберите шаблон из списка",
            "🔒",
          );
        }
      }
    }
  } catch (error) {
    console.error("Ошибка загрузки списка шаблонов:", error);
    if (select) {
      select.innerHTML = `
            <option value="" disabled selected data-i18n="loading_error">${t.loading_error || "-- Ошибка загрузки --"}</option>
            <option value="new_template" data-i18n="tpl_new" style="font-weight: bold; color: #2ecc71;">➕ ${t.tpl_new || "Новый шаблон"}</option>
        `;
    }
  } finally {
    if (select) select.disabled = false;
    if (typeof window.renderKaspiManagerList === "function") {
      window.renderKaspiManagerList(false);
    }
    if (
      typeof applyLanguage === "function" &&
      typeof currentLang !== "undefined"
    )
      applyLanguage(currentLang);
    if (!isSilent && typeof window.hideLoading === "function")
      window.hideLoading();
  }
};
// === АВТОРАСШИРЕНИЕ ФИЛЬТРОВ ЗАГРУЗКИ ФАЙЛОВ ===
document.addEventListener("DOMContentLoaded", () => {
  const fileInputs = [
    "kaspi-template-file",
    "kaspi-template-update-file",
    "templateFileInput",
  ];
  fileInputs.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.setAttribute("accept", ".xlsx, .xls, .xlsm, .xml");
  });
});

// === ЕДИНОЕ АВТОВЫДЕЛЕНИЕ ЧИСЛОВЫХ ПОЛЕЙ ПРИ ТАПЕ / ФОКУСЕ (v6.0.80) ===
(function initGlobalNumericAutoSelect_() {
  if (window._tcNumericAutoSelectBound) return;
  window._tcNumericAutoSelectBound = true;

  let lastFocusedEl = null;
  let lastFocusTs = 0;

  const isNumericInput = (el) => {
    if (!el || el.tagName !== "INPUT") return false;
    if (el.disabled || el.readOnly) return false;
    const type = String(el.getAttribute("type") || el.type || "text").toLowerCase();
    const im = String(el.getAttribute("inputmode") || "").toLowerCase();
    if (
      im === "none" ||
      type === "password" ||
      type === "search" ||
      type === "date" ||
      type === "datetime-local" ||
      type === "time" ||
      type === "hidden" ||
      type === "checkbox" ||
      type === "radio"
    ) {
      return false;
    }
    return type === "number" || im === "numeric" || im === "decimal";
  };

  const selectAllValue = (el) => {
    if (!el || document.activeElement !== el) return;
    const val = String(el.value || "");
    if (!val) return;
    try {
      if (typeof el.setSelectionRange === "function") {
        el.setSelectionRange(0, val.length);
        return;
      }
    } catch (_) {}
    try {
      if (typeof el.select === "function") {
        el.select();
      }
    } catch (_) {}
  };

  document.addEventListener(
    "focusin",
    (e) => {
      const target = e && e.target;
      if (!isNumericInput(target)) {
        lastFocusedEl = null;
        return;
      }
      lastFocusedEl = target;
      lastFocusTs = Date.now();
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => selectAllValue(target));
      }
      setTimeout(() => selectAllValue(target), 0);
    },
    true,
  );

  // Гасим первый mouseup сразу после focus, чтобы отпускание пальца/мыши не сбрасывало выделение
  document.addEventListener(
    "mouseup",
    (e) => {
      if (
        lastFocusedEl &&
        e &&
        e.target === lastFocusedEl &&
        Date.now() - lastFocusTs < 500
      ) {
        e.preventDefault();
        lastFocusedEl = null;
      }
    },
    true,
  );
})();
