// Файл глобальных настроек (config.js)

const APP_VERSION = "6.0.64"; // Меняйте версию только здесь

// 1. Ссылки на роутер и шлюз (единые для всех арендаторов)
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyOp6fzexVQwUHVNmL50hF62pz20TW9nNoTL1SKyBEVGb095SVh_h6kNdyOIaMdroyW/exec"; 
const GATEWAY_URL = APPS_SCRIPT_URL; // <-- Теперь они одинаковые!

// 2. Ключ авторизации Google
const GOOGLE_CLIENT_ID = "1071015264018-s100se0ek42af15rm9vhq260b3lr7qer.apps.googleusercontent.com";

// === 3. УСТАНОВЩИК (POS INSTALLER) ===
// Ссылки шаблонов (TEMPLATE_TRADE_URL, TEMPLATE_CONFIG_URL) и ADMIN_EMAIL
// хранятся централизованно в POS Master Control -> Settings и выдаются Установщику динамически.
// URL деплоя standalone Web App «POS Installer (Test)» (подставьте URL вида https://script.google.com/macros/s/.../exec после публикации)
const INSTALLER_URL = "https://script.google.com/macros/s/AKfycbzDY5T5yhNE9WByUMn0gimiIjfvrD2xaNTWDwbYcvYH0OzKlYbB3AyaIIxoBMNwZQAb/exec";

// === 4. СПРАВОЧНЫЕ МАТЕРИАЛЫ ===
// Базовый URL контекстной справки и расширяемый словарь ссылок
const HELP_BASE_URL = "https://tc-hub.cc/help/";
const HELP_LINKS = {
  // Ссылки на общее руководство пользователя POS (используются в Настройках)
  ru: "index-ru.html",
  kz: "index-kz.html",
  // Контекстная справка по разделам
  income: { ru: "income-ru.html", kz: "income-kz.html" },
  kaspi: { ru: "kaspi-ru.html", kz: "kaspi-kz.html" },
  kaspi_reserve: {
    ru: "kaspi-ru.html#block-reserve",
    kz: "kaspi-kz.html#block-reserve",
  },
  reports: {
    ru: HELP_BASE_URL + "reports-ru.html",
    kz: HELP_BASE_URL + "reports-kz.html",
  },
  database: {
    ru: HELP_BASE_URL + "database-ru.html",
    kz: HELP_BASE_URL + "database-kz.html",
  },
};

// Динамически берем ключ из памяти телефона (он сохраняется туда после логина через Google)
let CLIENT_API_KEY = "";
try {
  CLIENT_API_KEY = localStorage.getItem('CLIENT_API_KEY') || "";
} catch (e) {
  CLIENT_API_KEY = "";
}