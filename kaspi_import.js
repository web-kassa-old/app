// --- МОДУЛЬ УМНОЙ ПРИЕМКИ (ИНВОЙСЫ) ---selectImportMode
window.parsedInvoiceData = [];
window.invoiceGroups = {};

// Обработчик загрузки нового шаблона Kaspi при выборе "Новый шаблон" и автовыбора KZT для Initial_Stock
document.addEventListener("change", function (e) {
  if (!e.target) return;
  if (e.target.id === "kaspiTemplateSelect") {
    if (e.target.value === "new") {
      const modal = document.getElementById("newTemplateModal");
      if (modal) modal.style.display = "flex";
      e.target.value = ""; // Сбрасываем, чтобы можно было выбрать снова
    }
    return;
  }
  if (e.target.id === "invoiceFileInput") {
    const pickedFile =
      e.target.files && e.target.files.length > 0 ? e.target.files[0] : null;
    const isInitialByFile = Boolean(
      pickedFile && isInitialStockUpload(pickedFile.name, ""),
    );
    window.mapper2State = window.mapper2State || {};
    window.mapper2State.isInitialStock = isInitialByFile;
    if (isInitialByFile) {
      selectCurrency("KZT");
    }
  }
});

// Принудительный сброс flex-каркаса, инлайн-стилей высоты/overflow и scrollTop у Маппера-2 (для iOS Safari)
window.resetMapper2ModalLayout = function (options = {}) {
  const shouldResetScroll = options.resetScroll !== false;

  const incomeModal = document.getElementById("income-modal");
  const modalCard = document.getElementById("incomeModalCard");
  const tabImport = document.getElementById("tab-import");
  const tabNew = document.getElementById("tab-new-product");
  const mapper2Area = document.getElementById("mapper2Area");
  const cardsContainer = document.getElementById("mapper2CardsContainer");

  const clearTempBoxStyles = (el) => {
    if (!el) return;
    el.style.height = "";
    el.style.maxHeight = "";
    el.style.minHeight = "";
    el.style.overflow = "";
    el.style.overflowY = "";
    el.style.marginTop = "";
  };

  if (incomeModal && incomeModal.style.display && incomeModal.style.display !== "none") {
    incomeModal.style.display = "flex";
  }
  clearTempBoxStyles(modalCard);
  if (modalCard) modalCard.style.display = "flex";

  clearTempBoxStyles(tabImport);
  if (tabImport && (!tabNew || tabNew.style.display === "none" || !tabNew.style.display)) {
    tabImport.style.display = "flex";
  }

  clearTempBoxStyles(mapper2Area);
  clearTempBoxStyles(cardsContainer);

  if (shouldResetScroll && cardsContainer) {
    cardsContainer.scrollTop = 0;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (cardsContainer) cardsContainer.scrollTop = 0;
      });
    }
  }
};

window.syncIncomeModalHeader = function (isExport) {
  const iconEl = document.getElementById("incomeModalTitleIcon");
  const textEl = document.getElementById("incomeModalTitleText");
  const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
  const dict =
    typeof translations !== "undefined"
      ? translations[lang] || translations["ru"] || {}
      : {};
  if (isExport) {
    if (iconEl) iconEl.textContent = "📤";
    if (textEl) {
      textEl.setAttribute("data-i18n", "modal_export_title");
      textEl.textContent = dict.modal_export_title || "ВЫГРУЗКА В KASPI";
    }
  } else {
    if (iconEl) iconEl.textContent = "📦";
    if (textEl) {
      textEl.setAttribute("data-i18n", "modal_income_title");
      textEl.textContent = dict.modal_income_title || "ПРИЕМКА ТОВАРА";
    }
  }
};

function isInitialStockUpload(fileName, sheetName) {
  return (
    String(sheetName || "").trim().toLowerCase() === "initial_stock" ||
    /^initial_stock/i.test(String(fileName || "").trim())
  );
}

function toggleIncomeModule() {
  const modal = document.getElementById("income-modal");

  // === ОЧИСТКА ПАМЯТИ МАТРЕШКИ И СБРОС РЕЖИМОВ ===
  window.mapper2State = window.mapper2State || {};
  window.mapper2State.history = [];
  window.mapper2State.colMap = {}; // Очищаем маппинг колонок
  window.mapper2State.clearedKeys = {};
  window.mapper2State.smartRulesApplied = false;
  window.mapper2State.memorySplitsLoaded = false;
  window.mapper2State.appliedTemplateHash = null;
  window.mapper2State.logisticsBlock = "";
  window.mapper2State.logisticsBlockTouched = false;
  window.mapper2State.isInitialStock = false;
  window.mapper2State.workbookSheets = null;
  window.mapper2State.activeSheetIdx = 0;
  window.mapper2State.layoutConfig = null;
  window.mapper2State.layoutStructureKey = "";
  window.mapper2State.compositeColHints = {};
  window.mapper2State.compositeTargetSysKeys = {};
  window.mapper2State.columnTagHints = {};
  window._isProcessingInvoiceFile = false;
  window._isLayoutPreviewOpen = false;
  if (typeof window._activeLayoutPreviewCancel === "function") {
    try {
      window._activeLayoutPreviewCancel();
    } catch (_) {}
  }

  // 🔥 ЖЕСТКИЙ СБРОС: Включаем режим ОБЫЧНОЙ ПРИЕМКИ
  window.isKaspiExportMode = false;
  window.currentExportHash = null;
  window.currentExportContext = null;
  window.kaspiExportItems = [];
  window.currentImportFileName = "";
  window._exportPreviewSearch = "";
  window.syncIncomeModalHeader(false);

  if (modal.style.display === "none" || modal.style.display === "") {
    // Принудительно включаем Шаг 1 перед открытием (true означает, что шаг не пишется в историю дублем)
    if (typeof window.navigateIncomeStep === "function") {
      window.navigateIncomeStep(1, true);
    }
    const intLogSelect = document.getElementById("internalLogisticsSelect");
    if (intLogSelect && typeof window.populateLogisticsSelect === "function") {
      window.populateLogisticsSelect(intLogSelect, "");
    }
    modal.style.display = "flex";
    if (typeof window.resetMapper2ModalLayout === "function") {
      window.resetMapper2ModalLayout({ resetScroll: true });
    }
  } else {
    modal.style.display = "none";
    if (typeof window.closeSheet === "function") {
      window.closeSheet();
    }
    if (typeof window.closeNtCategoryDropdown === "function") {
      window.closeNtCategoryDropdown();
    }
    const ntNumpad = document.getElementById("nt-custom-numpad");
    if (ntNumpad) ntNumpad.style.display = "none";
  }
}

// 🔥 Универсальная функция получения семантической подсказки для шапки (чистые данные без HTML)
window.getColumnHeaderHint = function (header) {
  if (!header) return null;
  let activeDict = {};

  const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
  const tr =
    typeof translations !== "undefined" && translations[lang]
      ? translations[lang]
      : typeof translations !== "undefined"
        ? translations["ru"] || {}
        : {};

  // 1. Поиск по таблице синонимов
  if (typeof invoiceSynonyms !== "undefined" && invoiceSynonyms) {
    for (let key in invoiceSynonyms) {
      let val = invoiceSynonyms[key];
      activeDict[key] = Array.isArray(val)
        ? [...val]
        : String(val)
            .split(",")
            .map((s) => s.trim());
    }
  }

  if (window.mapper2State && window.mapper2State.dictValues) {
    for (let key in window.mapper2State.dictValues) {
      let savedVal = window.mapper2State.dictValues[key];
      let savedArr = Array.isArray(savedVal)
        ? savedVal
        : String(savedVal)
            .split(",")
            .map((s) => s.trim());
      activeDict[key] = activeDict[key]
        ? [...new Set([...activeDict[key], ...savedArr])]
        : savedArr;
    }
  }

  if (Object.keys(activeDict).length > 0) {
    let cleanHeader = String(header).toLowerCase().replace(/\s+/g, "");
    let matchedKey = null;

    for (let key in activeDict) {
      let isMatch = activeDict[key].some((syn) => {
        let cleanSyn = String(syn).toLowerCase().replace(/\s+/g, "");
        return cleanSyn && cleanHeader === cleanSyn;
      });

      if (isMatch) {
        matchedKey = key;
        break;
      }
    }

    if (matchedKey && matchedKey !== header) {
      const baseHintMeta = {
        barcode: { key: "col_hint_barcode", fallback: "Артикул / Штрихкод" },
        id: { key: "col_hint_id", fallback: "Артикул / Код" },
        code: { key: "col_hint_id", fallback: "Артикул / Код" },
        name: { key: "col_hint_name", fallback: "Наименование" },
        brand: { key: "col_hint_brand", fallback: "Бренд" },
        qty: { key: "col_hint_qty", fallback: "Количество" },
        price: { key: "col_hint_price", fallback: "Цена продажи" },
        cost: { key: "col_hint_cost", fallback: "Цена закупа" },
        category: { key: "col_hint_category", fallback: "Категория" },
        size: { key: "col_hint_size", fallback: "Размер / Габариты" },
      };

      const meta = baseHintMeta[matchedKey];
      if (meta) {
        return {
          i18nKey: meta.key,
          label: tr[meta.key] || meta.fallback,
        };
      }

      const lowerMatched = String(matchedKey).toLowerCase().trim();
      if (tr[lowerMatched]) {
        return {
          i18nKey: lowerMatched,
          label: tr[lowerMatched],
        };
      }

      return {
        i18nKey: null,
        label:
          String(matchedKey).charAt(0).toUpperCase() +
          String(matchedKey).slice(1),
      };
    }
  }

  // 2. РЕЗЕРВНЫЙ ПОИСК по словарю интерфейса
  const rawColName = String(header).toLowerCase().trim();
  if (tr[rawColName]) {
    return {
      i18nKey: rawColName,
      label: tr[rawColName],
    };
  }

  return null;
};

// 🔥 Универсальная функция перевода шапок (возвращает чистую строку без HTML)
window.translateColumnHeader = function (header) {
  if (!header) return "";
  const hint = window.getColumnHeaderHint(header);
  if (hint && hint.label) {
    return `${header} (${hint.label})`;
  }
  return String(header);
};

window.showComplexColumnSelector = function (headers, rows, templateData) {
  const existingOverlay = document.getElementById("complexColsOverlay");
  if (existingOverlay && existingOverlay.parentNode) {
    existingOverlay.parentNode.removeChild(existingOverlay);
  }

  const tr = getSheetPreviewTranslator();

  const overlay = document.createElement("div");
  overlay.className = "complex-overlay";
  overlay.id = "complexColsOverlay";

  const modal = document.createElement("div");
  modal.className = "complex-modal";

  // Умный поиск примера по ЧИСТЫМ строкам
  const getComplexExample = (colIdx) => {
    let bestVal = "";
    let maxScore = -1;

    for (let i = 0; i < rows.length; i++) {
      if (!rows[i]) continue;
      let val = String(rows[i][colIdx] || "").trim();
      if (!val) continue;

      let score = 0;
      // Ищем реальные признаки сложных параметров
      if (/[\/\\]/.test(val)) score += 50; // Слэши - главный маркер
      if (/[xXхХ*]/.test(val)) score += 40; // Габариты
      if (/[a-zA-Zа-яА-Я]/.test(val) && /[0-9]/.test(val)) score += 30; // Буквы + Цифры
      if (/\s/.test(val)) score += 20; // Пробелы
      score += val.length;

      if (score > maxScore) {
        maxScore = score;
        bestVal = val;
      }
    }
    return bestVal;
  };

  const titleEl = document.createElement("h3");
  titleEl.className = "complex-title";
  titleEl.setAttribute("data-i18n", "complex_title");
  titleEl.textContent = tr("complex_title");

  const descEl = document.createElement("p");
  descEl.className = "complex-desc";
  descEl.setAttribute("data-i18n", "complex_desc");
  descEl.textContent = tr("complex_desc");

  modal.appendChild(titleEl);
  modal.appendChild(descEl);

  const listEl = document.createElement("div");
  listEl.className = "complex-list";

  headers.forEach((header, idx) => {
    const originalName = header || `${tr("col_prefix")} ${idx + 1}`;
    const hint = window.getColumnHeaderHint(originalName);

    const labelEl = document.createElement("label");
    labelEl.className = "complex-label";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.className = "complex-col-cb";
    cb.value = originalName;

    const contentDiv = document.createElement("div");
    contentDiv.style.flex = "1";

    const nameDiv = document.createElement("div");
    nameDiv.className = "complex-name";
    nameDiv.textContent = originalName;

    if (hint && hint.label) {
      const hintWrap = document.createElement("span");
      hintWrap.className = "col-header-hint";
      hintWrap.appendChild(document.createTextNode(" ("));
      const hintInner = document.createElement("span");
      if (hint.i18nKey) {
        hintInner.setAttribute("data-i18n", hint.i18nKey);
      }
      hintInner.textContent = hint.label;
      hintWrap.appendChild(hintInner);
      hintWrap.appendChild(document.createTextNode(")"));
      nameDiv.appendChild(hintWrap);
    }

    contentDiv.appendChild(nameDiv);

    let sampleVal = getComplexExample(idx);
    if (sampleVal.length > 40) sampleVal = sampleVal.substring(0, 40) + "...";

    const exampleDiv = document.createElement("div");
    exampleDiv.className = "complex-example";

    if (sampleVal) {
      const exLabel = document.createElement("span");
      exLabel.setAttribute("data-i18n", "complex_example");
      exLabel.textContent = tr("complex_example");

      const exTag = document.createElement("span");
      exTag.className = "complex-tag";
      exTag.textContent = sampleVal;

      exampleDiv.appendChild(exLabel);
      exampleDiv.appendChild(document.createTextNode(" "));
      exampleDiv.appendChild(exTag);
    } else {
      exampleDiv.style.opacity = "0.5";
      exampleDiv.setAttribute("data-i18n", "complex_empty");
      exampleDiv.textContent = tr("complex_empty");
    }

    contentDiv.appendChild(exampleDiv);
    labelEl.appendChild(cb);
    labelEl.appendChild(contentDiv);
    listEl.appendChild(labelEl);
  });

  modal.appendChild(listEl);

  const actionsDiv = document.createElement("div");
  actionsDiv.className = "complex-actions";

  const backBtn = document.createElement("button");
  backBtn.type = "button";
  backBtn.id = "btnComplexBack";
  backBtn.className = "complex-btn";
  backBtn.style.background = "var(--bg-card)";
  backBtn.style.color = "var(--text-main)";
  backBtn.style.border = "1px solid var(--border-main)";
  const backArrowSpan = document.createElement("span");
  backArrowSpan.textContent = "← ";
  const backLblSpan = document.createElement("span");
  backLblSpan.setAttribute("data-i18n", "layout_btn_back_to_markup");
  backLblSpan.textContent = tr("layout_btn_back_to_markup") || "Разметка таблицы";
  backBtn.appendChild(backArrowSpan);
  backBtn.appendChild(backLblSpan);

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.id = "btnComplexNext";
  nextBtn.className = "complex-btn";
  nextBtn.setAttribute("data-i18n", "btn_next");
  nextBtn.textContent = tr("btn_next");

  actionsDiv.appendChild(backBtn);
  actionsDiv.appendChild(nextBtn);
  modal.appendChild(actionsDiv);

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  if (typeof window.applyLanguage === "function") {
    window.applyLanguage();
  }

  // Обработчик кнопки НАЗАД — возврат к интерактивной разметке таблицы
  backBtn.addEventListener("click", () => {
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    if (
      typeof window.reopenInvoiceLayoutPreview === "function" &&
      window.mapper2State &&
      Array.isArray(window.mapper2State.workbookSheets) &&
      window.mapper2State.workbookSheets.length > 0
    ) {
      window.reopenInvoiceLayoutPreview("complex");
    } else if (typeof window.navigateIncomeStep === "function") {
      window.navigateIncomeStep(1);
    }
  });

  // Обработчик кнопки ДАЛЕЕ
  nextBtn.addEventListener("click", () => {
    const checkboxes = modal.querySelectorAll(".complex-col-cb:checked");
    const selected = Array.from(checkboxes).map((cb) => cb.value);

    window.complexColumnsToTokenize = selected;
    window.mapper2State.lastComplexColumns = selected;

    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);

    if (selected.length > 0) {
      window.navigateIncomeStep("smart");
      if (typeof window.renderSmartMapper === "function")
        window.renderSmartMapper();
      else if (typeof window.initSmartMapper === "function")
        window.initSmartMapper();
    } else {
      window.navigateIncomeStep(2);
      if (typeof window.renderMapper2Cards === "function")
        window.renderMapper2Cards(templateData);
    }
  });
};

// 1. ЧТЕНИЕ ФАЙЛА И ПОИСК ТАБЛИЦЫ
// 🔥 Вспомогательная функция автоопределения номера накладной (Doc_No) из шапки Excel
function extractInvoiceDocNo(rows, dict) {
  if (!Array.isArray(rows) || rows.length === 0) return "";

  const escapeRegex = (str) =>
    String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const isEmptyOrJunk = (raw) => {
    const s = String(raw ?? "").trim();
    if (!s) return true;
    return /^[""'«»`\-—–_.:;#№\/\s]+$/.test(s);
  };

  const DOC_TITLE_REGEX =
    /^(?:COMMERCIAL\s+INVOICE|PROFORMA\s+INVOICE|TAX\s+INVOICE|FINAL\s+INVOICE|SALES\s+INVOICE|INVOICE|PACKING\s+LIST|CONTRACT|SALES\s+CONTRACT|НАКЛАДНАЯ|ТОВАРНАЯ\s+НАКЛАДНАЯ|СЧ[ЕЁ]Т[-\s]?ФАКТУРА|ИНВОЙС|ДОГОВОР|КОНТРАКТ)$/i;

  const SERVICE_LABEL_REGEX =
    /^(?:(?:inv(?:oice)?\.?|doc(?:ument)?\.?|contract|issue|shipment)?\s*date|дата(?:\s+(?:документа|накладной|инвойса))?|(?:our\s+|your\s+)?ref(?:erence)?\.?\s*(?:no\.?|№|#)?|order\s*(?:no\.?|№|#)|p\/?o\s*(?:no\.?|№|#)|b\/?l\s*(?:no\.?|№|#)|awb\s*(?:no\.?|№|#)|container\s*(?:no\.?|№|#)|seal\s*(?:no\.?|№|#)|(?:invoice|inv\.?|doc(?:ument)?\.?|contract)\s*(?:no\.?|number|№|#)|buyer|consignee|seller|shipper|supplier|vendor|notify|messrs|issuer|attn|tel(?:ephone)?|fax|e-?mail|address|bank|swift|iban|account|currency|payment|terms|incoterms|port\s+of\b|loading|discharge|destination|origin|country|page|total|amount|qty|quantity|description|unit\s+price|поставщик|покупатель|грузополучатель|грузоотправитель|получатель|отправитель|договор|контракт|накладная|сч[её]т[-\s]?фактура|инн|бин|иин|кпп|бик|иик|адрес|тел(?:ефон)?|валюта|итого|всего|основание|склад)(?=$|[\s:.№#])/i;

  const isOtherServiceLabel = (raw) => {
    const s = String(raw ?? "").trim().replace(/\s+/g, " ");
    if (!s) return false;
    return SERVICE_LABEL_REGEX.test(s);
  };

  const cleanAndValidateDocNo = (raw, trimDateTail = false) => {
    let val = String(raw ?? "").trim();
    if (!val || isEmptyOrJunk(val)) return null;

    if (trimDateTail) {
      val = val.replace(
        /(?:^|\s+[\(\[]?\s*|[\(\[]\s*)(?:от|дата|date|dated)(?=$|[\s:.,;\-\/0-9]).*$/i,
        "",
      );
    }

    // Убираем внешние кавычки и ведущие/хвостовые разделители
    val = val
      .replace(/^[\s"'«»`]+|[\s"'«»`]+$/g, "")
      .replace(/^[:.#№\-—–\s]+/, "")
      .replace(/^[\s"'«»`]+|[\s"'«»`]+$/g, "")
      .replace(/[,;:\s]+$/, "")
      .trim();

    if (!val || val.length > 80 || isEmptyOrJunk(val)) return null;

    const lower = val.toLowerCase();
    if (
      lower === "unknown" ||
      lower === "n/a" ||
      lower === "none" ||
      lower === "null" ||
      lower === "нет"
    ) {
      return null;
    }

    const normalizedSpaces = val.replace(/\s+/g, " ");
    if (DOC_TITLE_REGEX.test(normalizedSpaces)) return null;

    // Кандидат обязан содержать хотя бы одну цифру
    if (!/\d/.test(val)) return null;

    return val;
  };

  // Приоритет 1: явные метки номера накладной / инвойса / документа
  const primaryPatterns = [
    /(?:^|[\s,;|(\[])(?:invoice|inv\.?)\s*(?:no\.?|number|№|#)(?=$|[\s:.\-\/№#0-9"'«»])/i,
    /(?:^|[\s,;|(\[])(?:товарная\s+)?накладная\s*(?:№|#|no\.?)(?=$|[\s:.\-\/№#0-9"'«»])/i,
    /(?:^|[\s,;|(\[])сч[её]т[-\s]?фактура\s*(?:№|#|no\.?)(?=$|[\s:.\-\/№#0-9"'«»])/i,
    /(?:^|[\s,;|(\[])номер\s+(?:накладной|документа|инвойса)(?=$|[\s:.\-\/№#0-9"'«»])/i,
    /(?:^|[\s,;|(\[])(?:№|#)\s*(?:накл(?:адной|\.)?|док(?:умента|\.)?|инвойса)(?=$|[\s:.\-\/№#0-9"'«»])/i,
    /(?:^|[\s,;|(\[])инвойс\s*(?:№|#|no\.?)(?=$|[\s:.\-\/№#0-9"'«»])/i,
    /(?:^|[\s,;|(\[])(?:doc\.?|document)\s*(?:no\.?|number|№|#)(?=$|[\s:.\-\/№#0-9"'«»])/i,
  ];

  // Добавляем безопасные явные синонимы из пользовательского словаря (исключая широкие слова)
  const unsafeGenericSyns = new Set([
    "invoice",
    "inv",
    "doc",
    "document",
    "инвойс",
    "накладная",
    "счет",
    "счёт",
    "счет-фактура",
    "счёт-фактура",
    "номер",
    "no",
    "№",
    "#",
    "contract",
    "contractno",
    "договор",
    "контракт",
    "ref",
    "refno",
    "date",
    "дата",
  ]);
  const rawDictSyns = []
    .concat(
      (dict && dict["Номер накладной"]) || [],
      (dict && dict["invoice_no"]) || [],
    )
    .flatMap((v) => (Array.isArray(v) ? v : String(v || "").split(",")))
    .map((s) => String(s || "").trim())
    .filter(Boolean);

  for (const syn of rawDictSyns) {
    const compact = syn.toLowerCase().replace(/[\s.:№#\-]+/g, "");
    if (!compact || unsafeGenericSyns.has(compact) || compact.length < 4) {
      continue;
    }
    const patternStr = escapeRegex(syn).replace(/\s+/g, "\\s+");
    try {
      primaryPatterns.push(
        new RegExp(
          `(?:^|[\\s,;|(\\[])` +
            patternStr +
            `(?=$|[\\s:.\\-\\/№#0-9"'«»])`,
          "i",
        ),
      );
    } catch (e) {}
  }

  // Приоритет 2 (fallback): номер контракта / договора
  const fallbackPatterns = [
    /(?:^|[\s,;|(\[])(?:sales\s+)?contract\s*(?:no\.?|number|№|#)(?=$|[\s:.\-\/№#0-9"'«»])/i,
    /(?:^|[\s,;|(\[])(?:договор|контракт)\s*(?:№|#|no\.?)(?=$|[\s:.\-\/№#0-9"'«»])/i,
  ];

  const maxRows = Math.min(20, rows.length);

  const searchByPatterns = (patterns) => {
    for (let i = 0; i < maxRows; i++) {
      const row = rows[i] || [];
      for (let j = 0; j < row.length; j++) {
        const rawCell = String(row[j] ?? "").trim();
        if (!rawCell || isEmptyOrJunk(rawCell)) continue;

        let matched = null;
        for (const rx of patterns) {
          const m = rawCell.match(rx);
          if (m) {
            matched = m;
            break;
          }
        }
        if (!matched) continue;

        // 1. Пробуем извлечь значение из хвоста той же ячейки после метки
        const tail = rawCell.slice(matched.index + matched[0].length);
        const inlineCandidate = cleanAndValidateDocNo(tail, true);
        if (inlineCandidate) return inlineCandidate;

        // 2. Пропускаем все подряд идущие дубликаты самой метки (от распаковки !merges)
        const normLabel = rawCell.toLowerCase().replace(/\s+/g, " ").trim();
        let k = j + 1;
        while (k < row.length) {
          const nextNorm = String(row[k] ?? "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
          if (nextNorm && nextNorm === normLabel) {
            k++;
          } else {
            break;
          }
        }

        // 3. Проверяем до 3 ячеек вправо, останавливаясь на других служебных метках
        let checked = 0;
        while (k < row.length && checked < 3) {
          const rightRaw = String(row[k] ?? "").trim();
          checked++;
          k++;

          if (isEmptyOrJunk(rightRaw)) continue;
          if (isOtherServiceLabel(rightRaw)) break;

          const rightCandidate = cleanAndValidateDocNo(rightRaw, true);
          if (rightCandidate) return rightCandidate;
        }
      }
    }
    return "";
  };

  return (
    searchByPatterns(primaryPatterns) || searchByPatterns(fallbackPatterns) || ""
  );
}

// === ХЕЛПЕРЫ ДЛЯ БЛОКОВ ЛОГИСТИКИ И ШАБЛОНОВ KASPI ===
window.populateLogisticsSelect = function (selectEl, selectedValue = "") {
  if (!selectEl) return;

  const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
  const tr =
    typeof translations !== "undefined" && translations[lang]
      ? translations[lang]
      : typeof translations !== "undefined"
        ? translations["ru"] || {}
        : {};
  const autoLabel = tr.inc_logistics_auto || "Сборная / Авто";

  let blocks = Array.isArray(window.logisticsBlocks)
    ? window.logisticsBlocks.slice()
    : [];
  if (blocks.length === 0) {
    try {
      const cached = JSON.parse(
        localStorage.getItem("logistics_blocks_cache") || "[]",
      );
      if (Array.isArray(cached) && cached.length > 0) {
        blocks = cached;
        window.logisticsBlocks = cached;
      }
    } catch (e) {}
  }

  const targetVal = String(selectedValue || "").trim();
  if (
    targetVal &&
    !blocks.some((b) => String(b).trim() === targetVal)
  ) {
    blocks.push(targetVal);
  }

  selectEl.innerHTML = "";

  const autoOpt = document.createElement("option");
  autoOpt.value = "";
  autoOpt.setAttribute("data-i18n", "inc_logistics_auto");
  autoOpt.textContent = autoLabel;
  selectEl.appendChild(autoOpt);

  blocks.forEach((blk) => {
    const cleanBlk = String(blk || "").trim();
    if (!cleanBlk) return;
    const opt = document.createElement("option");
    opt.value = cleanBlk; // Строго оригинальное значение из колонки «Главный Блок»
    opt.textContent = cleanBlk;
    selectEl.appendChild(opt);
  });

  selectEl.value = targetVal;
};

window.extractKaspiTemplateCategory = function (valuesData) {
  if (!Array.isArray(valuesData) || valuesData.length < 2) return "";

  const maxHeaderScan = Math.min(3, valuesData.length);
  for (let hRow = 0; hRow < maxHeaderScan; hRow++) {
    const row = valuesData[hRow] || [];
    const catColIdx = row.findIndex(
      (cell) => String(cell || "").trim().toLowerCase() === "category",
    );
    if (catColIdx !== -1) {
      for (let r = hRow + 1; r < valuesData.length; r++) {
        const val = String((valuesData[r] && valuesData[r][catColIdx]) || "").trim();
        if (val) return val;
      }
    }
  }
  return "";
};

window.suggestLogisticsBlock = function (kaspiCategory, templateName = "") {
  const blocks = Array.isArray(window.logisticsBlocks)
    ? window.logisticsBlocks
    : [];
  if (blocks.length === 0) return "";

  const searchText = `${String(kaspiCategory || "")} ${String(templateName || "")}`
    .toLowerCase()
    .trim();
  if (!searchText) return "";

  const escapeRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const hasWordMatch = (text, word) => {
    const clean = String(word || "").trim().toLowerCase();
    if (!clean || clean.length <= 2) return false;
    try {
      const rx = new RegExp(
        `(?:^|[^a-zа-яё0-9])${escapeRx(clean)}(?=$|[^a-zа-яё0-9])`,
        "i",
      );
      return rx.test(text);
    } catch (e) {
      return false;
    }
  };

  // 1. Прямое совпадение с названием блока (по границам слов)
  for (let i = 0; i < blocks.length; i++) {
    const blk = String(blocks[i] || "").trim();
    if (blk && hasWordMatch(searchText, blk)) {
      return blk;
    }
  }

  // 2. Базовые англоязычные правила tire/tyre -> Шины, rim/wheel -> Диски
  const findBlockByRu = (ruWord) =>
    blocks.find((b) => String(b || "").trim().toLowerCase() === ruWord) ||
    blocks.find((b) => hasWordMatch(String(b || "").toLowerCase(), ruWord)) ||
    "";

  const tireKeywords = ["tire", "tires", "tyre", "tyres"];
  if (tireKeywords.some((kw) => hasWordMatch(searchText, kw))) {
    const tireBlock = findBlockByRu("шины");
    if (tireBlock) return tireBlock;
  }

  const rimKeywords = ["rim", "rims", "wheel", "wheels"];
  if (rimKeywords.some((kw) => hasWordMatch(searchText, kw))) {
    const rimBlock = findBlockByRu("диски");
    if (rimBlock) return rimBlock;
  }

  // 3. Совпадение по маркерам Logistics (только >2 символов, по границам слов)
  const markersMap =
    window.logisticsBlockMarkers &&
    typeof window.logisticsBlockMarkers === "object"
      ? window.logisticsBlockMarkers
      : {};
  let bestBlock = "";
  let bestScore = 0;

  blocks.forEach((blk) => {
    const cleanBlk = String(blk || "").trim();
    const markers = markersMap[cleanBlk];
    if (!Array.isArray(markers) || markers.length === 0) return;

    let score = 0;
    markers.forEach((m) => {
      const cleanM = String(m || "").trim().toLowerCase();
      if (!cleanM || cleanM === "default" || cleanM === "all" || cleanM.length <= 2) {
        return;
      }
      if (hasWordMatch(searchText, cleanM)) {
        score += cleanM.length;
      }
    });

    if (score > bestScore) {
      bestScore = score;
      bestBlock = cleanBlk;
    }
  });

  return bestBlock;
};

// 🔥 Вспомогательная функция автоопределения поставщика (Supplier) из шапки Excel
function extractInvoiceSupplier(rows, dict) {
  if (!Array.isArray(rows) || rows.length === 0) return "";

  const escapeRegex = (str) =>
    String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const isEmptyOrJunk = (raw) => {
    const s = String(raw ?? "").trim();
    if (!s) return true;
    return /^[""'«»`\-—–_.:;#№\/\s]+$/.test(s);
  };

  const BUYER_MARKER_RX =
    /(?:^|[\s,;|(\[])(?:buyer|the\s+buyer|consignee|consigne|purchaser|importer|bill\s+to|ship\s+to|notify\s+party|messrs|покупатель|грузополучатель|получатель|плательщик)(?=$|[\s:.\-\/№#"'«»])/i;

  const DOC_TITLE_RX =
    /^(?:COMMERCIAL\s+INVOICE|PROFORMA\s+INVOICE|TAX\s+INVOICE|FINAL\s+INVOICE|SALES\s+INVOICE|INVOICE|PACKING\s+LIST|SALES\s+CONTRACT|CONTRACT|НАКЛАДНАЯ|ТОВАРНАЯ\s+НАКЛАДНАЯ|РАСХОДНАЯ\s+НАКЛАДНАЯ|СЧ[ЕЁ]Т[-\s]?ФАКТУРА|СЧ[ЕЁ]Т\s+НА\s+ОПЛАТУ|ИНВОЙС|ДОГОВОР|КОНТРАКТ|СПЕЦИФИКАЦИЯ)(?:$|[\s#:№.\-0-9])/i;

  const SERVICE_STOP_RX =
    /^(?:(?:invoice|inv\.?|doc(?:ument)?\.?|contract|order|p\/?o|b\/?l|awb|container|seal|ref(?:erence)?)\s*(?:no\.?|number|№|#|date)|date|dated|дата|tel(?:ephone)?|fax|phone|mobile|e-?mail|web|website|www\.|http|add(?:r|ress)?|адрес|тел(?:ефон)?|факс|bank|swift|iban|beneficiary|account|a\/c|бин|иин|инн|кпп|бик|иик|р\/с|к\/с|currency|payment|terms|incoterms|port\s+of|loading|discharge|destination|origin|country|page|total|amount|qty|quantity|description|unit\s+price|валюта|итого|всего)(?=$|[\s:.№#\/\-])/i;

  const ADDRESS_OR_BANK_RX =
    /(?:^|[\s,;|])(?:add(?:r|ress)?\s*:|tel(?:ephone)?\s*:|fax\s*:|phone\s*:|mob(?:ile)?\s*:|e-?mail\s*:|www\.|https?:\/\/|@|bank\s*(?:name|details|address|account)|swift\s*(?:code)?|iban\b|beneficiary\b|a\/c\s*(?:no\.?)?|account\s*(?:no\.?|number)|(?:инн|бин|иин|кпп|бик|иик|р\/с|к\/с|тел\.?|факс|адрес)\s*[:№]?)(?=$|[\s:.\-\/0-9a-zа-яё])/i;

  const LEGAL_ENTITY_RX =
    /(?:^|[\s,.;"'«»(\[])(?:co\.?\s*,?\s*(?:limited|ltd\.?)|limited|ltd\.?|l\.l\.c\.?|llc|llp|inc\.?|corp\.?|corporation|gmbh|s\.a\.?|s\.r\.l\.?|b\.v\.?|pte\.?\s*ltd\.?|plc|тоо|ип|ооо|ао|зао|пао|оао|жшс|қж|кх|чп)(?=$|[\s,.;"'«»)\]])/i;

  const cleanSupplierCandidate = (raw, requireLegalEntity = false) => {
    let val = String(raw ?? "")
      .replace(/[\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!val || isEmptyOrJunk(val)) return null;

    // Убираем внешние кавычки и ведущие разделители
    val = val
      .replace(/^[:\-—–.\s]+/, "")
      .replace(/^["'«»`]+|["'«»`]+$/g, "")
      .replace(/[,;:\s]+$/, "")
      .trim();

    if (!val || val.length < 2 || val.length > 140 || isEmptyOrJunk(val)) {
      return null;
    }

    const lower = val.toLowerCase();
    if (
      lower === "unknown" ||
      lower === "n/a" ||
      lower === "none" ||
      lower === "null" ||
      lower === "нет"
    ) {
      return null;
    }

    if (BUYER_MARKER_RX.test(val)) return null;
    if (DOC_TITLE_RX.test(val)) return null;
    if (SERVICE_STOP_RX.test(val)) return null;

    // Если строка выглядит как адрес/телефон/банк и не содержит признаков юрлица — отбрасываем
    if (ADDRESS_OR_BANK_RX.test(val) && !LEGAL_ENTITY_RX.test(val)) return null;
    // Чистые числа/даты — не поставщик
    if (/^[\d\s.,\/\-:+()]+$/.test(val)) return null;

    if (requireLegalEntity && !LEGAL_ENTITY_RX.test(val)) return null;

    return val;
  };

  // Шаг 1: Явные метки поставщика + словарь dict
  const baseLabels = [
    "the seller",
    "supplier",
    "vendor",
    "seller",
    "shipper",
    "exporter",
    "поставщик",
    "продавец",
    "грузоотправитель",
  ];

  const dictRaw = []
    .concat(
      (dict && dict["Поиск имени поставщика"]) || [],
      (dict && dict["supplier_keywords"]) || [],
      (dict && dict["supplier"]) || [],
      (dict && dict["поставщик"]) || [],
    )
    .flatMap((v) => (Array.isArray(v) ? v : String(v || "").split(",")))
    .map((s) => String(s || "").trim())
    .filter((s) => s.length >= 3);

  const labelPatterns = [];
  const seenLabels = new Set();
  baseLabels.concat(dictRaw).forEach((lbl) => {
    const cleanLbl = String(lbl || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
    if (!cleanLbl || seenLabels.has(cleanLbl)) return;
    if (BUYER_MARKER_RX.test(cleanLbl)) return;
    seenLabels.add(cleanLbl);
    const patternStr = escapeRegex(cleanLbl).replace(/\s+/g, "\\s+");
    try {
      labelPatterns.push(
        new RegExp(
          `(?:^|[\\s,;|(\\[])(?:the\\s+)?${patternStr}(?=$|[\\s:.,;\\-\\/№#"'\u00AB\u00BB])`,
          "i",
        ),
      );
    } catch (e) {}
  });

  const maxLabelRows = Math.min(20, rows.length);
  for (let i = 0; i < maxLabelRows; i++) {
    const row = rows[i] || [];
    for (let j = 0; j < row.length; j++) {
      const rawCell = String(row[j] ?? "")
        .replace(/[\r\n]+/g, " ")
        .trim();
      if (!rawCell || isEmptyOrJunk(rawCell)) continue;
      if (BUYER_MARKER_RX.test(rawCell)) continue;

      let matched = null;
      for (let p = 0; p < labelPatterns.length; p++) {
        const m = rawCell.match(labelPatterns[p]);
        if (m) {
          matched = m;
          break;
        }
      }
      if (!matched) continue;

      // 1а. Пробуем извлечь значение в той же ячейке после метки / двоеточия
      const tail = rawCell.slice(matched.index + matched[0].length);
      if (tail && tail.trim()) {
        // Если после метки идёт текст другой метки (например "Seller / Exporter:"), хвост будет отфильтрован
        const cleanedTail = tail.replace(/^[\s\/\\|]+(?:exporter|shipper|vendor|seller|supplier)?[\s:.\-]*/i, "");
        const inlineCand = cleanSupplierCandidate(cleanedTail, false);
        if (inlineCand) return inlineCand;
      }

      // 1б. Пропускаем подряд идущие дубликаты самой метки от распаковки !merges
      const normLabel = rawCell.toLowerCase().replace(/\s+/g, " ").trim();
      let k = j + 1;
      while (k < row.length) {
        const nextNorm = String(row[k] ?? "")
          .replace(/[\r\n]+/g, " ")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");
        if (nextNorm && nextNorm === normLabel) {
          k++;
        } else {
          break;
        }
      }

      // 1в. Проверяем до 4 ячеек вправо, останавливаясь на BUYER / других служебных метках
      let checked = 0;
      while (k < row.length && checked < 4) {
        const rightRaw = String(row[k] ?? "")
          .replace(/[\r\n]+/g, " ")
          .trim();
        checked++;
        k++;

        if (isEmptyOrJunk(rightRaw)) continue;
        if (BUYER_MARKER_RX.test(rightRaw) || SERVICE_STOP_RX.test(rightRaw)) {
          break;
        }

        const rightCand = cleanSupplierCandidate(rightRaw, false);
        if (rightCand) return rightCand;
      }

      // 1г. Если справа пусто (классический блок "SELLER:\nCOMPANY NAME" в следующей строке того же столбца)
      if (i + 1 < rows.length) {
        const belowRaw = String((rows[i + 1] && rows[i + 1][j]) ?? "")
          .replace(/[\r\n]+/g, " ")
          .trim();
        if (
          belowRaw &&
          belowRaw.toLowerCase().replace(/\s+/g, " ") !== normLabel &&
          !BUYER_MARKER_RX.test(belowRaw) &&
          !SERVICE_STOP_RX.test(belowRaw)
        ) {
          const belowCand = cleanSupplierCandidate(belowRaw, false);
          if (belowCand) return belowCand;
        }
      }
    }
  }

  // Шаг 2 (Fallback для коммерческих инвойсов):
  // Первые 1–3 непустые строки шапки (в пределах первых 5 строк), дедуплицируя объединённые ячейки
  let nonEmptyChecked = 0;
  const maxHeaderRows = Math.min(5, rows.length);

  for (let i = 0; i < maxHeaderRows && nonEmptyChecked < 3; i++) {
    const row = rows[i] || [];
    // Дедуплицируем ячейки строки (защита от распаковки !merges)
    const uniqueCells = [];
    const seenCellNorm = new Set();
    for (let j = 0; j < row.length; j++) {
      const cellText = String(row[j] ?? "")
        .replace(/[\r\n]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!cellText || isEmptyOrJunk(cellText)) continue;
      const norm = cellText.toLowerCase();
      if (seenCellNorm.has(norm)) continue;
      seenCellNorm.add(norm);
      uniqueCells.push(cellText);
    }

    if (uniqueCells.length === 0) continue;
    nonEmptyChecked++;

    const fullRowText = uniqueCells.join(" ");
    if (BUYER_MARKER_RX.test(fullRowText)) continue;

    // Сначала проверяем отдельные уникальные ячейки (на случай если в одной строке слева компания, справа мета)
    for (let c = 0; c < uniqueCells.length; c++) {
      const cellCand = cleanSupplierCandidate(uniqueCells[c], true);
      if (cellCand) return cellCand;
    }

    // Затем проверяем склеенную строку целиком
    if (uniqueCells.length > 1) {
      const rowCand = cleanSupplierCandidate(fullRowText, true);
      if (rowCand) return rowCand;
    }
  }

  return "";
}

function getSheetPreviewTranslator() {
  const lang =
    (typeof currentLang !== "undefined" && currentLang) ||
    window.appCurrentLang ||
    "ru";
  const dict =
    typeof translations !== "undefined" && translations[lang]
      ? translations[lang]
      : typeof translations !== "undefined" && translations.ru
        ? translations.ru
        : {};
  const fallbackDict =
    typeof translations !== "undefined" && translations.ru
      ? translations.ru
      : {};

  return function tr(key, vars) {
    let text =
      dict[key] !== undefined
        ? String(dict[key])
        : fallbackDict[key] !== undefined
          ? String(fallbackDict[key])
          : "";
    if (vars && typeof vars === "object") {
      Object.keys(vars).forEach((k) => {
        text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(vars[k]));
      });
    }
    return text;
  };
}

function formatSheetCellForPreview(cell) {
  if (!cell) return "";
  let raw = "";
  if (typeof cell.w === "string" && cell.w.length > 0) {
    raw = cell.w;
  } else {
    const v = cell.v;
    if (v === undefined || v === null) {
      if (typeof cell.f === "string" && cell.f.trim() !== "") {
        raw = "=" + cell.f;
      } else {
        return "";
      }
    } else if (v instanceof Date) {
      if (isNaN(v.getTime())) return "";
      const dd = String(v.getDate()).padStart(2, "0");
      const mm = String(v.getMonth() + 1).padStart(2, "0");
      const yyyy = v.getFullYear();
      raw = `${dd}.${mm}.${yyyy}`;
    } else if (typeof v === "object") {
      if (typeof v.text === "string") {
        raw = v.text;
      } else if (
        v.result !== undefined &&
        v.result !== null &&
        typeof v.result !== "object"
      ) {
        raw = String(v.result);
      } else if (Array.isArray(v.richText)) {
        raw = v.richText
          .map((part) => (part && typeof part.text === "string" ? part.text : ""))
          .join("");
      } else if (typeof v.w === "string") {
        raw = v.w;
      } else {
        return "";
      }
    } else if (typeof v === "boolean") {
      raw = v ? "TRUE" : "FALSE";
    } else {
      raw = String(v);
    }
  }
  return raw.replace(/[\r\n]+/g, " ");
}

function buildSheetPreviewTable(rawSheet, totalRows, tr, options = {}) {
  const MAX_PREVIEW_ROWS = 30;
  const MAX_PREVIEW_COLS = 25;
  const interactiveHeaderPick = Boolean(options && options.interactiveHeaderPick);
  const onRowSelect =
    options && typeof options.onRowSelect === "function"
      ? options.onRowSelect
      : null;
  let selectedExcelRow =
    options && Number.isInteger(options.selectedExcelRow)
      ? options.selectedExcelRow
      : -1;

  const makeEmptyResult = () => {
    const emptyEl = document.createElement("div");
    emptyEl.className = "sheet-preview-empty";
    emptyEl.textContent = tr("sheet_preview_empty");
    return { isEmpty: true, element: emptyEl, caption: "" };
  };

  if (!rawSheet || !rawSheet["!ref"]) {
    return makeEmptyResult();
  }

  let range = null;
  try {
    range = XLSX.utils.decode_range(rawSheet["!ref"]);
  } catch (_) {
    return makeEmptyResult();
  }

  const maxScanRow = Math.min(Math.max(range.e.r, 0), MAX_PREVIEW_ROWS - 1);
  const maxScanCol = Math.min(Math.max(range.e.c, 0), MAX_PREVIEW_COLS - 1);

  let lastNonEmptyRow = -1;
  let lastNonEmptyCol = -1;

  for (let r = 0; r <= maxScanRow; r++) {
    for (let c = 0; c <= maxScanCol; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const text = formatSheetCellForPreview(rawSheet[addr]);
      if (text.trim() !== "") {
        if (r > lastNonEmptyRow) lastNonEmptyRow = r;
        if (c > lastNonEmptyCol) lastNonEmptyCol = c;
      }
    }
  }

  const rawMerges = Array.isArray(rawSheet["!merges"]) ? rawSheet["!merges"] : [];
  rawMerges.forEach((m) => {
    if (!m || !m.s || !m.e) return;
    const sr = Math.min(m.s.r, m.e.r);
    const er = Math.max(m.s.r, m.e.r);
    const sc = Math.min(m.s.c, m.e.c);
    const ec = Math.max(m.s.c, m.e.c);
    if (sr > maxScanRow || sc > maxScanCol || er < 0 || ec < 0) return;

    const anchorText = formatSheetCellForPreview(
      rawSheet[XLSX.utils.encode_cell({ r: sr, c: sc })],
    );
    if (anchorText.trim() !== "") {
      const clampedR = Math.min(er, MAX_PREVIEW_ROWS - 1);
      const clampedC = Math.min(ec, MAX_PREVIEW_COLS - 1);
      if (clampedR > lastNonEmptyRow) lastNonEmptyRow = clampedR;
      if (clampedC > lastNonEmptyCol) lastNonEmptyCol = clampedC;
    }
  });

  if (lastNonEmptyRow < 0 || lastNonEmptyCol < 0) {
    return makeEmptyResult();
  }

  const previewCols = Math.min(MAX_PREVIEW_COLS, lastNonEmptyCol + 1);
  const previewRows =
    totalRows > MAX_PREVIEW_ROWS
      ? MAX_PREVIEW_ROWS
      : Math.max(1, Math.min(MAX_PREVIEW_ROWS, lastNonEmptyRow + 1));

  const mergeMap = new Map();
  const covered = new Set();

  rawMerges.forEach((m) => {
    if (!m || !m.s || !m.e) return;
    const sr = Math.min(m.s.r, m.e.r);
    const er = Math.max(m.s.r, m.e.r);
    const sc = Math.min(m.s.c, m.e.c);
    const ec = Math.max(m.s.c, m.e.c);
    if (er < 0 || sr >= previewRows || ec < 0 || sc >= previewCols) return;

    const r1 = Math.max(0, sr);
    const c1 = Math.max(0, sc);
    const r2 = Math.min(previewRows - 1, er);
    const c2 = Math.min(previewCols - 1, ec);
    const rowspan = r2 - r1 + 1;
    const colspan = c2 - c1 + 1;
    if (rowspan <= 1 && colspan <= 1) return;

    let conflict = false;
    for (let r = r1; r <= r2 && !conflict; r++) {
      for (let c = c1; c <= c2; c++) {
        const key = `${r}:${c}`;
        if (covered.has(key) || mergeMap.has(key)) {
          conflict = true;
          break;
        }
      }
    }
    if (conflict) return;

    mergeMap.set(`${r1}:${c1}`, { rowspan, colspan });
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (r === r1 && c === c1) continue;
        covered.add(`${r}:${c}`);
      }
    }
  });

  const table = document.createElement("table");
  table.className = interactiveHeaderPick
    ? "sheet-preview-table sheet-preview-table--pickable"
    : "sheet-preview-table";

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  const cornerTh = document.createElement("th");
  cornerTh.className = "sheet-preview-corner";
  headRow.appendChild(cornerTh);

  for (let c = 0; c < previewCols; c++) {
    const colTh = document.createElement("th");
    colTh.className = "sheet-preview-col-hdr";
    colTh.textContent = XLSX.utils.encode_col(c);
    headRow.appendChild(colTh);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  const bodyFrag = document.createDocumentFragment();
  const rowElements = [];

  for (let r = 0; r < previewRows; r++) {
    const trEl = document.createElement("tr");
    trEl.dataset.excelRow = String(r);
    if (interactiveHeaderPick && r === selectedExcelRow) {
      trEl.classList.add("is-selected-header-row");
    }

    const rowTh = document.createElement("th");
    rowTh.className = "sheet-preview-row-hdr";
    rowTh.textContent = String(r + 1);
    trEl.appendChild(rowTh);

    for (let c = 0; c < previewCols; c++) {
      const key = `${r}:${c}`;
      if (covered.has(key)) continue;

      const td = document.createElement("td");
      const mergeInfo = mergeMap.get(key);
      if (mergeInfo) {
        if (mergeInfo.rowspan > 1) td.rowSpan = mergeInfo.rowspan;
        if (mergeInfo.colspan > 1) {
          td.colSpan = mergeInfo.colspan;
          td.classList.add("sheet-preview-merged-col");
        }
        td.classList.add("sheet-preview-merged");
      }

      const cell = rawSheet[XLSX.utils.encode_cell({ r, c })];
      const text = formatSheetCellForPreview(cell);
      td.textContent = text;
      if (text) td.title = text;
      if (cell && cell.t === "n") {
        td.classList.add("sheet-preview-num");
      }

      trEl.appendChild(td);
    }

    rowElements.push(trEl);
    bodyFrag.appendChild(trEl);
  }

  if (interactiveHeaderPick) {
    tbody.addEventListener("click", (e) => {
      const clickedRow = e.target && e.target.closest ? e.target.closest("tr") : null;
      if (!clickedRow || clickedRow.parentNode !== tbody) return;
      const rowIdx = parseInt(clickedRow.dataset.excelRow, 10);
      if (isNaN(rowIdx)) return;

      selectedExcelRow = rowIdx;
      rowElements.forEach((el) => {
        el.classList.toggle("is-selected-header-row", el === clickedRow);
      });
      if (onRowSelect) onRowSelect(rowIdx);
    });
  }

  tbody.appendChild(bodyFrag);
  table.appendChild(tbody);

  const caption =
    totalRows > previewRows
      ? tr("sheet_preview_rows_shown", { shown: previewRows, total: totalRows })
      : tr("sheet_preview_all_rows", { total: totalRows });

  return { isEmpty: false, element: table, caption };
}

function openManualHeaderRowPickerModal(rawSheet, rawRows, initialExcelRow) {
  return new Promise((resolve) => {
    const tr = getSheetPreviewTranslator();

    const existing = document.getElementById("header-row-picker-overlay");
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }

    let pickedExcelRow = Number.isInteger(initialExcelRow) && initialExcelRow >= 0
      ? initialExcelRow
      : 0;

    const overlay = document.createElement("div");
    overlay.id = "header-row-picker-overlay";
    overlay.className = "sheet-selector-overlay is-header-picker";

    const cleanup = () => {
      document.removeEventListener("keydown", onKeyDown);
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
    };

    const cancel = () => {
      cleanup();
      resolve(null);
    };

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    const modal = document.createElement("div");
    modal.className = "sheet-preview-modal";

    const header = document.createElement("div");
    header.className = "sheet-preview-header";

    const titleEl = document.createElement("div");
    titleEl.className = "sheet-preview-title";
    titleEl.textContent = tr("header_picker_title");

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "modal-close-btn";
    closeBtn.setAttribute("aria-label", tr("btn_cancel"));
    closeBtn.title = tr("btn_cancel");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", cancel);

    header.appendChild(titleEl);
    header.appendChild(closeBtn);

    const hintBar = document.createElement("div");
    hintBar.className = "sheet-preview-hint-bar";
    hintBar.textContent = tr("header_picker_hint");

    const viewport = document.createElement("div");
    viewport.className = "sheet-preview-viewport";

    const metaEl = document.createElement("div");
    metaEl.className = "sheet-preview-meta";

    const updateMeta = (baseCaption) => {
      const selectedPart = tr("header_picker_selected", {
        row: pickedExcelRow + 1,
      });
      metaEl.textContent = baseCaption
        ? `${selectedPart} • ${baseCaption}`
        : selectedPart;
    };

    const preview = buildSheetPreviewTable(
      rawSheet,
      Array.isArray(rawRows) ? rawRows.length : 0,
      tr,
      {
        interactiveHeaderPick: true,
        selectedExcelRow: pickedExcelRow,
        onRowSelect: (rowIdx) => {
          pickedExcelRow = rowIdx;
          updateMeta(preview.caption);
        },
      },
    );

    viewport.appendChild(preview.element);
    updateMeta(preview.caption);

    const actionsBar = document.createElement("div");
    actionsBar.className = "sheet-preview-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "sheet-preview-btn sheet-preview-btn--secondary";
    cancelBtn.textContent = tr("btn_cancel");
    cancelBtn.addEventListener("click", cancel);

    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.className = "sheet-preview-btn sheet-preview-btn--primary";
    applyBtn.textContent = tr("header_picker_apply");
    applyBtn.disabled = preview.isEmpty;
    applyBtn.addEventListener("click", () => {
      cleanup();
      resolve(pickedExcelRow);
    });

    actionsBar.appendChild(cancelBtn);
    actionsBar.appendChild(applyBtn);

    modal.appendChild(header);
    modal.appendChild(hintBar);
    modal.appendChild(viewport);
    modal.appendChild(metaEl);
    modal.appendChild(actionsBar);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
  });
}

// === УМНОЕ ОПРЕДЕЛЕНИЕ ШАПКИ, СКЛЕЙКА 2-ЭТАЖНОЙ ШАПКИ И ОТСЕЧЕНИЕ ПОДВАЛА ===

function cleanInvoiceCellText(val) {
  return String(val === undefined || val === null ? "" : val)
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseInvoiceNumber(val) {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : NaN;
  }
  const raw = cleanInvoiceCellText(val);
  if (!raw || raw.includes("%")) return NaN;

  // Убираем распространённые обозначения валют в начале/конце (вкл. US$, $, €, ₸, ₽, ¥, £, USD, KZT, тг.)
  let s = raw
    .replace(/^(?:US\$|USD|EUR|KZT|RUB|CNY|RMB|GBP|₸|\$|€|₽|¥|£|тг\.?|тенге|руб\.?)\s*/i, "")
    .replace(/\s*(?:US\$|USD|EUR|KZT|RUB|CNY|RMB|GBP|₸|\$|€|₽|¥|£|тг\.?|тенге|руб\.?)$/i, "")
    .replace(/[\s\u00A0\u202F]+/g, "");

  if (!s || /[a-zA-Zа-яА-ЯёЁ]/.test(s)) return NaN;

  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  if (hasComma && hasDot) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      // Формат 1.250,50
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      // Формат 1,250.50
      s = s.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = s.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      // Десятичная запятая: 7,50 / 120,00
      s = parts[0] + "." + parts[1];
    } else {
      // Разделитель тысяч: 1,250
      s = s.replace(/,/g, "");
    }
  }

  if (!/^-?\d+(?:\.\d+)?$/.test(s)) return NaN;
  const num = Number(s);
  return Number.isFinite(num) ? num : NaN;
}

window.parseInvoiceNumber = parseInvoiceNumber;

// Штатная стилизованная модалка уведомлений (вместо системного browser alert, XSS-safe, dark/light, ru/kz)
window.showKaspiNotice = function (message, options = {}) {
  return new Promise((resolve) => {
    const tr = getSheetPreviewTranslator();
    const type = (options && options.type) || "warning";
    const existing = document.getElementById("kaspi-notice-overlay");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const overlay = document.createElement("div");
    overlay.id = "kaspi-notice-overlay";
    overlay.className = "kaspi-notice-overlay";

    const close = () => {
      document.removeEventListener("keydown", onKeyDown);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      resolve();
    };

    const onKeyDown = (e) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        close();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    const modal = document.createElement("div");
    modal.className = `kaspi-notice-modal kaspi-notice-modal--${type}`;

    const iconMap = { error: "❌", warning: "⚠️", success: "✅", info: "ℹ️" };
    const titleKeyMap = {
      error: "notice_title_error",
      warning: "notice_title_warning",
      success: "notice_title_success",
      info: "notice_title_warning",
    };

    const headerEl = document.createElement("div");
    headerEl.className = "kaspi-notice-header";
    const iconSpan = document.createElement("span");
    iconSpan.textContent = iconMap[type] || "⚠️";
    const titleSpan = document.createElement("span");
    titleSpan.textContent =
      (options && options.title) || tr(titleKeyMap[type] || "notice_title_warning");
    headerEl.appendChild(iconSpan);
    headerEl.appendChild(titleSpan);

    const bodyEl = document.createElement("div");
    bodyEl.className = "kaspi-notice-body";
    bodyEl.textContent = String(message === undefined || message === null ? "" : message);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "kaspi-notice-btn";
    closeBtn.textContent = tr("btn_close");
    closeBtn.addEventListener("click", close);

    modal.appendChild(headerEl);
    modal.appendChild(bodyEl);
    modal.appendChild(closeBtn);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
  });
};

function isNumericLikeCell(val) {
  return !isNaN(parseInvoiceNumber(val));
}

function isUnitOrCurrencyLabel(val) {
  const s = cleanInvoiceCellText(val).replace(/^[\(\[]+|[\)\]]+$/g, "").trim();
  if (!s || s.length > 14) return false;
  return /^(?:USD|US\$|EUR|KZT|RUB|CNY|RMB|GBP|₸|\$|€|₽|¥|SETS?|PCS?|PC|EA|EACH|UNIT|UNITS|NOS?\.?|BOX(?:ES)?|CTNS?|CARTONS?|PKGS?|PACKS?|BAGS?|PAIRS?|ROLLS?|KG|KGS|G|GR|MT|TONS?|LBS?|CBM|M3|M2|M|CM|MM|L|ML|ШТ\.?|КГ|ГР|ТГ|УП\.?|КОР\.?|КОМПЛ\.?|ПАР|М2|М3|М)$/i.test(
    s,
  );
}

const INVOICE_FOOTER_PHRASE_RE =
  /\b(?:TOTAL\s+AMOUNT\s+SAY|AMOUNT\s+SAY|SAY\s*:|SAY\s+U\.?S\.?|GRAND\s+TOTAL|SUB[-\s]?TOTAL|SUBTOTAL|NET\s+TOTAL|GROSS\s+TOTAL|INVOICE\s+TOTAL|TOTAL\s+VALUE|TOTAL\s+QTY|TOTAL\s+QUANTITY|TOTAL\s+PACKAGES|TOTAL\s+CARTONS|TOTAL\s+WEIGHT|TOTAL\s+CBM|ИТОГО|ВСЕГО\s+К\s+ОПЛАТЕ|ВСЕГО\s+НА\s+СУММУ|PAYMENT\s+TERMS?|REMARKS?|ARBITRATION|BENEFICIARY|BANK\s+DETAILS?|SWIFT\s+CODE|ACCOUNT\s+NO|SHIPPING\s+MARKS?|COUNTRY\s+OF\s+ORIGIN|PORT\s+OF\s+(?:LOADING|DISCHARGE)|SIGNED\s+BY|AUTHORIZED\s+SIGNATURE)\b/i;

const INVOICE_STANDALONE_TOTAL_RE =
  /^(?:TOTAL|GRAND\s+TOTAL|SUB[-\s]?TOTAL|SUBTOTAL|ИТОГО|ВСЕГО)\s*[:：]?$/i;

const INVOICE_CONTAINER_RE =
  /(?:(?:^|[\s(,;])\d{1,2}\s*[xх×*]\s*(?:20|40|45)(?:\s*(?:GP|HC|HQ|FT|OT|RF)\b|'(?:\s*(?:GP|HC|HQ|FT|OT|RF)\b)?(?=[\s,;)]|$))|\b(?:20GP|40GP|40HC|40HQ|45HC|45HQ)\b)/i;

const INVOICE_INCOTERM_CELL_RE =
  /^(?:FOB|CIF|CFR|C&F|EXW|FCA|CPT|CIP|DAP|DPU|DDP)(?:\s+[A-ZА-Я0-9.,\-\s]{1,30})?$/i;

function isFooterOrServiceCell(val) {
  const s = cleanInvoiceCellText(val);
  if (!s) return false;
  if (INVOICE_FOOTER_PHRASE_RE.test(s)) return true;
  if (INVOICE_STANDALONE_TOTAL_RE.test(s)) return true;
  if (INVOICE_CONTAINER_RE.test(s)) return true;
  if (INVOICE_INCOTERM_CELL_RE.test(s)) return true;
  return false;
}

function getRowHorizontalMergeMeta(row, rawSheet, excelRowIdx) {
  const spansByCol = new Map();
  let maxSpan = 1;

  if (rawSheet && Array.isArray(rawSheet["!merges"]) && Number.isInteger(excelRowIdx)) {
    rawSheet["!merges"].forEach((m) => {
      if (!m || !m.s || !m.e) return;
      const sr = Math.min(m.s.r, m.e.r);
      const er = Math.max(m.s.r, m.e.r);
      const sc = Math.min(m.s.c, m.e.c);
      const ec = Math.max(m.s.c, m.e.c);
      if (excelRowIdx < sr || excelRowIdx > er) return;
      const span = ec - sc + 1;
      if (span >= 2) {
        if (span > maxSpan) maxSpan = span;
        for (let c = sc; c <= ec; c++) {
          spansByCol.set(c, { sc, ec, span });
        }
      }
    });
  }

  // Фоллбэк: если rawSheet нет, определяем горизонтальные дубли по подряд идущим одинаковым непустым ячейкам
  if (spansByCol.size === 0 && Array.isArray(row)) {
    let c = 0;
    while (c < row.length) {
      const val = cleanInvoiceCellText(row[c]);
      if (!val) {
        c++;
        continue;
      }
      let end = c;
      while (end + 1 < row.length && cleanInvoiceCellText(row[end + 1]) === val) {
        end++;
      }
      const span = end - c + 1;
      if (span >= 2) {
        if (span > maxSpan) maxSpan = span;
        for (let k = c; k <= end; k++) {
          spansByCol.set(k, { sc: c, ec: end, span });
        }
      }
      c = end + 1;
    }
  }

  return { maxSpan, spansByCol };
}

function getUniqueRowTexts(row) {
  const seen = new Set();
  const list = [];
  if (!Array.isArray(row)) return list;
  for (let c = 0; c < row.length; c++) {
    const txt = cleanInvoiceCellText(row[c]);
    if (!txt) continue;
    const norm = txt.toLowerCase();
    if (!seen.has(norm)) {
      seen.add(norm);
      list.push(txt);
    }
  }
  return list;
}

function isFooterInvoiceRow(row, rawSheet, excelRowIdx, expectedColCount) {
  const uniqueTexts = getUniqueRowTexts(row);
  if (uniqueTexts.length === 0) return false;

  // А) Явные фразы итогов / контейнеров / инкотермс / реквизитов в любой ячейке строки
  if (uniqueTexts.some((txt) => isFooterOrServiceCell(txt))) {
    return true;
  }

  // Б) Нумерованные пункты договора ("1. The seller...", "2. Shipment...")
  const startText = uniqueTexts.slice(0, 3).join(" ");
  if (/^[1-9]\s*\.\s*[A-Za-zА-Яа-я]/.test(startText) && startText.length > 15) {
    return true;
  }

  // В) Структурная аномалия контракта: мало уникальных колонок, но есть длинный текст (> 45 символов)
  const hasLongText = uniqueTexts.some((txt) => txt.length > 45);
  if (hasLongText && uniqueTexts.length <= 3) {
    return true;
  }

  // Г) Широкое горизонтальное объединение (например, A17:F17 или A18:I18) при малом числе уникальных колонок
  const mergeMeta = getRowHorizontalMergeMeta(row, rawSheet, excelRowIdx);
  const colThreshold = expectedColCount
    ? Math.max(4, Math.floor(expectedColCount * 0.6))
    : 4;
  if (mergeMeta.maxSpan >= 3 && uniqueTexts.length <= colThreshold) {
    return true;
  }

  return false;
}

function isRealisticDataRow(row, rawSheet, excelRowIdx, expectedColCount) {
  if (!Array.isArray(row)) return false;
  const filledCount = row.filter((c) => cleanInvoiceCellText(c) !== "").length;
  if (filledCount === 0) return false;
  if (isFooterInvoiceRow(row, rawSheet, excelRowIdx, expectedColCount)) {
    return false;
  }

  const uniqueTexts = getUniqueRowTexts(row);
  const numCount = row.filter((c) => isNumericLikeCell(c)).length;
  const minUnique = expectedColCount && expectedColCount <= 2 ? 2 : 3;

  return filledCount >= minUnique && uniqueTexts.length >= minUnique && numCount >= 1;
}

function buildHeaderKeywordMatchers(globalSyns) {
  const rawKeys = [];
  ["price", "barcode", "name", "qty"].forEach((k) => {
    if (globalSyns && Array.isArray(globalSyns[k])) {
      rawKeys.push(...globalSyns[k]);
    }
  });

  rawKeys.push(
    "code",
    "brand",
    "size",
    "pattern",
    "pr",
    "li/ss",
    "model",
    "spec",
    "specification",
    "description",
    "item",
    "product",
    "sku",
    "article",
    "quantity",
    "qty",
    "unit price",
    "price",
    "total amount",
    "amount",
    "sets",
    "pcs",
    "usd",
    "weight",
    "cbm",
    "штрихкод",
    "артикул",
    "наименование",
    "товар",
    "бренд",
    "размер",
    "модель",
    "кол-во",
    "количество",
    "цена",
    "сумма",
    "ед",
  );

  const exactSet = new Set();
  const substrList = [];

  rawKeys.forEach((raw) => {
    const clean = String(raw || "")
      .toLowerCase()
      .replace(/\s+/g, "");
    if (!clean) return;
    exactSet.add(clean);
    if (clean.length >= 4 && !substrList.includes(clean)) {
      substrList.push(clean);
    }
  });

  return function matchesHeaderKeyword(cellText) {
    const trimmed = cleanInvoiceCellText(cellText);
    // Слишком длинные предложения (> 45 символов) почти никогда не являются названием колонки
    if (!trimmed || trimmed.length > 45) return false;
    const norm = trimmed.toLowerCase().replace(/\s+/g, "");
    if (exactSet.has(norm)) return true;
    return substrList.some((key) => norm.includes(key));
  };
}

function isSubHeaderInvoiceRow(
  nextRow,
  upperRow,
  rawSheet,
  nextExcelRowIdx,
  upperExcelRowIdx,
  matchesHeaderKeyword,
) {
  if (!Array.isArray(nextRow)) return false;
  const uniqueNext = getUniqueRowTexts(nextRow);
  if (uniqueNext.length < 2) return false;
  if (isFooterInvoiceRow(nextRow, rawSheet, nextExcelRowIdx, uniqueNext.length)) {
    return false;
  }

  // Подшапка не должна содержать товарных чисел/цен
  const numCount = uniqueNext.filter((txt) => isNumericLikeCell(txt)).length;
  if (numCount > 0) return false;

  const longCount = uniqueNext.filter((txt) => txt.length > 35).length;
  if (longCount > 0) return false;

  const unitCount = uniqueNext.filter((txt) => isUnitOrCurrencyLabel(txt)).length;
  const keywordCount = uniqueNext.filter((txt) => matchesHeaderKeyword(txt)).length;
  const upperMerge = getRowHorizontalMergeMeta(upperRow, rawSheet, upperExcelRowIdx);

  return unitCount >= 1 || keywordCount >= 2 || (upperMerge.maxSpan >= 2 && uniqueNext.length > getUniqueRowTexts(upperRow).length);
}

function isValidUpperHeaderRow(upperRow, rawSheet, upperExcelRowIdx) {
  if (!Array.isArray(upperRow)) return false;
  const uniqueUpper = getUniqueRowTexts(upperRow);
  if (uniqueUpper.length < 2) return false;

  // Верхняя строка шапки может иметь широкий групповой заголовок (например, SPECIFICATION на A9:F9),
  // поэтому проверяем именно служебные/подвальные фразы, реквизиты и числа, а не ширину merge
  if (uniqueUpper.some((txt) => isFooterOrServiceCell(txt))) {
    return false;
  }

  const startText = uniqueUpper.slice(0, 3).join(" ");
  if (/^[1-9]\s*\.\s*[A-Za-zА-Яа-я]/.test(startText) && startText.length > 15) {
    return false;
  }

  // Если в строке есть реквизиты документа вида "Invoice No: 123" или "Buyer: ABC" — это не верхняя шапка таблицы
  const colonMetaCount = uniqueUpper.filter(
    (txt) => /:\s*\S/.test(txt) && txt.length > 10,
  ).length;
  if (colonMetaCount >= 1) return false;

  const numCount = uniqueUpper.filter((txt) => isNumericLikeCell(txt)).length;
  if (numCount > 0 && numCount >= uniqueUpper.length / 2) return false;

  const tooLongCount = uniqueUpper.filter((txt) => txt.length > 45).length;
  if (tooLongCount >= uniqueUpper.length / 2) return false;

  return true;
}

function buildMergedInvoiceHeaders(rows, headerIdx, rawSheet, sheetRowOffset) {
  const bottomRow = rows[headerIdx] || [];
  const upperIdx = headerIdx - 1;
  const upperRow = upperIdx >= 0 ? rows[upperIdx] || [] : [];
  const upperExcelRowIdx = upperIdx + sheetRowOffset;
  const hasValidUpper =
    upperIdx >= 0 && isValidUpperHeaderRow(upperRow, rawSheet, upperExcelRowIdx);

  const upperMergeMeta = hasValidUpper
    ? getRowHorizontalMergeMeta(upperRow, rawSheet, upperExcelRowIdx)
    : { maxSpan: 1, spansByCol: new Map() };

  let colCount = Math.max(bottomRow.length, hasValidUpper ? upperRow.length : 0);
  while (colCount > 0) {
    const b = cleanInvoiceCellText(bottomRow[colCount - 1]);
    const u = hasValidUpper ? cleanInvoiceCellText(upperRow[colCount - 1]) : "";
    if (b || u) break;
    colCount--;
  }

  const headers = [];
  for (let idx = 0; idx < colCount; idx++) {
    let topText = hasValidUpper ? cleanInvoiceCellText(upperRow[idx]) : "";
    let botText = cleanInvoiceCellText(bottomRow[idx]);

    // Длинные фразы (> 35 символов) из верхней строки не приклеиваем к заголовкам
    if (topText.length > 35) topText = "";

    if (!topText && !botText) {
      headers.push("");
      continue;
    }
    if (!topText) {
      headers.push(botText);
      continue;
    }
    if (!botText) {
      headers.push(topText);
      continue;
    }
    if (topText.toLowerCase() === botText.toLowerCase()) {
      headers.push(botText);
      continue;
    }

    // Нижняя строка — единица измерения или валюта (SETS, USD, PCS, KG...): "QUANTITY (SETS)", "UNIT PRICE (USD)"
    if (isUnitOrCurrencyLabel(botText)) {
      headers.push(`${topText} (${botText})`);
      continue;
    }

    // Проверяем, является ли верхняя ячейка общим групповым заголовком (как SPECIFICATION на A9:F9)
    // над конкретными разными названиями колонок (Code, Brand, Size, PR, LI/SS, Pattern)
    const spanInfo = upperMergeMeta.spansByCol.get(idx);
    if (spanInfo && spanInfo.span >= 2) {
      const subLabels = new Set();
      for (let c = spanInfo.sc; c <= spanInfo.ec; c++) {
        const sub = cleanInvoiceCellText(bottomRow[c]);
        if (sub && !isUnitOrCurrencyLabel(sub)) {
          subLabels.add(sub.toLowerCase());
        }
      }
      if (subLabels.size >= 2) {
        headers.push(botText);
        continue;
      }
    }

    headers.push(`${topText} ${botText}`);
  }

  return headers;
}

function parseInvoiceTableFromSheet(
  rows,
  rawSheet,
  sheetRowOffset,
  globalSyns,
  options = {},
) {
  const offset = Number.isInteger(sheetRowOffset) ? sheetRowOffset : 0;
  const matchesHeaderKeyword = buildHeaderKeywordMatchers(globalSyns);
  let headerIdx = -1;

  if (
    options &&
    Number.isInteger(options.forcedHeaderRowIdx) &&
    options.forcedHeaderRowIdx >= 0 &&
    options.forcedHeaderRowIdx < rows.length
  ) {
    headerIdx = options.forcedHeaderRowIdx;

    // Если пользователь кликнул верхнюю строку 2-этажной шапки (например, строку 9),
    // а строка 10 является текстовой подшапкой перед данными — объединяем их автоматически
    if (
      headerIdx + 1 < rows.length &&
      isSubHeaderInvoiceRow(
        rows[headerIdx + 1],
        rows[headerIdx],
        rawSheet,
        headerIdx + 1 + offset,
        headerIdx + offset,
        matchesHeaderKeyword,
      )
    ) {
      headerIdx = headerIdx + 1;
    }
  } else {
    const scanLimit = Math.min(40, rows.length);
    let bestScore = -Infinity;
    let fallbackTwoColIdx = -1;
    let fallbackTwoColScore = -Infinity;

    for (let i = 0; i < scanLimit; i++) {
      const row = rows[i] || [];
      const excelRowIdx = i + offset;
      const uniqueTexts = getUniqueRowTexts(row);

      if (uniqueTexts.length < 2) continue;

      // Дисквалифицируем строки итогов/подвала/контейнеров/инкотермс
      if (uniqueTexts.some((txt) => isFooterOrServiceCell(txt))) continue;

      // Дисквалифицируем строки, где доминируют длинные предложения (> 45 символов)
      const longTexts = uniqueTexts.filter((txt) => txt.length > 45);
      if (longTexts.length >= Math.ceil(uniqueTexts.length / 2)) continue;
      if (uniqueTexts.some((txt) => txt.length > 60) && uniqueTexts.length <= 3) {
        continue;
      }

      // Дисквалифицируем числовые строки (товары / итоги)
      const numericUniqueCount = uniqueTexts.filter((txt) =>
        isNumericLikeCell(txt),
      ).length;
      if (
        numericUniqueCount >= 2 ||
        numericUniqueCount / uniqueTexts.length >= 0.4
      ) {
        continue;
      }

      // Считаем совпадения маркеров шапки строго по УНИКАЛЬНЫМ коротким значениям (<= 45 симв.)
      let uniqueKeywordMatches = 0;
      let shortNonNumCount = 0;
      uniqueTexts.forEach((txt) => {
        if (txt.length <= 45 && !isNumericLikeCell(txt)) {
          shortNonNumCount++;
          if (matchesHeaderKeyword(txt)) {
            uniqueKeywordMatches++;
          }
        }
      });

      if (uniqueKeywordMatches < 2) continue;

      // Проверяем наличие реальных товарных строк НИЖЕ строки-кандидата
      // (учитывая возможную 2-ю строку подшапки сразу на i+1)
      let dataStartCheck = i + 1;
      if (
        dataStartCheck < rows.length &&
        isSubHeaderInvoiceRow(
          rows[dataStartCheck],
          row,
          rawSheet,
          dataStartCheck + offset,
          excelRowIdx,
          matchesHeaderKeyword,
        )
      ) {
        dataStartCheck++;
      }

      let dataRowsBelow = 0;
      let emptyRun = 0;
      for (
        let k = dataStartCheck;
        k < Math.min(rows.length, dataStartCheck + 25);
        k++
      ) {
        const candRow = rows[k] || [];
        const candFilled = candRow.filter(
          (c) => cleanInvoiceCellText(c) !== "",
        ).length;
        if (candFilled === 0) {
          emptyRun++;
          if (emptyRun >= 2) break;
          continue;
        }
        emptyRun = 0;
        if (
          isFooterInvoiceRow(
            candRow,
            rawSheet,
            k + offset,
            Math.max(uniqueTexts.length, row.length),
          )
        ) {
          break;
        }
        if (
          isRealisticDataRow(
            candRow,
            rawSheet,
            k + offset,
            Math.max(uniqueTexts.length, row.length),
          )
        ) {
          dataRowsBelow++;
        }
      }

      // Строка без товарных данных под ней не может быть шапкой таблицы
      if (dataRowsBelow === 0) continue;

      const mergeMeta = getRowHorizontalMergeMeta(row, rawSheet, excelRowIdx);
      const wideMergePenalty = mergeMeta.maxSpan >= 3 ? 4 : 0;
      const longCellPenalty = longTexts.length * 8;

      const score =
        uniqueKeywordMatches * 10 +
        shortNonNumCount * 1.5 +
        Math.min(dataRowsBelow, 10) * 2 -
        wideMergePenalty -
        longCellPenalty;

      if (uniqueTexts.length >= 3) {
        if (score > bestScore) {
          bestScore = score;
          headerIdx = i;
        }
      } else if (uniqueTexts.length === 2 && uniqueKeywordMatches === 2) {
        if (score > fallbackTwoColScore) {
          fallbackTwoColScore = score;
          fallbackTwoColIdx = i;
        }
      }
    }

    if (headerIdx === -1 && fallbackTwoColIdx !== -1) {
      headerIdx = fallbackTwoColIdx;
    }

    // Если победила верхняя строка 2-этажной шапки — сдвигаем на нижнюю строку подшапки
    if (
      headerIdx >= 0 &&
      headerIdx + 1 < rows.length &&
      isSubHeaderInvoiceRow(
        rows[headerIdx + 1],
        rows[headerIdx],
        rawSheet,
        headerIdx + 1 + offset,
        headerIdx + offset,
        matchesHeaderKeyword,
      )
    ) {
      headerIdx = headerIdx + 1;
    }

    // Фоллбэк (если шапка нестандартная и без известных маркеров): ищем первую товарную строку
    if (headerIdx === -1) {
      for (let i = 0; i < Math.min(50, rows.length); i++) {
        const row = rows[i] || [];
        if (isRealisticDataRow(row, rawSheet, i + offset, row.length)) {
          headerIdx = i > 0 ? i - 1 : 0;
          break;
        }
      }
    }
  }

  if (headerIdx < 0) {
    return { headerIdx: -1, headers: [], dataRows: [] };
  }

  const headers = buildMergedInvoiceHeaders(rows, headerIdx, rawSheet, offset);
  const firstDataRowIdx = headerIdx + 1;

  const INITIAL_STOCK_HEADERS = [
    "артикул",
    "наименование",
    ["артикул kaspi", "артикул каспи"],
    "категория",
    "кол-во",
    "цена закупа",
  ];
  const normalizedHeaders = headers.map((h) => cleanInvoiceCellText(h).toLowerCase());
  const isInitialStockByHeaders =
    normalizedHeaders.length === INITIAL_STOCK_HEADERS.length &&
    INITIAL_STOCK_HEADERS.every((h, idx) =>
      Array.isArray(h) ? h.includes(normalizedHeaders[idx]) : normalizedHeaders[idx] === h,
    );
  const isInitialStockTable =
    Boolean(options && options.isInitialStock) ||
    isInitialStockByHeaders ||
    Boolean(
      typeof window !== "undefined" &&
        window.mapper2State &&
        (window.mapper2State.isInitialStock ||
          isInitialStockUpload(
            window.mapper2State.fileName,
            window.mapper2State.selectedSheetName,
          )),
    );

  // Извлекаем полезные строки товаров и жёстко обрубаем подвал
  const validRows = [];
  let strikes = 0;

  for (let i = firstDataRowIdx; i < rows.length; i++) {
    const row = rows[i] || [];
    const excelRowIdx = i + offset;
    const filledCellsCount = row.filter(
      (c) => cleanInvoiceCellText(c) !== "",
    ).length;

    if (filledCellsCount === 0) {
      if (isInitialStockTable) continue;
      strikes++;
      if (strikes >= 2) break;
      continue;
    }

    // Жёсткая остановка на подвале (1x40HC', FOB, TOTAL AMOUNT SAY, итоги, пункты договора, широкие merge-баннеры)
    if (!isInitialStockTable && isFooterInvoiceRow(row, rawSheet, excelRowIdx, headers.length)) {
      break;
    }

    const uniqueCount = getUniqueRowTexts(row).length;
    const numCount = row.filter((c) => isNumericLikeCell(c)).length;
    const minCols = headers.length <= 2 ? 2 : 3;

    if (filledCellsCount >= minCols && uniqueCount >= minCols && numCount >= 1) {
      validRows.push(row);
      strikes = 0;
    } else if (isInitialStockTable) {
      continue;
    } else {
      strikes++;
      if (strikes >= 2) break;
    }
  }

  // Вторичный фильтр по цене и идентификатору товара
  const headersToSearch = headers.map((h) =>
    String(h).toLowerCase().replace(/\s+/g, ""),
  );

  const findCol = (keys, fallbacks) => {
    let syns = [];
    keys.forEach((k) => {
      if (globalSyns && globalSyns[k]) syns = syns.concat(globalSyns[k]);
    });
    syns = syns
      .concat(fallbacks)
      .map((s) => String(s).toLowerCase().replace(/\s+/g, ""))
      .filter(Boolean);
    return headersToSearch.findIndex((h) =>
      syns.some((syn) => h && h.includes(syn)),
    );
  };

  const priceIdx = findCol(
    ["price", "Розничная цена", "Закупочная цена"],
    ["unitprice", "usd", "цена", "стоимость", "amount"],
  );
  const idIdx = findCol(
    ["barcode", "Артикул / Код товара", "id", "code"],
    ["артикул", "штрихкод"],
  );
  const nameIdx = findCol(
    ["name", "Бренд / Производитель", "Наименование товара"],
    ["brand", "бренд", "наименование", "товар", "size", "pattern"],
  );

  let finalRows = validRows;
  if (priceIdx !== -1 && (idIdx !== -1 || nameIdx !== -1)) {
    finalRows = validRows.filter((row) => {
      if (!row || row.length === 0) return false;

      const price = parseInvoiceNumber(row[priceIdx]);
      if (isNaN(price) || price <= 0) return false;

      const rawId = idIdx !== -1 ? cleanInvoiceCellText(row[idIdx]) : "";
      const rawName = nameIdx !== -1 ? cleanInvoiceCellText(row[nameIdx]) : "";
      if (!rawId && !rawName) return false;

      if (isFooterOrServiceCell(rawId) || isFooterOrServiceCell(rawName)) {
        return false;
      }

      return true;
    });
  }

  return { headerIdx, headers, dataRows: finalRows };
}

function applyParsedInvoiceTable(
  rows,
  rawSheet,
  sheetRowOffset,
  selectedSheetName,
  options = {},
) {
  const globalSyns =
    typeof invoiceSynonyms !== "undefined" && invoiceSynonyms
      ? invoiceSynonyms
      : window.invoiceSynonyms || {};

  const isInitialStock =
    Boolean(options && options.isInitialStock) ||
    Boolean(window.mapper2State && window.mapper2State.isInitialStock) ||
    isInitialStockUpload(
      window.mapper2State && window.mapper2State.fileName,
      selectedSheetName,
    );

  const parsed = parseInvoiceTableFromSheet(
    rows,
    rawSheet,
    sheetRowOffset,
    globalSyns,
    Object.assign({}, options, { isInitialStock }),
  );

  if (parsed.headerIdx < 0) return false;

  window.mapper2State.selectedHeaderRowIdx = parsed.headerIdx;
  window.mapper2State.invoiceHeaders = parsed.headers;
  window.mapper2State.invoiceRows = parsed.dataRows;

  const fileContentStr =
    window.mapper2State.docNo +
    "_" +
    window.mapper2State.supplier +
    "_" +
    selectedSheetName +
    "_" +
    JSON.stringify(window.mapper2State.invoiceRows.slice(0, 5));
  let hashNum = 0;
  for (let i = 0; i < fileContentStr.length; i++) {
    hashNum = (hashNum << 5) - hashNum + fileContentStr.charCodeAt(i);
    hashNum |= 0;
  }
  window.mapper2State.fileHash = "hash_" + Math.abs(hashNum).toString(16);

  return true;
}

// =========================================================================
// ЕДИНАЯ КАРТА ОБЪЕДИНЕНИЙ (ws['!merges']), АВТООЦЕНКА ЛИСТОВ И
// ИНТЕРАКТИВНЫЙ ПРЕДПРОСМОТР РАЗМЕТКИ НАКЛАДНОЙ (v6.0.79)
// =========================================================================

function createSheetMergeModel(rawSheet) {
  const MAX_COL_CAP = 60;
  const anchorMap = new Map();
  const cellToAnchor = new Map();

  if (!rawSheet || typeof rawSheet !== "object") {
    return {
      isEmpty: true,
      rowCount: 0,
      colCount: 0,
      anchorMap,
      cellToAnchor,
      getAnchor: (r, c) => ({ r, c, sr: r, er: r, sc: c, ec: c }),
      getCell: () => null,
      getText: () => "",
      getCleanText: () => "",
      getRawValue: () => "",
    };
  }

  let maxRow = -1;
  let maxCol = -1;

  // Сканируем только реально заполненные ключи (O(populated), защита от пустых 1M строк Excel)
  const keys = Object.keys(rawSheet);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!k || k.charCodeAt(0) === 33) continue; // '!'
    const cell = rawSheet[k];
    if (!cell) continue;
    const text = formatSheetCellForPreview(cell);
    if (text.trim() === "") continue;
    let coord = null;
    try {
      coord = XLSX.utils.decode_cell(k);
    } catch (_) {
      continue;
    }
    if (!coord || coord.r < 0 || coord.c < 0 || coord.c >= MAX_COL_CAP) continue;
    if (coord.r > maxRow) maxRow = coord.r;
    if (coord.c > maxCol) maxCol = coord.c;
  }

  const rawMerges = Array.isArray(rawSheet["!merges"]) ? rawSheet["!merges"] : [];
  for (let i = 0; i < rawMerges.length; i++) {
    const m = rawMerges[i];
    if (!m || !m.s || !m.e) continue;
    const sr = Math.max(0, Math.min(m.s.r, m.e.r));
    const er = Math.max(sr, Math.max(m.s.r, m.e.r));
    const sc = Math.max(0, Math.min(m.s.c, m.e.c));
    const ec = Math.min(MAX_COL_CAP - 1, Math.max(sc, Math.max(m.s.c, m.e.c)));
    if (sc >= MAX_COL_CAP) continue;

    const anchorCell = rawSheet[XLSX.utils.encode_cell({ r: sr, c: sc })];
    const anchorText = formatSheetCellForPreview(anchorCell);
    if (anchorText.trim() !== "") {
      if (er > maxRow) maxRow = er;
      if (ec > maxCol) maxCol = ec;
    }

    if (er === sr && ec === sc) continue;
    const aKey = `${sr}:${sc}`;
    if (anchorMap.has(aKey) || cellToAnchor.has(aKey)) continue;

    const info = {
      sr,
      er,
      sc,
      ec,
      rowspan: er - sr + 1,
      colspan: ec - sc + 1,
    };
    anchorMap.set(aKey, info);
    for (let r = sr; r <= er; r++) {
      for (let c = sc; c <= ec; c++) {
        cellToAnchor.set(`${r}:${c}`, info);
      }
    }
  }

  if (maxRow < 0 || maxCol < 0) {
    return {
      isEmpty: true,
      rowCount: 0,
      colCount: 0,
      anchorMap,
      cellToAnchor,
      getAnchor: (r, c) => ({ r, c, sr: r, er: r, sc: c, ec: c }),
      getCell: () => null,
      getText: () => "",
      getCleanText: () => "",
      getRawValue: () => "",
    };
  }

  const rowCount = maxRow + 1;
  const colCount = Math.min(MAX_COL_CAP, maxCol + 1);

  const getAnchor = (r, c) => {
    const m = cellToAnchor.get(`${r}:${c}`);
    if (m) return { r: m.sr, c: m.sc, sr: m.sr, er: m.er, sc: m.sc, ec: m.ec };
    return { r, c, sr: r, er: r, sc: c, ec: c };
  };

  const getCell = (r, c) => {
    if (r < 0 || c < 0 || r >= rowCount || c >= colCount) return null;
    const a = getAnchor(r, c);
    return rawSheet[XLSX.utils.encode_cell({ r: a.r, c: a.c })] || null;
  };

  const getText = (r, c) => formatSheetCellForPreview(getCell(r, c));

  const getCleanText = (r, c) => cleanInvoiceCellText(getText(r, c));

  const getRawValue = (r, c) => {
    const cell = getCell(r, c);
    if (!cell) return "";
    if (cell.t === "n" && typeof cell.v === "number" && Number.isFinite(cell.v)) {
      return cell.v;
    }
    return cleanInvoiceCellText(formatSheetCellForPreview(cell));
  };

  const getRowArray = (r) => {
    const arr = new Array(colCount);
    for (let c = 0; c < colCount; c++) {
      arr[c] = getRawValue(r, c);
    }
    return arr;
  };

  return {
    isEmpty: false,
    rawSheet,
    rowCount,
    colCount,
    anchorMap,
    cellToAnchor,
    getAnchor,
    getCell,
    getText,
    getCleanText,
    getRawValue,
    getRowArray,
  };
}

function getAvailablePosSuppliers() {
  const list = [];
  const seen = new Set();
  const pushVal = (v) => {
    const raw =
      v && typeof v === "object"
        ? v.name || v.supplier || v.title || v.label || ""
        : v;
    const clean = String(raw || "").trim();
    if (!clean) return;
    const low = clean.toLowerCase();
    if (seen.has(low)) return;
    seen.add(low);
    list.push(clean);
  };

  if (Array.isArray(window.suppliersList)) window.suppliersList.forEach(pushVal);
  if (Array.isArray(window.suppliers)) window.suppliers.forEach(pushVal);
  ["suppliers_cache", "suppliersCache"].forEach((k) => {
    try {
      const parsed = JSON.parse(localStorage.getItem(k) || "[]");
      if (Array.isArray(parsed)) parsed.forEach(pushVal);
    } catch (_) {}
  });

  return list.sort((a, b) => a.localeCompare(b, "ru"));
}

function extractDocNoFromFileName(fileName) {
  const raw = String(fileName || "").trim();
  if (!raw) return "";
  let base = raw.replace(/\.(?:xlsx|xls|xlsm|csv|ods)$/i, "").trim();
  if (!base) return "";
  // Если в имени есть явный номер вида №123 / #123 / INV-2025-01
  const explicitMatch = base.match(
    /(?:№|#|inv(?:oice)?[\s._-]*|doc[\s._-]*|накл(?:адная)?[\s._-]*)([A-Za-zА-Яа-я0-9][A-Za-zА-Яа-я0-9._\/\-]{1,40})/i,
  );
  if (explicitMatch && explicitMatch[1] && /\d/.test(explicitMatch[1])) {
    return explicitMatch[1].replace(/^[\s._\-]+|[\s._\-]+$/g, "").slice(0, 50);
  }
  const cleaned = base
    .replace(/\s+/g, " ")
    .replace(/^[\s._\-]+|[\s._\-]+$/g, "")
    .slice(0, 50);
  if (cleaned && /\d/.test(cleaned) && cleaned.length >= 2) {
    return cleaned;
  }
  return cleaned.length >= 2 && cleaned.length <= 40 ? cleaned : "";
}

function generateDefaultInvoiceDocNo() {
  const now = new Date();
  return `IN-${String(now.getDate()).padStart(2, "0")}.${String(
    now.getMonth() + 1,
  ).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;
}

function isColumnNumberingRow(model, r) {
  if (!model || r < 0 || r >= model.rowCount) return false;
  const nums = [];
  let nonEmpty = 0;
  const seenAnchors = new Set();

  for (let c = 0; c < model.colCount; c++) {
    const a = model.getAnchor(r, c);
    const aKey = `${a.r}:${a.c}`;
    if (seenAnchors.has(aKey)) continue;
    seenAnchors.add(aKey);

    const txt = model.getCleanText(r, c);
    if (!txt) continue;
    nonEmpty++;
    const m = txt.match(/^(\d{1,2})[.)]?$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n >= 1 && n <= 60) nums.push(n);
    }
  }

  if (nonEmpty < 3 || nums.length < 3) return false;
  if (nums.length / nonEmpty < 0.7) return false;
  if (nums[0] > 2) return false;

  let incSteps = 0;
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] > nums[i - 1] && nums[i] - nums[i - 1] <= 3) {
      incSteps++;
    } else if (nums[i] < nums[i - 1]) {
      return false;
    }
  }
  return incSteps >= Math.max(2, nums.length - 2);
}

function extractInvoiceSupplierWithMeta(model, dict, maxScanRow) {
  if (!model || model.isEmpty) return { value: "", cell: null, source: "none" };
  const limit = Math.min(
    model.rowCount,
    Number.isInteger(maxScanRow) && maxScanRow > 0 ? maxScanRow : 20,
  );
  const scanRows = [];
  for (let r = 0; r < limit; r++) {
    scanRows.push(model.getRowArray(r));
  }
  const value = extractInvoiceSupplier(scanRows, dict);
  if (!value) return { value: "", cell: null, source: "none" };

  const normVal = value.toLowerCase().replace(/\s+/g, " ").trim();
  let foundCell = null;
  for (let r = 0; r < limit && !foundCell; r++) {
    for (let c = 0; c < model.colCount; c++) {
      const txt = model.getCleanText(r, c).toLowerCase();
      if (!txt) continue;
      if (txt === normVal || txt.includes(normVal)) {
        const a = model.getAnchor(r, c);
        foundCell = { r: a.r, c: a.c };
        break;
      }
    }
  }
  return { value, cell: foundCell, source: foundCell ? "auto_cell" : "auto" };
}

function extractInvoiceDocNoWithMeta(model, dict, fileName, maxScanRow) {
  if (model && !model.isEmpty) {
    const limit = Math.min(
      model.rowCount,
      Number.isInteger(maxScanRow) && maxScanRow > 0 ? maxScanRow : 20,
    );
    const scanRows = [];
    for (let r = 0; r < limit; r++) {
      scanRows.push(model.getRowArray(r));
    }
    const value = extractInvoiceDocNo(scanRows, dict);
    if (value) {
      const normVal = value.toLowerCase().replace(/\s+/g, " ").trim();
      let foundCell = null;
      for (let r = 0; r < limit && !foundCell; r++) {
        for (let c = 0; c < model.colCount; c++) {
          const txt = model.getCleanText(r, c).toLowerCase();
          if (!txt) continue;
          if (txt === normVal || txt.includes(normVal)) {
            const a = model.getAnchor(r, c);
            foundCell = { r: a.r, c: a.c };
            break;
          }
        }
      }
      return { value, cell: foundCell, source: foundCell ? "auto_cell" : "auto" };
    }
  }

  const fromFile = extractDocNoFromFileName(fileName);
  if (fromFile) {
    return { value: fromFile, cell: null, source: "filename" };
  }
  return { value: generateDefaultInvoiceDocNo(), cell: null, source: "default" };
}

function buildMultiRowHeaders(
  model,
  headerStartRow,
  headerEndRow,
  colIndices,
  colTagAssignments,
  tr,
) {
  const headers = [];
  const assignments = colTagAssignments || {};
  const hasHeaderZone =
    Number.isInteger(headerStartRow) &&
    Number.isInteger(headerEndRow) &&
    headerStartRow >= 0 &&
    headerEndRow >= headerStartRow &&
    headerStartRow < model.rowCount;

  const hEnd = hasHeaderZone ? Math.min(headerEndRow, model.rowCount - 1) : -1;

  for (let i = 0; i < colIndices.length; i++) {
    const c = colIndices[i];
    const assign = assignments[c] || null;
    if (assign && String(assign.customName || "").trim()) {
      headers.push(String(assign.customName).trim());
      continue;
    }

    let built = "";
    if (hasHeaderZone) {
      const parts = [];
      const seenLower = new Set();

      for (let r = headerStartRow; r <= hEnd; r++) {
        const a = model.getAnchor(r, c);
        const txt = model.getCleanText(r, c);
        if (!txt || txt.length > 45) continue;

        // Если это верхняя строка многоэтажной шапки с широким горизонтальным merge
        // над разными подколонками (например, SPECIFICATION над Code|Brand|Size), пропускаем групповой префикс
        if (r < hEnd && a.ec - a.sc >= 1) {
          const subLabels = new Set();
          for (let sc = a.sc; sc <= Math.min(a.ec, model.colCount - 1); sc++) {
            for (let sr = r + 1; sr <= hEnd; sr++) {
              const subTxt = model.getCleanText(sr, sc);
              if (subTxt && subTxt.toLowerCase() !== txt.toLowerCase() && !isUnitOrCurrencyLabel(subTxt)) {
                subLabels.add(subTxt.toLowerCase());
              }
            }
          }
          if (subLabels.size >= 2) {
            continue;
          }
        }

        const low = txt.toLowerCase();
        if (seenLower.has(low)) continue;
        seenLower.add(low);
        parts.push(txt);
      }

      if (parts.length === 1) {
        built = parts[0];
      } else if (parts.length >= 2) {
        const last = parts[parts.length - 1];
        if (isUnitOrCurrencyLabel(last)) {
          built = `${parts.slice(0, -1).join(" ")} (${last})`;
        } else {
          built = parts.join(" ");
        }
      }
    }

    if (!built && assign && Array.isArray(assign.tags) && assign.tags.length > 0) {
      built = assign.tags.map((tg) => tg.label || tg.sysKey).join(" + ");
    }
    if (!built) {
      const colLetter = XLSX.utils.encode_col(c);
      built = `${(tr && tr("col_prefix")) || "Колонка"} ${colLetter}`;
    }
    headers.push(built);
  }

  return headers;
}

function getColumnSignificanceMap(model, layout, dict, templateData, tr) {
  const sigMap = {};
  if (!model || model.isEmpty || !layout) return sigMap;

  const tFn =
    typeof tr === "function"
      ? tr
      : typeof getSheetPreviewTranslator === "function"
        ? getSheetPreviewTranslator()
        : (k) => k;

  const allCols = [];
  for (let c = 0; c < model.colCount; c++) allCols.push(c);

  const rawHeaders = buildMultiRowHeaders(
    model,
    layout.headerStartRow,
    layout.headerEndRow,
    allCols,
    layout.colTagAssignments,
    null,
  );

  const normStr = (v) => String(v || "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const compactStr = (v) => normStr(v).replace(/\s+/g, "");

  // Фразы итогов/сумм (например, TOTAL AMOUNT), которые НЕ являются ценой за единицу
  const NOT_PRICE_OR_QTY_RX =
    /(?:^|\b)(?:total\s*amount|amount|sub\s*total|subtotal|grand\s*total|сумма|итого|всего|стоимость\s*всего)(?:\b|$)/i;

  const buildSynList = (dictKeys, extraWords) => {
    const out = [];
    const seen = new Set();
    const pushWord = (w) => {
      const n = normStr(w);
      if (!n || seen.has(n)) return;
      seen.add(n);
      out.push(n);
    };
    (dictKeys || []).forEach((dk) => {
      if (dict && dict[dk]) {
        const arr = Array.isArray(dict[dk]) ? dict[dk] : String(dict[dk]).split(",");
        arr.forEach(pushWord);
      }
    });
    (extraWords || []).forEach(pushWord);
    return out;
  };

  const matchSynList = (hdrLow, hdrCompact, syns) => {
    for (let i = 0; i < syns.length; i++) {
      const s = syns[i];
      const sc = s.replace(/\s+/g, "");
      if (hdrLow === s || hdrCompact === sc) return true;
      if (s.length >= 4 && hdrLow.includes(s)) return true;
    }
    return false;
  };

  // Базовые поля POS с чётким разделением на обязательные (req: true) и доп. (req: false)
  const posFieldMatchers = [
    {
      sysKey: "name",
      req: true,
      label: tFn("pos_name") || "Наименование",
      syns: buildSynList(["name", "Наименование товара"], [
        "name", "item", "item name", "product", "description", "goods",
        "наименование", "название", "товар", "описание",
      ]),
    },
    {
      sysKey: "qty",
      req: true,
      label: tFn("pos_qty") || "Количество",
      syns: buildSynList(["qty", "quantity", "Количество"], [
        "qty", "quantity", "pcs", "sets", "кол-во", "количество", "шт", "к-во",
      ]),
    },
    {
      sysKey: "price",
      req: true,
      label: tFn("pos_price") || "Цена закупа",
      excludeRx: NOT_PRICE_OR_QTY_RX,
      syns: buildSynList(["price", "cost", "Закупочная цена", "Розничная цена"], [
        "price", "unit price", "cost", "цена", "цена закупа", "закуп", "прайс",
      ]),
    },
    {
      sysKey: "barcode",
      req: false,
      label: tFn("pos_barcode") || "Код / Штрихкод",
      syns: buildSynList(["barcode", "id", "code", "Артикул / Код товара"], [
        "barcode", "code", "sku", "article", "item id", "item_id",
        "артикул", "штрихкод", "код",
      ]),
    },
    {
      sysKey: "cbm",
      req: false,
      label: tFn("pos_cbm") || "Объем (CBM)",
      syns: buildSynList(["cbm", "Объем (CBM)"], ["cbm", "volume", "объем", "объём"]),
    },
    {
      sysKey: "weight",
      req: false,
      label: tFn("pos_weight") || "Вес (кг)",
      syns: buildSynList(["weight", "Вес (кг)"], ["weight", "вес", "g.w.", "n.w.", "gross weight", "net weight"]),
    },
  ];

  // Поля шаблона Kaspi + память mapper_memory
  const kaspiFieldMatchers = [];
  if (
    window.currentImportMode === "kaspi" &&
    templateData &&
    Array.isArray(templateData.systemKeys) &&
    Array.isArray(templateData.humanNames)
  ) {
    let mem = {};
    if (templateData.memoryJson) {
      try {
        mem =
          typeof templateData.memoryJson === "string"
            ? JSON.parse(templateData.memoryJson)
            : templateData.memoryJson || {};
      } catch (_) {
        mem = {};
      }
    }
    const reqs = Array.isArray(templateData.requirements) ? templateData.requirements : [];
    for (let i = 0; i < templateData.systemKeys.length; i++) {
      const sk = String(templateData.systemKeys[i] || "").trim();
      const hn = String(templateData.humanNames[i] || "").trim();
      if (!sk || !hn) continue;
      if (sk.toLowerCase().includes("sku") || hn.toLowerCase().includes("артикул")) continue;

      const reqStr = String(reqs[i] || "").toLowerCase();
      const isReq = reqStr.includes("обязательн") && !reqStr.includes("необязательн");
      const cleanLabel = hn.replace(/\*/g, "").trim();

      const learned = [];
      const rawMem = mem[sk];
      if (Array.isArray(rawMem)) rawMem.forEach((v) => learned.push(v));
      else if (typeof rawMem === "string") learned.push(rawMem);

      const syns = buildSynList([sk, hn, cleanLabel], [cleanLabel, ...learned]);
      if (syns.length > 0) {
        kaspiFieldMatchers.push({
          sysKey: sk,
          req: isReq,
          label: cleanLabel,
          syns,
        });
      }
    }
  }

  for (let c = 0; c < model.colCount; c++) {
    // 1. Приоритет: явно назначенные пользователем теги на колонке
    const assign = layout.colTagAssignments && layout.colTagAssignments[c];
    if (assign && Array.isArray(assign.tags) && assign.tags.length > 0) {
      const hasReq = assign.tags.some(
        (tg) =>
          tg &&
          (tg.req === true ||
            tg.sysKey === "name" ||
            tg.sysKey === "qty" ||
            tg.sysKey === "price"),
      );
      const labels = assign.tags
        .map((tg) => String((tg && (tg.label || tg.humanName || tg.sysKey)) || "").replace(/\*/g, "").trim())
        .filter(Boolean);
      sigMap[c] = {
        level: hasReq ? "required" : "optional",
        label: labels.join(", "),
        manual: true,
      };
      continue;
    }

    const hdr = String(rawHeaders[c] || "").trim();
    const hdrLow = normStr(hdr);
    const hdrCompact = compactStr(hdr);
    if (!hdrLow || /^колонка\s+[a-z]+$/i.test(hdrLow) || /^баған\s+[a-z]+$/i.test(hdrLow)) {
      continue;
    }

    let bestLevel = null; // "required" | "optional"
    let bestLabel = "";

    // 2. Проверка по полям Kaspi (если режим База + Kaspi)
    for (let i = 0; i < kaspiFieldMatchers.length; i++) {
      const km = kaspiFieldMatchers[i];
      if (matchSynList(hdrLow, hdrCompact, km.syns)) {
        if (!bestLevel || (km.req && bestLevel !== "required")) {
          bestLevel = km.req ? "required" : "optional";
          bestLabel = km.label;
        }
        if (bestLevel === "required") break;
      }
    }

    // 3. Проверка по базовым полям POS (обязательные имеют приоритет над доп. полями)
    for (let i = 0; i < posFieldMatchers.length; i++) {
      const pm = posFieldMatchers[i];
      if (pm.excludeRx && pm.excludeRx.test(hdrLow)) continue;
      if (matchSynList(hdrLow, hdrCompact, pm.syns)) {
        if (!bestLevel || (pm.req && bestLevel !== "required")) {
          bestLevel = pm.req ? "required" : "optional";
          bestLabel = pm.label;
        }
        if (bestLevel === "required") break;
      }
    }

    // 4. Мягкий резерв: getColumnHeaderHint (например, Brand / Size / Pattern / Category)
    if (!bestLevel && !NOT_PRICE_OR_QTY_RX.test(hdrLow) && typeof window.getColumnHeaderHint === "function") {
      const hint = window.getColumnHeaderHint(hdr);
      if (hint && hint.label) {
        bestLevel = "optional";
        bestLabel = hint.label;
      }
    }

    if (bestLevel) {
      sigMap[c] = {
        level: bestLevel,
        label: bestLabel || hdr,
        manual: false,
      };
    }
  }

  return sigMap;
}

function autoDetectInvoiceLayout(model, dict, fileName, templateData, sheetName) {
  if (!model || model.isEmpty) {
    return {
      supplier: "",
      supplierCell: null,
      docNo: extractDocNoFromFileName(fileName) || generateDefaultInvoiceDocNo(),
      docNoCell: null,
      headerStartRow: -1,
      headerEndRow: -1,
      numberingRow: null,
      dataStartRow: 0,
      dataEndRow: -1,
      activeCols: [],
      nonEmptyCols: [],
      colTagAssignments: {},
      estimatedDataRows: 0,
    };
  }

  // Строим плотные строки 0..rowCount-1 (без смещений!) для точного автопоиска границ
  const denseRows = new Array(model.rowCount);
  for (let r = 0; r < model.rowCount; r++) {
    denseRows[r] = model.getRowArray(r);
  }

  const isInitial = isInitialStockUpload(fileName, sheetName);
  const parsed = parseInvoiceTableFromSheet(
    denseRows,
    model.rawSheet,
    0,
    dict,
    { isInitialStock: isInitial },
  );

  let headerEndRow = parsed.headerIdx >= 0 ? parsed.headerIdx : -1;
  let headerStartRow = headerEndRow;

  // Проверяем до 2 строк вверх для многоэтажной шапки (2–3 строки)
  if (headerEndRow > 0) {
    for (let up = 1; up <= 2; up++) {
      const candRowIdx = headerEndRow - up;
      if (candRowIdx < 0) break;
      if (isValidUpperHeaderRow(denseRows[candRowIdx], model.rawSheet, candRowIdx)) {
        headerStartRow = candRowIdx;
      } else {
        break;
      }
    }
  }

  // Проверяем строку нумерации колонок (1 | 2 | 3...) сразу под шапкой
  let numberingRow = null;
  let dataStartRow = headerEndRow >= 0 ? headerEndRow + 1 : 0;
  if (headerEndRow >= 0 && dataStartRow < model.rowCount && isColumnNumberingRow(model, dataStartRow)) {
    numberingRow = dataStartRow;
    dataStartRow = numberingRow + 1;
  }

  // Ищем нижнюю границу таблицы данных (dataEndRow)
  let dataEndRow = -1;
  let estimatedDataRows = 0;
  let strikes = 0;
  const expectedCols = Math.max(2, model.colCount);

  for (let r = dataStartRow; r < model.rowCount; r++) {
    const row = denseRows[r];
    const filled = row.filter((c) => cleanInvoiceCellText(c) !== "").length;
    if (filled === 0) {
      if (isInitial) continue;
      strikes++;
      if (strikes >= 2) break;
      continue;
    }
    if (!isInitial && isFooterInvoiceRow(row, model.rawSheet, r, expectedCols)) {
      break;
    }
    const uniqueCount = getUniqueRowTexts(row).length;
    const numCount = row.filter((c) => isNumericLikeCell(c)).length;
    const minCols = expectedCols <= 2 ? 2 : 3;
    if (filled >= minCols && uniqueCount >= minCols && numCount >= 1) {
      dataEndRow = r;
      estimatedDataRows++;
      strikes = 0;
    } else if (isInitial) {
      continue;
    } else {
      strikes++;
      if (strikes >= 2) break;
    }
  }

  if (dataEndRow < dataStartRow && dataStartRow < model.rowCount) {
    // Фоллбэк: если таблица без явных цифр (например, прайс без цен), берём до последней непустой строки
    for (let r = model.rowCount - 1; r >= dataStartRow; r--) {
      const hasAny = denseRows[r].some((c) => cleanInvoiceCellText(c) !== "");
      if (hasAny) {
        dataEndRow = r;
        break;
      }
    }
  }

  // По умолчанию включены ВСЕ непустые колонки в зоне таблицы (headerStartRow..dataEndRow)
  const scanTop = headerStartRow >= 0 ? headerStartRow : dataStartRow;
  const scanBot = dataEndRow >= scanTop ? dataEndRow : model.rowCount - 1;
  const nonEmptyCols = [];
  for (let c = 0; c < model.colCount; c++) {
    let hasVal = false;
    for (let r = Math.max(0, scanTop); r <= Math.min(model.rowCount - 1, scanBot); r++) {
      if (model.getCleanText(r, c) !== "") {
        hasVal = true;
        break;
      }
    }
    if (hasVal) nonEmptyCols.push(c);
  }

  // Поставщик и № накладной (ищем до начала шапки или в первых 20 строках)
  const metaScanLimit = headerStartRow > 1 ? Math.min(25, headerStartRow) : Math.min(20, model.rowCount);
  const supMeta = extractInvoiceSupplierWithMeta(model, dict, metaScanLimit);
  const docMeta = extractInvoiceDocNoWithMeta(model, dict, fileName, metaScanLimit);

  return {
    supplier: supMeta.value || "",
    supplierCell: supMeta.cell,
    docNo: docMeta.value || "",
    docNoCell: docMeta.cell,
    headerStartRow,
    headerEndRow,
    numberingRow,
    dataStartRow,
    dataEndRow,
    activeCols: nonEmptyCols.slice(),
    nonEmptyCols: nonEmptyCols.slice(),
    colTagAssignments: {},
    estimatedDataRows,
    skipImportedRows: true,
    _rangeEditedManually: false,
    _docNoEditedManually: false,
    _autoAppliedShipments: false,
  };
}

function cloneInvoiceLayout(layout) {
  if (!layout) return null;
  const clonedTags = {};
  if (layout.colTagAssignments && typeof layout.colTagAssignments === "object") {
    Object.keys(layout.colTagAssignments).forEach((k) => {
      const entry = layout.colTagAssignments[k];
      if (!entry) return;
      clonedTags[k] = {
        customName: String(entry.customName || ""),
        tags: Array.isArray(entry.tags)
          ? entry.tags.map((tg) => Object.assign({}, tg))
          : [],
      };
    });
  }
  return {
    supplier: String(layout.supplier || ""),
    supplierCell: layout.supplierCell
      ? { r: layout.supplierCell.r, c: layout.supplierCell.c }
      : null,
    docNo: String(layout.docNo || ""),
    docNoCell: layout.docNoCell
      ? { r: layout.docNoCell.r, c: layout.docNoCell.c }
      : null,
    headerStartRow: layout.headerStartRow,
    headerEndRow: layout.headerEndRow,
    numberingRow: layout.numberingRow !== undefined ? layout.numberingRow : null,
    dataStartRow: layout.dataStartRow,
    dataEndRow: layout.dataEndRow,
    activeCols: Array.isArray(layout.activeCols) ? layout.activeCols.slice() : [],
    nonEmptyCols: Array.isArray(layout.nonEmptyCols) ? layout.nonEmptyCols.slice() : [],
    colTagAssignments: clonedTags,
    estimatedDataRows: layout.estimatedDataRows || 0,
    skipImportedRows: layout.skipImportedRows !== false,
    _rangeEditedManually: Boolean(layout._rangeEditedManually),
    _docNoEditedManually: Boolean(layout._docNoEditedManually),
    _autoAppliedShipments: Boolean(layout._autoAppliedShipments),
  };
}

function computeLayoutStructureKey(sheetIdx, layout) {
  if (!layout) return "";
  const sortedCols = (Array.isArray(layout.activeCols) ? layout.activeCols : [])
    .slice()
    .sort((a, b) => a - b);
  const tagParts = Object.keys(layout.colTagAssignments || {})
    .sort((a, b) => Number(a) - Number(b))
    .map((c) => {
      const entry = layout.colTagAssignments[c];
      const name = String((entry && entry.customName) || "").trim();
      const tks = ((entry && entry.tags) || [])
        .map((t) => String(t.sysKey || ""))
        .sort()
        .join(",");
      return `${c}:${name}:${tks}`;
    });
  return JSON.stringify({
    s: sheetIdx,
    hs: layout.headerStartRow,
    he: layout.headerEndRow,
    nr: layout.numberingRow,
    ds: layout.dataStartRow,
    de: layout.dataEndRow,
    sk: layout.skipImportedRows !== false,
    cols: sortedCols,
    tags: tagParts,
  });
}

function computeSheetContentSignature(model) {
  if (!model || model.isEmpty || !model.rawSheet) return "";
  const rawSheet = model.rawSheet;
  const entries = [];
  const keys = Object.keys(rawSheet);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!k || k[0] === "!") continue;
    let coord = null;
    try {
      coord = XLSX.utils.decode_cell(k);
    } catch (_) {
      continue;
    }
    if (!coord || coord.r < 0 || coord.c < 0 || coord.c >= 200) continue;
    const txt = cleanInvoiceCellText(formatSheetCellForPreview(rawSheet[k]));
    if (!txt) continue;
    entries.push({ r: coord.r, c: coord.c, txt });
  }
  if (entries.length === 0) return "";

  entries.sort((a, b) => a.r - b.r || a.c - b.c);

  // Двойной 32-битный FNV-1a (64-битная подпись) по всему нормализованному содержимому листа
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  for (let i = 0; i < entries.length; i++) {
    const line = `${entries[i].r}:${entries[i].c}=${entries[i].txt}\n`;
    for (let j = 0; j < line.length; j++) {
      const ch = line.charCodeAt(j);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= ch ^ ((i + j + 1) & 0xff);
      h2 = Math.imul(h2, 0x01000193);
    }
  }
  return (
    "ssig_" +
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0")
  );
}

function compressRowNumsToRanges(rowNums1Based) {
  if (!Array.isArray(rowNums1Based) || rowNums1Based.length === 0) return [];
  const uniq = new Set();
  for (let i = 0; i < rowNums1Based.length; i++) {
    const n = Number(rowNums1Based[i]);
    if (Number.isInteger(n) && n >= 1) uniq.add(n);
  }
  if (uniq.size === 0) return [];
  const sorted = Array.from(uniq).sort((a, b) => a - b);
  const ranges = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push([start, end]);
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push([start, end]);
  return ranges;
}

function formatRowRangesSummary(ranges, maxParts = 6) {
  if (!Array.isArray(ranges) || ranges.length === 0) return "";
  const parts = ranges.slice(0, maxParts).map((pair) => {
    const a = Number(pair[0]);
    const b = Number(pair[1]);
    return a === b ? String(a) : `${a}–${b}`;
  });
  if (ranges.length > maxParts) parts.push("…");
  return parts.join(", ");
}

async function fetchShipmentsIndexSafe() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return null;
  }
  const targetUrl =
    typeof GATEWAY_URL !== "undefined" && GATEWAY_URL
      ? GATEWAY_URL
      : typeof APPS_SCRIPT_URL !== "undefined" && APPS_SCRIPT_URL
        ? APPS_SCRIPT_URL
        : "";
  const apiKey =
    typeof CLIENT_API_KEY !== "undefined" && CLIENT_API_KEY
      ? CLIENT_API_KEY
      : "";
  if (!targetUrl || !apiKey || typeof window.smartFetch !== "function") {
    return null;
  }

  try {
    const fetchPromise = window.smartFetch(
      targetUrl,
      { action: "getShipmentsIndex", api_key: apiKey },
      null,
      1,
    );
    const timeoutPromise = new Promise((resolve) =>
      setTimeout(() => resolve(null), 10000),
    );
    const res = await Promise.race([fetchPromise, timeoutPromise]);
    if (res && res.success && Array.isArray(res.shipments)) {
      return res.shipments;
    }
  } catch (e) {
    console.warn("getShipmentsIndex silent fallback:", e);
  }
  return null;
}

function analyzeSheetAgainstShipments(sheet, layout, fileName, shipments) {
  const emptyRes = {
    mode: "none",
    importedRowMap: new Map(),
    matchedShipments: [],
    latestShipment: null,
    totalDataRows: 0,
    importedDataRowsCount: 0,
    remainingDataRowsCount: 0,
    isFullyImported: false,
    isPartiallyImported: false,
    suggestedTailRange: null,
    suggestedDocNo: "",
    fuzzyMatch: null,
  };
  if (
    !sheet ||
    !sheet.model ||
    sheet.model.isEmpty ||
    !Array.isArray(shipments) ||
    shipments.length === 0
  ) {
    return emptyRes;
  }

  const normDoc = (v) =>
    String(v || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "");
  const normFile = (v) => String(v || "").trim().toLowerCase();

  const existingDocNoSet = new Set();
  for (let i = 0; i < shipments.length; i++) {
    const d = normDoc(shipments[i] && shipments[i].docNo);
    if (d) existingDocNoSet.add(d);
  }

  const suggestFreeDocNo = (rawDoc) => {
    const clean = String(rawDoc || "").trim();
    if (!clean) return "";
    if (!existingDocNoSet.has(normDoc(clean))) return "";
    const base = clean.replace(/-\d+$/, "").trim() || clean;
    for (let n = 2; n <= 99; n++) {
      const cand = `${base}-${n}`;
      if (!existingDocNoSet.has(normDoc(cand))) return cand;
    }
    return `${base}-2`;
  };

  // Сценарий А: точное совпадение подписи содержимого листа (sheet_sig)
  const sig = String(sheet.sheetSig || "").trim();
  const exactMatches = sig
    ? shipments.filter(
        (s) =>
          s &&
          s.source &&
          typeof s.source === "object" &&
          String(s.source.sheet_sig || "").trim() === sig,
      )
    : [];

  if (exactMatches.length > 0) {
    const importedRowMap = new Map();
    const maxRow1 = sheet.model.rowCount;
    for (let i = 0; i < exactMatches.length; i++) {
      const m = exactMatches[i];
      const ranges =
        m.source && Array.isArray(m.source.row_ranges)
          ? m.source.row_ranges
          : [];
      const info = {
        docNo: String(m.docNo || "").trim(),
        date: String(m.date || "").trim(),
      };
      for (let j = 0; j < ranges.length; j++) {
        const pair = ranges[j];
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const a = Math.max(1, Math.min(maxRow1, Math.floor(Number(pair[0]) || 0)));
        const b = Math.max(1, Math.min(maxRow1, Math.floor(Number(pair[1]) || 0)));
        if (a < 1 || b < 1) continue;
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        for (let r1 = lo; r1 <= hi; r1++) {
          importedRowMap.set(r1, info);
        }
      }
    }

    const latestShipment = exactMatches[exactMatches.length - 1];
    const baseLay = sheet.initialLayout || layout;
    const dStart = baseLay ? Math.max(0, baseLay.dataStartRow) : 0;
    const dEnd = baseLay
      ? Math.min(sheet.model.rowCount - 1, baseLay.dataEndRow)
      : -1;

    const importedInData = [];
    const unimportedInData = [];
    if (dEnd >= dStart) {
      for (let r = dStart; r <= dEnd; r++) {
        if (baseLay && baseLay.numberingRow !== null && r === baseLay.numberingRow) {
          continue;
        }
        const rowVals = sheet.model.getRowArray(r);
        let hasAny = false;
        for (let c = 0; c < rowVals.length; c++) {
          if (cleanInvoiceCellText(rowVals[c]) !== "") {
            hasAny = true;
            break;
          }
        }
        if (!hasAny) continue;
        if (importedRowMap.has(r + 1)) {
          importedInData.push(r);
        } else {
          unimportedInData.push(r);
        }
      }
    }

    const totalDataRows = importedInData.length + unimportedInData.length;
    const importedDataRowsCount = importedInData.length;
    const remainingDataRowsCount = unimportedInData.length;
    const isFullyImported =
      (totalDataRows > 0 && remainingDataRowsCount === 0) ||
      (totalDataRows === 0 && importedRowMap.size > 0);
    const isPartiallyImported =
      importedDataRowsCount > 0 && remainingDataRowsCount > 0;

    let suggestedTailRange = null;
    if (isPartiallyImported && unimportedInData.length > 0) {
      const firstUnimp = unimportedInData[0];
      const lastUnimp = unimportedInData[unimportedInData.length - 1];
      // Автоподстановка хвоста, если верхний блок данных уже принят
      if (firstUnimp > dStart) {
        suggestedTailRange = [firstUnimp, lastUnimp];
      }
    }

    const baseDocForSuggest = String(
      (layout && layout.docNo) ||
        (baseLay && baseLay.docNo) ||
        (latestShipment && latestShipment.docNo) ||
        "",
    ).trim();
    const suggestedDocNo = isPartiallyImported
      ? suggestFreeDocNo(baseDocForSuggest)
      : "";

    return {
      mode: "exact_sig",
      importedRowMap,
      matchedShipments: exactMatches,
      latestShipment,
      totalDataRows,
      importedDataRowsCount,
      remainingDataRowsCount,
      isFullyImported,
      isPartiallyImported,
      suggestedTailRange,
      suggestedDocNo,
      fuzzyMatch: null,
    };
  }

  // Сценарий Б: sheet_sig отсутствует или изменился, но совпал docNo или fileName
  const curDocNorm = normDoc(layout && layout.docNo);
  const curFileNorm = normFile(fileName);
  let fuzzyMatch = null;

  if (curDocNorm) {
    for (let i = shipments.length - 1; i >= 0; i--) {
      const s = shipments[i];
      if (s && normDoc(s.docNo) === curDocNorm) {
        fuzzyMatch = {
          docNo: String(s.docNo || "").trim(),
          date: String(s.date || "").trim(),
          reason: "docNo",
        };
        break;
      }
    }
  }
  if (!fuzzyMatch && curFileNorm) {
    for (let i = shipments.length - 1; i >= 0; i--) {
      const s = shipments[i];
      if (s && normFile(s.fileName) === curFileNorm) {
        fuzzyMatch = {
          docNo: String(s.docNo || "").trim(),
          date: String(s.date || "").trim(),
          reason: "fileName",
        };
        break;
      }
    }
  }

  if (fuzzyMatch) {
    return Object.assign({}, emptyRes, {
      mode: "fuzzy_warn",
      latestShipment: fuzzyMatch,
      fuzzyMatch,
    });
  }

  return emptyRes;
}

function openImportedRowsConfirmModal(overlappingRows1Based, newRowsCount, tr) {
  return new Promise((resolve) => {
    const existing = document.getElementById("layout-dup-confirm-overlay");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const overlay = document.createElement("div");
    overlay.id = "layout-dup-confirm-overlay";
    overlay.className = "ip-submodal-overlay ip-submodal-overlay--dup";

    const cleanup = () => {
      document.removeEventListener("keydown", onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
    const finish = (val) => {
      cleanup();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      }
    };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) finish(false);
    });

    const card = document.createElement("div");
    card.className = "ip-submodal-card ip-submodal-card--dup";

    const hdr = document.createElement("div");
    hdr.className = "ip-submodal-header";
    const title = document.createElement("div");
    title.className = "ip-submodal-title";
    title.textContent = "⚠️ " + tr("layout_dup_confirm_title");
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "modal-close-btn";
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => finish(false));
    hdr.appendChild(title);
    hdr.appendChild(closeBtn);

    const body = document.createElement("div");
    body.className = "ip-dup-confirm-body";

    const rangesText = formatRowRangesSummary(
      compressRowNumsToRanges(overlappingRows1Based),
      8,
    );
    const desc = document.createElement("div");
    desc.className = "ip-dup-confirm-desc";
    desc.textContent = tr("layout_dup_confirm_desc", {
      count: overlappingRows1Based.length,
      rows: rangesText,
    });
    body.appendChild(desc);

    if (newRowsCount > 0) {
      const tip = document.createElement("div");
      tip.className = "ip-dup-confirm-tip";
      tip.textContent = tr("layout_dup_confirm_tip_new", {
        count: newRowsCount,
      });
      body.appendChild(tip);
    }

    const footer = document.createElement("div");
    footer.className = "ip-submodal-footer";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "sheet-preview-btn sheet-preview-btn--secondary";
    cancelBtn.textContent = tr("btn_cancel");
    cancelBtn.addEventListener("click", () => finish(false));

    const proceedBtn = document.createElement("button");
    proceedBtn.type = "button";
    proceedBtn.className = "sheet-preview-btn sheet-preview-btn--warn";
    proceedBtn.textContent = tr("layout_dup_confirm_proceed");
    proceedBtn.addEventListener("click", () => finish(true));

    footer.appendChild(cancelBtn);
    footer.appendChild(proceedBtn);

    card.appendChild(hdr);
    card.appendChild(body);
    card.appendChild(footer);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  });
}

function evaluateWorkbookSheets(workbook, dict, fileName, templateData) {
  const sheets = [];
  const names = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];

  for (let i = 0; i < names.length; i++) {
    const sName = names[i];
    const rawSheet = workbook.Sheets[sName];
    const model = createSheetMergeModel(rawSheet);
    const sheetSig = computeSheetContentSignature(model);
    if (model.isEmpty) {
      sheets.push({
        name: sName,
        rawSheet,
        model,
        sheetSig: "",
        evalKind: "empty",
        estimatedRows: 0,
        initialLayout: autoDetectInvoiceLayout(model, dict, fileName, templateData, sName),
        currentLayout: null,
      });
      continue;
    }

    const autoLayout = autoDetectInvoiceLayout(model, dict, fileName, templateData, sName);
    const hasTable =
      autoLayout.headerEndRow >= 0 && autoLayout.estimatedDataRows >= 1;
    sheets.push({
      name: sName,
      rawSheet,
      model,
      sheetSig,
      evalKind: hasTable ? "table" : "summary",
      estimatedRows: autoLayout.estimatedDataRows || 0,
      initialLayout: cloneInvoiceLayout(autoLayout),
      currentLayout: cloneInvoiceLayout(autoLayout),
    });
  }

  // Автовыбор лучшего листа: приоритет листу с таблицей и макс. числом строк
  let recommendedIdx = 0;
  let bestScore = -1;

  sheets.forEach((sh, idx) => {
    let score = 0;
    if (sh.evalKind === "table") {
      score += 10000 + Math.min(sh.estimatedRows, 5000);
    } else if (sh.evalKind === "summary") {
      score += 100 + Math.min(sh.model.rowCount, 500);
    }
    if (score > bestScore) {
      bestScore = score;
      recommendedIdx = idx;
    }
  });

  return { sheets, recommendedIdx };
}

function getColumnTagOptions(templateData, tr) {
  const posFields = [
    { sysKey: "name", label: tr("pos_name") || "Наименование", isKaspi: false, req: true },
    { sysKey: "qty", label: tr("pos_qty") || "Количество", isKaspi: false, req: true },
    { sysKey: "price", label: tr("pos_price") || "Цена закупа", isKaspi: false, req: true },
    { sysKey: "barcode", label: tr("pos_barcode") || "Код / Штрихкод", isKaspi: false, req: false },
    { sysKey: "cbm", label: tr("pos_cbm") || "Объем (CBM)", isKaspi: false, req: false },
    { sysKey: "weight", label: tr("pos_weight") || "Вес (кг)", isKaspi: false, req: false },
  ];

  const kaspiFields = [];
  if (
    window.currentImportMode === "kaspi" &&
    templateData &&
    Array.isArray(templateData.systemKeys) &&
    Array.isArray(templateData.humanNames)
  ) {
    const reqs = Array.isArray(templateData.requirements) ? templateData.requirements : [];
    const seen = new Set();
    for (let i = 0; i < templateData.systemKeys.length; i++) {
      const sk = String(templateData.systemKeys[i] || "").trim();
      const hn = String(templateData.humanNames[i] || "").trim();
      if (!sk || !hn) continue;
      // Критический инвариант: merchant_sku всегда заполняется штрихкодом БД
      if (sk.toLowerCase().includes("sku") || hn.toLowerCase().includes("артикул")) {
        continue;
      }
      if (seen.has(sk)) continue;
      seen.add(sk);
      const reqStr = String(reqs[i] || "").toLowerCase();
      const isReq = reqStr.includes("обязательн") && !reqStr.includes("необязательн");
      kaspiFields.push({
        sysKey: sk,
        label: hn,
        humanName: hn,
        isKaspi: true,
        req: isReq,
      });
    }
  }

  return { posFields, kaspiFields };
}

function openLayoutSupplierPickerModal(currentVal) {
  return new Promise((resolve) => {
    const tr = getSheetPreviewTranslator();
    const existing = document.getElementById("layout-supplier-picker-overlay");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const suppliers = getAvailablePosSuppliers();

    const overlay = document.createElement("div");
    overlay.id = "layout-supplier-picker-overlay";
    overlay.className = "ip-submodal-overlay ip-submodal-overlay--sup";

    const cleanup = () => {
      document.removeEventListener("keydown", onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
    const close = (val) => {
      cleanup();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close(null);
      }
    };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close(null);
    });

    const card = document.createElement("div");
    card.className = "ip-submodal-card";

    const hdr = document.createElement("div");
    hdr.className = "ip-submodal-header";
    const title = document.createElement("div");
    title.className = "ip-submodal-title";
    title.textContent = tr("modal_choose_supplier") || "Выберите поставщика";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "modal-close-btn";
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => close(null));
    hdr.appendChild(title);
    hdr.appendChild(closeBtn);

    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.className = "ip-submodal-input";
    searchInput.value = String(currentVal || "");
    searchInput.placeholder = tr("modal_search_supplier") || "Поиск или новый поставщик...";

    const customBtn = document.createElement("button");
    customBtn.type = "button";
    customBtn.className = "ip-submodal-custom-btn";
    customBtn.style.display = "none";

    const listEl = document.createElement("div");
    listEl.className = "ip-submodal-list";

    const renderList = (query) => {
      const q = String(query || "").trim();
      const qLow = q.toLowerCase();
      listEl.textContent = "";

      const filtered = qLow
        ? suppliers.filter((s) => s.toLowerCase().includes(qLow))
        : suppliers;

      const exactExists =
        q !== "" && suppliers.some((s) => s.toLowerCase() === qLow);

      if (q && !exactExists) {
        customBtn.style.display = "flex";
        customBtn.textContent = `✍️ ${tr("layout_sup_use_custom", { val: q })}`;
        customBtn.onclick = () => close(q);
      } else {
        customBtn.style.display = "none";
      }

      if (filtered.length === 0) {
        const empty = document.createElement("div");
        empty.className = "ip-submodal-empty";
        empty.textContent = tr("layout_sup_list_empty");
        listEl.appendChild(empty);
        return;
      }

      const curLow = String(currentVal || "").trim().toLowerCase();
      filtered.forEach((sName) => {
        const itemBtn = document.createElement("button");
        itemBtn.type = "button";
        itemBtn.className =
          curLow && sName.toLowerCase() === curLow
            ? "ip-submodal-item is-selected"
            : "ip-submodal-item";
        itemBtn.textContent = sName;
        itemBtn.addEventListener("click", () => close(sName));
        listEl.appendChild(itemBtn);
      });
    };

    searchInput.addEventListener("input", () => renderList(searchInput.value));
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const v = searchInput.value.trim();
        if (v) close(v);
      }
    });

    card.appendChild(hdr);
    card.appendChild(searchInput);
    card.appendChild(customBtn);
    card.appendChild(listEl);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    renderList(searchInput.value);
    setTimeout(() => searchInput.focus(), 30);
  });
}

function openColumnConfigModal(colIdx, model, layout, templateData) {
  return new Promise((resolve) => {
    const tr = getSheetPreviewTranslator();
    const existing = document.getElementById("col-config-modal");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const colLetter = XLSX.utils.encode_col(colIdx);
    const autoHeaderArr = buildMultiRowHeaders(
      model,
      layout.headerStartRow,
      layout.headerEndRow,
      [colIdx],
      {},
      tr,
    );
    const autoHeader = autoHeaderArr[0] || `${tr("col_prefix")} ${colLetter}`;

    const isInitiallyActive = layout.activeCols.includes(colIdx);
    const prevAssign = (layout.colTagAssignments && layout.colTagAssignments[colIdx]) || {
      customName: "",
      tags: [],
    };

    let draftExcluded = !isInitiallyActive;
    let draftCustomName = String(prevAssign.customName || "");
    const selectedMap = new Map();
    (prevAssign.tags || []).forEach((tg) => {
      if (tg && tg.sysKey) selectedMap.set(tg.sysKey, Object.assign({}, tg));
    });

    // Собираем до 3 примеров значений из зоны данных
    const samples = [];
    const rFrom = Math.max(0, layout.dataStartRow);
    const rTo = Math.min(model.rowCount - 1, Math.max(rFrom, layout.dataEndRow));
    for (let r = rFrom; r <= rTo && samples.length < 3; r++) {
      const txt = model.getCleanText(r, colIdx);
      if (txt && !samples.includes(txt)) samples.push(txt);
    }

    const { posFields, kaspiFields } = getColumnTagOptions(templateData, tr);

    const overlay = document.createElement("div");
    overlay.id = "col-config-modal";
    overlay.className = "ip-submodal-overlay ip-submodal-overlay--col";

    const cleanup = () => {
      document.removeEventListener("keydown", onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
    const cancel = () => {
      cleanup();
      resolve(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
      }
    };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) cancel();
    });

    const card = document.createElement("div");
    card.className = "ip-submodal-card ip-submodal-card--col";

    const hdr = document.createElement("div");
    hdr.className = "ip-submodal-header";
    const title = document.createElement("div");
    title.className = "ip-submodal-title";
    title.textContent = `${tr("col_prefix")} ${colLetter} · ${autoHeader}`;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "modal-close-btn";
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", cancel);
    hdr.appendChild(title);
    hdr.appendChild(closeBtn);

    const body = document.createElement("div");
    body.className = "ip-colcfg-body";

    // Примеры значений
    const sampleBox = document.createElement("div");
    sampleBox.className = "ip-colcfg-samples";
    const sampleLbl = document.createElement("div");
    sampleLbl.className = "ip-colcfg-label";
    sampleLbl.textContent = tr("layout_col_samples");
    sampleBox.appendChild(sampleLbl);
    const sampleVals = document.createElement("div");
    sampleVals.className = "ip-colcfg-sample-vals";
    sampleVals.textContent =
      samples.length > 0 ? samples.join("  ·  ") : tr("complex_empty");
    sampleBox.appendChild(sampleVals);
    body.appendChild(sampleBox);

    // Инвертированный чекбокс «Убрать колонку» (по умолчанию снят) + подсказка
    const excludeBox = document.createElement("div");
    excludeBox.className = "ip-colcfg-exclude-box";

    const excludeRow = document.createElement("label");
    excludeRow.className = "ip-colcfg-toggle ip-colcfg-toggle--exclude";
    const excludeCb = document.createElement("input");
    excludeCb.type = "checkbox";
    excludeCb.className = "exp-row-checkbox ip-colcfg-exclude-cb";
    excludeCb.checked = draftExcluded;
    const excludeText = document.createElement("span");
    excludeText.textContent = tr("layout_col_exclude");
    excludeRow.appendChild(excludeCb);
    excludeRow.appendChild(excludeText);

    const excludeHint = document.createElement("div");
    excludeHint.className = "ip-colcfg-exclude-hint";
    excludeHint.textContent = tr("layout_col_exclude_hint");

    excludeBox.appendChild(excludeRow);
    excludeBox.appendChild(excludeHint);
    body.appendChild(excludeBox);

    // Обёртка нижних полей (приглушается и отключается, когда колонка убрана)
    const settingsWrap = document.createElement("div");
    settingsWrap.className = "ip-colcfg-settings-wrap";

    // Своё название колонки (если нет шапки)
    const nameGroup = document.createElement("div");
    nameGroup.className = "ip-colcfg-group";
    const nameLbl = document.createElement("label");
    nameLbl.className = "ip-colcfg-label";
    nameLbl.textContent = tr("layout_col_custom_name");
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.className = "ip-submodal-input";
    nameInput.value = draftCustomName;
    nameInput.placeholder = autoHeader;
    nameInput.addEventListener("input", () => {
      draftCustomName = nameInput.value;
    });
    nameGroup.appendChild(nameLbl);
    nameGroup.appendChild(nameInput);
    settingsWrap.appendChild(nameGroup);

    // Мультивыбор тегов / ролей
    const tagsGroup = document.createElement("div");
    tagsGroup.className = "ip-colcfg-group";
    const tagsLbl = document.createElement("div");
    tagsLbl.className = "ip-colcfg-label";
    tagsLbl.textContent = tr("layout_col_tags_title");
    tagsGroup.appendChild(tagsLbl);

    const chipsWrap = document.createElement("div");
    chipsWrap.className = "ip-colcfg-chips";
    tagsGroup.appendChild(chipsWrap);

    const multiNote = document.createElement("div");
    multiNote.className = "ip-colcfg-multi-note";
    multiNote.textContent = tr("layout_col_multitag_hint");
    multiNote.style.display = "none";
    tagsGroup.appendChild(multiNote);

    const tagSearch = document.createElement("input");
    tagSearch.type = "text";
    tagSearch.className = "ip-submodal-input ip-submodal-input--sm";
    tagSearch.placeholder = tr("inc_search_enter") || "Поиск...";
    tagsGroup.appendChild(tagSearch);

    const tagListsWrap = document.createElement("div");
    tagListsWrap.className = "ip-colcfg-tag-lists";
    tagsGroup.appendChild(tagListsWrap);

    settingsWrap.appendChild(tagsGroup);
    body.appendChild(settingsWrap);

    const syncExcludedUI = () => {
      excludeBox.classList.toggle("is-excluded", draftExcluded);
      settingsWrap.classList.toggle("is-disabled", draftExcluded);
      nameInput.disabled = draftExcluded;
      tagSearch.disabled = draftExcluded;
      settingsWrap.querySelectorAll("button").forEach((b) => {
        b.disabled = draftExcluded;
      });
    };

    excludeCb.addEventListener("change", () => {
      draftExcluded = Boolean(excludeCb.checked);
      syncExcludedUI();
    });

    const renderSelectedChips = () => {
      chipsWrap.textContent = "";
      const entries = Array.from(selectedMap.values());
      multiNote.style.display = entries.length >= 2 ? "block" : "none";
      if (entries.length === 0) {
        const emptySpan = document.createElement("span");
        emptySpan.className = "ip-colcfg-chips-empty";
        emptySpan.textContent = tr("layout_col_tags_auto");
        chipsWrap.appendChild(emptySpan);
        return;
      }
      entries.forEach((tg) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.disabled = draftExcluded;
        chip.className = tg.isKaspi
          ? "ip-colcfg-chip ip-colcfg-chip--kaspi"
          : "ip-colcfg-chip ip-colcfg-chip--pos";
        chip.textContent = `${tg.label} ✕`;
        chip.addEventListener("click", () => {
          if (draftExcluded) return;
          selectedMap.delete(tg.sysKey);
          renderSelectedChips();
          renderTagOptions(tagSearch.value);
        });
        chipsWrap.appendChild(chip);
      });
    };

    const renderTagOptions = (query) => {
      const q = String(query || "").trim().toLowerCase();
      tagListsWrap.textContent = "";

      const renderSection = (secTitle, fields) => {
        const filtered = q
          ? fields.filter(
              (f) =>
                f.label.toLowerCase().includes(q) ||
                f.sysKey.toLowerCase().includes(q),
            )
          : fields;
        if (filtered.length === 0) return;

        const secHead = document.createElement("div");
        secHead.className = "ip-colcfg-sec-head";
        secHead.textContent = secTitle;
        tagListsWrap.appendChild(secHead);

        const grid = document.createElement("div");
        grid.className = "ip-colcfg-tag-grid";
        filtered.forEach((f) => {
          const isChecked = selectedMap.has(f.sysKey);
          const btn = document.createElement("button");
          btn.type = "button";
          btn.disabled = draftExcluded;
          btn.className = isChecked
            ? "ip-colcfg-tag-opt is-checked"
            : "ip-colcfg-tag-opt";
          btn.textContent = (f.req ? "* " : "") + f.label;
          btn.addEventListener("click", () => {
            if (draftExcluded) return;
            if (selectedMap.has(f.sysKey)) {
              selectedMap.delete(f.sysKey);
            } else {
              selectedMap.set(f.sysKey, Object.assign({}, f));
            }
            renderSelectedChips();
            renderTagOptions(tagSearch.value);
          });
          grid.appendChild(btn);
        });
        tagListsWrap.appendChild(grid);
      };

      renderSection(tr("layout_col_group_pos"), posFields);
      if (kaspiFields.length > 0) {
        renderSection(tr("layout_col_group_kaspi"), kaspiFields);
      }
    };

    tagSearch.addEventListener("input", () => renderTagOptions(tagSearch.value));

    const footer = document.createElement("div");
    footer.className = "ip-submodal-footer";

    const resetColBtn = document.createElement("button");
    resetColBtn.type = "button";
    resetColBtn.className = "sheet-preview-btn sheet-preview-btn--secondary";
    resetColBtn.textContent = tr("layout_btn_reset");
    resetColBtn.addEventListener("click", () => {
      selectedMap.clear();
      draftCustomName = "";
      nameInput.value = "";
      draftExcluded = !layout.nonEmptyCols.includes(colIdx);
      excludeCb.checked = draftExcluded;
      renderSelectedChips();
      renderTagOptions(tagSearch.value);
      syncExcludedUI();
    });

    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.className = "sheet-preview-btn sheet-preview-btn--primary";
    applyBtn.textContent = tr("btn_confirm") || "ОК";
    applyBtn.addEventListener("click", () => {
      const isExcluded = Boolean(excludeCb.checked);
      cleanup();
      resolve({
        active: !isExcluded,
        customName: draftCustomName.trim(),
        tags: Array.from(selectedMap.values()),
      });
    });

    footer.appendChild(resetColBtn);
    footer.appendChild(applyBtn);

    card.appendChild(hdr);
    card.appendChild(body);
    card.appendChild(footer);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    renderSelectedChips();
    renderTagOptions("");
    syncExcludedUI();
  });
}

function buildInteractiveLayoutTable(
  model,
  layout,
  sigMap,
  activeTool,
  expandedState,
  tr,
  callbacks,
  importedRowMap,
) {
  const COLLAPSE_THRESHOLD = 45;
  const HEAD_MIN = 20;
  const TAIL_COUNT = 20;

  if (!model || model.isEmpty) {
    const emptyEl = document.createElement("div");
    emptyEl.className = "sheet-preview-empty";
    emptyEl.textContent = tr("sheet_preview_empty");
    return { isEmpty: true, element: emptyEl };
  }

  const totalRows = model.rowCount;
  const totalCols = model.colCount;
  const activeColsSet = new Set(layout.activeCols || []);
  const hasHeader =
    layout.headerStartRow >= 0 && layout.headerEndRow >= layout.headerStartRow;

  // Вычисляем видимые сегменты строк (сворачивание середины при > 45 строк)
  let topEnd = totalRows - 1;
  let bottomStart = totalRows;
  let isCollapsed = false;

  if (totalRows > COLLAPSE_THRESHOLD && !expandedState.expandedAll) {
    const headBase = Math.max(
      HEAD_MIN - 1,
      hasHeader ? layout.headerEndRow + 18 : HEAD_MIN - 1,
    );
    const extraHead = expandedState.extraRows || 0;
    topEnd = Math.min(totalRows - 1, headBase + extraHead);
    bottomStart = Math.max(topEnd + 1, totalRows - TAIL_COUNT);
    if (bottomStart > topEnd + 1) {
      isCollapsed = true;
    } else {
      topEnd = totalRows - 1;
      bottomStart = totalRows;
    }
  }

  const table = document.createElement("table");
  table.className = `sheet-preview-table ip-layout-table ip-tool-${activeTool}`;

  // THEAD: Строка индексов A, B, C... (строго по верхней строке управление колонками)
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");

  const cornerTh = document.createElement("th");
  cornerTh.className = "sheet-preview-corner";
  cornerTh.textContent = "#";
  headRow.appendChild(cornerTh);

  for (let c = 0; c < totalCols; c++) {
    const colTh = document.createElement("th");
    const colLetter = XLSX.utils.encode_col(c);
    const isOn = activeColsSet.has(c);
    const sig = sigMap && sigMap[c];
    const assign = layout.colTagAssignments && layout.colTagAssignments[c];
    const tagsCount = assign && Array.isArray(assign.tags) ? assign.tags.length : 0;

    colTh.className = "sheet-preview-col-hdr ip-col-hdr";
    if (!isOn) colTh.classList.add("is-col-off");
    if (isOn && sig && sig.level) colTh.classList.add(`is-col-sig-${sig.level}`);
    if (tagsCount > 0 || (assign && assign.customName)) {
      colTh.classList.add("has-col-tags");
    }
    colTh.dataset.colIdx = String(c);

    if (!isOn) {
      colTh.title = `${colLetter}: ${tr("layout_col_excluded_short") || "колонка убрана"}`;
    } else if (sig && sig.level === "required") {
      colTh.title = `${colLetter}: * ${sig.label}`;
    } else if (sig && sig.level === "optional") {
      colTh.title = `${colLetter}: • ${sig.label}`;
    } else {
      colTh.title = `${colLetter}: ${tr("layout_col_unrecognized_tip") || tr("layout_col_tap_hint")}`;
    }

    const topLine = document.createElement("div");
    topLine.className = "ip-col-hdr-top";

    const letterSpan = document.createElement("span");
    letterSpan.className = "ip-col-letter";
    letterSpan.textContent = colLetter;
    topLine.appendChild(letterSpan);

    if (isOn && sig && sig.level === "required") {
      const star = document.createElement("span");
      star.className = "ip-col-sig-star";
      star.textContent = "*";
      star.setAttribute("aria-hidden", "true");
      topLine.appendChild(star);
    } else if (isOn && sig && sig.level === "optional") {
      const dot = document.createElement("span");
      dot.className = "ip-col-sig-dot";
      dot.setAttribute("aria-hidden", "true");
      topLine.appendChild(dot);
    }

    colTh.appendChild(topLine);

    if (tagsCount > 0) {
      const tagBadge = document.createElement("div");
      tagBadge.className = "ip-col-tag-pill";
      const firstLabel = String(assign.tags[0].label || assign.tags[0].sysKey || "");
      const shortLabel = firstLabel.length > 9 ? firstLabel.slice(0, 8) + "…" : firstLabel;
      tagBadge.textContent = tagsCount > 1 ? `${shortLabel} +${tagsCount - 1}` : shortLabel;
      colTh.appendChild(tagBadge);
    } else if (assign && assign.customName) {
      const tagBadge = document.createElement("div");
      tagBadge.className = "ip-col-tag-pill";
      const cn = assign.customName;
      tagBadge.textContent = cn.length > 10 ? cn.slice(0, 9) + "…" : cn;
      colTh.appendChild(tagBadge);
    }

    colTh.addEventListener("click", () => {
      if (callbacks && typeof callbacks.onColumnClick === "function") {
        callbacks.onColumnClick(c);
      }
    });

    headRow.appendChild(colTh);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  const frag = document.createDocumentFragment();

  // Хелпер рендера непрерывного сегмента строк [segStart..segEnd] с безопасной обрезкой rowspan
  const renderSegment = (segStart, segEnd) => {
    const segCovered = new Set();

    // Подготавливаем карту визуальных merge для этого сегмента
    const segMerges = new Map();
    model.anchorMap.forEach((m) => {
      if (m.er < segStart || m.sr > segEnd) return;
      if (m.sc >= totalCols) return;
      const r1 = Math.max(segStart, m.sr);
      const r2 = Math.min(segEnd, m.er);
      const c1 = Math.max(0, m.sc);
      const c2 = Math.min(totalCols - 1, m.ec);
      const vRowspan = r2 - r1 + 1;
      const vColspan = c2 - c1 + 1;
      if (vRowspan <= 1 && vColspan <= 1) return;

      let conflict = false;
      for (let rr = r1; rr <= r2 && !conflict; rr++) {
        for (let cc = c1; cc <= c2; cc++) {
          const k = `${rr}:${cc}`;
          if (segCovered.has(k) || segMerges.has(k)) {
            conflict = true;
            break;
          }
        }
      }
      if (conflict) return;

      segMerges.set(`${r1}:${c1}`, {
        rowspan: vRowspan,
        colspan: vColspan,
        origSr: m.sr,
        origSc: m.sc,
      });
      for (let rr = r1; rr <= r2; rr++) {
        for (let cc = c1; cc <= c2; cc++) {
          if (rr === r1 && cc === c1) continue;
          segCovered.add(`${rr}:${cc}`);
        }
      }
    });

    for (let r = segStart; r <= segEnd; r++) {
      const trEl = document.createElement("tr");
      trEl.dataset.excelRow = String(r);

      const isHeaderRow =
        hasHeader && r >= layout.headerStartRow && r <= layout.headerEndRow;
      const isNumberingRow =
        layout.numberingRow !== null && r === layout.numberingRow;
      const isDataRow =
        layout.dataEndRow >= layout.dataStartRow &&
        r >= layout.dataStartRow &&
        r <= layout.dataEndRow;
      const impInfo =
        importedRowMap && importedRowMap.size > 0
          ? importedRowMap.get(r + 1)
          : null;
      const isImportedRow = Boolean(impInfo) && !isHeaderRow && !isNumberingRow;

      if (isHeaderRow) trEl.classList.add("ip-row-header");
      else if (isNumberingRow) trEl.classList.add("ip-row-numbering");
      else if (isDataRow) trEl.classList.add("ip-row-data");
      else trEl.classList.add("ip-row-outside");

      if (isImportedRow) {
        trEl.classList.add("ip-row-imported");
        if (layout.skipImportedRows !== false) {
          trEl.classList.add("is-imp-skipped");
        }
      }

      const rowTh = document.createElement("th");
      rowTh.className = "sheet-preview-row-hdr ip-row-hdr";
      const impTip = isImportedRow
        ? tr("layout_row_imported_tip", {
            doc: impInfo.docNo || "—",
            date: impInfo.date || "—",
          })
        : "";
      if (isNumberingRow) {
        rowTh.textContent = `${r + 1}·№`;
        rowTh.title = tr("layout_numbering_row_hint");
      } else if (isImportedRow) {
        const numSpan = document.createElement("span");
        numSpan.textContent = String(r + 1);
        const chkSpan = document.createElement("span");
        chkSpan.className = "ip-row-chk";
        chkSpan.textContent = "✓";
        chkSpan.setAttribute("aria-hidden", "true");
        rowTh.appendChild(numSpan);
        rowTh.appendChild(chkSpan);
        rowTh.title = impTip;
      } else {
        rowTh.textContent = String(r + 1);
      }
      trEl.appendChild(rowTh);

      for (let c = 0; c < totalCols; c++) {
        const key = `${r}:${c}`;
        if (segCovered.has(key)) continue;

        const td = document.createElement("td");
        td.dataset.excelRow = String(r);
        td.dataset.excelCol = String(c);

        const mInfo = segMerges.get(key);
        const readR = mInfo ? mInfo.origSr : r;
        const readC = mInfo ? mInfo.origSc : c;
        if (mInfo) {
          if (mInfo.rowspan > 1) td.rowSpan = mInfo.rowspan;
          if (mInfo.colspan > 1) {
            td.colSpan = mInfo.colspan;
            td.classList.add("sheet-preview-merged-col");
          }
          td.classList.add("sheet-preview-merged");
        }

        const anchor = model.getAnchor(readR, readC);
        const isSupCell = Boolean(
          layout.supplierCell &&
            layout.supplierCell.r === anchor.r &&
            layout.supplierCell.c === anchor.c,
        );
        const isDocCell = Boolean(
          layout.docNoCell &&
            layout.docNoCell.r === anchor.r &&
            layout.docNoCell.c === anchor.c,
        );

        // Проверяем, все ли покрытые этим td колонки отключены
        let anyColActive = activeColsSet.has(c);
        if (mInfo && mInfo.colspan > 1) {
          anyColActive = false;
          for (let cc = c; cc < c + mInfo.colspan; cc++) {
            if (activeColsSet.has(cc)) {
              anyColActive = true;
              break;
            }
          }
        }

        if (isSupCell) td.classList.add("ip-cell-supplier");
        if (isDocCell) td.classList.add("ip-cell-docno");

        if (!isSupCell && !isDocCell) {
          if (isHeaderRow || isDataRow) {
            if (!anyColActive) td.classList.add("ip-cell-muted");
          } else {
            td.classList.add("ip-cell-muted");
          }
        }

        const cell = model.getCell(readR, readC);
        const text = formatSheetCellForPreview(cell);
        td.textContent = text;
        if (text && impTip) td.title = `${text} · ${impTip}`;
        else if (text) td.title = text;
        else if (impTip) td.title = impTip;
        if (cell && cell.t === "n") td.classList.add("sheet-preview-num");

        trEl.appendChild(td);
      }

      frag.appendChild(trEl);
    }
  };

  renderSegment(0, topEnd);

  if (isCollapsed) {
    const hiddenCount = bottomStart - topEnd - 1;
    const collapseTr = document.createElement("tr");
    collapseTr.className = "ip-collapsed-row";

    const collapseTd = document.createElement("td");
    collapseTd.colSpan = totalCols + 1;

    const btnWrap = document.createElement("div");
    btnWrap.className = "ip-collapsed-bar";

    const expandBtn = document.createElement("button");
    expandBtn.type = "button";
    expandBtn.className = "ip-collapsed-btn";
    expandBtn.textContent = tr("layout_expand_middle", {
      count: hiddenCount,
      from: topEnd + 2,
      to: bottomStart,
    });
    expandBtn.addEventListener("click", () => {
      if (callbacks && typeof callbacks.onExpandMiddle === "function") {
        callbacks.onExpandMiddle(hiddenCount);
      }
    });

    btnWrap.appendChild(expandBtn);
    collapseTd.appendChild(btnWrap);
    collapseTr.appendChild(collapseTd);
    frag.appendChild(collapseTr);

    renderSegment(bottomStart, totalRows - 1);
  }

  tbody.addEventListener("click", (e) => {
    const target = e.target;
    if (!target || !target.closest) return;
    if (target.closest(".ip-collapsed-row")) return;
    const rowEl = target.closest("tr[data-excel-row]");
    if (!rowEl) return;
    const r = parseInt(rowEl.dataset.excelRow, 10);
    if (isNaN(r)) return;
    const tdEl = target.closest("td[data-excel-col]");
    const c = tdEl ? parseInt(tdEl.dataset.excelCol, 10) : -1;
    if (callbacks && typeof callbacks.onCellOrRowClick === "function") {
      callbacks.onCellOrRowClick(r, isNaN(c) ? -1 : c);
    }
  });

  tbody.appendChild(frag);
  table.appendChild(tbody);

  return { isEmpty: false, element: table };
}

function openInvoiceLayoutPreviewModal(options) {
  return new Promise((resolve) => {
    if (typeof window._activeLayoutPreviewCancel === "function") {
      try {
        window._activeLayoutPreviewCancel();
      } catch (_) {}
    }

    const tr = getSheetPreviewTranslator();
    const sheets = (options && options.sheets) || [];
    const fileName = (options && options.fileName) || "";
    const dict = (options && options.dict) || {};
    const templateData = (options && options.templateData) || null;
    const isReopenMode = Boolean(options && options.initialLayout);
    let activeIdx =
      options && Number.isInteger(options.initialSheetIdx)
        ? Math.max(0, Math.min(sheets.length - 1, options.initialSheetIdx))
        : 0;

    // Изолированные черновики разметки по листам: отмена не портит исходный кэш,
    // а все обработчики всегда читают/пишут актуальный draftLayouts[activeIdx]
    const draftLayouts = sheets.map((sh, idx) => {
      if (idx === activeIdx && options && options.initialLayout) {
        return cloneInvoiceLayout(options.initialLayout);
      }
      return cloneInvoiceLayout(sh.currentLayout || sh.initialLayout);
    });

    const getActiveSheet = () => sheets[activeIdx] || null;
    const getActiveLayout = () => draftLayouts[activeIdx] || null;

    let activeTool = "data"; // 'supplier' | 'docNo' | 'header' | 'data'
    let rangeTapAnchor = null;
    let isSettled = false;
    let userSwitchedSheet = isReopenMode;
    const expandedBySheet = new Map();

    let shipmentsIndex = Array.isArray(options && options.shipmentsIndex)
      ? options.shipmentsIndex
      : null;
    let sheetAnalyses = sheets.map(() =>
      analyzeSheetAgainstShipments(null, null, fileName, null),
    );

    const recomputeSheetAnalyses = (applyAutoAdjustments) => {
      sheetAnalyses = sheets.map((sh, idx) =>
        analyzeSheetAgainstShipments(sh, draftLayouts[idx], fileName, shipmentsIndex),
      );
      if (!applyAutoAdjustments || !Array.isArray(shipmentsIndex)) return;

      for (let i = 0; i < sheets.length; i++) {
        const an = sheetAnalyses[i];
        const lay = draftLayouts[i];
        if (!an || !lay || an.mode !== "exact_sig" || lay._autoAppliedShipments) {
          continue;
        }
        if (an.isPartiallyImported) {
          if (!lay._rangeEditedManually && an.suggestedTailRange) {
            lay.dataStartRow = an.suggestedTailRange[0];
            lay.dataEndRow = an.suggestedTailRange[1];
          }
          if (!lay._docNoEditedManually && an.suggestedDocNo) {
            lay.docNo = an.suggestedDocNo;
            lay.docNoCell = null;
          }
        }
        lay._autoAppliedShipments = true;
      }
    };

    const getActiveAnalysis = () =>
      sheetAnalyses[activeIdx] ||
      analyzeSheetAgainstShipments(null, null, fileName, null);

    const existingOverlay = document.getElementById("sheet-selector-overlay");
    if (existingOverlay && existingOverlay.parentNode) {
      existingOverlay.parentNode.removeChild(existingOverlay);
    }

    const overlay = document.createElement("div");
    overlay.id = "sheet-selector-overlay";
    overlay.className = "sheet-selector-overlay ip-layout-overlay";
    window._isLayoutPreviewOpen = true;

    const cleanup = () => {
      window._isLayoutPreviewOpen = false;
      if (window._activeLayoutPreviewCancel === cancelSelection) {
        window._activeLayoutPreviewCancel = null;
      }
      document.removeEventListener("keydown", onKeyDown);
      [
        "col-config-modal",
        "layout-supplier-picker-overlay",
        "layout-dup-confirm-overlay",
      ].forEach((id) => {
        const sub = document.getElementById(id);
        if (sub && sub.parentNode) sub.parentNode.removeChild(sub);
      });
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };

    const cancelSelection = () => {
      if (isSettled) return;
      isSettled = true;
      cleanup();
      resolve(null);
    };
    window._activeLayoutPreviewCancel = cancelSelection;

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        // Не закрываем основную модалку, если поверх открыт сабмодал
        if (
          document.getElementById("col-config-modal") ||
          document.getElementById("layout-supplier-picker-overlay") ||
          document.getElementById("layout-dup-confirm-overlay")
        ) {
          return;
        }
        e.preventDefault();
        cancelSelection();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    const modal = document.createElement("div");
    modal.className = "sheet-preview-modal ip-layout-modal";

    // 1. Header
    const header = document.createElement("div");
    header.className = "sheet-preview-header";

    const headerLeft = document.createElement("div");
    headerLeft.className = "sheet-preview-header-left";
    const titleEl = document.createElement("div");
    titleEl.className = "sheet-preview-title";
    titleEl.textContent = tr("layout_preview_title");
    headerLeft.appendChild(titleEl);

    const headerRight = document.createElement("div");
    headerRight.className = "ip-header-right";

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "ip-reset-btn";
    resetBtn.textContent = "↺ " + tr("layout_btn_reset");
    resetBtn.addEventListener("click", () => {
      const sh = getActiveSheet();
      if (!sh) return;
      const fresh = cloneInvoiceLayout(sh.initialLayout);
      fresh._autoAppliedShipments = true;
      draftLayouts[activeIdx] = fresh;
      rangeTapAnchor = null;
      recomputeSheetAnalyses(false);
      renderAll({ keepScroll: true });
    });

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "modal-close-btn";
    closeBtn.setAttribute("aria-label", tr("btn_cancel"));
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", cancelSelection);

    headerRight.appendChild(resetBtn);
    headerRight.appendChild(closeBtn);
    header.appendChild(headerLeft);
    header.appendChild(headerRight);
    modal.appendChild(header);

    // 2. Блок многостраничности (только при sheets.length > 1)
    let sheetsSection = null;
    if (sheets.length > 1) {
      sheetsSection = document.createElement("div");
      sheetsSection.className = "ip-sheets-section";

      const noteEl = document.createElement("div");
      noteEl.className = "ip-multisheet-note";
      noteEl.textContent = tr("layout_multisheet_note");
      sheetsSection.appendChild(noteEl);

      const tabsBar = document.createElement("div");
      tabsBar.className = "sheet-preview-tabs ip-sheet-tabs";
      tabsBar.id = "ipSheetTabsBar";
      sheetsSection.appendChild(tabsBar);

      modal.appendChild(sheetsSection);
    }

    // 2.5. Компактная плашка статуса проверки дублей (по реальным данным Shipments)
    const statusBannerEl = document.createElement("div");
    statusBannerEl.className = "ip-dup-banner";
    statusBannerEl.style.display = "none";
    modal.appendChild(statusBannerEl);

    // 3. Панель 4 цветных блоков
    const toolsBar = document.createElement("div");
    toolsBar.className = "ip-tools-bar";
    modal.appendChild(toolsBar);

    // 4. Контекстная строка правки активного блока
    const contextBar = document.createElement("div");
    contextBar.className = "ip-context-bar";
    modal.appendChild(contextBar);

    // 5. Таблица предпросмотра
    const viewport = document.createElement("div");
    viewport.className = "sheet-preview-viewport ip-viewport";
    modal.appendChild(viewport);

    // 6. Нижняя статусная полоса + легенда меток значимости
    const metaEl = document.createElement("div");
    metaEl.className = "sheet-preview-meta ip-meta-bar";

    const metaSummaryEl = document.createElement("div");
    metaSummaryEl.className = "ip-meta-summary";
    metaEl.appendChild(metaSummaryEl);

    const metaLegendEl = document.createElement("div");
    metaLegendEl.className = "ip-meta-legend";
    const legStar = document.createElement("span");
    legStar.className = "ip-legend-star";
    legStar.textContent = "*";
    const legReqTxt = document.createElement("span");
    legReqTxt.textContent = " " + (tr("layout_legend_required") || "обязательное");
    const legSep1 = document.createElement("span");
    legSep1.className = "ip-legend-sep";
    legSep1.textContent = " · ";
    const legDot = document.createElement("span");
    legDot.className = "ip-legend-dot";
    legDot.textContent = "•";
    const legOptTxt = document.createElement("span");
    legOptTxt.textContent = " " + (tr("layout_legend_optional") || "доп. поле");
    const legSep2 = document.createElement("span");
    legSep2.className = "ip-legend-sep";
    legSep2.textContent = " · ";
    const legUnusedTxt = document.createElement("span");
    legUnusedTxt.textContent =
      tr("layout_legend_unused") || "без метки — не используется";
    metaLegendEl.appendChild(legStar);
    metaLegendEl.appendChild(legReqTxt);
    metaLegendEl.appendChild(legSep1);
    metaLegendEl.appendChild(legDot);
    metaLegendEl.appendChild(legOptTxt);
    metaLegendEl.appendChild(legSep2);
    metaLegendEl.appendChild(legUnusedTxt);
    metaEl.appendChild(metaLegendEl);

    modal.appendChild(metaEl);

    // 7. Нижние кнопки действий
    const actionsBar = document.createElement("div");
    actionsBar.className = "sheet-preview-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "sheet-preview-btn sheet-preview-btn--secondary";
    cancelBtn.textContent = tr("btn_cancel");
    cancelBtn.addEventListener("click", cancelSelection);

    const getSelectionRowStats = (sh, lay, analysis) => {
      if (!sh || !lay || lay.dataEndRow < lay.dataStartRow) {
        return {
          totalInRange: 0,
          overlapRows1Based: [],
          newRowsCount: 0,
          effectiveCount: 0,
        };
      }
      const rStart = Math.max(0, lay.dataStartRow);
      const rEnd = Math.min(sh.model.rowCount - 1, lay.dataEndRow);
      const impMap =
        analysis && analysis.mode === "exact_sig" ? analysis.importedRowMap : null;
      let totalInRange = 0;
      const overlapRows1Based = [];

      for (let r = rStart; r <= rEnd; r++) {
        if (lay.numberingRow !== null && r === lay.numberingRow) continue;
        totalInRange++;
        if (impMap && impMap.has(r + 1)) {
          overlapRows1Based.push(r + 1);
        }
      }
      const newRowsCount = Math.max(0, totalInRange - overlapRows1Based.length);
      const useSkip = Boolean(
        impMap && impMap.size > 0 && lay.skipImportedRows !== false,
      );
      return {
        totalInRange,
        overlapRows1Based,
        newRowsCount,
        effectiveCount: useSkip ? newRowsCount : totalInRange,
      };
    };

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "sheet-preview-btn sheet-preview-btn--primary";
    confirmBtn.addEventListener("click", async () => {
      if (isSettled) return;
      const sh = getActiveSheet();
      const lay = getActiveLayout();
      const analysis = getActiveAnalysis();
      if (!sh || !lay || sh.model.isEmpty) {
        return window.showKaspiNotice(tr("sheet_preview_empty"), { type: "warning" });
      }
      if (!lay.activeCols || lay.activeCols.length === 0) {
        return window.showKaspiNotice(tr("layout_err_no_cols"), { type: "warning" });
      }
      if (lay.dataEndRow < lay.dataStartRow) {
        return window.showKaspiNotice(tr("layout_err_no_rows"), { type: "warning" });
      }

      const stats = getSelectionRowStats(sh, lay, analysis);
      if (stats.totalInRange <= 0) {
        return window.showKaspiNotice(tr("layout_err_no_rows"), { type: "warning" });
      }

      if (
        analysis &&
        analysis.mode === "exact_sig" &&
        stats.overlapRows1Based.length > 0
      ) {
        if (lay.skipImportedRows !== false && stats.newRowsCount <= 0) {
          return window.showKaspiNotice(tr("layout_err_all_rows_imported"), {
            type: "warning",
          });
        }
        if (lay.skipImportedRows === false) {
          const okProceed = await openImportedRowsConfirmModal(
            stats.overlapRows1Based,
            stats.newRowsCount,
            tr,
          );
          if (!okProceed || isSettled) return;
        }
      }

      isSettled = true;
      // Фиксируем актуальные черновики в кэш листов перед выходом
      for (let i = 0; i < sheets.length; i++) {
        if (sheets[i] && draftLayouts[i]) {
          sheets[i].currentLayout = cloneInvoiceLayout(draftLayouts[i]);
        }
      }

      const importedRowSet =
        analysis && analysis.mode === "exact_sig" && analysis.importedRowMap.size > 0
          ? new Set(analysis.importedRowMap.keys())
          : null;

      const committedLayout = cloneInvoiceLayout(lay);
      cleanup();
      resolve({
        sheetIdx: activeIdx,
        sheet: sh,
        layout: committedLayout,
        sheets,
        shipmentsIndex,
        importedRowSet,
      });
    });

    actionsBar.appendChild(cancelBtn);
    actionsBar.appendChild(confirmBtn);
    modal.appendChild(actionsBar);

    overlay.appendChild(modal);

    const getExpandedState = (idx) => {
      if (!expandedBySheet.has(idx)) {
        expandedBySheet.set(idx, { expandedAll: false, extraRows: 0 });
      }
      return expandedBySheet.get(idx);
    };

    const syncAfterHeaderChange = (sh, lay) => {
      if (!sh || !lay) return;
      if (lay.headerStartRow >= 0 && lay.headerEndRow >= lay.headerStartRow) {
        const nextR = lay.headerEndRow + 1;
        if (nextR < sh.model.rowCount && isColumnNumberingRow(sh.model, nextR)) {
          lay.numberingRow = nextR;
          if (lay.dataStartRow <= nextR) {
            lay.dataStartRow = Math.min(sh.model.rowCount - 1, nextR + 1);
          }
        } else {
          lay.numberingRow = null;
          if (lay.dataStartRow <= lay.headerEndRow) {
            lay.dataStartRow = Math.min(sh.model.rowCount - 1, lay.headerEndRow + 1);
          }
        }
        if (lay.dataEndRow < lay.dataStartRow) {
          lay.dataEndRow = Math.min(sh.model.rowCount - 1, lay.dataStartRow);
        }
      } else {
        lay.numberingRow = null;
      }
    };

    const stripCellMetaPrefix = (rawText, kind) => {
      const txt = cleanInvoiceCellText(rawText);
      if (!txt) return "";
      const rx =
        kind === "supplier"
          ? /^(?:the\s+seller|supplier|vendor|seller|shipper|exporter|поставщик|продавец|грузоотправитель)\s*[:：\-—–]\s*(.+)$/i
          : /^(?:(?:commercial\s+|proforma\s+|tax\s+)?(?:invoice|inv\.?|doc(?:ument)?\.?|contract)\s*(?:no\.?|number|№|#)|(?:товарная\s+)?накладная\s*(?:№|#|no\.?)|сч[её]т[-\s]?фактура\s*(?:№|#|no\.?)|номер\s+(?:накладной|документа|инвойса))\s*[:：\-—–]?\s*(.+)$/i;
      const m = txt.match(rx);
      return m && m[1] && m[1].trim() ? m[1].trim() : txt;
    };

    const renderStatusBanner = () => {
      const analysis = getActiveAnalysis();
      const lay = getActiveLayout();
      statusBannerEl.textContent = "";
      statusBannerEl.className = "ip-dup-banner";

      if (!analysis || analysis.mode === "none" || !lay) {
        statusBannerEl.style.display = "none";
        return;
      }

      statusBannerEl.style.display = "flex";

      if (analysis.mode === "exact_sig") {
        const latest = analysis.latestShipment || {};
        const docText = latest.docNo || "—";
        const dateText = latest.date || "—";

        const msgRow = document.createElement("div");
        msgRow.className = "ip-dup-banner-msg";

        if (analysis.isFullyImported) {
          statusBannerEl.classList.add("ip-dup-banner--done");
          msgRow.textContent = tr("layout_dup_banner_full", {
            doc: docText,
            date: dateText,
          });
        } else {
          statusBannerEl.classList.add("ip-dup-banner--partial");
          msgRow.textContent = tr("layout_dup_banner_partial", {
            imported: analysis.importedDataRowsCount,
            remaining: analysis.remainingDataRowsCount,
            doc: docText,
            date: dateText,
          });
        }
        statusBannerEl.appendChild(msgRow);

        if (analysis.importedRowMap && analysis.importedRowMap.size > 0) {
          const skipLbl = document.createElement("label");
          skipLbl.className = "ip-skip-imp-toggle";
          const skipCb = document.createElement("input");
          skipCb.type = "checkbox";
          skipCb.className = "exp-row-checkbox ip-skip-imp-cb";
          skipCb.checked = lay.skipImportedRows !== false;
          skipCb.addEventListener("change", () => {
            const curLay = getActiveLayout();
            if (!curLay) return;
            curLay.skipImportedRows = Boolean(skipCb.checked);
            renderToolsBar();
            renderTableAndMeta(true);
          });
          const skipTxt = document.createElement("span");
          skipTxt.textContent = tr("layout_skip_imported_rows");
          skipLbl.appendChild(skipCb);
          skipLbl.appendChild(skipTxt);
          statusBannerEl.appendChild(skipLbl);
        }
        return;
      }

      if (analysis.mode === "fuzzy_warn" && analysis.fuzzyMatch) {
        statusBannerEl.classList.add("ip-dup-banner--warn");
        const msgRow = document.createElement("div");
        msgRow.className = "ip-dup-banner-msg";
        msgRow.textContent = tr("layout_dup_banner_fuzzy", {
          doc: analysis.fuzzyMatch.docNo || "—",
          date: analysis.fuzzyMatch.date || "—",
        });
        statusBannerEl.appendChild(msgRow);
      }
    };

    const renderSheetTabs = () => {
      if (!sheetsSection) return;
      const tabsBar = sheetsSection.querySelector("#ipSheetTabsBar");
      if (!tabsBar) return;
      tabsBar.textContent = "";

      sheets.forEach((sh, idx) => {
        const an = sheetAnalyses[idx];
        const isExactDone = Boolean(an && an.mode === "exact_sig" && an.isFullyImported);
        const isExactPartial = Boolean(
          an && an.mode === "exact_sig" && an.isPartiallyImported,
        );

        const tabBtn = document.createElement("button");
        tabBtn.type = "button";
        tabBtn.className = "sheet-preview-tab ip-sheet-tab";
        if (idx === activeIdx) tabBtn.classList.add("is-active");
        if (isExactDone) tabBtn.classList.add("is-imported-done");
        else if (isExactPartial) tabBtn.classList.add("is-imported-partial");
        tabBtn.classList.add(`ip-eval-${sh.evalKind}`);

        const nameSpan = document.createElement("span");
        nameSpan.className = "ip-sheet-tab-name";
        nameSpan.textContent = sh.name;
        tabBtn.appendChild(nameSpan);

        const badge = document.createElement("span");
        if (isExactDone) {
          badge.className = "ip-sheet-eval-badge ip-sheet-eval-badge--done";
          badge.textContent = tr("layout_tab_imported_done");
        } else if (isExactPartial) {
          badge.className = "ip-sheet-eval-badge ip-sheet-eval-badge--partial";
          badge.textContent = tr("layout_tab_imported_partial", {
            count: an.remainingDataRowsCount,
          });
        } else {
          badge.className = `ip-sheet-eval-badge ip-sheet-eval-badge--${sh.evalKind}`;
          if (sh.evalKind === "table") {
            badge.textContent = tr("layout_eval_table", { count: sh.estimatedRows });
          } else if (sh.evalKind === "summary") {
            badge.textContent = tr("layout_eval_summary");
          } else {
            badge.textContent = tr("layout_eval_empty");
          }
        }
        tabBtn.appendChild(badge);

        tabBtn.addEventListener("click", () => {
          if (activeIdx === idx) return;
          userSwitchedSheet = true;
          activeIdx = idx;
          rangeTapAnchor = null;
          renderAll({ keepScroll: false, scrollToData: true });
        });

        tabsBar.appendChild(tabBtn);
      });
    };

    const renderToolsBar = () => {
      const sh = getActiveSheet();
      const lay = getActiveLayout();
      const analysis = getActiveAnalysis();
      if (!sh || !lay) return;
      toolsBar.textContent = "";

      const supText = lay.supplier || tr("inc_not_specified");
      const docText = lay.docNo || "—";
      const hdrText =
        lay.headerStartRow >= 0 && lay.headerEndRow >= lay.headerStartRow
          ? lay.headerStartRow === lay.headerEndRow
            ? tr("layout_row_single", { row: lay.headerStartRow + 1 })
            : tr("layout_row_range", {
                from: lay.headerStartRow + 1,
                to: lay.headerEndRow + 1,
              })
          : tr("layout_no_header_short");
      const stats = getSelectionRowStats(sh, lay, analysis);
      const dataText =
        stats.totalInRange > 0
          ? tr("layout_row_range", {
              from: lay.dataStartRow + 1,
              to: lay.dataEndRow + 1,
            })
          : "—";

      const items = [
        { id: "supplier", label: tr("layout_tool_supplier"), val: supText },
        { id: "docNo", label: tr("layout_tool_docno"), val: docText },
        { id: "header", label: tr("layout_tool_header"), val: hdrText },
        { id: "data", label: tr("layout_tool_data"), val: dataText },
      ];

      items.forEach((it) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `ip-tool-chip ip-tool-chip--${it.id}`;
        if (activeTool === it.id) btn.classList.add("is-active");

        const top = document.createElement("div");
        top.className = "ip-tool-chip-label";
        const dot = document.createElement("span");
        dot.className = `ip-color-dot ip-color-dot--${it.id}`;
        const lbl = document.createElement("span");
        lbl.textContent = it.label;
        top.appendChild(dot);
        top.appendChild(lbl);

        const val = document.createElement("div");
        val.className = "ip-tool-chip-val";
        val.textContent = it.val;
        val.title = it.val;

        btn.appendChild(top);
        btn.appendChild(val);

        btn.addEventListener("click", () => {
          activeTool = it.id;
          rangeTapAnchor = null;
          renderToolsBar();
          renderContextBar();
          const tbl = viewport.querySelector("table");
          if (tbl) {
            tbl.className = `sheet-preview-table ip-layout-table ip-tool-${activeTool}`;
          }
        });

        toolsBar.appendChild(btn);
      });
    };

    const renderContextBar = () => {
      const sh = getActiveSheet();
      const lay = getActiveLayout();
      if (!sh || !lay) return;
      contextBar.textContent = "";
      contextBar.className = `ip-context-bar ip-context-bar--${activeTool}`;

      if (activeTool === "supplier") {
        const row = document.createElement("div");
        row.className = "ip-ctx-row";

        const input = document.createElement("input");
        input.type = "text";
        input.className = "ip-ctx-input";
        input.value = lay.supplier || "";
        input.placeholder = tr("layout_sup_placeholder");
        input.addEventListener("input", () => {
          const curLay = getActiveLayout();
          if (!curLay) return;
          curLay.supplier = input.value.trim();
          curLay.supplierCell = null;
          renderToolsBar();
        });

        const listBtn = document.createElement("button");
        listBtn.type = "button";
        listBtn.className = "ip-ctx-btn";
        listBtn.textContent = "📋 " + tr("layout_sup_pick_btn");
        listBtn.addEventListener("click", async () => {
          const sheetIdxAtOpen = activeIdx;
          const curLay = getActiveLayout();
          const picked = await openLayoutSupplierPickerModal(
            curLay ? curLay.supplier : "",
          );
          if (picked !== null && !isSettled && activeIdx === sheetIdxAtOpen) {
            const liveLay = getActiveLayout();
            if (liveLay) {
              liveLay.supplier = picked;
              liveLay.supplierCell = null;
              renderAll({ keepScroll: true });
            }
          }
        });

        row.appendChild(input);
        row.appendChild(listBtn);
        contextBar.appendChild(row);

        const hint = document.createElement("div");
        hint.className = "ip-ctx-hint";
        hint.textContent = tr("layout_hint_tap_cell_supplier");
        contextBar.appendChild(hint);
        return;
      }

      if (activeTool === "docNo") {
        const row = document.createElement("div");
        row.className = "ip-ctx-row";

        const input = document.createElement("input");
        input.type = "text";
        input.className = "ip-ctx-input";
        input.value = lay.docNo || "";
        input.placeholder = tr("layout_doc_placeholder");
        input.addEventListener("input", () => {
          const curLay = getActiveLayout();
          if (!curLay) return;
          curLay.docNo = input.value.trim();
          curLay.docNoCell = null;
          curLay._docNoEditedManually = true;
          recomputeSheetAnalyses(false);
          renderStatusBanner();
          renderToolsBar();
        });

        const fromFileVal = extractDocNoFromFileName(fileName);
        if (fromFileVal) {
          const fileBtn = document.createElement("button");
          fileBtn.type = "button";
          fileBtn.className = "ip-ctx-btn";
          fileBtn.textContent = "📄 " + tr("layout_doc_from_file");
          fileBtn.addEventListener("click", () => {
            const curLay = getActiveLayout();
            if (!curLay) return;
            curLay.docNo = fromFileVal;
            curLay.docNoCell = null;
            curLay._docNoEditedManually = true;
            recomputeSheetAnalyses(false);
            renderAll({ keepScroll: true });
          });
          row.appendChild(input);
          row.appendChild(fileBtn);
        } else {
          row.appendChild(input);
        }

        contextBar.appendChild(row);

        const hint = document.createElement("div");
        hint.className = "ip-ctx-hint";
        hint.textContent = tr("layout_hint_tap_cell_docno");
        contextBar.appendChild(hint);
        return;
      }

      if (activeTool === "header" || activeTool === "data") {
        const isHeader = activeTool === "header";
        const row = document.createElement("div");
        row.className = "ip-ctx-row ip-ctx-row--range";

        const rangeWrap = document.createElement("div");
        rangeWrap.className = "ip-range-inputs";

        const lblFrom = document.createElement("span");
        lblFrom.className = "ip-range-lbl";
        lblFrom.textContent = tr("layout_rows_from");

        const inpFrom = document.createElement("input");
        inpFrom.type = "text";
        inpFrom.inputMode = "numeric";
        inpFrom.setAttribute("pattern", "[0-9]*");
        inpFrom.autocomplete = "off";
        inpFrom.spellcheck = false;
        inpFrom.className = "ip-range-num";
        inpFrom.value = isHeader
          ? lay.headerStartRow >= 0
            ? String(lay.headerStartRow + 1)
            : ""
          : lay.dataStartRow >= 0
            ? String(lay.dataStartRow + 1)
            : "";

        const dash = document.createElement("span");
        dash.className = "ip-range-lbl";
        dash.textContent = "—";

        const inpTo = document.createElement("input");
        inpTo.type = "text";
        inpTo.inputMode = "numeric";
        inpTo.setAttribute("pattern", "[0-9]*");
        inpTo.autocomplete = "off";
        inpTo.spellcheck = false;
        inpTo.className = "ip-range-num";
        inpTo.value = isHeader
          ? lay.headerEndRow >= 0
            ? String(lay.headerEndRow + 1)
            : ""
          : lay.dataEndRow >= 0
            ? String(lay.dataEndRow + 1)
            : "";

        let isCommittingRange = false;
        const parseRowDigits = (raw) => {
          const digits = String(raw || "").replace(/\D+/g, "");
          if (!digits) return NaN;
          return parseInt(digits, 10);
        };

        const commitManualRange = () => {
          if (isCommittingRange || isSettled) return;
          isCommittingRange = true;
          try {
            const curSh = getActiveSheet();
            const curLay = getActiveLayout();
            if (!curSh || !curLay || curSh.model.rowCount <= 0) return;

            const v1 = parseRowDigits(inpFrom.value);
            const v2 = parseRowDigits(inpTo.value);

            if (isNaN(v1) && isNaN(v2)) {
              inpFrom.value = isHeader
                ? curLay.headerStartRow >= 0
                  ? String(curLay.headerStartRow + 1)
                  : ""
                : curLay.dataStartRow >= 0
                  ? String(curLay.dataStartRow + 1)
                  : "";
              inpTo.value = isHeader
                ? curLay.headerEndRow >= 0
                  ? String(curLay.headerEndRow + 1)
                  : ""
                : curLay.dataEndRow >= 0
                  ? String(curLay.dataEndRow + 1)
                  : "";
              return;
            }

            const clampRow0 = (n1Based) =>
              Math.max(0, Math.min(curSh.model.rowCount - 1, n1Based - 1));
            const fallbackStart1 = isHeader
              ? curLay.headerStartRow >= 0
                ? curLay.headerStartRow + 1
                : v2
              : curLay.dataStartRow >= 0
                ? curLay.dataStartRow + 1
                : v2;
            const fallbackEnd1 = isHeader
              ? curLay.headerEndRow >= 0
                ? curLay.headerEndRow + 1
                : v1
              : curLay.dataEndRow >= 0
                ? curLay.dataEndRow + 1
                : v1;

            const r1 = clampRow0(isNaN(v1) ? fallbackStart1 : v1);
            const r2 = clampRow0(isNaN(v2) ? fallbackEnd1 : v2);
            const start = Math.min(r1, r2);
            const end = Math.max(r1, r2);
            rangeTapAnchor = null;

            const prevStart = isHeader ? curLay.headerStartRow : curLay.dataStartRow;
            const prevEnd = isHeader ? curLay.headerEndRow : curLay.dataEndRow;
            if (start === prevStart && end === prevEnd) {
              inpFrom.value = String(start + 1);
              inpTo.value = String(end + 1);
              return;
            }

            if (isHeader) {
              curLay.headerStartRow = start;
              curLay.headerEndRow = end;
              syncAfterHeaderChange(curSh, curLay);
            } else {
              curLay.dataStartRow = start;
              curLay.dataEndRow = end;
              curLay._rangeEditedManually = true;
            }
            renderAll({ keepScroll: true });
          } finally {
            isCommittingRange = false;
          }
        };

        const onRangeKeyDown = (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitManualRange();
            if (e.target && typeof e.target.blur === "function") {
              e.target.blur();
            }
          }
        };

        inpFrom.addEventListener("blur", commitManualRange);
        inpFrom.addEventListener("change", commitManualRange);
        inpFrom.addEventListener("keydown", onRangeKeyDown);

        inpTo.addEventListener("blur", commitManualRange);
        inpTo.addEventListener("change", commitManualRange);
        inpTo.addEventListener("keydown", onRangeKeyDown);

        rangeWrap.appendChild(lblFrom);
        rangeWrap.appendChild(inpFrom);
        rangeWrap.appendChild(dash);
        rangeWrap.appendChild(inpTo);
        row.appendChild(rangeWrap);

        if (isHeader) {
          const noHdrBtn = document.createElement("button");
          noHdrBtn.type = "button";
          noHdrBtn.className =
            lay.headerStartRow < 0 ? "ip-ctx-btn is-active" : "ip-ctx-btn";
          noHdrBtn.textContent = tr("layout_btn_no_header");
          noHdrBtn.addEventListener("click", () => {
            const curSh = getActiveSheet();
            const curLay = getActiveLayout();
            if (!curSh || !curLay) return;
            rangeTapAnchor = null;
            if (curLay.headerStartRow >= 0) {
              curLay.headerStartRow = -1;
              curLay.headerEndRow = -1;
              curLay.numberingRow = null;
            } else {
              curLay.headerStartRow = 0;
              curLay.headerEndRow = 0;
              syncAfterHeaderChange(curSh, curLay);
            }
            renderAll({ keepScroll: true });
          });
          row.appendChild(noHdrBtn);
        }

        contextBar.appendChild(row);

        const hint = document.createElement("div");
        hint.className = "ip-ctx-hint";
        if (rangeTapAnchor !== null) {
          hint.classList.add("is-step2");
          hint.textContent = tr("layout_hint_tap_end", {
            row: rangeTapAnchor + 1,
          });
        } else {
          hint.textContent = isHeader
            ? tr("layout_hint_tap_header")
            : tr("layout_hint_tap_data");
        }
        if (isHeader && lay.numberingRow !== null) {
          const numNote = document.createElement("span");
          numNote.className = "ip-numbering-badge";
          numNote.textContent =
            " · " + tr("layout_numbering_skipped", { row: lay.numberingRow + 1 });
          hint.appendChild(numNote);
        }
        contextBar.appendChild(hint);
      }
    };

    const scrollViewportToDataStart = (lay) => {
      if (!lay || lay.dataStartRow < 0) return;
      const targetRow = Math.max(0, lay.dataStartRow - 2);
      const rowEl =
        viewport.querySelector(`tr[data-excel-row="${targetRow}"]`) ||
        viewport.querySelector(`tr[data-excel-row="${lay.dataStartRow}"]`) ||
        viewport.querySelector(".ip-collapsed-row");
      if (!rowEl) return;
      const thead = viewport.querySelector("thead");
      const headH = thead ? thead.offsetHeight : 0;
      viewport.scrollTop = Math.max(0, rowEl.offsetTop - headH - 2);
      viewport.scrollLeft = 0;
    };

    const renderTableAndMeta = (keepScroll, scrollToData) => {
      const sh = getActiveSheet();
      const lay = getActiveLayout();
      const analysis = getActiveAnalysis();
      if (!sh || !lay) return;
      const prevTop = viewport.scrollTop;
      const prevLeft = viewport.scrollLeft;

      viewport.textContent = "";

      const sigMap = getColumnSignificanceMap(sh.model, lay, dict, templateData, tr);
      const expState = getExpandedState(activeIdx);
      const importedRowMap =
        analysis && analysis.mode === "exact_sig" ? analysis.importedRowMap : null;

      const built = buildInteractiveLayoutTable(
        sh.model,
        lay,
        sigMap,
        activeTool,
        expState,
        tr,
        {
          onColumnClick: async (colIdx) => {
            if (isSettled || document.getElementById("col-config-modal")) return;
            const sheetIdxAtOpen = activeIdx;
            const numColIdx = Number(colIdx);
            const curSh = getActiveSheet();
            const curLay = getActiveLayout();
            if (!curSh || !curLay || !Number.isInteger(numColIdx)) return;

            const res = await openColumnConfigModal(
              numColIdx,
              curSh.model,
              curLay,
              templateData,
            );
            if (!res || isSettled || activeIdx !== sheetIdxAtOpen) return;

            const liveSh = getActiveSheet();
            const liveLay = getActiveLayout();
            if (!liveSh || !liveLay) return;

            const colLimit = liveSh.model.colCount;
            const set = new Set(
              (Array.isArray(liveLay.activeCols) ? liveLay.activeCols : [])
                .map((v) => Number(v))
                .filter((v) => Number.isInteger(v) && v >= 0 && v < colLimit),
            );
            if (res.active) set.add(numColIdx);
            else set.delete(numColIdx);
            liveLay.activeCols = Array.from(set).sort((a, b) => a - b);

            liveLay.colTagAssignments = liveLay.colTagAssignments || {};
            if (res.customName || (res.tags && res.tags.length > 0)) {
              liveLay.colTagAssignments[numColIdx] = {
                customName: res.customName,
                tags: res.tags || [],
              };
            } else {
              delete liveLay.colTagAssignments[numColIdx];
            }
            renderAll({ keepScroll: true });
          },
          onExpandMiddle: (hiddenCount) => {
            if (hiddenCount <= 250) {
              expState.expandedAll = true;
            } else {
              expState.extraRows = (expState.extraRows || 0) + 150;
            }
            renderAll({ keepScroll: true });
          },
          onCellOrRowClick: (r, c) => {
            const curSh = getActiveSheet();
            const curLay = getActiveLayout();
            if (!curSh || !curLay) return;

            if (activeTool === "supplier") {
              if (c < 0) return;
              const val = stripCellMetaPrefix(curSh.model.getCleanText(r, c), "supplier");
              if (!val) return;
              const a = curSh.model.getAnchor(r, c);
              curLay.supplier = val;
              curLay.supplierCell = { r: a.r, c: a.c };
              renderAll({ keepScroll: true });
              return;
            }
            if (activeTool === "docNo") {
              if (c < 0) return;
              const val = stripCellMetaPrefix(curSh.model.getCleanText(r, c), "docNo");
              if (!val) return;
              const a = curSh.model.getAnchor(r, c);
              curLay.docNo = val;
              curLay.docNoCell = { r: a.r, c: a.c };
              curLay._docNoEditedManually = true;
              recomputeSheetAnalyses(false);
              renderAll({ keepScroll: true });
              return;
            }
            if (activeTool === "header") {
              if (rangeTapAnchor === null) {
                rangeTapAnchor = r;
                curLay.headerStartRow = r;
                curLay.headerEndRow = r;
              } else {
                curLay.headerStartRow = Math.min(rangeTapAnchor, r);
                curLay.headerEndRow = Math.max(rangeTapAnchor, r);
                rangeTapAnchor = null;
              }
              syncAfterHeaderChange(curSh, curLay);
              renderAll({ keepScroll: true });
              return;
            }
            if (activeTool === "data") {
              if (rangeTapAnchor === null) {
                rangeTapAnchor = r;
                curLay.dataStartRow = r;
                curLay.dataEndRow = r;
              } else {
                curLay.dataStartRow = Math.min(rangeTapAnchor, r);
                curLay.dataEndRow = Math.max(rangeTapAnchor, r);
                rangeTapAnchor = null;
              }
              curLay._rangeEditedManually = true;
              renderAll({ keepScroll: true });
            }
          },
        },
        importedRowMap,
      );

      viewport.appendChild(built.element);
      if (scrollToData) {
        scrollViewportToDataStart(lay);
      } else if (keepScroll) {
        viewport.scrollTop = prevTop;
        viewport.scrollLeft = prevLeft;
      } else {
        viewport.scrollTop = 0;
        viewport.scrollLeft = 0;
      }

      const stats = getSelectionRowStats(sh, lay, analysis);
      const selCols = (lay.activeCols || []).length;
      metaSummaryEl.textContent = sh.model.isEmpty
        ? tr("sheet_preview_empty")
        : tr("layout_meta_summary", {
            rows: stats.effectiveCount,
            totalRows: sh.model.rowCount,
            cols: selCols,
            totalCols: sh.model.colCount,
          });
      metaLegendEl.style.display = sh.model.isEmpty ? "none" : "flex";

      confirmBtn.disabled =
        sh.model.isEmpty || stats.totalInRange <= 0 || selCols <= 0;
      confirmBtn.textContent =
        stats.totalInRange > 0
          ? tr("layout_btn_next_count", { count: stats.effectiveCount })
          : tr("btn_next");
    };

    const renderAll = (opts = {}) => {
      renderSheetTabs();
      renderStatusBanner();
      renderToolsBar();
      renderContextBar();
      renderTableAndMeta(Boolean(opts.keepScroll), Boolean(opts.scrollToData));
    };

    // Если индекс Shipments уже передан (например, при reopen), применяем его сразу
    if (Array.isArray(shipmentsIndex)) {
      recomputeSheetAnalyses(!isReopenMode);
    }

    document.body.appendChild(overlay);
    renderAll({ keepScroll: false, scrollToData: true });

    // Неблокирующий фоновый запрос getShipmentsIndex (1 раз на открытие файла)
    if (!Array.isArray(shipmentsIndex)) {
      fetchShipmentsIndexSafe().then((list) => {
        if (isSettled || !Array.isArray(list)) return;
        const prevActiveIdx = activeIdx;
        const prevLayBeforeShipments = getActiveLayout();
        const prevDataStart = prevLayBeforeShipments
          ? prevLayBeforeShipments.dataStartRow
          : -1;

        shipmentsIndex = list;
        recomputeSheetAnalyses(true);

        // Если текущий лист полностью принят, а пользователь ещё не переключал вкладку вручную —
        // мягко переключаем на первый не полностью принятый лист с таблицей
        if (!userSwitchedSheet && sheets.length > 1) {
          const curAn = sheetAnalyses[activeIdx];
          if (curAn && curAn.mode === "exact_sig" && curAn.isFullyImported) {
            let bestAltIdx = -1;
            let bestAltScore = -1;
            for (let i = 0; i < sheets.length; i++) {
              const s = sheets[i];
              const a = sheetAnalyses[i];
              if (!s || s.model.isEmpty) continue;
              if (a && a.mode === "exact_sig" && a.isFullyImported) continue;
              let sc = 0;
              if (s.evalKind === "table") {
                sc = 10000 + Math.min(s.estimatedRows || 0, 5000);
                if (a && a.mode === "exact_sig" && a.isPartiallyImported) {
                  sc += 5000;
                }
              } else if (s.evalKind === "summary") {
                sc = 100;
              }
              if (sc > bestAltScore) {
                bestAltScore = sc;
                bestAltIdx = i;
              }
            }
            if (bestAltIdx >= 0 && bestAltIdx !== activeIdx) {
              activeIdx = bestAltIdx;
              rangeTapAnchor = null;
            }
          }
        }

        const curLayAfterShipments = getActiveLayout();
        const curDataStart = curLayAfterShipments
          ? curLayAfterShipments.dataStartRow
          : -1;
        const shouldScrollToData =
          activeIdx !== prevActiveIdx ||
          (curDataStart >= 0 && curDataStart !== prevDataStart);

        renderAll({
          keepScroll: !shouldScrollToData,
          scrollToData: shouldScrollToData,
        });
      });
    }
  });
}

function applyInvoiceLayoutToState(selection, templateData, options = {}) {
  const tr = getSheetPreviewTranslator();
  const sh = selection.sheet;
  const lay = selection.layout;
  const model = sh.model;
  const resetMapping = options.resetMapping !== false;

  const finalSupplier =
    String(lay.supplier || "").trim() || tr("inc_not_specified") || "Не указан";
  const finalDocNo =
    String(lay.docNo || "").trim() || generateDefaultInvoiceDocNo();

  const seenCols = new Set();
  const activeColIndices = [];
  (Array.isArray(lay.activeCols) ? lay.activeCols : []).forEach((v) => {
    const n = Number(v);
    if (Number.isInteger(n) && n >= 0 && n < model.colCount && !seenCols.has(n)) {
      seenCols.add(n);
      activeColIndices.push(n);
    }
  });
  activeColIndices.sort((a, b) => a - b);

  const committedLayout = cloneInvoiceLayout(lay);
  committedLayout.activeCols = activeColIndices.slice();
  committedLayout.supplier = finalSupplier;
  committedLayout.docNo = finalDocNo;

  const sheetsList =
    Array.isArray(selection.sheets) && selection.sheets.length > 0
      ? selection.sheets
      : [sh];
  const sheetIdx = Number.isInteger(selection.sheetIdx)
    ? Math.max(0, Math.min(sheetsList.length - 1, selection.sheetIdx))
    : 0;

  // Синхронизируем утверждённую разметку во всех точках хранения (лист, кэш книги, state)
  sh.currentLayout = cloneInvoiceLayout(committedLayout);
  if (sheetsList[sheetIdx]) {
    sheetsList[sheetIdx].currentLayout = cloneInvoiceLayout(committedLayout);
  }

  const filteredHeaders = buildMultiRowHeaders(
    model,
    committedLayout.headerStartRow,
    committedLayout.headerEndRow,
    activeColIndices,
    committedLayout.colTagAssignments,
    tr,
  );

  // Извлекаем строки строго в границах dataStartRow..dataEndRow через mergeModel,
  // сохраняя 1-based номера строк Excel для точной записи batch_meta.source.row_ranges
  const filteredRows = [];
  const filteredRowExcelNums = [];
  const rStart = Math.max(0, committedLayout.dataStartRow);
  const rEnd = Math.min(model.rowCount - 1, committedLayout.dataEndRow);
  const importedRowSet =
    selection.importedRowSet instanceof Set ? selection.importedRowSet : null;
  const shouldSkipImported =
    committedLayout.skipImportedRows !== false &&
    importedRowSet !== null &&
    importedRowSet.size > 0;

  for (let r = rStart; r <= rEnd; r++) {
    if (committedLayout.numberingRow !== null && r === committedLayout.numberingRow) continue;
    if (shouldSkipImported && importedRowSet.has(r + 1)) continue;
    const rowArr = new Array(activeColIndices.length);
    let hasAny = false;
    for (let ci = 0; ci < activeColIndices.length; ci++) {
      const origCol = activeColIndices[ci];
      const val = model.getRawValue(r, origCol);
      if (cleanInvoiceCellText(val) !== "") hasAny = true;
      rowArr[ci] = val;
    }
    if (hasAny) {
      filteredRows.push(rowArr);
      filteredRowExcelNums.push(r + 1);
    }
  }

  window.mapper2State = window.mapper2State || {};
  window.mapper2State.workbookSheets = sheetsList;
  window.mapper2State.activeSheetIdx = sheetIdx;
  window.mapper2State.layoutConfig = cloneInvoiceLayout(committedLayout);
  window.mapper2State.layoutStructureKey = computeLayoutStructureKey(
    sheetIdx,
    committedLayout,
  );
  window.mapper2State.rawSheet = sh.rawSheet;
  window.mapper2State.sheetRowOffset = 0;
  window.mapper2State.selectedSheetName = sh.name;
  window.mapper2State.selectedSheetSig =
    sh.sheetSig || computeSheetContentSignature(model);
  window.mapper2State.selectedHeaderRowIdx = committedLayout.headerEndRow;
  window.mapper2State.supplier = finalSupplier;
  window.mapper2State.docNo = finalDocNo;
  window.mapper2State.invoiceHeaders = filteredHeaders;
  window.mapper2State.invoiceRows = filteredRows;
  window.mapper2State.invoiceRowExcelNums = filteredRowExcelNums;
  if (Array.isArray(selection.shipmentsIndex)) {
    window.mapper2State.shipmentsIndex = selection.shipmentsIndex;
  }

  const detectedInitialStock = isInitialStockUpload(
    window.mapper2State.fileName,
    sh.name,
  );
  window.mapper2State.isInitialStock = detectedInitialStock;
  if (detectedInitialStock) {
    selectCurrency("KZT");
  }

  // Вычисляем fileHash по утверждённым данным
  const fileContentStr =
    finalDocNo +
    "_" +
    finalSupplier +
    "_" +
    sh.name +
    "_" +
    JSON.stringify(filteredRows.slice(0, 5));
  let hashNum = 0;
  for (let i = 0; i < fileContentStr.length; i++) {
    hashNum = (hashNum << 5) - hashNum + fileContentStr.charCodeAt(i);
    hashNum |= 0;
  }
  window.mapper2State.fileHash = "hash_" + Math.abs(hashNum).toString(16);

  if (resetMapping) {
    window.mapper2State.colMap = {};
    window.mapper2State.splitRules = {};
    window.mapper2State.smartRules = {};
    window.mapper2State.clearedKeys = {};
    window.mapper2State.smartRulesApplied = false;
    window.mapper2State.memorySplitsLoaded = false;
    window.mapper2State.quarantine = [];
    window.complexColumnsToTokenize = [];
    window.mapper2State.lastComplexColumns = [];
    window.parsedInvoiceData = [];
    window.invoiceGroups = {};
  }

  // Разбираем назначенные на индексах A, B, C... теги (1 тег vs 2+ мультитегов)
  const compositeColHints = {};
  const compositeTargetSysKeys = {};
  const columnTagHints = {};
  const autoComplexCols = [];

  activeColIndices.forEach((origCol, filteredIdx) => {
    const assign = lay.colTagAssignments && lay.colTagAssignments[origCol];
    if (!assign || !Array.isArray(assign.tags) || assign.tags.length === 0) return;

    const cleanTags = assign.tags.filter(
      (tg) =>
        tg &&
        tg.sysKey &&
        !String(tg.sysKey).toLowerCase().includes("sku") &&
        !String(tg.label || "").toLowerCase().includes("артикул"),
    );
    if (cleanTags.length === 0) return;

    const colHeader = filteredHeaders[filteredIdx];
    columnTagHints[filteredIdx] = cleanTags.slice();

    if (cleanTags.length === 1) {
      // Одиночный тег: прямое сопоставление 1-к-1
      window.mapper2State.colMap[cleanTags[0].sysKey] = filteredIdx;
      delete window.mapper2State.clearedKeys[cleanTags[0].sysKey];
      return;
    }

    // 2+ тега на одной колонке (составная/сложная колонка):
    // 'name' можно привязать целиком, остальные теги — ТОЛЬКО через SmartMapper / извлечение!
    const hasPosName = cleanTags.some((tg) => tg.sysKey === "name");
    if (hasPosName) {
      window.mapper2State.colMap.name = filteredIdx;
      delete window.mapper2State.clearedKeys.name;
    }

    const extractTags = cleanTags.filter((tg) => tg.sysKey !== "name");
    if (extractTags.length > 0) {
      const kaspiExtractTags = extractTags.filter((tg) => tg.isKaspi);
      const targetList =
        window.currentImportMode === "kaspi" && kaspiExtractTags.length > 0
          ? kaspiExtractTags
          : extractTags;

      compositeColHints[colHeader] = {
        colIdx: filteredIdx,
        sysKeys: targetList.map((tg) => tg.sysKey),
        humanNames: targetList.map((tg) => tg.humanName || tg.label || tg.sysKey),
      };

      targetList.forEach((tg) => {
        compositeTargetSysKeys[tg.sysKey] = {
          colIdx: filteredIdx,
          colHeader,
          humanName: tg.humanName || tg.label || tg.sysKey,
          isKaspi: Boolean(tg.isKaspi),
        };
      });

      if (window.currentImportMode === "kaspi" && kaspiExtractTags.length > 0) {
        autoComplexCols.push(colHeader);
        window.mapper2State.smartRules = window.mapper2State.smartRules || {};
        window.mapper2State.smartRules[colHeader] = kaspiExtractTags.map(
          (tg) => tg.humanName || tg.label || tg.sysKey,
        );
      }
    }
  });

  window.mapper2State.columnTagHints = columnTagHints;
  window.mapper2State.compositeColHints = compositeColHints;
  window.mapper2State.compositeTargetSysKeys = compositeTargetSysKeys;

  return {
    autoComplexCols,
    headers: filteredHeaders,
    rows: filteredRows,
  };
}

function routeAfterInvoiceLayout(applyRes, templateData) {
  window.currentTemplateData = templateData;
  const smartHeaders = applyRes.headers || [];
  const smartRows = applyRes.rows || [];

  if (window.currentImportMode === "kaspi") {
    if (applyRes.autoComplexCols && applyRes.autoComplexCols.length > 0) {
      // Пользователь уже назначил мультитеги в предпросмотре — открываем сразу SmartMapper
      window.complexColumnsToTokenize = applyRes.autoComplexCols.slice();
      window.mapper2State.lastComplexColumns = applyRes.autoComplexCols.slice();
      window.navigateIncomeStep("smart");
      if (typeof window.renderSmartMapper === "function") {
        window.renderSmartMapper();
      }
    } else {
      // Мультитеги не назначались — оставляем выбор сложных колонок (#complexColsOverlay)
      window.showComplexColumnSelector(smartHeaders, smartRows, templateData);
    }
  } else {
    window.navigateIncomeStep(2);
    if (typeof window.renderMapper2Cards === "function") {
      window.renderMapper2Cards(templateData);
    }
  }
}

window.reopenInvoiceLayoutPreview = async function (sourceStep) {
  if (window.isKaspiExportMode === true) return;
  if (window._isLayoutPreviewOpen) return;
  const state = window.mapper2State || {};
  if (!Array.isArray(state.workbookSheets) || state.workbookSheets.length === 0) {
    return;
  }

  const tr = getSheetPreviewTranslator();
  const dict =
    typeof invoiceSynonyms !== "undefined" && invoiceSynonyms
      ? invoiceSynonyms
      : window.invoiceSynonyms || {};
  const templateData = window.currentTemplateData || window.lastTemplateData || null;

  const prevStructureKey = state.layoutStructureKey || "";
  const selection = await openInvoiceLayoutPreviewModal({
    sheets: state.workbookSheets,
    initialSheetIdx: Number.isInteger(state.activeSheetIdx) ? state.activeSheetIdx : 0,
    initialLayout: state.layoutConfig ? cloneInvoiceLayout(state.layoutConfig) : null,
    shipmentsIndex: Array.isArray(state.shipmentsIndex) ? state.shipmentsIndex : null,
    fileName: state.fileName || "",
    dict,
    templateData,
  });

  if (!selection) return;

  if (Array.isArray(selection.shipmentsIndex)) {
    state.shipmentsIndex = selection.shipmentsIndex;
  }

  const newStructureKey = computeLayoutStructureKey(
    selection.sheetIdx,
    selection.layout,
  );

  // Если вернулись со сверки (или Маппера) и поменялись ТОЛЬКО Поставщик / № накладной —
  // сохраняем весь маппинг и ручные правки позиций без сброса, но пересчитываем fileHash!
  if (
    sourceStep === "preview" &&
    prevStructureKey &&
    newStructureKey === prevStructureKey
  ) {
    const newSupplier =
      String(selection.layout.supplier || "").trim() ||
      tr("inc_not_specified") ||
      "Не указан";
    const newDocNo =
      String(selection.layout.docNo || "").trim() || generateDefaultInvoiceDocNo();

    const updatedLayout = cloneInvoiceLayout(selection.layout);
    updatedLayout.supplier = newSupplier;
    updatedLayout.docNo = newDocNo;
    if (selection.sheet) {
      selection.sheet.currentLayout = cloneInvoiceLayout(updatedLayout);
    }
    state.layoutConfig = updatedLayout;
    state.supplier = newSupplier;
    state.docNo = newDocNo;

    // Пересчитываем fileHash при смене supplier / docNo
    const recomputedHashStr =
      newDocNo +
      "_" +
      newSupplier +
      "_" +
      String(state.selectedSheetName || (selection.sheet && selection.sheet.name) || "") +
      "_" +
      JSON.stringify((state.invoiceRows || []).slice(0, 5));
    let recomputedHashNum = 0;
    for (let hi = 0; hi < recomputedHashStr.length; hi++) {
      recomputedHashNum =
        (recomputedHashNum << 5) - recomputedHashNum + recomputedHashStr.charCodeAt(hi);
      recomputedHashNum |= 0;
    }
    state.fileHash = "hash_" + Math.abs(recomputedHashNum).toString(16);

    if (Array.isArray(window.parsedInvoiceData)) {
      window.parsedInvoiceData.forEach((item) => {
        if (!item) return;
        item.supplier = newSupplier;
        item.doc_no = newDocNo;
      });
    }

    const oldGroupKeys = Object.keys(window.invoiceGroups || {});
    if (oldGroupKeys.length > 0) {
      const mergedItems = [];
      let origFiles = null;
      let logBlock = state.logisticsBlock || "";
      oldGroupKeys.forEach((k) => {
        const g = window.invoiceGroups[k];
        if (!g) return;
        if (!origFiles && g.originalFiles) origFiles = g.originalFiles;
        if (!logBlock && g.logistics_block) logBlock = g.logistics_block;
        if (Array.isArray(g.items)) {
          g.items.forEach((it) => {
            it.supplier = newSupplier;
            it.doc_no = newDocNo;
            mergedItems.push(it);
          });
        }
      });
      window.invoiceGroups = {};
      window.invoiceGroups[newDocNo] = {
        supplier: newSupplier,
        logistics_block: logBlock,
        items: mergedItems,
        originalFiles: origFiles || [
          { fileName: state.fileName, fileBase64: state.originalBase64 },
        ],
      };
    }

    if (typeof window.renderPreviewTable === "function") {
      window.renderPreviewTable();
    }
    return;
  }

  // Структура изменилась (лист, строки, состав колонок или теги) — чистый пересбор
  const applyRes = applyInvoiceLayoutToState(selection, templateData, {
    resetMapping: true,
  });
  routeAfterInvoiceLayout(applyRes, templateData);
};

window.processInvoiceFile = async function () {
  if (window._isProcessingInvoiceFile) return;
  const tr = getSheetPreviewTranslator();
  const fileInput = document.getElementById("invoiceFileInput");
  if (!fileInput || !fileInput.files.length)
    return window.showKaspiNotice(tr("inc_no_file"), { type: "warning" });

  window._isProcessingInvoiceFile = true;
  const parseBtnEl = document.getElementById("parseInvoiceBtn");
  if (parseBtnEl) parseBtnEl.disabled = true;

  try {
    // ⚡ 1. ЖЕСТКИЙ СБРОС СОСТОЯНИЯ (ВЕТКА ПРИЕМКИ — ЭКСПОРТ ВЫКЛЮЧЕН)
    window.isKaspiExportMode = false;
    window.currentExportHash = null;
    window.currentExportContext = null;
    window.kaspiExportItems = [];
    window.currentImportFileName = "";
    if (typeof window.syncIncomeModalHeader === "function") {
      window.syncIncomeModalHeader(false);
    }

    window.mapper2State = {
      dictValues: {},
      colMap: {},
      splitRules: {},
      smartRules: {},
      clearedKeys: {},
      smartRulesApplied: false,
      memorySplitsLoaded: false,
      appliedTemplateHash: null,
      isInitialStock: false,
      workbookSheets: null,
      activeSheetIdx: 0,
      layoutConfig: null,
      layoutStructureKey: "",
      compositeColHints: {},
      compositeTargetSysKeys: {},
      columnTagHints: {},
    };

    // Загружаем словарь синонимов ДО авторазметки таблицы
    if (typeof invoiceSynonyms === "undefined" || Object.keys(invoiceSynonyms).length === 0) {
      const dictText =
        typeof translations !== "undefined" && translations[currentLang]
          ? translations[currentLang].inc_loading_dict
          : "Загрузка словаря переводов...";
      window.showLoading(dictText);
      try {
        const sessTok =
          typeof window.getSessionToken === "function"
            ? window.getSessionToken()
            : localStorage.getItem("session_token") || "";
        const fetchUrl = `${typeof APPS_SCRIPT_URL !== "undefined" ? APPS_SCRIPT_URL : ""}?action=getInitialData&api_key=${encodeURIComponent(typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "")}&session_token=${encodeURIComponent(sessTok)}&t=${Date.now()}&last_sync=0`;
        const res = await fetch(fetchUrl);
        const text = await res.text();
        if (!text.trim().startsWith("<")) {
          const data = JSON.parse(text);
          if (data && data.error === "AUTH_EXPIRED") {
            if (typeof window.handleAuthExpired === "function") window.handleAuthExpired(data.message);
            window.hideLoading();
            return;
          }
          if (data.synonyms && Object.keys(data.synonyms).length > 0) {
            if (typeof invoiceSynonyms !== "undefined") Object.assign(invoiceSynonyms, data.synonyms);
            window.invoiceSynonyms =
              typeof invoiceSynonyms !== "undefined" ? invoiceSynonyms : data.synonyms;
          }
          if (Array.isArray(data.logisticsBlocks)) {
            window.logisticsBlocks = data.logisticsBlocks;
            localStorage.setItem("logistics_blocks_cache", JSON.stringify(data.logisticsBlocks));
          }
          if (data.logisticsBlockMarkers && typeof data.logisticsBlockMarkers === "object") {
            window.logisticsBlockMarkers = data.logisticsBlockMarkers;
            localStorage.setItem("logistics_markers_cache", JSON.stringify(data.logisticsBlockMarkers));
          }
        }
      } catch (err) {
        console.error("Ошибка загрузки словаря:", err);
      }
      window.hideLoading();
    }

    let templateData = null;

    if (window.currentImportMode === "kaspi") {
      const templateSelect = document.getElementById("kaspiTemplateSelect");
      const templateName = templateSelect ? templateSelect.value : "";
      if (!templateName)
        return window.showKaspiNotice(tr("inc_select_kaspi_tpl"), { type: "warning" });

      window.kaspiTemplateCache = window.kaspiTemplateCache || {};

      if (window.kaspiTemplateCache[templateName]) {
        templateData = window.kaspiTemplateCache[templateName];
        window.showLoading(tr("inc_reading_invoice"));
      } else {
        window.showLoading(tr("kaspi_download_tpl"));
        try {
          const payload = {
            action: "getKaspiTemplate",
            api_key: CLIENT_API_KEY,
            category: templateName,
          };
          const res = await window.smartFetch(GATEWAY_URL, payload);
          const headersRaw = res.headersJson || res.headers_json || res.headers;

          if (res && res.success && headersRaw) {
            templateData = typeof headersRaw === "string" ? JSON.parse(headersRaw) : headersRaw;
            if (res.memoryJson) templateData.memoryJson = res.memoryJson;

            let i = 1;
            while (res[`base64_part_${i}`]) {
              templateData[`base64_part_${i}`] = res[`base64_part_${i}`];
              i++;
            }

            window.kaspiTemplateCache[templateName] = templateData;
          } else {
            throw new Error(tr("kaspi_tpl_parse_err"));
          }
        } catch (err) {
          window.hideLoading();
          return window.showKaspiNotice(tr("inc_tpl_load_err") + err.message, {
            type: "error",
          });
        }
      }
    } else {
      window.showLoading(tr("inc_reading_invoice"));
    }

    const file = fileInput.files[0];
    window.currentImportFileName = file && file.name ? String(file.name).trim() : "";
    window.mapper2State.fileName = file.name;

    const b64Promise = new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.readAsDataURL(file);
    });
    window.mapper2State.originalBase64 = await b64Promise;

    const dataPromise = new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(new Uint8Array(e.target.result));
      reader.readAsArrayBuffer(file);
    });
    const arrayBuffer = await dataPromise;

    // Читаем книгу и оцениваем все листы через mergeModel (без мутации ws)
    const workbook = XLSX.read(arrayBuffer, { type: "array" });
    const dict =
      typeof invoiceSynonyms !== "undefined" && invoiceSynonyms
        ? invoiceSynonyms
        : window.invoiceSynonyms || {};

    const { sheets, recommendedIdx } = evaluateWorkbookSheets(
      workbook,
      dict,
      window.mapper2State.fileName,
      templateData,
    );

    const hasAnyContent = sheets.some((sh) => sh && !sh.model.isEmpty);
    if (!hasAnyContent) {
      throw new Error(tr("inc_empty_file") || "Пустой файл");
    }

    // Единый интерактивный предпросмотр открывается ВСЕГДА (и для 1 листа, и для нескольких)
    window.hideLoading();
    const selection = await openInvoiceLayoutPreviewModal({
      sheets,
      initialSheetIdx: recommendedIdx,
      fileName: window.mapper2State.fileName,
      dict,
      templateData,
    });

    if (!selection) return; // Отмена пользователем

    const applyRes = applyInvoiceLayoutToState(selection, templateData, {
      resetMapping: true,
    });
    routeAfterInvoiceLayout(applyRes, templateData);
  } catch (err) {
    window.hideLoading();
    console.error(err);
    window.showKaspiNotice(tr("inc_process_err") + err.message, {
      type: "error",
    });
  } finally {
    window._isProcessingInvoiceFile = false;
    if (parseBtnEl) parseBtnEl.disabled = false;
  }
};

// === РОУТЕР ШАГОВ ПРИЕМКИ (ОБНОВЛЕННЫЙ) ===
window.navigateIncomeStep = function (stepNumber, isBack = false) {
  // 1. Ведем запись в историю (если идем вперед)
  window.mapper2State = window.mapper2State || {};
  window.mapper2State.history = window.mapper2State.history || [];

  if (!isBack) {
    const lastStep =
      window.mapper2State.history[window.mapper2State.history.length - 1];
    if (lastStep !== stepNumber) {
      window.mapper2State.history.push(stepNumber);
    }
  }

  // 2. Находим контейнеры экранов
  const step1 = document.getElementById("uploadStepArea");
  const step2 = document.getElementById("mapper2Area");
  const step3 = document.getElementById("invoicePreviewArea");
  const tabs = document.getElementById("mapperTabsContainer");
  const currency = document.getElementById("mapperCurrencyBlock");
  const smartContainer = document.getElementById("smartMapperContainer");

  // 3. Скрываем абсолютно ВСЕ слои перед отрисовкой нужного
  if (step1) step1.style.display = "none";
  if (step2) step2.style.display = "none";
  if (step3) step3.style.display = "none";
  if (smartContainer) {
    smartContainer.className = "";
    smartContainer.innerHTML = "";
    smartContainer.style.display = "none"; // ⚡ Надежно скрываем
  }

  // 4. Показываем запрошенный шаг
  if (stepNumber === 1 && step1) {
    // Возврат на Шаг 1 сбрасывает флаги применения правил текущей сессии Маппера-2
    window.mapper2State.clearedKeys = {};
    window.mapper2State.smartRulesApplied = false;
    window.mapper2State.memorySplitsLoaded = false;

    step1.style.display = "block";

    if (tabs) tabs.style.display = "flex";
    if (currency) currency.style.display = "flex";

    const curInputEl = document.getElementById("invoiceCurrency");
    if (curInputEl && curInputEl.value) {
      syncCurrencyDisplayUI(curInputEl.value);
    }

    const importMode = document.getElementById("importModeContainer");
    if (importMode) importMode.style.display = "block";

    const parseBtn = document.getElementById("parseInvoiceBtn");
    if (parseBtn) parseBtn.style.display = "block";

    const uploadWrapper = document.getElementById("invoiceUploadWrapper");
    if (uploadWrapper) {
      uploadWrapper.style.display = "block";
      uploadWrapper.style.opacity = "1";
      uploadWrapper.style.pointerEvents = "auto";
    }
  } else if (stepNumber === "smart") {
    // При входе/возврате в «Сито» разрешаем повторно применить обновлённые smartRules при выходе на Шаг 2
    window.mapper2State.smartRulesApplied = false;

    // Включаем Умное сито (Токенизатор)
    if (tabs) tabs.style.display = "none";
    if (currency) currency.style.display = "none";

    if (smartContainer) {
      smartContainer.style.display = "flex"; // ⚡ Принудительно делаем видимым!
      smartContainer.className = "smart-mapper-overlay";

      // Вызываем отрисовку
      if (
        window.renderSmartMapperModal &&
        window.mapper2State.lastComplexColumns
      ) {
        window.renderSmartMapperModal(window.mapper2State.lastComplexColumns);
      } else if (typeof window.initSmartMapper === "function") {
        window.initSmartMapper();
      }
    }
  } else if (stepNumber === 2 && step2) {
    // Включаем Маппер (Шаг 2)
    step2.style.display = "flex";
    if (tabs) tabs.style.display = "none";
    if (currency) currency.style.display = "none";

    // ⚡ ОТРИСОВКА ЕДИНОГО УНИВЕРСАЛЬНОГО МАППЕРА (НЕ трогаем флаг isKaspiExportMode!)
    if (typeof window.renderMapper2Cards === "function") {
      window.renderMapper2Cards(window.currentTemplateData || window.lastTemplateData || null);
    }
    if (typeof window.resetMapper2ModalLayout === "function") {
      window.resetMapper2ModalLayout({ resetScroll: true });
    }
  } else if (stepNumber === 3 && step3) {
    step3.style.display = "flex";
    if (tabs) tabs.style.display = "none";
    if (currency) currency.style.display = "none";
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(step3);
    }
  }
};

// Универсальная функция возврата
window.navigateBack = function () {
  window.mapper2State = window.mapper2State || {};
  let history = window.mapper2State.history || [];

  // Вычеркиваем текущий шаг (например, 'smart')
  if (history.length > 0) {
    history.pop();
  }

  // Смотрим, куда возвращаться
  if (history.length > 0) {
    const previousStep = history[history.length - 1];
    if (typeof window.navigateIncomeStep === "function") {
      window.navigateIncomeStep(previousStep, true);
    }
  } else {
    // Если история пуста, принудительно возвращаемся на стартовый Шаг 1
    if (typeof window.navigateIncomeStep === "function") {
      window.navigateIncomeStep(1, true);
    }
  }
};

// 2. ОТРИСОВКА КАРТОЧЕК НА ГЛАВНОМ ЭКРАНЕ
window.renderMapper2Cards = function (templateData) {
  // === КЭШИРОВАНИЕ ДАННЫХ ===
  if (templateData) {
    window.lastTemplateData = templateData;
  } else {
    templateData = window.lastTemplateData || {};
  }

  const t = translations[currentLang] || translations["ru"];

  // Защита: если dictionary нет в templateData, берем из памяти или ставим пустой объект
  window.kaspiDicts = templateData.dictionary || window.kaspiDicts || {};

  const container = document.getElementById("mapper2CardsContainer");
  container.innerHTML = "";

  window.mapper2State.colMap = window.mapper2State.colMap || {};
  window.mapper2State.dictValues = window.mapper2State.dictValues || {};
  window.mapper2State.splitRules = window.mapper2State.splitRules || {};
  window.mapper2State.clearedKeys = window.mapper2State.clearedKeys || {};

  // Разделяем: показ Kaspi-полей в маппере нужен и при приемке «База + Маркет», и при выгрузке из базы
  const useKaspiTemplate =
    window.isKaspiExportMode === true || window.currentImportMode === "kaspi";

  // При смене шаблона корректно сбрасываем сессионные флаги Маппера-2
  const currentTplIdentity = useKaspiTemplate
    ? String(
        (templateData &&
          (templateData.templateHash ||
            templateData.kaspiCategory ||
            templateData.templateName)) ||
          "__kaspi__",
      )
    : "__base__";
  if (
    window.mapper2State.appliedTemplateHash &&
    window.mapper2State.appliedTemplateHash !== currentTplIdentity
  ) {
    window.mapper2State.clearedKeys = {};
    window.mapper2State.smartRulesApplied = false;
    window.mapper2State.memorySplitsLoaded = false;
  }
  window.mapper2State.appliedTemplateHash = currentTplIdentity;

  const rawHeaders = window.mapper2State.invoiceHeaders || [];
  const headersLower = rawHeaders.map((h) =>
    String(h || "")
      .trim()
      .toLowerCase(),
  );

  // Правило 1: карта колонок, явно разобранных в Сите текущей сессии (colLower -> Set<sysKey|humanName>)
  const activeSieveAllowedKeysByCol = new Map();
  if (
    window.isKaspiExportMode !== true &&
    window.mapper2State.smartRules &&
    typeof window.mapper2State.smartRules === "object" &&
    useKaspiTemplate
  ) {
    const tplHumans =
      templateData && Array.isArray(templateData.humanNames)
        ? templateData.humanNames
        : [];
    const tplSys =
      templateData && Array.isArray(templateData.systemKeys)
        ? templateData.systemKeys
        : [];

    Object.keys(window.mapper2State.smartRules).forEach((invoiceColName) => {
      const selectedParams = window.mapper2State.smartRules[invoiceColName];
      if (!Array.isArray(selectedParams) || selectedParams.length === 0) return;
      const colLower = String(invoiceColName || "").trim().toLowerCase();
      if (!colLower) return;

      const allowed = new Set();
      selectedParams.forEach((paramName) => {
        const cleanParam = String(paramName || "").trim();
        if (!cleanParam) return;
        allowed.add(cleanParam);
        const pIdx = tplHumans.indexOf(cleanParam);
        if (pIdx !== -1 && tplSys[pIdx]) {
          allowed.add(tplSys[pIdx]);
        }
      });
      activeSieveAllowedKeysByCol.set(colLower, allowed);
    });
  }

  // Применяем умные правила «Сита» однократно за проход (не перетираем ручные правки в Маппере-2 при возврате «НАЗАД»)
  if (
    !window.mapper2State.smartRulesApplied &&
    window.mapper2State.smartRules &&
    templateData &&
    templateData.humanNames &&
    templateData.systemKeys &&
    useKaspiTemplate
  ) {
    Object.keys(window.mapper2State.smartRules).forEach((invoiceColName) => {
      const colLower = String(invoiceColName || "").trim().toLowerCase();
      const colIndex = headersLower.findIndex((h) => h === colLower);

      if (colIndex !== -1) {
        const selectedParams = window.mapper2State.smartRules[invoiceColName];
        const allowed = activeSieveAllowedKeysByCol.get(colLower);

        // Очищаем устаревшие привязки colMap к этой колонке для параметров, не входящих в текущий состав Сита
        if (allowed) {
          Object.keys(window.mapper2State.colMap).forEach((existingKey) => {
            if (
              window.mapper2State.colMap[existingKey] === colIndex &&
              !allowed.has(existingKey)
            ) {
              delete window.mapper2State.colMap[existingKey];
            }
          });
        }

        selectedParams.forEach((paramName) => {
          const pIdx = templateData.humanNames.indexOf(paramName);
          if (pIdx !== -1) {
            const sysKey = templateData.systemKeys[pIdx];
            window.mapper2State.colMap[sysKey] = colIndex;
            delete window.mapper2State.clearedKeys[sysKey];
          }
        });
      }
    });
    window.mapper2State.smartRulesApplied = true;
  }

  let allReqs = [];
  let learnedSynonyms = {};

  if (templateData && templateData.memoryJson) {
    try {
      learnedSynonyms =
        typeof templateData.memoryJson === "string"
          ? JSON.parse(templateData.memoryJson)
          : templateData.memoryJson;
      window.mapper2State.rawMemoryJson = JSON.stringify(learnedSynonyms);
      if (learnedSynonyms._splitRules && !window.mapper2State.memorySplitsLoaded) {
        // ⚡ Загружаем сохранённые правила из памяти один раз на сессию,
        // НО не подмешиваем старые splitRules для колонок, явно разобранных в Сите текущей сессии (с учётом регистра SIZE/Size)
        const memorySplits = JSON.parse(
          JSON.stringify(learnedSynonyms._splitRules),
        );
        const currentSplits = window.mapper2State.splitRules || {};
        const currentSplitLowerSet = new Set(
          Object.keys(currentSplits).map((k) => String(k || "").trim().toLowerCase()),
        );
        const filteredMemSplits = {};

        const mergeColSplitRuleObj = (baseObj, extraObj) => {
          if (!baseObj || typeof baseObj !== "object") return extraObj;
          if (!extraObj || typeof extraObj !== "object") return baseObj;
          const out = Object.assign({}, baseObj, extraObj);
          out.__anchors__ = Object.assign(
            {},
            baseObj.__anchors__ || {},
            extraObj.__anchors__ || {},
          );
          out.__rel__ = Object.assign(
            {},
            baseObj.__rel__ || {},
            extraObj.__rel__ || {},
          );
          return out;
        };

        Object.keys(memorySplits).forEach((memColName) => {
          const memColLower = String(memColName || "").trim().toLowerCase();
          if (!memColLower) return;
          if (activeSieveAllowedKeysByCol.has(memColLower)) return;
          if (currentSplitLowerSet.has(memColLower)) return;

          // Выравниваем регистр ключа под фактический заголовок колонки текущего файла (SIZE <-> Size)
          // и объединяем правила по сигнатурам, чтобы варианты регистра не затирали друг друга
          const matchedHeaderIdx = headersLower.findIndex((h) => h === memColLower);
          const targetColKey =
            matchedHeaderIdx !== -1 ? rawHeaders[matchedHeaderIdx] : memColName;
          filteredMemSplits[targetColKey] = mergeColSplitRuleObj(
            filteredMemSplits[targetColKey],
            memorySplits[memColName],
          );
        });

        window.mapper2State.splitRules = Object.assign(
          {},
          filteredMemSplits,
          currentSplits,
        );
        window.mapper2State.memorySplitsLoaded = true;
      }
    } catch (e) {
      console.error("Ошибка парсинга памяти", e);
    }
  }

  // === УПРАВЛЕНИЕ ГРУППОЙ ЛОГИСТИКИ В МАППЕРЕ-2 (ТОЛЬКО ВЕТКА ПРИЕМКИ «БАЗА + KASPI») ===
  const mapperLogBlock = document.getElementById("mapperLogisticsBlock");
  const mapperLogSelect = document.getElementById("mapperLogisticsSelect");
  const isKaspiIntake =
    window.isKaspiExportMode !== true && window.currentImportMode === "kaspi";

  if (mapperLogBlock && mapperLogSelect) {
    if (isKaspiIntake) {
      const savedLogBlock = String(learnedSynonyms._logisticsBlock || "").trim();
      let effectiveBlock = "";

      if (window.mapper2State.logisticsBlockTouched) {
        effectiveBlock = String(window.mapper2State.logisticsBlock || "").trim();
      } else if (savedLogBlock) {
        // На всех последующих приёмках по шаблону подставляем _logisticsBlock автоматически
        effectiveBlock = savedLogBlock;
      } else {
        const tplSelectEl = document.getElementById("kaspiTemplateSelect");
        const selOpt =
          tplSelectEl && tplSelectEl.selectedIndex !== -1
            ? tplSelectEl.options[tplSelectEl.selectedIndex]
            : null;
        const tplDisplayName = selOpt
          ? selOpt.getAttribute("data-name") || selOpt.text.trim()
          : "";
        effectiveBlock =
          typeof window.suggestLogisticsBlock === "function"
            ? window.suggestLogisticsBlock(
                (templateData && templateData.kaspiCategory) || "",
                tplDisplayName,
              )
            : "";
      }

      window.mapper2State.logisticsBlock = effectiveBlock;
      if (typeof window.populateLogisticsSelect === "function") {
        window.populateLogisticsSelect(mapperLogSelect, effectiveBlock);
      }
      mapperLogSelect.onchange = function () {
        window.mapper2State.logisticsBlock = this.value;
        window.mapper2State.logisticsBlockTouched = true;
      };
      mapperLogBlock.style.display = "flex";
    } else {
      mapperLogBlock.style.display = "none";
    }
  }

  // Выводим Kaspi-требования если активен шаблон Kaspi (приемка «База + Маркет» или выгрузка)
  if (templateData && templateData.systemKeys && useKaspiTemplate) {
    const { humanNames, systemKeys, requirements } = templateData;
    window.mapper2State.sysToHumanMap = {};

    for (let i = 0; i < systemKeys.length; i++) {
      let sysKey = systemKeys[i];
      let humName = humanNames[i];
      if (!sysKey || !humName) continue;

      window.mapper2State.sysToHumanMap[sysKey] = humName;

      let reqText = (requirements[i] || "").toLowerCase();
      let isReq =
        reqText.includes("обязательн") && !reqText.includes("необязательн");

      allReqs.push({
        sysKey,
        name: humName,
        req: isReq,
        desc: t.inc_dict_or_splitter || "Словарь или Сплиттер",
        descKey: "inc_dict_or_splitter",
        isKaspi: true,
      });
    }
  }

  const posBaseFields = [
    {
      sysKey: "name",
      name: t.pos_name || "Наименование",
      nameKey: "pos_name",
      req: true,
      desc: t.desc_req || "Обязательно",
      descKey: "desc_req",
      isKaspi: false,
    },
    {
      sysKey: "qty",
      name: t.pos_qty || "Количество",
      nameKey: "pos_qty",
      req: true,
      desc: t.desc_stock || "На складе (POS)",
      descKey: "desc_stock",
      isKaspi: false,
    },
    {
      sysKey: "price",
      name: t.pos_price || "Цена закупа",
      nameKey: "pos_price",
      req: true,
      desc: t.desc_currency || "В валюте накладной",
      descKey: "desc_currency",
      isKaspi: false,
    },
    {
      sysKey: "barcode",
      name: t.pos_barcode || "Код / Штрихкод",
      nameKey: "pos_barcode",
      req: false,
      desc: t.desc_id_link || "Связь с ID товара в POS",
      descKey: "desc_id_link",
      isKaspi: false,
    },
    {
      sysKey: "cbm",
      name: t.pos_cbm || "Объем (CBM)",
      nameKey: "pos_cbm",
      req: false,
      desc: t.desc_calc || "Для расчета",
      descKey: "desc_calc",
      isKaspi: false,
    },
    {
      sysKey: "weight",
      name: t.pos_weight || "Вес (кг)",
      nameKey: "pos_weight",
      req: false,
      desc: t.desc_calc || "Для расчета",
      descKey: "desc_calc",
      isKaspi: false,
    },
  ];

  posBaseFields.forEach((field) => {
    if (!allReqs.some((r) => r.sysKey === field.sysKey)) allReqs.push(field);
  });

  const globalSynonyms =
    typeof invoiceSynonyms !== "undefined" ? invoiceSynonyms : {};
  const invoiceRowsForValidation = Array.isArray(window.mapper2State.invoiceRows)
    ? window.mapper2State.invoiceRows
    : [];

  const getColSplitRulesForHeader = (excelHeader) => {
    const sr = window.mapper2State && window.mapper2State.splitRules;
    if (!sr || !excelHeader) return null;
    if (sr[excelHeader]) return sr[excelHeader];
    const targetLower = String(excelHeader).trim().toLowerCase();
    const matchedKey = Object.keys(sr).find(
      (k) => String(k || "").trim().toLowerCase() === targetLower,
    );
    return matchedKey ? sr[matchedKey] : null;
  };

  const colRulesManageKey = (colRules, sysKey) => {
    if (!colRules || typeof colRules !== "object" || !sysKey) return false;
    if (colRules.__anchors__ && Object.prototype.hasOwnProperty.call(colRules.__anchors__, sysKey)) {
      return true;
    }
    if (
      colRules.__rel__ &&
      Object.keys(colRules.__rel__).some(
        (sig) =>
          colRules.__rel__[sig] &&
          Object.prototype.hasOwnProperty.call(colRules.__rel__[sig], sysKey),
      )
    ) {
      return true;
    }
    return Object.keys(colRules).some(
      (sig) =>
        sig !== "__anchors__" &&
        sig !== "__rel__" &&
        colRules[sig] &&
        Object.prototype.hasOwnProperty.call(colRules[sig], sysKey),
    );
  };

  // Правило 2: валидация привязки из mapper_memory по справочнику values (для словарных полей)
  const validateMemoryColAgainstDict = (colIdx, req) => {
    if (window.isKaspiExportMode === true) return true;
    if (colIdx < 0 || colIdx >= rawHeaders.length) return false;

    const reqDict =
      typeof window.resolveKaspiDictForAttr === "function"
        ? window.resolveKaspiDictForAttr(req.name, req.sysKey)
        : null;
    if (!Array.isArray(reqDict) || reqDict.length === 0) return true;
    if (typeof window.matchValueInKaspiDict !== "function") return true;

    const excelHeader = rawHeaders[colIdx];
    const colRules = getColSplitRulesForHeader(excelHeader);
    const hasSplitRuleForKey = colRulesManageKey(colRules, req.sysKey);

    const sampleVals = [];
    for (let r = 0; r < invoiceRowsForValidation.length && sampleVals.length < 15; r++) {
      const row = invoiceRowsForValidation[r];
      if (!row) continue;
      const cell = String(row[colIdx] === undefined || row[colIdx] === null ? "" : row[colIdx]).trim();
      if (cell) sampleVals.push(cell);
    }
    if (sampleVals.length === 0) return true;

    if (
      hasSplitRuleForKey &&
      typeof parseAndMatchTokens === "function" &&
      typeof window.extractTokenByRuleOrAnchor === "function"
    ) {
      // Есть активное правило разбиения для (col, sysKey): проверяем, что извлечение на сэмпле реально даёт валидные значения словаря
      for (let s = 0; s < sampleVals.length; s++) {
        const toks = parseAndMatchTokens(sampleVals[s], excelHeader);
        if (!toks || toks.length === 0) continue;
        let anchorIndex = toks.findIndex((t) => /\d/.test(t.cleanText) || t.isPhrase);
        if (anchorIndex === -1) anchorIndex = 0;
        toks.forEach((tok, ti) => {
          tok.universalIndex = 100 + (ti - anchorIndex);
        });
        const sig =
          typeof window.computeSmartTokenSignature === "function"
            ? window.computeSmartTokenSignature(toks)
            : "";
        const extracted = window.extractTokenByRuleOrAnchor(
          toks,
          colRules,
          sig,
          req.sysKey,
          reqDict,
        );
        if (
          extracted &&
          extracted.matched &&
          String(extracted.value || "").trim() !== "" &&
          window.matchValueInKaspiDict(extracted.value, reqDict).matched
        ) {
          return true;
        }
      }
      return false;
    }

    // Нет активного правила разбиения для (col, sysKey): проверяем сырой сэмпл колонки по каноническому словарю values
    for (let s = 0; s < sampleVals.length; s++) {
      if (window.matchValueInKaspiDict(sampleVals[s], reqDict).matched) {
        return true;
      }
    }
    return false;
  };

  let htmlRequired = "";
  let htmlOptional = "";
  let htmlFilled = "";

  allReqs.forEach((req) => {
    let isKaspiSku =
      req.sysKey.toLowerCase().includes("sku") ||
      req.name.toLowerCase().includes("артикул");

    if (isKaspiSku) {
      htmlFilled += `
            <div class="req-card" style="opacity: 0.6; filter: grayscale(1); cursor: not-allowed; background: var(--bg-panel); border-color: var(--border-light);">
                <div class="req-info">
                    <span class="req-title required" style="color: var(--text-main);">${req.name}</span>
                    <span class="req-subtitle" data-i18n="inc_auto_fill" style="color: var(--text-muted);">${t.inc_auto_fill || "Заполняется автоматически"}</span>
                </div>
                <div class="req-status status-dict" style="background: var(--bg-body); border-color: var(--border-light); color: var(--text-muted);">
                    <span data-i18n="inc_db_barcode">🔒 ${t.inc_db_barcode || "Штрихкод БД"}</span>
                </div>
            </div>`;
      return;
    }

    let learned = learnedSynonyms[req.sysKey] || [];
    let baseRaw = [];
    if (globalSynonyms[req.sysKey])
      baseRaw = baseRaw.concat(globalSynonyms[req.sysKey]);
    if (globalSynonyms[req.name])
      baseRaw = baseRaw.concat(globalSynonyms[req.name]);
    if (req.isDict && globalSynonyms["Brand"])
      baseRaw = baseRaw.concat(globalSynonyms["Brand"]);

    let base = baseRaw
      .map((w) => String(w).trim().toLowerCase())
      .filter(Boolean);
    let foundIndex = -1;

    const safeLearned = Array.isArray(learned)
      ? learned
      : typeof learned === "string"
        ? [learned]
        : [];

    const isColBlockedByCurrentSieve = (idx) => {
      if (idx < 0 || idx >= headersLower.length) return false;
      const colLower = headersLower[idx];
      if (!activeSieveAllowedKeysByCol.has(colLower)) return false;
      const allowed = activeSieveAllowedKeysByCol.get(colLower);
      return !allowed.has(req.sysKey) && !allowed.has(req.name);
    };

    const canAutoMapMemoryCol = (idx) =>
      !isColBlockedByCurrentSieve(idx) && validateMemoryColAgainstDict(idx, req);

    const canAutoMapBaseCol = (idx) => !isColBlockedByCurrentSieve(idx);

    foundIndex = headersLower.findIndex(
      (h, idx) => h && safeLearned.includes(h) && canAutoMapMemoryCol(idx),
    );
    if (foundIndex === -1)
      foundIndex = headersLower.findIndex(
        (h, idx) => h && base.includes(h) && canAutoMapBaseCol(idx),
      );
    if (foundIndex === -1)
      foundIndex = headersLower.findIndex(
        (h, idx) =>
          h &&
          safeLearned.some((w) => w.length > 2 && h.includes(w)) &&
          canAutoMapMemoryCol(idx),
      );
    if (foundIndex === -1)
      foundIndex = headersLower.findIndex(
        (h, idx) =>
          h &&
          base.some((w) => w.length > 2 && h.includes(w)) &&
          canAutoMapBaseCol(idx),
      );

    let rawDictValue =
      window.mapper2State.dictValues &&
      window.mapper2State.dictValues[req.sysKey];
    let dictValue =
      typeof rawDictValue === "string" && rawDictValue.trim() !== ""
        ? rawDictValue
        : "";

    const isExplicitlyCleared = Boolean(
      window.mapper2State.clearedKeys &&
        window.mapper2State.clearedKeys[req.sysKey],
    );

    if (
      window.mapper2State.colMap[req.sysKey] === undefined &&
      !dictValue &&
      !isExplicitlyCleared &&
      foundIndex !== -1
    ) {
      window.mapper2State.colMap[req.sysKey] = foundIndex;
    }

    let mappedIndex = window.mapper2State.colMap[req.sysKey];

    let statusClass = "status-empty";
    let statusText = t.inc_select || "ВЫБРАТЬ";
    let statusI18n = `data-i18n="inc_select"`;
    let statusStyle = "";
    let extraPreviewHtml = "";

    if (dictValue) {
      statusClass = "status-filled";
      let shortVal =
        dictValue.length > 15 ? dictValue.substring(0, 15) + "..." : dictValue;
      statusText = `✓ ${shortVal}`;
      statusI18n = "";
      statusStyle =
        "border: 1px solid var(--accent-green, #2ecc71); color: var(--accent-green, #2ecc71); background: var(--bg-success-dim, rgba(46, 204, 113, 0.15)); font-weight: bold;";
    } else if (
      mappedIndex !== undefined &&
      mappedIndex >= 0 &&
      mappedIndex < rawHeaders.length
    ) {
      statusClass = "status-filled";

      // ИСПРАВЛЕНИЕ: Берем правильный заголовок по индексу
      let rawHeaderName = rawHeaders[mappedIndex];
      let displayName = rawHeaderName;

      // 🛡️ НАДЕЖНЫЙ ПЕРЕВОД: Заставляем браузер вытащить чистый текст из HTML
      if (typeof window.translateColumnHeader === "function") {
        let translatedHtml = window.translateColumnHeader(rawHeaderName); // В openColumnSelector тут переменная colName
        if (typeof translatedHtml === "string") {
          // 1. Создаем виртуальный элемент
          let tempDiv = document.createElement("div");
          tempDiv.innerHTML = translatedHtml;
          // 2. Достаем 100% чистый текст без единого тега или стиля
          let cleanText =
            tempDiv.textContent || tempDiv.innerText || rawHeaderName;

          // 3. Форматируем для красоты
          if (cleanText.includes("(") && cleanText.includes(")")) {
            let match = cleanText.match(/\(([^)]+)\)/);
            if (match && match[1]) {
              displayName = match[1] + " (" + rawHeaderName + ")";
            } else {
              displayName = cleanText;
            }
          } else {
            displayName = cleanText;
          }
        }
      }

      let splitData =
        window.mapper2State.splitRules &&
        (window.mapper2State.splitRules[req.name] ||
          window.mapper2State.splitRules[req.sysKey]);

      if (splitData) {
        let sampleText = "";
        let gluedText = "";
        let highlighted = "";

        for (
          let i = 0;
          i < Math.min(10, window.mapper2State.invoiceRows.length);
          i++
        ) {
          let val = String(
            window.mapper2State.invoiceRows[i][mappedIndex] || "",
          ).trim();
          if (val) {
            sampleText = val;
            break;
          }
        }

        if (sampleText) {
          const regex = /\d+|[a-zA-Zа-яА-ЯёЁ]+|[^\s\wа-яА-ЯёЁ]/g;
          let tokens = sampleText.match(regex) || [];

          const sig = tokens
            .map((t) => {
              if (/\d/.test(t)) return "D";
              if (/[a-zA-Zа-яА-ЯёЁ]/.test(t)) return "L";
              return ".";
            })
            .join("-");

          let rawIndices = [];
          if (Array.isArray(splitData)) {
            rawIndices = splitData;
          } else if (splitData[sig]) {
            rawIndices = splitData[sig];
          } else if (Object.keys(splitData).length > 0) {
            let firstKey = Object.keys(splitData)[0];
            rawIndices = Array.isArray(splitData[firstKey])
              ? splitData[firstKey]
              : [];
          }

          let validIndices = rawIndices
            .map((idx) => {
              if (typeof idx === "object" && idx !== null) {
                return idx.index !== undefined
                  ? parseInt(idx.index)
                  : parseInt(idx.i);
              }
              return parseInt(idx);
            })
            .filter((n) => !isNaN(n));

          validIndices = [...new Set(validIndices)]
            .filter((n) => n >= 0 && n < tokens.length)
            .sort((a, b) => a - b);

          validIndices.forEach((i) => {
            if (tokens[i] !== undefined) gluedText += tokens[i];
          });

          highlighted = tokens
            .map((tok, i) => {
              if (validIndices.includes(i)) {
                return `<b style="color:#000; background:var(--accent-green, #4CAF50); padding:0 3px; border-radius:3px;">${tok}</b>`;
              } else {
                return `<span style="color:#666; text-decoration:line-through;">${tok}</span>`;
              }
            })
            .join("");
        }

        statusText = `✂ ${gluedText || displayName}`;
        statusI18n = "";
        statusStyle =
          "border: 1px solid var(--accent-green, #2ecc71); color: var(--accent-green, #2ecc71); background: var(--bg-success-dim, rgba(46, 204, 113, 0.15)); font-weight: bold;";

        if (highlighted) {
          extraPreviewHtml = `
                    <div id="preview-${req.sysKey}" style="margin-top: 6px; font-size: 11px; background: rgba(255,255,255,0.05); padding: 4px 8px; border-radius: 4px; display: inline-block;">
                        ${highlighted}
                    </div>`;
        }
      } else {
        // Отображаем переведенное имя!
        statusText = `✓ ${displayName}`;
        statusI18n = "";
        statusStyle =
          "border: 1px solid var(--accent-green, #2ecc71); color: var(--accent-green, #2ecc71); background: var(--bg-success-dim, rgba(46, 204, 113, 0.15)); font-weight: bold;";
      }
    }

    let nameI18nAttr = req.nameKey ? `data-i18n="${req.nameKey}"` : "";
    let descI18nAttr = req.descKey ? `data-i18n="${req.descKey}"` : "";
    const escAttr = (v) =>
      String(v === undefined || v === null ? "" : v)
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    let cardHtml = `
        <div class="req-card" data-syskey="${escAttr(req.sysKey)}" data-reqname="${escAttr(req.name)}" data-iskaspi="${req.isKaspi === true ? "1" : "0"}">
            <div class="req-info">
                <span class="req-title ${req.req ? "required" : ""}" ${nameI18nAttr}>${escAttr(req.name)}</span>
                <span class="req-subtitle" id="subtitle-${escAttr(req.sysKey)}" ${descI18nAttr}>${escAttr(req.desc)}</span>
                ${extraPreviewHtml}
            </div>
            <div class="req-status ${statusClass}" id="status-${escAttr(req.sysKey)}" style="${statusStyle}" ${statusI18n}>${escAttr(statusText)}</div>
        </div>`;

    if (statusClass === "status-filled") {
      htmlFilled += cardHtml;
    } else if (req.req) {
      htmlRequired += cardHtml;
    } else {
      htmlOptional += cardHtml;
    }
  });

  let finalHtml = "";

  if (htmlRequired) {
    finalHtml +=
      `<div class="section-header" data-i18n="req_fill_title" style="color: var(--accent-red); padding: 12px 6px 6px; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px;">🔴 ${t.req_fill_title || "Обязательные для заполнения"}</div>` +
      htmlRequired;
  }
  if (htmlOptional) {
    finalHtml +=
      `<div class="section-header" data-i18n="add_params_title" style="color: var(--accent-blue); padding: 12px 6px 6px; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px;">🔵 ${t.add_params_title || "Дополнительные параметры"}</div>` +
      htmlOptional;
  }
  if (htmlFilled) {
    finalHtml +=
      `<div class="section-header" data-i18n="desc_invoice_sys" style="color: var(--accent-green); padding: 12px 6px 6px; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px;">✅ ${t.desc_invoice_sys || "Из накладной и системы"}</div>` +
      htmlFilled;
  }

  const mapper2AreaEl = document.getElementById("mapper2Area");
  const isFreshMapperOpen =
    arguments.length > 0 ||
    !mapper2AreaEl ||
    mapper2AreaEl.style.display === "none";

  container.innerHTML = finalHtml;

  // Делегированный клик по карточкам (устойчив к кавычкам в названиях атрибутов и без inline-onclick)
  if (!container.dataset.cardClickBound) {
    container.dataset.cardClickBound = "1";
    container.addEventListener("click", (e) => {
      const card = e.target && e.target.closest ? e.target.closest(".req-card[data-syskey]") : null;
      if (!card) return;
      const sKey = card.getAttribute("data-syskey");
      const rName = card.getAttribute("data-reqname") || sKey;
      const isK = card.getAttribute("data-iskaspi") === "1";
      if (typeof window.openColumnSelector === "function") {
        window.openColumnSelector(sKey, rName, isK);
      }
    });
  }

  const parseBtn = document.getElementById("parseInvoiceBtn");
  if (parseBtn) parseBtn.style.display = "none";

  const importModeContainer = document.getElementById("importModeContainer");
  if (importModeContainer) importModeContainer.style.display = "none";

  const invoiceUploadWrapper = document.getElementById("invoiceUploadWrapper");
  if (invoiceUploadWrapper) invoiceUploadWrapper.style.display = "none";

  const tabs = document.getElementById("mapperTabsContainer");
  if (tabs) tabs.style.display = "none";

  const currency = document.getElementById("mapperCurrencyBlock");
  if (currency) currency.style.display = "none";

  const curInputForPreview = document.getElementById("invoiceCurrency");
  if (curInputForPreview && curInputForPreview.value) {
    syncCurrencyDisplayUI(curInputForPreview.value);
  }

  if (mapper2AreaEl) mapper2AreaEl.style.display = "flex";
  if (typeof window.resetMapper2ModalLayout === "function") {
    window.resetMapper2ModalLayout({ resetScroll: isFreshMapperOpen });
  }

  // 🔥 ЛОГИКА ДЛЯ РЕЖИМА ЭКСПОРТА И ПЕРЕВОДОВ (КНОПКИ ВНИЗУ МАППЕРА)
  const applyBtn = document.getElementById("applyMapper2Btn");

  if (applyBtn) {
    applyBtn.style.display = "block";

    const isExportBranch = window.isKaspiExportMode === true;

    if (!window.originalCheckMapperReadiness) {
      window.originalCheckMapperReadiness = window.checkMapperReadiness;

      window.checkMapperReadiness = function () {
        if (window.originalCheckMapperReadiness)
          window.originalCheckMapperReadiness();

        const btn = document.getElementById("applyMapper2Btn");
        if (!btn) return;
        const btnContainer = btn.parentElement;
        const currentIsExport = window.isKaspiExportMode === true;

        if (currentIsExport) {
          const btnSpan = btn.querySelector("span");
          const target = btnSpan || btn;
          target.setAttribute("data-i18n", "kaspi_confirm_template");

          if (
            !btn.classList.contains("disabled") &&
            !btn.classList.contains("btn-disabled")
          ) {
            btn.style.setProperty(
              "background",
              "var(--accent-blue, #2196f3)",
              "important",
            );
            btn.style.setProperty(
              "border-color",
              "var(--accent-blue, #2196f3)",
              "important",
            );
          } else {
            btn.style.background = "";
            btn.style.borderColor = "";
          }

          if (btnContainer) {
            const allOldBtns = btnContainer.querySelectorAll("button");
            allOldBtns.forEach((b) => {
              if (
                b.id !== "applyMapper2Btn" &&
                b.id !== "kaspiMapperBackBtn"
              ) {
                b.style.display = "none";
              }
            });

            let backBtn = document.getElementById("kaspiMapperBackBtn");
            if (!backBtn) {
              backBtn = document.createElement("button");
              backBtn.id = "kaspiMapperBackBtn";
              backBtn.setAttribute("data-i18n", "kaspi_mapper_back");

              backBtn.style.background = "transparent";
              backBtn.style.color = "var(--text-main)";
              backBtn.style.border = "1px solid var(--border-light)";
              backBtn.style.padding = "12px 15px";
              backBtn.style.borderRadius = "6px";
              backBtn.style.fontWeight = "bold";
              backBtn.style.cursor = "pointer";
              backBtn.onclick = function () {
                document.getElementById("mapper2Area").style.display = "none";
                const incomeModal = document.getElementById("income-modal");
                if (incomeModal) incomeModal.style.display = "none";
                const exportModal = document.getElementById("export-modal");
                if (exportModal) exportModal.style.display = "flex";
              };
              btnContainer.insertBefore(backBtn, btn);
            }

            btnContainer.style.display = "flex";
            btnContainer.style.gap = "10px";
            backBtn.style.display = "block";
            backBtn.style.flex = "1";
            btn.style.flex = "2";
          }

          if (typeof window.applyLanguage === "function") {
            window.applyLanguage(
              typeof currentLang !== "undefined" ? currentLang : "ru",
            );
          }
        } else {
          // Ветка ПРИЕМКИ (и «Только База», и «База + Маркет»)
          const backBtn = document.getElementById("kaspiMapperBackBtn");
          if (backBtn) backBtn.remove();

          btn.style.flex = "2";
          btn.style.background = "";
          btn.style.borderColor = "";

          const btnSpan = btn.querySelector("span");
          const target = btnSpan || btn;
          target.setAttribute("data-i18n", "inc_build_invoice");

          if (btnContainer) {
            const allOldBtns = btnContainer.querySelectorAll("button");
            allOldBtns.forEach((b) => {
              if (b.id !== "applyMapper2Btn" && b.id !== "kaspiMapperBackBtn") {
                b.style.display = "";
              }
            });
          }

          if (typeof window.applyLanguage === "function") {
            window.applyLanguage(
              typeof currentLang !== "undefined" ? currentLang : "ru",
            );
          }
        }
      };
    }

    if (typeof window.checkMapperReadiness === "function") {
      window.checkMapperReadiness();
    }

    if (!isExportBranch) {
      const backBtn = document.getElementById("kaspiMapperBackBtn");
      if (backBtn) backBtn.remove();
    }
  }
};

// 3. ОТКРЫТИЕ ШТОРКИ И ОТРИСОВКА КОЛОНОК
window.openColumnSelector = function (sysKey, reqName, isKaspi) {
  window.currentEditIndex = null;
  window.mapper2State.currentSysKey = sysKey;
  window.mapper2State.currentReqName = reqName;

  const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
  const t =
    typeof translations !== "undefined" && translations[lang]
      ? translations[lang]
      : typeof translations !== "undefined"
        ? translations["ru"] || {}
        : {};

  document.getElementById("sheet-title").innerText =
    (t.mapper_source || "Источник: ") + reqName;

  const colList = document.getElementById("sheet-col-list");

  // 🔥 УМНАЯ ПРОВЕРКА: Есть ли у этого поля реальный справочник в Kaspi?
  const resolvedDict =
    typeof window.resolveKaspiDictForAttr === "function"
      ? window.resolveKaspiDictForAttr(reqName, sysKey)
      : window.kaspiDicts && window.kaspiDicts[reqName];
  let hasDict = Boolean(resolvedDict && resolvedDict.length > 0);

  let dictBtnHtml = "";
  if (isKaspi) {
    if (hasDict) {
      // Если справочник есть — показываем стандартную кнопку поиска
      dictBtnHtml = `<button onclick="window.openKaspiDictSearch()" style="background: var(--accent-green, #4CAF50); border: none; color: #000; padding: 5px 12px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: pointer; margin-right: 8px;">
          🔍 <span data-i18n="mapper_btn_dict">${t.mapper_btn_dict || "Справочник"}</span></button>`;
    } else {
      // Если справочника НЕТ — даем кнопку ручного ввода константы!
      const encSys = encodeURIComponent(String(sysKey));
      const encReq = encodeURIComponent(String(reqName));
      dictBtnHtml = `<button onclick="window.setManualConstantValue(decodeURIComponent('${encSys}'), decodeURIComponent('${encReq}'))" style="background: var(--accent-blue, #3498db); border: none; color: #fff; padding: 5px 12px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: pointer; margin-right: 8px;">
          ✍️ <span data-i18n="mapper_btn_manual">${t.mapper_btn_manual || "Ввести вручную"}</span></button>`;
    }
  }

  colList.innerHTML = `
    <div style="position: sticky; top: 0; background: var(--bg-panel, #1e1e1e); z-index: 10; padding: 15px 20px; margin: -20px 0 15px 0; border-bottom: 1px solid var(--border-light, #333); display: flex; justify-content: space-between; align-items: center;">
        <div style="font-size: 11px; color: var(--text-muted); text-transform: uppercase; font-weight: bold;" data-i18n="mapper_invoice_cols">
            ${t.mapper_invoice_cols || "Колонки из накладной"}
        </div>
        <div style="display: flex; align-items: center;">
            ${dictBtnHtml}
            <button onclick="clearMapper2Col('${sysKey}')" style="background: rgba(255, 68, 68, 0.1); border: 1px solid #ff4444; color: #ff4444; padding: 5px 12px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: pointer;">
                ❌ <span data-i18n="mapper_clear">${t.mapper_clear || "Очистить"}</span>
            </button>
        </div>
    </div>
`;

  let currentlyMappedIndex = window.mapper2State.colMap
    ? window.mapper2State.colMap[sysKey]
    : undefined;
  let usedByOthers = {};

  if (window.mapper2State.colMap) {
    Object.keys(window.mapper2State.colMap).forEach((k) => {
      if (k !== sysKey) {
        let idx = window.mapper2State.colMap[k];
        if (!usedByOthers[idx]) usedByOthers[idx] = [];
        usedByOthers[idx].push(k);
      }
    });
  }

  const safeHeaders = Array.isArray(window.mapper2State.invoiceHeaders)
    ? window.mapper2State.invoiceHeaders
    : [];
  const safeRows = Array.isArray(window.mapper2State.invoiceRows)
    ? window.mapper2State.invoiceRows
    : [];

  safeHeaders.forEach((rawColName, index) => {
    let colName = String(rawColName || "").trim();
    if (!colName) colName = `[Колонка ${index + 1} Пустой заголовок]`;

    // Локализованная семантическая подсказка колонки с безопасным data-i18n на DOM-элементе
    const cleanColNameForDisplay = colName.replace(/[\r\n]+/g, " ");
    let displayColName = cleanColNameForDisplay;
    if (typeof window.getColumnHeaderHint === "function") {
      const hint = window.getColumnHeaderHint(colName);
      if (hint && hint.label) {
        const i18nAttr = hint.i18nKey ? ` data-i18n="${hint.i18nKey}"` : "";
        displayColName = `${cleanColNameForDisplay} <span class="col-header-hint">(<span${i18nAttr}>${hint.label}</span>)</span>`;
      }
    } else if (typeof window.translateColumnHeader === "function") {
      displayColName = window
        .translateColumnHeader(colName)
        .replace(/[\r\n]+/g, " ")
        .replace(/\(([^)]+)\)/g, '<span class="col-header-hint">($1)</span>');
    }

    // В безопасное имя всегда отдаем ОРИГИНАЛ
    let safeColName = colName
      .replace(/[\r\n]+/g, " ")
      .replace(/'/g, "\\'")
      .replace(/"/g, '\\"');

    let previews = [];
    for (
      let i = 0;
      i < Math.min(10, safeRows.length);
      i++
    ) {
      let val = String((safeRows[i] && safeRows[i][index]) || "").trim();
      // Убрана проверка на дубликаты, теперь всегда берем первые 3 заполненные строки
      if (val && previews.length < 3) {
        previews.push({ orig: val });
      }
    }

    if (rawColName === "" && previews.length === 0) return;

    let isSelected = currentlyMappedIndex === index;
    let isUsedByOther =
      usedByOthers[index] !== undefined && usedByOthers[index].length > 0;

    let previewHtmlArr = [];
    previews.forEach((p) => {
      let text = p.orig;
      let highlightedHtml = text;
      if (isSelected) {
        highlightedHtml = `<b style="color:var(--accent-green, #4CAF50);">${text}</b>`;
      } else if (isUsedByOther) {
        highlightedHtml = `<span style="color:#555; text-decoration:line-through; background:rgba(255,255,255,0.05); padding:0 2px; border-radius:2px;" title="Уже занято">${text}</span>`;
      }
      previewHtmlArr.push("- " + highlightedHtml);
    });

    let previewText =
      previewHtmlArr.length > 0
        ? previewHtmlArr.join("<br>")
        : `<span data-i18n="mapper_empty_col_no_data">${t.mapper_empty_col_no_data || "Пустая колонка (нет данных)"}</span>`;

    let itemStyle =
      "background: var(--bg-card, #252525); border: 1px solid var(--border-light, #333); border-radius: 6px; padding: 10px; margin-bottom: 10px; transition: 0.2s;";
    let badgeHtml = "";

    if (isSelected) {
      itemStyle =
        "border: 2px solid var(--accent-green, #4CAF50); background: rgba(76, 175, 80, 0.05); border-radius: 6px; padding: 10px; margin-bottom: 10px;";
      badgeHtml = `<div style="font-size: 10px; margin-bottom: 8px;"><span style="background: var(--accent-green, #4CAF50); color: #000; padding: 3px 8px; border-radius: 4px; font-weight: bold;">📌 ВЫБРАНО (ЦЕЛИКОМ)</span></div>`;
    } else if (isUsedByOther) {
      itemStyle =
        "background: #151515; border: 1px solid #222; border-radius: 6px; padding: 10px; margin-bottom: 10px; opacity: 0.9;";
      let usedLabel = `⚠️ ${translations[currentLang].mapper_busy_full}`;
      badgeHtml = `<div style="font-size: 10px; margin-bottom: 8px;"><span style="background: rgba(255, 152, 0, 0.15); border: 1px solid rgba(255, 152, 0, 0.4); color: #ff9800; padding: 3px 8px; border-radius: 4px; font-weight: bold;">${usedLabel}</span></div>`;
    }

    colList.innerHTML += `
        <div class="col-item" style="${itemStyle}">
            ${badgeHtml}
            <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                <div class="col-content" onclick="selectMapper2Col(${index}, '${safeColName}')">
                    <div class="col-name" style="${isUsedByOther && !isSelected ? "color: #777;" : "font-weight:bold;"}">${displayColName}</div>
                    <div class="col-examples" style="margin-top: 6px; line-height: 1.4;">${previewText}</div>
                </div>
            </div>
        </div>`;
  });

  colList.scrollTop = 0;
  document.getElementById("sheet-overlay").style.display = "block";
  setTimeout(
    () => (document.getElementById("sheet-overlay").style.opacity = "1"),
    10,
  );
  document.getElementById("bottom-sheet").style.transform = "translateY(0)";
};

// Вспомогательная очистка дублирующего humanName-алиаса при изменении/сбросе поля в Маппере-2
window.clearMapper2FieldAliases = function (sysKey) {
  if (!window.mapper2State || !sysKey) return;
  const humanAlias =
    window.mapper2State.sysToHumanMap &&
    window.mapper2State.sysToHumanMap[sysKey];
  if (!humanAlias || humanAlias === sysKey) return;

  if (window.mapper2State.colMap) delete window.mapper2State.colMap[humanAlias];
  if (
    window.mapper2State.dictValues &&
    typeof window.mapper2State.dictValues[humanAlias] === "string"
  ) {
    delete window.mapper2State.dictValues[humanAlias];
  }
  if (window.mapper2State.splitRules)
    delete window.mapper2State.splitRules[humanAlias];
};

window.setManualConstantValue = function (sysKey, reqName) {
  const tr = getSheetPreviewTranslator();
  const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
  const t =
    typeof translations !== "undefined" && translations[lang]
      ? translations[lang]
      : {};

  // Прячем нижнюю шторку выбора колонок
  const bottomSheet = document.getElementById("bottom-sheet");
  if (bottomSheet) bottomSheet.style.transform = "translateY(100%)";
  setTimeout(() => {
    const overlay = document.getElementById("sheet-overlay");
    if (overlay) overlay.style.display = "none";
  }, 300);

  const existingVal =
    window.mapper2State &&
    window.mapper2State.dictValues &&
    typeof window.mapper2State.dictValues[sysKey] === "string"
      ? window.mapper2State.dictValues[sysKey].trim()
      : "";

  const reqTitleStr = String(reqName || "");
  const sysKeyStr = String(sysKey || "");

  // Парсинг лимитов символов (идентично openEditorField)
  let minChars = 0;
  let maxChars = 0;
  const minMatch = reqTitleStr.match(/мин[^\d]*(\d[\d\s]*)/i);
  if (minMatch) minChars = parseInt(minMatch[1].replace(/\s/g, ""), 10) || 0;
  const maxMatch = reqTitleStr.match(/макс[^\d]*(\d[\d\s]*)/i);
  if (maxMatch) maxChars = parseInt(maxMatch[1].replace(/\s/g, ""), 10) || 0;

  const isDescriptionField =
    /описание|description/i.test(reqTitleStr) ||
    /описание|description/i.test(sysKeyStr);
  const useTextarea = minChars > 0 || maxChars > 0 || isDescriptionField;

  const prevModal = document.getElementById("kaspiManualConstModal");
  if (prevModal) prevModal.remove();
  if (window._manualConstEscHandler) {
    document.removeEventListener("keydown", window._manualConstEscHandler);
    window._manualConstEscHandler = null;
  }

  const modal = document.createElement("div");
  modal.id = "kaspiManualConstModal";
  modal.className = "kaspi-dict-backdrop";

  const closeManualModal = () => {
    if (window._manualConstEscHandler) {
      document.removeEventListener("keydown", window._manualConstEscHandler);
      window._manualConstEscHandler = null;
    }
    const m = document.getElementById("kaspiManualConstModal");
    if (m) m.remove();
  };

  const updateManualCharCount = () => {
    if (!useTextarea) return;
    const inputEl = document.getElementById("manualConstInput");
    const counter = document.getElementById("manualConstCharCounter");
    if (!inputEl || !counter) return;

    const len = inputEl.value.trim().length;
    counter.classList.remove(
      "editor-char-counter--error",
      "editor-char-counter--ok",
    );

    if (
      (minChars > 0 && len > 0 && len < minChars) ||
      (maxChars > 0 && len > maxChars)
    ) {
      counter.classList.add("editor-char-counter--error");
    } else if (len > 0) {
      counter.classList.add("editor-char-counter--ok");
    }

    counter.textContent = len + (maxChars > 0 ? " / " + maxChars : "");
  };

  const confirmManualValue = () => {
    const inputEl = document.getElementById("manualConstInput");
    const val = inputEl ? inputEl.value.trim() : "";

    if (val.length > 0 && (minChars > 0 || maxChars > 0)) {
      if (minChars > 0 && val.length < minChars) {
        return window.showKaspiNotice(tr("err_min_chars") + minChars, {
          type: "warning",
        });
      }
      if (maxChars > 0 && val.length > maxChars) {
        return window.showKaspiNotice(tr("err_max_chars") + maxChars, {
          type: "warning",
        });
      }
    }

    window.mapper2State = window.mapper2State || {};
    window.mapper2State.colMap = window.mapper2State.colMap || {};
    window.mapper2State.splitRules = window.mapper2State.splitRules || {};
    window.mapper2State.dictValues = window.mapper2State.dictValues || {};
    window.mapper2State.clearedKeys = window.mapper2State.clearedKeys || {};

    if (val !== "") {
      delete window.mapper2State.colMap[sysKey];
      delete window.mapper2State.splitRules[sysKey];
      delete window.mapper2State.clearedKeys[sysKey];
      window.clearMapper2FieldAliases(sysKey);
      window.mapper2State.dictValues[sysKey] = val;
    } else {
      delete window.mapper2State.colMap[sysKey];
      delete window.mapper2State.splitRules[sysKey];
      if (typeof window.mapper2State.dictValues[sysKey] === "string") {
        delete window.mapper2State.dictValues[sysKey];
      }
      window.clearMapper2FieldAliases(sysKey);
      window.mapper2State.clearedKeys[sysKey] = true;
    }

    closeManualModal();

    if (typeof window.renderMapper2Cards === "function") {
      window.renderMapper2Cards();
    }
  };

  const hintText =
    t.inc_dict_mapper_hint ||
    "Значение применится ко всем товарам. Отдельные позиции можно поправить на следующем шаге через «Изменить параметры».";
  const subtitleText = t.inc_manual_const_title || "Постоянное значение";
  const placeholderText = useTextarea
    ? t.inc_enter_text || t.inc_manual_const_placeholder || "Введите текст..."
    : t.inc_manual_const_placeholder || "Введите значение...";
  const placeholderI18nKey = useTextarea
    ? "inc_enter_text"
    : "inc_manual_const_placeholder";
  const clearText = t.inc_clear_selection || "Очистить выбор";
  const cancelText = t.inc_cancel || "ОТМЕНА";
  const saveText = t.inc_save || "ОК";

  const counterHtml = useTextarea
    ? `<div id="manualConstCharCounter" class="editor-char-counter kaspi-manual-char-counter">0</div>`
    : "";
  const inputHtml = useTextarea
    ? `<textarea id="manualConstInput" class="kaspi-dict-search kaspi-manual-textarea" rows="5" data-i18n-placeholder="${placeholderI18nKey}" placeholder="${placeholderText}"></textarea>`
    : `<input type="text" id="manualConstInput" class="kaspi-dict-search" data-i18n-placeholder="${placeholderI18nKey}" placeholder="${placeholderText}">`;

  modal.innerHTML = `
      <div class="kaspi-manual-card${useTextarea ? " kaspi-manual-card--multiline" : ""}" role="dialog" aria-modal="true">
          <div class="kaspi-manual-body">
              <div class="kaspi-manual-head">
                  <span class="kaspi-manual-subtitle" data-i18n="inc_manual_const_title">${subtitleText}</span>
                  <b id="manualConstTitle" class="kaspi-dict-title kaspi-manual-title"></b>
                  ${counterHtml}
              </div>

              <div class="dict-scope-hint" role="note">
                  <span class="dict-scope-hint-icon" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <circle cx="12" cy="12" r="10"></circle>
                          <line x1="12" y1="16" x2="12" y2="12"></line>
                          <line x1="12" y1="8" x2="12.01" y2="8"></line>
                      </svg>
                  </span>
                  <span class="dict-scope-hint-text" data-i18n="inc_dict_mapper_hint">${hintText}</span>
              </div>

              ${inputHtml}

              <div id="manualConstClearBtn" class="kaspi-dict-clear-btn">
                  <span>✖</span> <span data-i18n="inc_clear_selection">${clearText}</span>
              </div>

              <div class="kaspi-manual-actions">
                  <button type="button" id="manualConstCancelBtn" class="kaspi-manual-btn kaspi-manual-btn--cancel" data-i18n="inc_cancel">${cancelText}</button>
                  <button type="button" id="manualConstOkBtn" class="kaspi-manual-btn kaspi-manual-btn--ok" data-i18n="inc_save">${saveText}</button>
              </div>
          </div>
      </div>
  `;

  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeManualModal();
  });

  document.body.appendChild(modal);

  const titleEl = document.getElementById("manualConstTitle");
  if (titleEl) titleEl.textContent = reqTitleStr;

  const inputEl = document.getElementById("manualConstInput");
  const clearBtn = document.getElementById("manualConstClearBtn");
  const cancelBtn = document.getElementById("manualConstCancelBtn");
  const okBtn = document.getElementById("manualConstOkBtn");

  if (inputEl) {
    inputEl.value = existingVal;
  }
  if (useTextarea) {
    updateManualCharCount();
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      if (inputEl) {
        inputEl.value = "";
        updateManualCharCount();
        inputEl.focus();
      }
    });
  }

  if (cancelBtn) cancelBtn.addEventListener("click", closeManualModal);
  if (okBtn) okBtn.addEventListener("click", confirmManualValue);

  if (inputEl) {
    if (useTextarea) {
      inputEl.addEventListener("input", updateManualCharCount);
      inputEl.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          confirmManualValue();
        }
      });
      setTimeout(() => {
        inputEl.focus();
        const len = inputEl.value.length;
        if (typeof inputEl.setSelectionRange === "function") {
          inputEl.setSelectionRange(len, len);
        }
      }, 30);
    } else {
      inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          confirmManualValue();
        }
      });
      setTimeout(() => {
        inputEl.focus();
        inputEl.select();
      }, 30);
    }
  }

  window._manualConstEscHandler = function (e) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeManualModal();
    }
  };
  document.addEventListener("keydown", window._manualConstEscHandler);
};

window.selectMapper2Col = function (colIndex, colName) {
  const sysKey = window.mapper2State.currentSysKey;
  window.mapper2State.colMap = window.mapper2State.colMap || {};
  window.mapper2State.splitRules = window.mapper2State.splitRules || {};
  window.mapper2State.dictValues = window.mapper2State.dictValues || {};
  window.mapper2State.clearedKeys = window.mapper2State.clearedKeys || {};

  delete window.mapper2State.splitRules[sysKey];
  if (typeof window.mapper2State.dictValues[sysKey] === "string") {
    delete window.mapper2State.dictValues[sysKey];
  }
  delete window.mapper2State.clearedKeys[sysKey];
  window.clearMapper2FieldAliases(sysKey);

  window.mapper2State.colMap[sysKey] = colIndex;

  // Ищем первый непустой пример для показа
  let previewVal = "";
  for (let i = 0; i < window.mapper2State.invoiceRows.length; i++) {
    let val = String(window.mapper2State.invoiceRows[i][colIndex] || "").trim();
    if (val) {
      previewVal = val;
      break;
    }
  }

  // Передаем чистое имя колонки (без лишних эмодзи кружочков)
  updateReqCardStatus(sysKey, colName, "status-filled", previewVal || "Пусто");
  closeSheet();
};

window.clearMapper2Col = function (sysKey) {
  window.mapper2State = window.mapper2State || {};
  window.mapper2State.clearedKeys = window.mapper2State.clearedKeys || {};
  window.mapper2State.clearedKeys[sysKey] = true;

  if (window.mapper2State.colMap) {
    delete window.mapper2State.colMap[sysKey];
  }
  if (
    window.mapper2State.dictValues &&
    typeof window.mapper2State.dictValues[sysKey] === "string"
  ) {
    delete window.mapper2State.dictValues[sysKey];
  }
  if (window.mapper2State.splitRules) {
    delete window.mapper2State.splitRules[sysKey];
  }
  window.clearMapper2FieldAliases(sysKey);

  if (typeof window.closeSheet === "function") {
    window.closeSheet();
  }

  if (typeof window.renderMapper2Cards === "function") {
    window.renderMapper2Cards();
  } else if (typeof window.checkMapperReadiness === "function") {
    window.checkMapperReadiness();
  }
};

window.closeSheet = function () {
  document.getElementById("sheet-overlay").style.opacity = "0";
  document.getElementById("bottom-sheet").style.transform = "translateY(100%)";
  setTimeout(
    () => (document.getElementById("sheet-overlay").style.display = "none"),
    300,
  );
};

function isRedundantRawSourceHint(entry, fieldLabel, currentVal) {
  if (!entry || !entry.value) return true;
  const cleanVal = String(entry.value || "").trim().toLowerCase();
  const cleanCur = String(currentVal || "").trim().toLowerCase();
  if (!cleanCur || cleanVal !== cleanCur) return false;
  const normHdr =
    typeof window.normalizeParamLabel === "function"
      ? window.normalizeParamLabel(entry.header)
      : String(entry.header || "").trim().toLowerCase();
  const normField =
    typeof window.normalizeParamLabel === "function"
      ? window.normalizeParamLabel(fieldLabel)
      : String(fieldLabel || "").trim().toLowerCase();
  return Boolean(normHdr && normField && normHdr === normField);
}

window.resolveItemRawSourceForField = function (item, canonicalKey, sysKey) {
  if (!item || !item.rawSourceByKey || typeof item.rawSourceByKey !== "object") {
    return null;
  }
  const map = item.rawSourceByKey;
  const pick = (k) => {
    if (
      !k ||
      k === "__raw_logistics__" ||
      k === "__raw_sources__" ||
      !Object.prototype.hasOwnProperty.call(map, k)
    ) {
      return null;
    }
    const entry = map[k];
    if (!entry || typeof entry !== "object") return null;
    const value = String(entry.value || "").trim();
    if (!value) return null;
    return {
      header: String(entry.header || "").trim(),
      value: value,
    };
  };

  let found = pick(sysKey) || pick(canonicalKey);
  if (found) return found;

  const normTarget =
    typeof window.normalizeParamLabel === "function"
      ? window.normalizeParamLabel(canonicalKey)
      : String(canonicalKey || "").trim().toLowerCase();

  const sysToHuman =
    (window.mapper2State && window.mapper2State.sysToHumanMap) || {};
  const mapKeys = Object.keys(map);
  for (let i = 0; i < mapKeys.length; i++) {
    const mk = mapKeys[i];
    if (mk === "__raw_logistics__" || mk === "__raw_sources__") continue;
    const hum = sysToHuman[mk];
    if (!hum) continue;
    const normHum =
      typeof window.normalizeParamLabel === "function"
        ? window.normalizeParamLabel(hum)
        : String(hum).trim().toLowerCase();
    if (hum === canonicalKey || (normTarget && normHum === normTarget)) {
      found = pick(mk);
      if (found) return found;
    }
  }

  const tpl = window.currentTemplateData || window.lastTemplateData || null;
  if (tpl && Array.isArray(tpl.humanNames) && Array.isArray(tpl.systemKeys)) {
    for (let i = 0; i < tpl.humanNames.length; i++) {
      const hum = tpl.humanNames[i];
      const sk = tpl.systemKeys[i];
      const normHum =
        typeof window.normalizeParamLabel === "function"
          ? window.normalizeParamLabel(hum)
          : String(hum || "").trim().toLowerCase();
      if (
        (canonicalKey && hum === canonicalKey) ||
        (sysKey && sk === sysKey) ||
        (normTarget && normHum === normTarget)
      ) {
        found = pick(sk) || pick(hum);
        if (found) return found;
      }
    }
  }

  if (typeof window.buildEditorFieldCatalog === "function") {
    const catalog = window.buildEditorFieldCatalog();
    const catEntry =
      (canonicalKey && catalog.byHumanExact[canonicalKey]) ||
      (sysKey && catalog.bySysKey[sysKey]) ||
      (normTarget && catalog.byNormLabel[normTarget]);
    if (catEntry) {
      found = pick(catEntry.sysKey) || pick(catEntry.canonicalKey);
      if (found) return found;
    }
  }

  return null;
};

window.collectUniqueComplexRawSources = function (item) {
  if (!item || !item.rawSourceByKey || typeof item.rawSourceByKey !== "object") {
    return [];
  }
  const map = item.rawSourceByKey;

  // В ветке выгрузки из БД (из export_metadata.saved_raw_sources) возвращаем сохранённые уникальные сложные колонки
  if (map.__raw_sources__) {
    const out = [];
    const seenSaved = new Set();
    const pushPair = (hdr, val) => {
      const cleanVal = String(val || "").replace(/\s+/g, " ").trim();
      if (!cleanVal) return;
      const cleanHdr = hdr === "_" ? "" : String(hdr || "").replace(/\s+/g, " ").trim();
      const dk = cleanHdr.toLowerCase() + "||" + cleanVal.toLowerCase();
      if (seenSaved.has(dk)) return;
      seenSaved.add(dk);
      out.push({ header: cleanHdr, value: cleanVal });
    };
    if (Array.isArray(map.__raw_sources__)) {
      map.__raw_sources__.forEach((e) => {
        if (e && typeof e === "object") pushPair(e.header, e.value);
      });
    } else if (typeof map.__raw_sources__ === "object") {
      Object.keys(map.__raw_sources__).forEach((hk) => {
        pushPair(hk, map.__raw_sources__[hk]);
      });
    }
    if (out.length > 0) return out;
  }

  // Фоллбэк ветки выгрузки из БД: если сохранён raw_logistics
  if (
    map.__raw_logistics__ &&
    typeof map.__raw_logistics__ === "object" &&
    String(map.__raw_logistics__.value || "").trim()
  ) {
    return [
      {
        header: String(map.__raw_logistics__.header || "").trim(),
        value: String(map.__raw_logistics__.value || "").trim(),
      },
    ];
  }

  const complexHeaders = new Set();
  const addComplexHeader = (h) => {
    const clean = String(h || "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    if (clean) complexHeaders.add(clean);
  };

  if (Array.isArray(window.complexColumnsToTokenize)) {
    window.complexColumnsToTokenize.forEach((c) => {
      addComplexHeader(typeof c === "string" ? c : c && c.colName);
    });
  }
  if (window.mapper2State && window.mapper2State.smartRules) {
    Object.keys(window.mapper2State.smartRules).forEach(addComplexHeader);
  }
  if (window.mapper2State && window.mapper2State.splitRules) {
    Object.keys(window.mapper2State.splitRules).forEach((k) => {
      if (k !== "__anchors__" && k !== "__rel__") addComplexHeader(k);
    });
  }

  // Также считаем сложной любую колонку накладной, которая замаплена сразу на 2+ параметра
  const headerUseCount = {};
  Object.keys(map).forEach((k) => {
    if (k === "__raw_logistics__" || k === "__raw_sources__") return;
    const entry = map[k];
    if (!entry || !String(entry.value || "").trim()) return;
    const hNorm = String(entry.header || "").trim().toLowerCase();
    if (!hNorm) return;
    headerUseCount[hNorm] = (headerUseCount[hNorm] || 0) + 1;
    if (headerUseCount[hNorm] >= 2) {
      complexHeaders.add(hNorm);
    }
  });

  const SKIP_PLAIN_KEYS = new Set([
    "qty",
    "quantity",
    "price",
    "cost",
    "cbm",
    "weight",
    "name",
    "model",
    "item_id",
    "barcode",
    "merchant_sku",
  ]);

  const seen = new Set();
  const uniqueEntries = [];
  const filterByComplex = complexHeaders.size > 0;

  Object.keys(map).forEach((k) => {
    if (k === "__raw_logistics__" || k === "__raw_sources__") return;
    const entry = map[k];
    if (!entry || typeof entry !== "object") return;
    const value = String(entry.value || "").trim();
    if (!value) return;
    const header = String(entry.header || "").trim();
    const hNorm = header.toLowerCase();

    if (filterByComplex) {
      if (!hNorm || !complexHeaders.has(hNorm)) return;
    } else if (SKIP_PLAIN_KEYS.has(String(k).toLowerCase())) {
      return;
    }

    const dedupKey = hNorm + "||" + value.toLowerCase();
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    uniqueEntries.push({ header, value });
  });

  return uniqueEntries;
};

function buildRawSourceHintElement(entries, tObj) {
  if (!Array.isArray(entries) || entries.length === 0) return null;

  const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
  const dictObj =
    tObj ||
    (typeof translations !== "undefined" && (translations[lang] || translations.ru)) ||
    {};
  const prefixText =
    (typeof dictObj === "function"
      ? dictObj("kaspi_raw_source_hint")
      : dictObj.kaspi_raw_source_hint) || "Из накладной";

  const box = document.createElement("div");
  box.className = "kaspi-raw-source-hint";
  box.setAttribute("role", "note");

  entries.forEach((entry) => {
    if (!entry || !entry.value) return;
    const rowEl = document.createElement("div");
    rowEl.className = "kaspi-raw-source-row";

    const lbl = document.createElement("span");
    lbl.className = "kaspi-raw-source-label";
    lbl.setAttribute("data-i18n", "kaspi_raw_source_hint");
    lbl.textContent = prefixText;
    rowEl.appendChild(lbl);

    if (entry.header) {
      const hdrSpan = document.createElement("span");
      hdrSpan.className = "kaspi-raw-source-header";
      hdrSpan.textContent = ` (${entry.header}): `;
      rowEl.appendChild(hdrSpan);
    } else {
      rowEl.appendChild(document.createTextNode(": "));
    }

    const valSpan = document.createElement("span");
    valSpan.className = "kaspi-raw-source-val";
    valSpan.textContent = entry.value;
    rowEl.appendChild(valSpan);

    box.appendChild(rowEl);
  });

  return box.children.length > 0 ? box : null;
}

window.openKaspiDictSearch = function (options) {
  let sysKey =
    (options && options.sysKey) || window.mapper2State.currentSysKey;
  let reqName =
    (options && options.reqName) || window.mapper2State.currentReqName;
  let dict =
    (typeof window.resolveKaspiDictForAttr === "function"
      ? window.resolveKaspiDictForAttr(reqName, sysKey)
      : null) ||
    (window.kaspiDicts && window.kaspiDicts[reqName]) ||
    [];

  const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
  const t =
    typeof translations !== "undefined" && translations[lang]
      ? translations[lang]
      : {};

  if (dict.length === 0) {
    return window.showKaspiNotice(
      (t.msg_dict_empty_1 || "") + reqName + (t.msg_dict_empty_2 || ""),
      { type: "warning" },
    );
  }

  // Прячем нижнюю шторку
  const bottomSheet = document.getElementById("bottom-sheet");
  if (bottomSheet) bottomSheet.style.transform = "translateY(100%)";
  setTimeout(() => {
    let overlay = document.getElementById("sheet-overlay");
    if (overlay) overlay.style.display = "none";
  }, 300);

  const existingDictVal =
    window.mapper2State &&
    window.mapper2State.dictValues &&
    typeof window.mapper2State.dictValues[sysKey] === "string"
      ? window.mapper2State.dictValues[sysKey].trim()
      : "";

  window.tempSelectedDictValue =
    existingDictVal && dict.includes(existingDictVal) ? existingDictVal : "";
  window.tempDictHadInitialValue = Boolean(existingDictVal);
  window.tempDictWasCleared = false;
  window.currentModalSysKey = sysKey;
  window.currentModalDict = dict;

  let modal = document.getElementById("kaspiDictModal");
  if (modal) modal.remove();

  modal = document.createElement("div");
  modal.id = "kaspiDictModal";
  modal.className = "kaspi-dict-backdrop";

  modal.onclick = (e) => {
    if (e.target.id === "kaspiDictModal") {
      const m = document.getElementById("kaspiDictModal");
      if (m) m.remove();
    }
  };

  const hintText =
    t.inc_dict_mapper_hint ||
    "Значение применится ко всем товарам. Отдельные позиции можно поправить на следующем шаге через «Изменить параметры».";

  const clearBtnHtml = `
      <div onclick="window.clearKaspiDictSelection()" class="kaspi-dict-clear-btn">
          <span>✖</span> <span data-i18n="inc_clear_selection">${t.inc_clear_selection || "Очистить выбор"}</span>
      </div>`;

  const hintHtml = `
      <div class="dict-scope-hint" role="note">
          <span class="dict-scope-hint-icon" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="16" x2="12" y2="12"></line>
                  <line x1="12" y1="8" x2="12.01" y2="8"></line>
              </svg>
          </span>
          <span class="dict-scope-hint-text" data-i18n="inc_dict_mapper_hint">${hintText}</span>
      </div>`;

  modal.innerHTML = `
      <div id="dictModalContent" class="kaspi-dict-card">
          <div class="kaspi-dict-inner">
              <div class="kaspi-dict-header">
                  <span onclick="document.getElementById('kaspiDictModal').remove()" class="kaspi-dict-back">
                      <span>&#10094;</span>
                  </span>
                  <div class="kaspi-dict-title-wrap">
                      <b id="dictModalTitle" class="kaspi-dict-title">${reqName}</b>
                      <div id="dictModalCountInfo" class="kaspi-dict-count">
                          <span id="dictModalCountText" data-i18n="dict_total">${t.dict_total || "Всего:"}</span> <span id="dictTotalCount">${dict.length}</span>
                      </div>
                  </div>
                  <span onclick="window.confirmKaspiDictSelection()" class="kaspi-dict-save" data-i18n="inc_save">${t.inc_save || "ОК"}</span>
              </div>

              <input type="text" id="dictModalSearch" class="kaspi-dict-search" value="${window.tempSelectedDictValue ? String(window.tempSelectedDictValue).replace(/"/g, "&quot;") : ""}"
                  data-i18n-placeholder="inc_search_enter"
                  placeholder="${t.inc_search_enter || "Поиск..."}"
                  oninput="window.filterDictionary(this.value)">

              ${hintHtml}
              ${clearBtnHtml}

              <ul id="dictModalList" class="kaspi-dict-list"></ul>
          </div>
      </div>
  `;

  document.body.appendChild(modal);

  // Плашка с исходным значением из накладной (при правке конкретной позиции с экрана сверки)
  const dictEditIdx =
    options && typeof options.itemIndex === "number"
      ? options.itemIndex
      : window.currentEditIndex;
  const dictEditItem =
    dictEditIdx !== null &&
    dictEditIdx !== undefined &&
    Array.isArray(window.parsedInvoiceData)
      ? window.parsedInvoiceData[dictEditIdx]
      : null;
  if (dictEditItem) {
    const rawSrc = window.resolveItemRawSourceForField(
      dictEditItem,
      reqName,
      sysKey,
    );
    const hintEntries =
      rawSrc && !isRedundantRawSourceHint(rawSrc, reqName, window.tempSelectedDictValue)
        ? [rawSrc]
        : window
            .collectUniqueComplexRawSources(dictEditItem)
            .filter((e) => !isRedundantRawSourceHint(e, reqName, window.tempSelectedDictValue));
    const rawHintEl =
      hintEntries.length > 0 ? buildRawSourceHintElement(hintEntries, t) : null;
    const searchInputEl = document.getElementById("dictModalSearch");
    if (rawHintEl && searchInputEl && searchInputEl.parentNode) {
      searchInputEl.parentNode.insertBefore(rawHintEl, searchInputEl);
    }
  }

  // Автовыделение текста при фокусе/клике, если в поле подставлено текущее выбранное значение
  const searchElem = document.getElementById("dictModalSearch");
  if (searchElem) {
    const selectIfMatchesCurrent = () => {
      const curSel = String(window.tempSelectedDictValue || "").trim();
      if (curSel && searchElem.value.trim() === curSel) {
        searchElem.select();
      }
    };
    searchElem.addEventListener("focus", selectIfMatchesCurrent);
    searchElem.addEventListener("click", () => {
      if (searchElem.selectionStart === searchElem.selectionEnd) {
        selectIfMatchesCurrent();
      }
    });
  }

  // Делегирование клика по пунктам списка и скрытие клавиатуры при скролле
  const listElem = document.getElementById("dictModalList");
  if (listElem) {
    listElem.addEventListener("click", (e) => {
      const li = e.target.closest("li[data-dict-idx]");
      if (!li) return;
      const idx = parseInt(li.getAttribute("data-dict-idx"), 10);
      const dictArr = window.currentModalDict || [];
      if (!isNaN(idx) && idx >= 0 && idx < dictArr.length) {
        window.selectKaspiDictItem(String(dictArr[idx]));
      }
    });

    listElem.addEventListener(
      "touchstart",
      () => {
        const searchEl = document.getElementById("dictModalSearch");
        if (searchEl) searchEl.blur();
      },
      { passive: true },
    );
  }

  // При открытии показываем весь список без фильтрации и прокручиваем выбранный пункт в видимую область
  window.filterDictionary("");

  setTimeout(() => {
    const activeLi = document.querySelector("#dictModalList .kaspi-dict-item.is-selected");
    if (activeLi && typeof activeLi.scrollIntoView === "function") {
      activeLi.scrollIntoView({ block: "nearest" });
    }
  }, 20);
};

// Функция завершения выбора (вызывается по кнопке ОК)
window.confirmKaspiDictSelection = function () {
  const selectedVal = String(window.tempSelectedDictValue || "").trim();

  if (!selectedVal) {
    if (window.tempDictWasCleared || window.tempDictHadInitialValue) {
      const sysKey = window.currentModalSysKey;
      window.mapper2State = window.mapper2State || {};
      window.mapper2State.clearedKeys = window.mapper2State.clearedKeys || {};
      if (window.mapper2State.colMap) delete window.mapper2State.colMap[sysKey];
      if (window.mapper2State.splitRules)
        delete window.mapper2State.splitRules[sysKey];
      if (
        window.mapper2State.dictValues &&
        typeof window.mapper2State.dictValues[sysKey] === "string"
      ) {
        delete window.mapper2State.dictValues[sysKey];
      }
      window.clearMapper2FieldAliases(sysKey);
      window.mapper2State.clearedKeys[sysKey] = true;

      const modal = document.getElementById("kaspiDictModal");
      if (modal) modal.remove();

      if (typeof window.renderMapper2Cards === "function") {
        window.renderMapper2Cards();
      }
      return;
    }

    const tr = getSheetPreviewTranslator();
    return window.showKaspiNotice(tr("err_select_val"), { type: "warning" });
  }

  if (typeof window.selectDictionaryValue === "function") {
    window.selectDictionaryValue(selectedVal, false);
  }

  const modal = document.getElementById("kaspiDictModal");
  if (modal) modal.remove();
};

// Функция очистки выбора (меняет только локальное состояние окна до нажатия «ОК»)
window.clearKaspiDictSelection = function () {
  window.tempSelectedDictValue = "";
  window.tempDictWasCleared = true;
  const searchEl = document.getElementById("dictModalSearch");
  if (searchEl) {
    searchEl.value = "";
    searchEl.focus();
  }
  window.filterDictionary("");
};

// Полностью обновленная функция фильтрации и рендера списка
// Если передан явный аргумент queryOverride (например, "" при открытии или клике по пункту), фильтрация не применяется
window.filterDictionary = function (queryOverride) {
  let searchEl = document.getElementById("dictModalSearch");
  let listEl = document.getElementById("dictModalList");
  let countText = document.getElementById("dictModalCountText");
  let totalCount = document.getElementById("dictTotalCount");

  // Защита от ошибок, если окно еще не открыто
  if (!searchEl || !listEl) return;

  let rawQuery =
    queryOverride !== undefined ? String(queryOverride) : searchEl.value;
  let query = rawQuery.toLowerCase().trim();
  let dict = window.currentModalDict || [];
  let selectedVal = String(window.tempSelectedDictValue || "").trim();

  // Сохраняем исходный индекс в словаре для безопасного выбора через data-dict-idx
  let filtered = [];
  dict.forEach((item, idx) => {
    const strItem = String(item);
    if (!query || strItem.toLowerCase().includes(query)) {
      filtered.push({ val: strItem, idx: idx });
    }
  });

  // Локализация счетчика (с обновлением data-i18n для переключения языка на лету)
  const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
  const tr =
    typeof translations !== "undefined" && translations[lang]
      ? translations[lang]
      : {};

  if (countText && totalCount) {
    const countKey = query === "" ? "dict_total" : "dict_found";
    countText.setAttribute("data-i18n", countKey);
    countText.innerText =
      query === "" ? tr.dict_total || "Всего:" : tr.dict_found || "Найдено:";
    totalCount.innerText = filtered.length;
  }

  // Если ничего не нашли
  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="kaspi-dict-empty" data-i18n="dict_not_found">${tr.dict_not_found || "В справочнике не найдено."}</div>`;
    return;
  }

  const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const highlightRegex = query ? new RegExp(`(${safeQuery})`, "gi") : null;

  // Рендерим пункты меню
  listEl.innerHTML = filtered
    .map(({ val, idx }) => {
      let displayVal = highlightRegex
        ? val.replace(highlightRegex, '<mark class="kaspi-dict-mark">$1</mark>')
        : val;

      let isSelected = selectedVal !== "" && val === selectedVal;
      let itemClass = isSelected
        ? "kaspi-dict-item is-selected"
        : "kaspi-dict-item";
      let check = isSelected
        ? '<span class="kaspi-dict-check">✔</span>'
        : "";

      return `<li data-dict-idx="${idx}" class="${itemClass}">
            <span>${displayVal}</span>${check}
        </li>`;
    })
    .join("");
};

// Функция клика по элементу списка: отображает выбранное значение в верхнем поле, не фильтруя список
window.selectKaspiDictItem = function (val) {
  const cleanVal = String(val || "").trim();
  window.tempSelectedDictValue = cleanVal;
  window.tempDictWasCleared = false;

  const searchEl = document.getElementById("dictModalSearch");
  if (searchEl) {
    searchEl.value = cleanVal;
  }

  window.filterDictionary("");
};

window.selectDictionaryValue = function (value, isCustom) {
  let sysKey = window.currentModalSysKey;
  window.mapper2State = window.mapper2State || {};
  window.mapper2State.clearedKeys = window.mapper2State.clearedKeys || {};

  // 1. Очищаем старые привязки (если были), включая возможный humanName-алиас
  if (window.mapper2State.colMap) delete window.mapper2State.colMap[sysKey];
  if (window.mapper2State.splitRules)
    delete window.mapper2State.splitRules[sysKey];
  delete window.mapper2State.clearedKeys[sysKey];
  window.clearMapper2FieldAliases(sysKey);
  if (!window.mapper2State.dictValues) window.mapper2State.dictValues = {};

  // 2. Записываем новое значение (применится ко всем товарам при переходе вперёд)
  window.mapper2State.dictValues[sysKey] = value;

  // 3. Закрываем модалку справочника
  const modal = document.getElementById("kaspiDictModal");
  if (modal) modal.style.display = "none";

  // 4. Перерисовываем карточки (Маппер-2)
  if (typeof window.renderMapper2Cards === "function") {
    window.renderMapper2Cards();
  } else {
    console.error("Функция renderMapper2Cards не найдена!");
  }
};

// Функция выбора и сохранения
window.selectDictValue = function (sysKey, value) {
  // Очищаем старые связи (колонка или сплиттер)
  if (window.mapper2State.colMap) delete window.mapper2State.colMap[sysKey];
  if (window.mapper2State.splitRules)
    delete window.mapper2State.splitRules[sysKey];

  if (!window.mapper2State.dictValues) window.mapper2State.dictValues = {};

  // Возвращаем кавычки на место
  window.mapper2State.dictValues[sysKey] = value.replace(/&quot;/g, '"');

  const modal = document.getElementById("dict-search-modal");
  if (modal) document.body.removeChild(modal);

  const statusEl = document.getElementById("status-" + sysKey);
  if (statusEl) {
    statusEl.className = "req-status status-dict";
    statusEl.innerText = `[Словарь] ${window.mapper2State.dictValues[sysKey]}`;
  }
};

window.updateReqCardStatus = function (sysKey, text, className, previewText) {
  const badge = document.getElementById("status-" + sysKey);
  const subtitle = document.getElementById("subtitle-" + sysKey);

  if (badge) {
    if (className === "status-filled") {
      badge.innerText = "✓ " + text.replace(" 🟢", "");
      badge.removeAttribute("data-i18n");
      badge.style.backgroundColor =
        "var(--bg-success-dim, rgba(46, 204, 113, 0.15))";
      badge.style.borderColor = "var(--accent-green, #2ecc71)";
      badge.style.color = "var(--accent-green, #2ecc71)";
    } else {
      badge.innerText = text;
      badge.setAttribute("data-i18n", "inc_select");
      badge.style = "";
    }
    badge.className = "req-status " + className;
  }

  if (subtitle && previewText) {
    subtitle.innerHTML = `<span style="color: var(--accent-yellow); font-weight: bold;">Результат: ${previewText}</span>`;
  }

  // ФИЗИЧЕСКИЙ ПЕРЕНОС БЕЗ ДУБЛИРОВАНИЯ ШАПКИ
  if (className === "status-filled" && badge) {
    const card = badge.closest(".req-card");
    const container = document.getElementById("mapper2CardsContainer");
    if (card && container) {
      // Ищем шапку строго по её уникальному якорю перевода
      let filledHeader = container.querySelector(
        '[data-i18n="desc_invoice_sys"]',
      );

      if (!filledHeader) {
        filledHeader = document.createElement("div");
        filledHeader.className = "section-header";
        filledHeader.setAttribute("data-i18n", "desc_invoice_sys");
        filledHeader.style.cssText =
          "color: var(--accent-green); padding: 15px 10px 5px; font-size: 11px; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px;";
        const t =
          typeof translations !== "undefined" && translations[currentLang]
            ? translations[currentLang]
            : typeof translations !== "undefined"
              ? translations["ru"]
              : {};
        filledHeader.innerHTML =
          "✅ " + (t.desc_invoice_sys || "Из накладной и системы");
        container.appendChild(filledHeader);
      }
      container.appendChild(card);
    }
  }
  window.checkMapperReadiness();
};

// 6. ФИНАЛЬНАЯ СБОРКА JSON ДЛЯ СЕРВЕРА
window.applyMapper2Logic = function () {
  const state = window.mapper2State || {};
  const colMap = state.colMap || {};
  const dict = state.dictValues || {};

  // Строгое разделение веток: isExportBranch === true ТОЛЬКО в ветке выгрузки из базы!
  const isExportBranch = window.isKaspiExportMode === true;

  const hasStrDict = (k) =>
    typeof dict[k] === "string" && dict[k].trim() !== "";

  const hasQty = colMap["qty"] !== undefined || hasStrDict("qty");
  const hasPrice =
    colMap["price"] !== undefined ||
    colMap["cost"] !== undefined ||
    hasStrDict("price") ||
    hasStrDict("cost");
  const hasName =
    colMap["name"] !== undefined ||
    colMap["model"] !== undefined ||
    hasStrDict("name") ||
    hasStrDict("model");

  if (!isExportBranch) {
    if (!hasQty || !hasPrice || !hasName) {
      const tr = getSheetPreviewTranslator();
      return window.showKaspiNotice(tr("mapper_err_missing_cols"), {
        type: "warning",
      });
    }
  }

  // Фиксируем выбранный Главный Блок логистики для текущей накладной
  let finalLogisticsBlock = "";
  if (!isExportBranch) {
    if (window.currentImportMode === "kaspi") {
      const mapperLogSelect = document.getElementById("mapperLogisticsSelect");
      finalLogisticsBlock = String(
        (mapperLogSelect ? mapperLogSelect.value : state.logisticsBlock) || "",
      ).trim();
    } else {
      const internalLogSelect = document.getElementById(
        "internalLogisticsSelect",
      );
      finalLogisticsBlock = String(
        (internalLogSelect ? internalLogSelect.value : state.logisticsBlock) ||
          "",
      ).trim();
    }
    window.mapper2State.logisticsBlock = finalLogisticsBlock;
  }

  if (!isExportBranch && window.currentImportMode === "kaspi") {
    const templateSelect = document.getElementById("kaspiTemplateSelect");
    const selectedOpt =
      templateSelect && templateSelect.selectedIndex !== -1
        ? templateSelect.options[templateSelect.selectedIndex]
        : null;
    const templateHash = selectedOpt
      ? selectedOpt.getAttribute("data-hash") || selectedOpt.value || ""
      : "";
    const templateName = selectedOpt
      ? selectedOpt.getAttribute("data-name") || selectedOpt.text.trim() || templateHash
      : "";
    if (templateHash || templateName) {
      let currentMemory = {};
      try {
        currentMemory = JSON.parse(window.mapper2State.rawMemoryJson || "{}");
      } catch (e) {}
      if (!currentMemory || typeof currentMemory !== "object" || Array.isArray(currentMemory)) {
        currentMemory = {};
      }
      let memoryUpdated = false;

      Object.keys(state.colMap).forEach((sysKey) => {
        // Не запоминаем merchant_sku — он всегда заполняется штрихкодом БД
        if (String(sysKey).toLowerCase() === "merchant_sku") return;
        let colIndex = state.colMap[sysKey];
        let headerText = state.invoiceHeaders[colIndex];
        if (headerText) {
          let cleanWord = String(headerText).trim().toLowerCase();
          if (!Array.isArray(currentMemory[sysKey])) {
            currentMemory[sysKey] = [];
          }
          if (!currentMemory[sysKey]?.includes(cleanWord)) {
            currentMemory[sysKey].push(cleanWord);
            memoryUpdated = true;
          }
        }
      });

      // Безопасный merge _splitRules по сигнатурам и без дублей по регистру (SIZE <-> Size)
      if (state.splitRules && Object.keys(state.splitRules).length > 0) {
        const mergedMemSplits = Object.assign({}, currentMemory._splitRules || {});
        Object.keys(state.splitRules).forEach((colKey) => {
          const incoming = state.splitRules[colKey];
          if (!incoming || typeof incoming !== "object") return;
          const colLower = String(colKey || "").trim().toLowerCase();
          const existingKey =
            Object.keys(mergedMemSplits).find(
              (k) => String(k || "").trim().toLowerCase() === colLower,
            ) || colKey;
          const prev = mergedMemSplits[existingKey];
          if (prev && typeof prev === "object") {
            const combined = Object.assign({}, prev, incoming);
            combined.__anchors__ = Object.assign(
              {},
              prev.__anchors__ || {},
              incoming.__anchors__ || {},
            );
            combined.__rel__ = Object.assign(
              {},
              prev.__rel__ || {},
              incoming.__rel__ || {},
            );
            mergedMemSplits[existingKey] = combined;
          } else {
            mergedMemSplits[existingKey] = incoming;
          }
        });
        currentMemory._splitRules = mergedMemSplits;
        memoryUpdated = true;
      }

      // Безопасное сохранение _logisticsBlock внутри mapper_memory
      const prevSavedBlock = String(currentMemory._logisticsBlock || "").trim();
      if (finalLogisticsBlock && finalLogisticsBlock !== prevSavedBlock) {
        currentMemory._logisticsBlock = finalLogisticsBlock;
        memoryUpdated = true;
      } else if (
        !finalLogisticsBlock &&
        state.logisticsBlockTouched &&
        prevSavedBlock
      ) {
        currentMemory._logisticsBlock = "";
        memoryUpdated = true;
      }

      if (memoryUpdated) {
        const serializedMemory = JSON.stringify(currentMemory);
        window.mapper2State.rawMemoryJson = serializedMemory;
        if (window.currentTemplateData) {
          window.currentTemplateData.memoryJson = serializedMemory;
        }
        if (window.kaspiTemplateCache) {
          if (templateHash && window.kaspiTemplateCache[templateHash]) {
            window.kaspiTemplateCache[templateHash].memoryJson =
              serializedMemory;
          }
          if (templateName && window.kaspiTemplateCache[templateName]) {
            window.kaspiTemplateCache[templateName].memoryJson =
              serializedMemory;
          }
        }

        const payload = {
          action: "updateKaspiMemory",
          api_key: CLIENT_API_KEY,
          category: templateName,
          templateHash: templateHash,
          memoryJson: serializedMemory,
        };
        window
          .smartFetch(GATEWAY_URL, payload)
          .catch((e) => console.error("Ошибка обновления словаря", e));
      }
    }
  }

  window.parsedInvoiceData = [];
  window.invoiceGroups = {};
  window.invoiceGroups[state.docNo] = {
    supplier: state.supplier,
    logistics_block: finalLogisticsBlock,
    items: [],
    originalFiles: [
      { fileName: state.fileName, fileBase64: state.originalBase64 },
    ],
  };

  let mappedIndices = Object.values(state.colMap).filter(
    (v) => v !== undefined,
  );

  // Системные ключи, которые строго исключаются при сборе raw_logistics
  const SYSTEM_LOGISTICS_KEYS = new Set([
    "item_id",
    "id",
    "code",
    "sku",
    "barcode",
    "merchant_sku",
    "qty",
    "quantity",
    "price",
    "cost",
    "total",
    "amount",
    "sum",
    "cbm",
    "weight",
  ]);
  const SYSTEM_HEADER_EXCLUDE_RX =
    /^(?:no\.?|№|#|item\s*id|code|sku|article|art\.?|barcode|ean|qty|quantity|pcs|unit\s*price|price|cost|total|amount|sum|cbm|volume|weight|g\.?w\.?|n\.?w\.?|артикул|код|штрихкод|кол-?во|количество|цена|стоимость|сумма|итого|объ[её]м|вес)$/i;
  const PURE_NUMBER_OR_SUM_RX =
    /^(?:[$€¥₽₸£]\s*)?[+-]?\d[\d\s.,]*\s*(?:[$€¥₽₸£%]|usd|kzt|cny|eur|rub)?$/i;

  const systemMappedIndices = new Set();
  const attributeMappedIndices = new Set();
  Object.keys(state.colMap).forEach((k) => {
    const idx = state.colMap[k];
    if (idx === undefined || idx === null || idx < 0) return;
    const lk = String(k || "").trim().toLowerCase();
    if (SYSTEM_LOGISTICS_KEYS.has(lk)) {
      systemMappedIndices.add(idx);
    } else if (lk !== "name" && lk !== "model") {
      attributeMappedIndices.add(idx);
    }
  });

  window.mapper2State.quarantine = [];

  state.invoiceRows.forEach((row, index) => {
    if (!row || row.length === 0) return;

    const getValue = (primaryKey, kaspiKey) => {
      if (
        state.dictValues &&
        typeof state.dictValues[primaryKey] === "string" &&
        state.dictValues[primaryKey].trim() !== ""
      )
        return state.dictValues[primaryKey];
      if (
        kaspiKey &&
        state.dictValues &&
        typeof state.dictValues[kaspiKey] === "string" &&
        state.dictValues[kaspiKey].trim() !== ""
      )
        return state.dictValues[kaspiKey];

      let colIdx = state.colMap[primaryKey];
      if (colIdx === undefined && kaspiKey) colIdx = state.colMap[kaspiKey];
      if (colIdx === undefined) return "";

      let rawVal = String(row[colIdx] || "").trim();
      let excelHeader = state.invoiceHeaders
        ? state.invoiceHeaders[colIdx]
        : "";

      if (state.splitRules && typeof parseAndMatchTokens === "function") {
        let tokenObjects = parseAndMatchTokens(
          rawVal,
          excelHeader || primaryKey,
        );

        if (tokenObjects.length > 0) {
          let anchorIndex = tokenObjects.findIndex(
            (t) => /\d/.test(t.cleanText) || t.isPhrase,
          );
          if (anchorIndex === -1) anchorIndex = 0;

          tokenObjects.forEach((tok, idx) => {
            tok.universalIndex = 100 + (idx - anchorIndex);
          });

          const sig =
            typeof window.computeSmartTokenSignature === "function"
              ? window.computeSmartTokenSignature(tokenObjects)
              : tokenObjects
                  .filter(
                    (t) =>
                      !t.isPhrase && !/^[a-zA-Zа-яА-ЯёЁ]+$/.test(t.cleanText),
                  )
                  .map((t) => (/\d/.test(t.cleanText) ? "N" : "S"))
                  .join("-");

          const targetDict =
            typeof window.resolveKaspiDictForAttr === "function"
              ? window.resolveKaspiDictForAttr(primaryKey, kaspiKey)
              : null;

          if (
            state.splitRules[excelHeader] &&
            typeof window.extractTokenByRuleOrAnchor === "function"
          ) {
            const colRules = state.splitRules[excelHeader];
            const extracted = window.extractTokenByRuleOrAnchor(
              tokenObjects,
              colRules,
              sig,
              primaryKey,
              targetDict,
            );
            if (extracted && extracted.matched) {
              return extracted.value;
            }
            const isKeyManagedByColRules =
              Boolean(colRules.__anchors__ && colRules.__anchors__[primaryKey]) ||
              Boolean(
                colRules.__rel__ &&
                  Object.keys(colRules.__rel__).some(
                    (ruleSig) =>
                      colRules.__rel__[ruleSig] &&
                      Object.prototype.hasOwnProperty.call(
                        colRules.__rel__[ruleSig],
                        primaryKey,
                      ),
                  ),
              ) ||
              Object.keys(colRules).some(
                (ruleSig) =>
                  ruleSig !== "__anchors__" &&
                  ruleSig !== "__rel__" &&
                  colRules[ruleSig] &&
                  Object.prototype.hasOwnProperty.call(colRules[ruleSig], primaryKey),
              );
            if (isKeyManagedByColRules) {
              return "";
            }
          }

          if (
            state.splitRules[primaryKey] &&
            state.splitRules[primaryKey][sig] !== undefined
          ) {
            const targetIndices = state.splitRules[primaryKey][sig];
            if (
              targetIndices &&
              typeof targetIndices === "object" &&
              !Array.isArray(targetIndices) &&
              targetIndices.skip === true
            ) {
              return "";
            }
            if (targetIndices !== undefined && targetIndices !== null) {
              let resultArr = [];
              let indicesArray = Array.isArray(targetIndices)
                ? targetIndices
                : [targetIndices];

              indicesArray.forEach((targetIdx) => {
                let matchedTok = tokenObjects.find(
                  (t) => t.universalIndex === targetIdx,
                );
                if (matchedTok) resultArr.push(matchedTok.text);
              });
              return resultArr.join("");
            }
            return "";
          }
        }
      }

      // Защита мультитегов: если колонка составная (2+ тега в предпросмотре) и для этого поля нет splitRule,
      // НЕ копируем всю длинную строку целиком — извлекаем однозначное совпадение из словаря values или возвращаем ""
      const compTargets = state.compositeTargetSysKeys || {};
      const compMeta =
        compTargets[primaryKey] || (kaspiKey ? compTargets[kaspiKey] : null);
      if (
        compMeta &&
        compMeta.colIdx === colIdx &&
        primaryKey !== "name"
      ) {
        const targetDict =
          typeof window.resolveKaspiDictForAttr === "function"
            ? window.resolveKaspiDictForAttr(compMeta.humanName || primaryKey, primaryKey)
            : null;
        if (
          targetDict &&
          targetDict.length > 0 &&
          typeof window.extractDictMatchFromCompositeString === "function"
        ) {
          const dictMatch = window.extractDictMatchFromCompositeString(rawVal, targetDict);
          if (dictMatch && dictMatch.matched) {
            return dictMatch.value;
          }
        }
        return "";
      }

      return rawVal;
    };

    let rawQty = getValue("qty");
    let rawPrice = getValue("price", "cost");
    let rawId = getValue("item_id") || getValue("barcode", "merchant_sku");
    // Для наименования товара в POS сначала берём колонку/значение name, а model используем только как фоллбэк
    let rawName = getValue("name") || getValue("model");

    let parsedQty = parseInvoiceNumber(rawQty);
    let qty = !isNaN(parsedQty) && parsedQty >= 0 ? parsedQty : 0;
    let price = parseInvoiceNumber(rawPrice);

    if (!isExportBranch && (!Number.isFinite(qty) || qty <= 0)) {
      return;
    }

    if (!isExportBranch && (isNaN(price) || price <= 0)) {
      return;
    }

    // Не копируем заводской артикул в barcode; сохраняем barcode только если явно замаплена колонка barcode и там ровно 13 цифр
    const explicitBarcodeVal =
      state.colMap && state.colMap["barcode"] !== undefined
        ? String(getValue("barcode") || "").trim()
        : "";
    let barcode = /^\d{13}$/.test(explicitBarcodeVal) ? explicitBarcodeVal : "";

    // === ЧИСТЫЙ СБОР raw_logistics (включая неразобранные атрибутные колонки, без системных полей/артикулов/сумм) ===
    // Для Initial_Stock сырую логистику не собираем (передаём пустую строку)
    const isInitialStockImport = Boolean(
      window.mapper2State && window.mapper2State.isInitialStock === true,
    );
    const rawIdNorm = String(rawId || "").trim().toLowerCase();
    const barcodeNorm = String(barcode || "").trim().toLowerCase();
    const rawLogisticsParts = [];
    const seenLogisticsVals = new Set();

    const pushLogisticsToken = (rawVal, maxLen, rejectPureNumber) => {
      const val = String(rawVal || "")
        .replace(/[\r\n]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!val || val.length >= maxLen) return;
      const lowerVal = val.toLowerCase();
      if (rawIdNorm && lowerVal === rawIdNorm) return;
      if (barcodeNorm && lowerVal === barcodeNorm) return;
      if (/^\d{8,15}$/.test(val)) return;
      if (rejectPureNumber && PURE_NUMBER_OR_SUM_RX.test(val)) return;
      if (seenLogisticsVals.has(lowerVal)) return;
      seenLogisticsVals.add(lowerVal);
      rawLogisticsParts.push(val);
    };

    if (!isInitialStockImport) {
      // 1. Исходные неразобранные значения замапленных атрибутных колонок (в т.ч. Size / Размер: 155R12C, 175/65R14, 385/65R22.5)
      attributeMappedIndices.forEach((colIdx) => {
        if (systemMappedIndices.has(colIdx)) return;
        const hdr = String(
          (state.invoiceHeaders && state.invoiceHeaders[colIdx]) || "",
        ).trim();
        if (hdr && SYSTEM_HEADER_EXCLUDE_RX.test(hdr)) return;
        pushLogisticsToken(row[colIdx], 60, false);
      });

      // 2. Незамапленные колонки — строго исключаем системные шапки, артикулы (item_id), штрихкоды и чистые числа/суммы
      row.forEach((cellVal, idx) => {
        if (mappedIndices?.includes(idx)) return;
        const hdr = String(
          (state.invoiceHeaders && state.invoiceHeaders[idx]) || "",
        ).trim();
        if (hdr && SYSTEM_HEADER_EXCLUDE_RX.test(hdr)) return;
        pushLogisticsToken(cellVal, 40, true);
      });
    }

    let rawLogisticsStr = isInitialStockImport
      ? ""
      : rawLogisticsParts.join(" ");

    // Пустые текстовые колонки (например, Brand / Pattern) не должны отбрасывать валидную строку с ценой и количеством
    const cleanRawName = String(rawName || "").trim();
    const cleanRawId = String(rawId || "").trim();
    const trLocal = getSheetPreviewTranslator();
    let hasIdentifier =
      cleanRawName !== "" ||
      cleanRawId !== "" ||
      rawLogisticsStr.trim() !== "" ||
      qty > 0;
    if (!isExportBranch && !hasIdentifier) {
      return;
    }

    let name =
      cleanRawName ||
      cleanRawId ||
      rawLogisticsStr.trim() ||
      `${trLocal("inc_unnamed_item")} #${index + 1}`;

    let rawCbm = getValue("cbm");
    let parsedCbm = rawCbm ? parseInvoiceNumber(rawCbm) : NaN;
    let cbm = !isNaN(parsedCbm) ? parsedCbm : "";
    let rawWeight = getValue("weight");
    let parsedWeight = rawWeight ? parseInvoiceNumber(rawWeight) : NaN;
    let weight = !isNaN(parsedWeight) ? parsedWeight : "";

    let attributesObj = {};
    let itemHasCollisions = false;
    let itemCollisionsList = [];

    const FORBIDDEN_ATTR_KEYS = new Set([
      "merchant_sku",
      "sku",
      "артикул",
      "qty",
      "quantity",
      "price",
      "cost",
      "name",
      "item_name",
      "barcode",
      "item_id",
      "id",
      "code",
      "hash",
      "item_hash",
      "doc_no",
      "export_metadata",
      "supplier",
      "raw_logistics",
      "rawsourcebykey",
      "__raw_sources__",
      "staff_id",
      "category",
      "title",
      "desc",
      "description",
      "cbm",
      "weight",
      "file_code",
      "market_category",
      "market_status",
      "template_hash",
      "logistics_block",
      "attributes",
      "kaspi_attributes",
      "params",
      "sourcerowindexes",
      "_sourcerowindexes",
      "_attributesobj",
      "_clearedattrs",
      "_hascollisions",
      "_collisionslist",
    ]);

    const processAttribute = (key) => {
      let cleanKey = String(key || "").trim();
      let lowerKey = cleanKey.toLowerCase();
      if (!cleanKey || cleanKey.startsWith("_") || FORBIDDEN_ATTR_KEYS.has(lowerKey))
        return;

      let rawValue = getValue(key);
      if (rawValue === null || rawValue === undefined || typeof rawValue === "object")
        return;
      if (String(rawValue).trim() === "") return;

      let humanName =
        state.sysToHumanMap && state.sysToHumanMap[key]
          ? state.sysToHumanMap[key]
          : key;
      let cleanHuman = String(humanName || "").trim();
      let lowerHuman = cleanHuman.toLowerCase();
      if (!cleanHuman || cleanHuman.startsWith("_") || FORBIDDEN_ATTR_KEYS.has(lowerHuman))
        return;

      let searchString = rawValue;

      let dict =
        typeof window.resolveKaspiDictForAttr === "function"
          ? window.resolveKaspiDictForAttr(humanName, key)
          : window.kaspiDicts && window.kaspiDicts[humanName];
      let hasDictionary = Boolean(dict && Array.isArray(dict) && dict.length > 0);
      let matchResult =
        typeof window.matchValueInKaspiDict === "function"
          ? window.matchValueInKaspiDict(searchString, dict)
          : {
              matched: !hasDictionary,
              value: String(searchString).trim(),
              normalized: String(searchString).trim(),
              isDictField: hasDictionary,
            };
      let foundMatch = matchResult.matched;
      let matchedDictValue = matchResult.value;

      if (
        window.currentImportMode === "kaspi" &&
        hasDictionary &&
        !foundMatch
      ) {
        let colIdx = state.colMap[key];
        let excelHeader =
          colIdx !== undefined && state.invoiceHeaders
            ? state.invoiceHeaders[colIdx]
            : "";

        let isComplex = window.complexColumnsToTokenize?.includes(excelHeader);

        let isAlreadyProcessed = false;
        if (state.splitRules) {
          if (state.splitRules[key]) isAlreadyProcessed = true;
          if (humanName && state.splitRules[humanName])
            isAlreadyProcessed = true;
          if (excelHeader && state.splitRules[excelHeader])
            isAlreadyProcessed = true;
        }

        if (isComplex && !isAlreadyProcessed) {
          itemHasCollisions = true;
          itemCollisionsList.push({
            sysKey: key,
            humanName: humanName,
            rawString: rawValue,
            excelColumnName: excelHeader || "ДАННЫЕ ИЗ НАКЛАДНОЙ",
          });
        } else {
          // Значения нет в values — НЕ обнуляем и НЕ обрезаем, сохраняем нормализованное значение
          attributesObj[cleanHuman] = String(matchedDictValue).trim();
        }
        return;
      }

      attributesObj[cleanHuman] = String(matchedDictValue).trim();
    };

    let allKeys = new Set(Object.keys(state.colMap));
    if (state.dictValues) {
      Object.keys(state.dictValues).forEach((k) => {
        if (
          typeof state.dictValues[k] === "string" &&
          state.dictValues[k].trim() !== ""
        ) {
          allKeys.add(k);
        }
      });
    }
    if (state.splitRules)
      Object.keys(state.splitRules).forEach((k) => allKeys.add(k));

    allKeys.forEach((key) => processAttribute(key));

    let cleanAttributesObj = {};
    Object.keys(attributesObj).forEach((k) => {
      const ck = String(k || "").trim();
      if (!ck || ck.startsWith("_") || FORBIDDEN_ATTR_KEYS.has(ck.toLowerCase())) {
        return;
      }
      const v = attributesObj[k];
      if (v !== null && v !== undefined && typeof v !== "object" && String(v).trim() !== "") {
        cleanAttributesObj[ck] = String(v).trim();
      }
    });
    attributesObj = cleanAttributesObj;

    let finalAttributes =
      Object.keys(cleanAttributesObj).length > 0
        ? JSON.stringify(cleanAttributesObj)
        : "";

    let activeCategoryText = "Без категории";
    if (!isExportBranch && window.currentImportMode === "kaspi") {
      const templateDropdown = document.getElementById("kaspiTemplateSelect");
      const opt =
        templateDropdown && templateDropdown.selectedIndex !== -1
          ? templateDropdown.options[templateDropdown.selectedIndex]
          : null;
      if (opt && opt.value && opt.value !== "new" && opt.value !== "new_template") {
        activeCategoryText = opt.getAttribute("data-name") || opt.text.trim();
      }
    }

    let origItem =
      isExportBranch &&
      window.kaspiExportItems &&
      window.kaspiExportItems[index]
        ? window.kaspiExportItems[index]
        : {};
    let realDocNo =
      origItem.doc_no ||
      origItem.invoice_no ||
      origItem.document_id ||
      origItem.docId ||
      state.docNo;
    let realItemId = origItem.item_id || origItem.sku || rawId;
    let preservedRowIndexes =
      isExportBranch && Array.isArray(origItem.sourceRowIndexes)
        ? origItem.sourceRowIndexes.slice()
        : isExportBranch && Array.isArray(origItem._sourceRowIndexes)
          ? origItem._sourceRowIndexes.slice()
          : [];

    const rawSourceByKey = {};
    if (!isExportBranch) {
      // Ветка приёмки: сохраняем строго сырые заголовки и ячейки Excel-накладной
      Object.keys(state.colMap || {}).forEach((sysKey) => {
        const colIdx = state.colMap[sysKey];
        if (colIdx === undefined || colIdx === null || colIdx < 0) return;
        const rawCellVal = String(
          row[colIdx] === undefined || row[colIdx] === null ? "" : row[colIdx],
        )
          .replace(/[\r\n]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (!rawCellVal) return;
        const hdr = String(
          (state.invoiceHeaders && state.invoiceHeaders[colIdx]) || "",
        )
          .replace(/[\r\n]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        rawSourceByKey[sysKey] = {
          header: hdr,
          value: rawCellVal,
        };
      });

      // Дополнительно: если параметр управляется splitRules по сложной колонке, гарантируем привязку к ней
      if (state.splitRules && Array.isArray(state.invoiceHeaders)) {
        Object.keys(state.splitRules).forEach((splitHeader) => {
          if (splitHeader === "__anchors__" || splitHeader === "__rel__") return;
          const hdrIdx = state.invoiceHeaders.findIndex(
            (h) => String(h || "").trim() === String(splitHeader).trim(),
          );
          if (hdrIdx === -1) return;
          const rawCellVal = String(
            row[hdrIdx] === undefined || row[hdrIdx] === null ? "" : row[hdrIdx],
          )
            .replace(/[\r\n]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          if (!rawCellVal) return;
          const cleanHdr = String(state.invoiceHeaders[hdrIdx] || "")
            .replace(/[\r\n]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          const colRuleObj = state.splitRules[splitHeader];
          if (!colRuleObj || typeof colRuleObj !== "object") return;
          const managedKeys = new Set();
          if (colRuleObj.__anchors__ && typeof colRuleObj.__anchors__ === "object") {
            Object.keys(colRuleObj.__anchors__).forEach((k) => managedKeys.add(k));
          }
          if (colRuleObj.__rel__ && typeof colRuleObj.__rel__ === "object") {
            Object.keys(colRuleObj.__rel__).forEach((s) => {
              const obj = colRuleObj.__rel__[s];
              if (obj && typeof obj === "object") {
                Object.keys(obj).forEach((k) => managedKeys.add(k));
              }
            });
          }
          Object.keys(colRuleObj).forEach((s) => {
            if (s === "__anchors__" || s === "__rel__") return;
            const obj = colRuleObj[s];
            if (obj && typeof obj === "object") {
              Object.keys(obj).forEach((k) => managedKeys.add(k));
            }
          });
          managedKeys.forEach((mk) => {
            if (!rawSourceByKey[mk]) {
              rawSourceByKey[mk] = { header: cleanHdr, value: rawCellVal };
            }
          });
        });
      }
    } else if (
      origItem &&
      origItem.rawSourceByKey &&
      typeof origItem.rawSourceByKey === "object" &&
      Object.keys(origItem.rawSourceByKey).length > 0
    ) {
      Object.assign(rawSourceByKey, origItem.rawSourceByKey);
    } else if (origItem && String(origItem.raw_logistics || "").trim()) {
      // Ветка выгрузки из БД: НЕ подставляем распакованные Kaspi-колонки; берём сохранённый сырой raw_logistics
      const splitHeaders = Object.keys(state.splitRules || {}).filter(
        (k) => k !== "__anchors__" && k !== "__rel__",
      );
      rawSourceByKey.__raw_logistics__ = {
        header: splitHeaders.length === 1 ? splitHeaders[0] : "",
        value: String(origItem.raw_logistics).replace(/\s+/g, " ").trim(),
      };
    }

    if (attributesObj && typeof attributesObj === "object") {
      delete attributesObj._kaspi;
    }

    const itemData = {
      doc_no: realDocNo,
      supplier: state.supplier,
      item_id: realItemId,
      item_name: name,
      qty: qty,
      cost: isNaN(price) ? 0 : price,
      cbm: cbm,
      weight: weight,
      raw_logistics: isInitialStockImport ? "" : rawLogisticsStr.trim(),
      staff_id:
        typeof currentUser !== "undefined" && currentUser
          ? currentUser.uid
          : "Auto-Import",
      id: realItemId,
      name: name,
      desc: name,
      description: name,
      barcode: isExportBranch ? String(origItem.barcode || barcode || "").trim() : barcode,
      kaspi_sku: isExportBranch ? String(origItem.kaspi_sku || "").trim() : "",
      primary_kaspi_sku: isExportBranch
        ? String(
            origItem.primary_kaspi_sku ||
              (typeof window.parseCleanSingleSku === "function"
                ? window.parseCleanSingleSku(origItem.kaspi_sku)
                : ""),
          ).trim()
        : "",
      kaspi_sku_map: isExportBranch
        ? origItem.kaspi_sku_map ||
          (typeof window.parseKaspiSkuCell === "function"
            ? window.parseKaspiSkuCell(origItem.kaspi_sku)
            : { defaultSku: "", byCabinet: {}, allSkus: [] })
        : null,
      current_qty: isExportBranch
        ? Number(origItem.current_qty !== undefined ? origItem.current_qty : qty) || 0
        : qty,
      rowIndex: isExportBranch && origItem.rowIndex !== undefined ? origItem.rowIndex : null,
      hash: origItem.hash || "",
      category: origItem.category || activeCategoryText,
      sku: realItemId,
      title: name,
      attributes: finalAttributes,
      sourceRowIndexes: preservedRowIndexes,
      rawSourceByKey: rawSourceByKey,
      _excelRowNum:
        !isExportBranch &&
        Array.isArray(state.invoiceRowExcelNums) &&
        Number.isInteger(state.invoiceRowExcelNums[index])
          ? state.invoiceRowExcelNums[index]
          : null,
      _exportSelected: isExportBranch ? origItem._exportSelected !== false : true,
      _hasCollisions: itemHasCollisions,
      _collisionsList: itemCollisionsList,
      _attributesObj: attributesObj,
    };

    window.parsedInvoiceData.push(itemData);

    if (!window.invoiceGroups[realDocNo]) {
      window.invoiceGroups[realDocNo] = {
        supplier: state.supplier,
        logistics_block: finalLogisticsBlock,
        items: [],
      };
    }
    window.invoiceGroups[realDocNo].items.push(itemData);

    if (itemHasCollisions) {
      itemCollisionsList.forEach((collision) => {
        const exists = window.mapper2State.quarantine.find(
          (q) =>
            q.rawString === collision.rawString &&
            q.sysKey === collision.sysKey,
        );
        if (!exists) {
          window.mapper2State.quarantine.push(collision);
        }
      });
    }
  });

  if (window.parsedInvoiceData.length === 0 && !isExportBranch) {
    const tr = getSheetPreviewTranslator();
    return window.showKaspiNotice(tr("inc_build_empty_err"), {
      type: "warning",
    });
  }

  if (
    window.mapper2State.quarantine &&
    window.mapper2State.quarantine.length > 0
  ) {
    if (typeof window.startTokenizerQueue === "function") {
      window.startTokenizerQueue();
    } else {
      const tr = getSheetPreviewTranslator();
      window.showKaspiNotice(tr("inc_tokenizer_not_loaded"), {
        type: "warning",
      });
    }
    return;
  }

  window.renderPreviewTable();
  document.getElementById("mapper2Area").style.display = "none";
  document.getElementById("invoicePreviewArea").style.display = "flex";

  // Кнопки на экране сверки зависят СТРОГО от ветки (isExportBranch):
  // Ветка приемки («Только База» и «База + Маркет») -> видна ТОЛЬКО sendInvoiceBtn.
  // Ветка выгрузки из базы (isExportBranch === true) -> видна ТОЛЬКО generateExportBtn.
  if (isExportBranch) {
    const sendBtn = document.getElementById("sendInvoiceBtn");
    if (sendBtn) sendBtn.style.setProperty("display", "none", "important");

    const exportBtns = document.getElementById("exportActionButtons");
    if (exportBtns) exportBtns.style.display = "flex";

    const saveDriveBtn = document.getElementById("saveToDriveBtn");
    if (saveDriveBtn) saveDriveBtn.style.setProperty("display", "none", "important");
  } else {
    const sendBtn = document.getElementById("sendInvoiceBtn");
    if (sendBtn) sendBtn.style.setProperty("display", "flex", "important");

    const exportBtns = document.getElementById("exportActionButtons");
    if (exportBtns) exportBtns.style.setProperty("display", "none", "important");

    const genBtn = document.getElementById("generateExportBtn");
    if (genBtn) genBtn.style.setProperty("display", "none", "important");
  }
};

// === ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ РЕДАКТОРА ===
window.currentEditIndex = null;
window.tempAttrs = {};
window.tempClearedKeys = new Set();
window.currentFieldDict = [];

// === ВАЛИДАЦИЯ АТРИБУТОВ ПО СПРАВОЧНИКУ VALUES И ПРЕДУПРЕЖДЕНИЕ ПЕРЕД ЭКСПОРТОМ ===

window.formatAttrDisplayKey = function (rawKey) {
  const sysToHuman =
    (window.mapper2State && window.mapper2State.sysToHumanMap) || {};
  const humanName = sysToHuman[rawKey];
  if (humanName) return String(humanName).replace(/\*/g, "").trim();
  const cleaned = String(rawKey || "")
    .split("*")
    .pop()
    .replace(/tires/gi, "")
    .replace(/additional/gi, "")
    .replace(/general/gi, "")
    .replace(/\./g, "")
    .trim();
  return cleaned || String(rawKey || "");
};

window.collectOutOfDictIssues = function (itemsList) {
  const items = Array.isArray(itemsList)
    ? itemsList
    : Array.isArray(window.parsedInvoiceData)
      ? window.parsedInvoiceData
      : [];

  const result = {
    totalCells: 0,
    affectedItemIndices: new Set(),
    issuesByItem: new Map(),
    aggregated: [],
  };

  const isKaspiContext =
    window.isKaspiExportMode === true || window.currentImportMode === "kaspi";
  if (!isKaspiContext || items.length === 0) return result;

  const SERVICE_ATTRS = new Set([
    "doc_no",
    "invoice_no",
    "document_id",
    "merchant_sku",
    "sku",
    "артикул",
  ]);
  const aggMap = new Map();

  items.forEach((item, idx) => {
    if (!item || !item.attributes) return;
    let parsed = null;
    try {
      parsed =
        typeof item.attributes === "string"
          ? JSON.parse(item.attributes)
          : item.attributes;
    } catch (_) {
      return;
    }
    if (!parsed || typeof parsed !== "object") return;

    Object.keys(parsed).forEach((k) => {
      const lowerK = String(k || "").trim().toLowerCase();
      if (!lowerK || lowerK.startsWith("_") || SERVICE_ATTRS.has(lowerK)) return;
      const val = String(parsed[k] === undefined || parsed[k] === null ? "" : parsed[k]).trim();
      if (!val) return;

      const displayKey = window.formatAttrDisplayKey(k);
      const dict =
        typeof window.resolveKaspiDictForAttr === "function"
          ? window.resolveKaspiDictForAttr(displayKey, k)
          : null;
      if (!dict || dict.length === 0) return;

      const check =
        typeof window.matchValueInKaspiDict === "function"
          ? window.matchValueInKaspiDict(val, dict)
          : { matched: true };

      if (!check.matched) {
        result.totalCells++;
        result.affectedItemIndices.add(idx);
        if (!result.issuesByItem.has(idx)) {
          result.issuesByItem.set(idx, new Set());
        }
        result.issuesByItem.get(idx).add(k);

        const aggKey = `${displayKey}:::${val}`;
        if (!aggMap.has(aggKey)) {
          aggMap.set(aggKey, { displayKey, value: val, count: 0 });
        }
        aggMap.get(aggKey).count++;
      }
    });
  });

  result.aggregated = Array.from(aggMap.values()).sort(
    (a, b) => b.count - a.count || a.displayKey.localeCompare(b.displayKey),
  );
  return result;
};

window.confirmExportWithOutOfDictWarning = function (itemsList) {
  const issues = window.collectOutOfDictIssues(itemsList);
  if (!issues || issues.totalCells === 0) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const tr = getSheetPreviewTranslator();
    const existing = document.getElementById("kaspi-export-warn-overlay");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const overlay = document.createElement("div");
    overlay.id = "kaspi-export-warn-overlay";
    overlay.className = "kaspi-export-warn-overlay";

    const cleanup = () => {
      document.removeEventListener("keydown", onKeyDown);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };

    const goFix = () => {
      cleanup();
      window._previewOnlyOutOfDict = true;
      if (typeof window.renderPreviewTable === "function") {
        window.renderPreviewTable();
      }
      resolve(false);
    };

    const forceExport = () => {
      cleanup();
      resolve(true);
    };

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        goFix();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    const modal = document.createElement("div");
    modal.className = "kaspi-export-warn-modal";

    const titleEl = document.createElement("div");
    titleEl.className = "kaspi-export-warn-title";
    const warnIcon = document.createElement("span");
    warnIcon.textContent = "⚠️";
    const titleSpan = document.createElement("span");
    titleSpan.textContent = tr("export_warn_title");
    titleEl.appendChild(warnIcon);
    titleEl.appendChild(titleSpan);

    const descEl = document.createElement("div");
    descEl.className = "kaspi-export-warn-desc";
    descEl.textContent = tr("export_warn_desc");

    const listEl = document.createElement("ul");
    listEl.className = "kaspi-export-warn-list";

    const MAX_SHOWN = 8;
    const shownItems = issues.aggregated.slice(0, MAX_SHOWN);
    shownItems.forEach((g) => {
      const li = document.createElement("li");
      li.className = "kaspi-export-warn-item";
      li.textContent = tr("export_warn_item_fmt", {
        col: g.displayKey,
        val: g.value,
        count: g.count,
      });
      listEl.appendChild(li);
    });

    if (issues.aggregated.length > MAX_SHOWN) {
      const moreLi = document.createElement("li");
      moreLi.className = "kaspi-export-warn-more";
      moreLi.textContent = tr("export_warn_more", {
        count: issues.aggregated.length - MAX_SHOWN,
      });
      listEl.appendChild(moreLi);
    }

    const actionsEl = document.createElement("div");
    actionsEl.className = "kaspi-export-warn-actions";

    const fixBtn = document.createElement("button");
    fixBtn.type = "button";
    fixBtn.className = "kaspi-export-warn-btn kaspi-export-warn-btn--fix";
    fixBtn.textContent = tr("export_warn_btn_fix");
    fixBtn.addEventListener("click", goFix);

    const forceBtn = document.createElement("button");
    forceBtn.type = "button";
    forceBtn.className = "kaspi-export-warn-btn kaspi-export-warn-btn--force";
    forceBtn.textContent = tr("export_warn_btn_force");
    forceBtn.addEventListener("click", forceExport);

    actionsEl.appendChild(fixBtn);
    actionsEl.appendChild(forceBtn);

    modal.appendChild(titleEl);
    modal.appendChild(descEl);
    modal.appendChild(listEl);
    modal.appendChild(actionsEl);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
  });
};

window.openDirectCellEditor = function (itemIndex, attrKey) {
  if (!window.parsedInvoiceData || !window.parsedInvoiceData[itemIndex]) return;

  window.currentEditIndex = itemIndex;
  const item = window.parsedInvoiceData[itemIndex];
  window.tempAttrs = {};
  window.tempClearedKeys = new Set(
    item && Array.isArray(item._clearedAttrs) ? item._clearedAttrs : [],
  );

  let rawAttrs = {};
  if (item && item.attributes) {
    try {
      rawAttrs =
        typeof item.attributes === "string"
          ? JSON.parse(item.attributes)
          : item.attributes;
    } catch (_) {}
  }

  const catalog = window.buildEditorFieldCatalog();
  const SERVICE_ATTR_KEYS = new Set(["doc_no", "invoice_no", "document_id"]);

  if (rawAttrs && typeof rawAttrs === "object") {
    Object.keys(rawAttrs).forEach((k) => {
      const rawVal = rawAttrs[k];
      if (
        rawVal === undefined ||
        rawVal === null ||
        rawVal === "undefined" ||
        rawVal === "null"
      ) {
        return;
      }
      const val = String(rawVal).trim();
      if (!val) return;
      if (SERVICE_ATTR_KEYS.has(String(k).toLowerCase())) return;

      const normK = window.normalizeParamLabel(k);
      const entry =
        catalog.byHumanExact[k] ||
        catalog.bySysKey[k] ||
        (normK && catalog.byNormLabel[normK]);

      if (entry) {
        if (entry.isSku) return;
        const targetKey = entry.canonicalKey;
        if (!window.tempAttrs[targetKey] || k === entry.canonicalKey) {
          window.tempAttrs[targetKey] = val;
        }
      } else {
        window.tempAttrs[k] = val;
      }
    });
  }

  let modalContainer = document.getElementById("modalContainer");
  if (!modalContainer) {
    modalContainer = document.createElement("div");
    modalContainer.id = "modalContainer";
    document.body.appendChild(modalContainer);
  }
  modalContainer.textContent = "";

  window.openEditorField(attrKey, { directSave: true });
};

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ПРЕДПРОСМОТРА ЭКСПОРТА (ТОЛЬКО isKaspiExportMode === true) ===
window._exportPreviewSearch = "";
window._exportOnlyInStock = true;
window._exportVisibleIndices = [];

window.isExportItemEligibleByStock = function (item) {
  if (!item) return false;
  const ctx = window.currentExportContext;
  if (
    window.isKaspiExportMode === true &&
    ctx &&
    ctx.mode === "full_template" &&
    window._exportOnlyInStock !== false
  ) {
    return Number(item.current_qty) > 0;
  }
  return true;
};

window.getSelectedExportItems = function () {
  const list = Array.isArray(window.parsedInvoiceData)
    ? window.parsedInvoiceData
    : [];
  return list.filter((item) => {
    if (!item) return false;
    if (window.isKaspiExportMode === true && item._exportSelected === false) {
      return false;
    }
    if (!window.isExportItemEligibleByStock(item)) return false;
    return true;
  });
};

window.matchesExportPreviewSearch = function (item, queryLower) {
  if (!queryLower) return true;
  if (!item) return false;

  const baseFields = [
    item.item_name,
    item.name,
    item.item_id,
    item.sku,
    item.id,
    item.barcode,
    item.kaspi_sku,
    item.primary_kaspi_sku,
  ];
  for (let i = 0; i < baseFields.length; i++) {
    const v = String(baseFields[i] || "").toLowerCase();
    if (v && v.includes(queryLower)) return true;
  }

  let parsed = null;
  try {
    parsed =
      typeof item.attributes === "string"
        ? JSON.parse(item.attributes || "{}")
        : item.attributes;
  } catch (_) {}
  if (parsed && typeof parsed === "object") {
    const keys = Object.keys(parsed);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!k || k.startsWith("_")) continue;
      const v = String(parsed[k] === undefined || parsed[k] === null ? "" : parsed[k]).toLowerCase();
      if (v && v.includes(queryLower)) return true;
    }
  }
  return false;
};

window.updateExportSelectionUI = function (dictIssuesOpt, visibleIndicesOpt) {
  if (window.isKaspiExportMode !== true) return;
  const tr = getSheetPreviewTranslator();
  const list = Array.isArray(window.parsedInvoiceData)
    ? window.parsedInvoiceData
    : [];
  const ctx = window.currentExportContext || {};
  const isFullTemplate = ctx.mode === "full_template";
  const dictIssues =
    dictIssuesOpt || window.collectOutOfDictIssues(window.parsedInvoiceData);
  const visibleIndices = Array.isArray(visibleIndicesOpt)
    ? visibleIndicesOpt
    : Array.isArray(window._exportVisibleIndices)
      ? window._exportVisibleIndices
      : [];

  let eligibleCount = 0;
  let selectedEligibleCount = 0;
  let hiddenByStockCount = 0;
  let eligibleWarnCount = 0;

  list.forEach((item, idx) => {
    if (!item) return;
    if (isFullTemplate && !(Number(item.current_qty) > 0)) {
      hiddenByStockCount++;
    }
    if (!window.isExportItemEligibleByStock(item)) return;
    eligibleCount++;
    if (item._exportSelected !== false) selectedEligibleCount++;
    if (dictIssues && dictIssues.affectedItemIndices.has(idx)) {
      eligibleWarnCount++;
    }
  });

  const counterEl = document.getElementById("exportSelectedCounter");
  if (counterEl) {
    counterEl.textContent = tr("exp_selected_counter", {
      selected: selectedEligibleCount,
      total: eligibleCount,
    });
  }

  const hiddenBadge = document.getElementById("exportStockHiddenBadge");
  if (hiddenBadge) {
    if (isFullTemplate && hiddenByStockCount > 0) {
      hiddenBadge.textContent = tr("exp_stock_hidden_note", {
        count: hiddenByStockCount,
      });
      hiddenBadge.style.display = "inline";
    } else {
      hiddenBadge.textContent = "";
      hiddenBadge.style.display = "none";
    }
  }

  const warnBtn = document.getElementById("exportSelectWarnBtn");
  if (warnBtn) {
    if (eligibleWarnCount > 0) {
      warnBtn.textContent = tr("exp_btn_only_warn", {
        count: eligibleWarnCount,
      });
      warnBtn.style.display = "inline-block";
    } else {
      warnBtn.style.display = "none";
    }
  }

  const selectAllCb = document.getElementById("previewSelectAllCb");
  if (selectAllCb) {
    const visTotal = visibleIndices.length;
    let visChecked = 0;
    visibleIndices.forEach((idx) => {
      if (list[idx] && list[idx]._exportSelected !== false) visChecked++;
    });
    selectAllCb.checked = visTotal > 0 && visChecked === visTotal;
    selectAllCb.indeterminate = visChecked > 0 && visChecked < visTotal;
    selectAllCb.disabled = visTotal === 0;
    const selectVisTitle = tr("exp_select_visible");
    selectAllCb.title = selectVisTitle;
    selectAllCb.setAttribute("aria-label", selectVisTitle);
  }

  const genBtn = document.getElementById("generateExportBtn");
  if (genBtn) {
    genBtn.removeAttribute("data-i18n");
    genBtn.textContent =
      "📥 " + tr("exp_download_btn_count", { count: selectedEligibleCount });
  }
};

window.bindExportPreviewToolbarEvents = function () {
  const searchInput = document.getElementById("exportPreviewSearchInput");
  if (searchInput && !searchInput.dataset.bound) {
    searchInput.dataset.bound = "1";
    searchInput.addEventListener("input", () => {
      window._exportPreviewSearch = searchInput.value || "";
      const clearBtn = document.getElementById("exportPreviewSearchClear");
      if (clearBtn) {
        clearBtn.style.display = window._exportPreviewSearch ? "block" : "none";
      }
      window.renderPreviewTableRowsOnly();
    });
  }

  const clearBtn = document.getElementById("exportPreviewSearchClear");
  if (clearBtn && !clearBtn.dataset.bound) {
    clearBtn.dataset.bound = "1";
    clearBtn.addEventListener("click", () => {
      window._exportPreviewSearch = "";
      if (searchInput) {
        searchInput.value = "";
        searchInput.focus();
      }
      clearBtn.style.display = "none";
      window.renderPreviewTableRowsOnly();
    });
  }

  const stockCb = document.getElementById("exportOnlyInStockCb");
  if (stockCb && !stockCb.dataset.bound) {
    stockCb.dataset.bound = "1";
    stockCb.addEventListener("change", () => {
      window._exportOnlyInStock = Boolean(stockCb.checked);
      window.renderPreviewTableRowsOnly();
    });
  }

  const selectAllCb = document.getElementById("previewSelectAllCb");
  if (selectAllCb && !selectAllCb.dataset.bound) {
    selectAllCb.dataset.bound = "1";
    selectAllCb.addEventListener("change", () => {
      const targetVal = Boolean(selectAllCb.checked);
      const list = Array.isArray(window.parsedInvoiceData)
        ? window.parsedInvoiceData
        : [];
      const vis = Array.isArray(window._exportVisibleIndices)
        ? window._exportVisibleIndices
        : [];
      vis.forEach((idx) => {
        if (list[idx]) list[idx]._exportSelected = targetVal;
      });
      window.renderPreviewTableRowsOnly();
    });
  }

  const deselectAllBtn = document.getElementById("exportDeselectAllBtn");
  if (deselectAllBtn && !deselectAllBtn.dataset.bound) {
    deselectAllBtn.dataset.bound = "1";
    deselectAllBtn.addEventListener("click", () => {
      const list = Array.isArray(window.parsedInvoiceData)
        ? window.parsedInvoiceData
        : [];
      list.forEach((item) => {
        if (item) item._exportSelected = false;
      });
      window.renderPreviewTableRowsOnly();
    });
  }

  const warnBtn = document.getElementById("exportSelectWarnBtn");
  if (warnBtn && !warnBtn.dataset.bound) {
    warnBtn.dataset.bound = "1";
    warnBtn.addEventListener("click", () => {
      const list = Array.isArray(window.parsedInvoiceData)
        ? window.parsedInvoiceData
        : [];
      const issues = window.collectOutOfDictIssues(list);
      list.forEach((item, idx) => {
        if (!item) return;
        item._exportSelected =
          window.isExportItemEligibleByStock(item) &&
          issues.affectedItemIndices.has(idx);
      });
      window.renderPreviewTableRowsOnly();
    });
  }
};

window.renderPreviewTableRowsOnly = function () {
  const tr = getSheetPreviewTranslator();
  const isExportBranch = window.isKaspiExportMode === true;
  const ctx = window.currentExportContext || {};
  const isFullTemplate = isExportBranch && ctx.mode === "full_template";
  const searchLower = isExportBranch
    ? String(window._exportPreviewSearch || "").trim().toLowerCase()
    : "";

  const dictIssues = window.collectOutOfDictIssues(window.parsedInvoiceData);
  if (dictIssues.totalCells === 0) {
    window._previewOnlyOutOfDict = false;
  }

  const previewAreaEl = document.getElementById("invoicePreviewArea");
  const tableContainerEl = document.getElementById("invoiceTableContainer");
  let warnBanner = document.getElementById("kaspiDictWarnBanner");
  if (!warnBanner && previewAreaEl && tableContainerEl) {
    warnBanner = document.createElement("div");
    warnBanner.id = "kaspiDictWarnBanner";
    previewAreaEl.insertBefore(warnBanner, tableContainerEl);
  }

  if (warnBanner) {
    warnBanner.textContent = "";
    if (dictIssues.totalCells > 0) {
      warnBanner.className = "kaspi-dict-warn-banner";
      warnBanner.style.display = "flex";

      const topRow = document.createElement("div");
      topRow.className = "kaspi-dict-warn-banner-top";

      const titleDiv = document.createElement("div");
      titleDiv.className = "kaspi-dict-warn-banner-title";
      const iconSp = document.createElement("span");
      iconSp.textContent = "⚠️";
      const titleSp = document.createElement("span");
      titleSp.textContent = tr("dict_warn_banner_title", {
        count: dictIssues.totalCells,
      });
      titleDiv.appendChild(iconSp);
      titleDiv.appendChild(titleSp);

      const filterBtn = document.createElement("button");
      filterBtn.type = "button";
      filterBtn.className = window._previewOnlyOutOfDict
        ? "kaspi-dict-warn-filter-btn is-active"
        : "kaspi-dict-warn-filter-btn";
      filterBtn.textContent = window._previewOnlyOutOfDict
        ? tr("dict_warn_filter_all", {
            count: (window.parsedInvoiceData || []).length,
          })
        : tr("dict_warn_filter_problem", {
            count: dictIssues.affectedItemIndices.size,
          });
      filterBtn.addEventListener("click", () => {
        window._previewOnlyOutOfDict = !window._previewOnlyOutOfDict;
        window.renderPreviewTableRowsOnly();
        if (tableContainerEl) tableContainerEl.scrollTop = 0;
      });

      topRow.appendChild(titleDiv);
      topRow.appendChild(filterBtn);

      const descDiv = document.createElement("div");
      descDiv.className = "kaspi-dict-warn-banner-desc";
      descDiv.textContent = tr("dict_warn_banner_desc");

      warnBanner.appendChild(topRow);
      warnBanner.appendChild(descDiv);
    } else {
      warnBanner.style.display = "none";
    }
  }

  const visibleIndices = [];
  const tbody = document.getElementById("invoiceTableBody");
  if (tbody) {
    tbody.textContent = "";
    const frag = document.createDocumentFragment();
    const editBtnLabel = tr("inc_edit_params");
    const cellWarnHint = tr("dict_warn_cell_hint");

    (window.parsedInvoiceData || []).forEach((item, index) => {
      if (!item) return;
      if (isExportBranch && !window.isExportItemEligibleByStock(item)) {
        return;
      }
      if (
        window._previewOnlyOutOfDict &&
        !dictIssues.affectedItemIndices.has(index)
      ) {
        return;
      }
      if (isExportBranch && !window.matchesExportPreviewSearch(item, searchLower)) {
        return;
      }

      visibleIndices.push(index);

      if (isExportBranch && item._exportSelected === undefined) {
        item._exportSelected = true;
      }
      const isRowSelected = !isExportBranch || item._exportSelected !== false;

      let displayCode = null;
      let parsedAttrs = null;

      if (item.attributes) {
        try {
          parsedAttrs =
            typeof item.attributes === "string"
              ? JSON.parse(item.attributes)
              : item.attributes;
          if (parsedAttrs && parsedAttrs.item_id && isNaN(Number(parsedAttrs.item_id))) {
            displayCode = parsedAttrs.item_id;
          }
        } catch (_) {
          parsedAttrs = null;
        }
      }

      if (!displayCode) {
        displayCode =
          item.item_id || item.sku || item.barcode || item.id || "AUTO";
        if (
          /^\d{12,13}$/.test(displayCode) &&
          item.sku &&
          !/^\d{12,13}$/.test(item.sku)
        ) {
          displayCode = item.sku;
        }
      }

      // Строка 1: [Чекбокс], Название, код, кол-во, цена
      const trTop = document.createElement("tr");
      if (!isRowSelected) trTop.classList.add("exp-row-unchecked");

      if (isExportBranch) {
        const tdCheck = document.createElement("td");
        tdCheck.className = "col-check";
        tdCheck.style.borderBottom = "none";

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "exp-row-checkbox";
        cb.checked = isRowSelected;
        cb.addEventListener("change", () => {
          item._exportSelected = Boolean(cb.checked);
          trTop.classList.toggle("exp-row-unchecked", !cb.checked);
          trAttrs.classList.toggle("exp-row-unchecked", !cb.checked);
          window.updateExportSelectionUI(dictIssues, visibleIndices);
        });

        tdCheck.appendChild(cb);
        trTop.appendChild(tdCheck);
      }

      const tdMain = document.createElement("td");
      tdMain.className = "col-main";
      tdMain.style.cssText =
        "padding:12px 8px 4px 8px; vertical-align: top; border-bottom: none;";

      const nameDiv = document.createElement("div");
      nameDiv.className = "preview-item-name hscroll-text";
      nameDiv.textContent = String(item.item_name || item.name || "");

      const metaSub = document.createElement("div");
      metaSub.style.cssText =
        "display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 6px;";

      const codeSpan = document.createElement("span");
      codeSpan.style.cssText =
        "color:var(--accent-blue); font-weight:bold; font-size:11px;";
      codeSpan.textContent = `${tr("col_hint_id") || "Код"}: ${displayCode}`;
      metaSub.appendChild(codeSpan);

      const rawItemKaspiSku = String(item.kaspi_sku || "").trim();
      const parsedItemSkuMap =
        item.kaspi_sku_map && typeof item.kaspi_sku_map === "object"
          ? item.kaspi_sku_map
          : typeof window.parseKaspiSkuCell === "function"
            ? window.parseKaspiSkuCell(rawItemKaspiSku)
            : { defaultSku: rawItemKaspiSku, byCabinet: {}, allSkus: rawItemKaspiSku ? [rawItemKaspiSku] : [] };
      const byCabKeys = Object.keys(parsedItemSkuMap.byCabinet || {}).sort((a, b) => {
        const na = Number(a);
        const nb = Number(b);
        if (!isNaN(na) && !isNaN(nb)) return na - nb;
        return String(a).localeCompare(String(b));
      });
      const cleanSingleKaspiSku =
        String(item.primary_kaspi_sku || "").trim() ||
        (typeof window.parseCleanSingleSku === "function"
          ? window.parseCleanSingleSku(rawItemKaspiSku)
          : rawItemKaspiSku);

      if (isExportBranch && (cleanSingleKaspiSku || byCabKeys.length > 0)) {
        const skuBadge = document.createElement("span");
        skuBadge.className = "exp-sku-badge";
        const displaySkuText =
          byCabKeys.length > 1
            ? byCabKeys
                .map((cabKey) => `${cabKey}:${parsedItemSkuMap.byCabinet[cabKey]}`)
                .join(", ")
            : cleanSingleKaspiSku || parsedItemSkuMap.byCabinet[byCabKeys[0]];
        skuBadge.textContent = tr("exp_kaspi_sku_badge", {
          sku: displaySkuText,
        });
        if (byCabKeys.length > 1) {
          skuBadge.title = displaySkuText;
        }
        metaSub.appendChild(skuBadge);
      } else if (!item.barcode) {
        const eanSpan = document.createElement("span");
        eanSpan.style.cssText =
          "font-size:9px; color:var(--accent-green); background: var(--bg-success-dim); padding: 2px 6px; border-radius: 4px; font-weight: bold;";
        eanSpan.textContent = "+ EAN-13";
        metaSub.appendChild(eanSpan);
      }

      if (isFullTemplate) {
        const curStock = Number(item.current_qty) || 0;
        const stockPill = document.createElement("span");
        stockPill.className =
          curStock > 0
            ? "exp-stock-pill"
            : "exp-stock-pill exp-stock-pill--zero";
        stockPill.textContent = tr("exp_stock_badge", {
          qty: curStock.toLocaleString("ru-RU"),
        });
        metaSub.appendChild(stockPill);
      }

      tdMain.appendChild(nameDiv);
      tdMain.appendChild(metaSub);

      const tdMin = document.createElement("td");
      tdMin.className = "col-min";
      tdMin.style.cssText =
        "padding:12px 8px 4px 8px; vertical-align: top; text-align:right; border-bottom: none;";

      const qtyDiv = document.createElement("div");
      qtyDiv.style.cssText =
        "font-size:12px; color:var(--text-muted); margin-bottom: 4px;";
      const displayQty = isFullTemplate
        ? Number(item.current_qty || 0)
        : Number(item.qty || 0);
      qtyDiv.textContent = displayQty.toLocaleString("ru-RU");

      const costDiv = document.createElement("div");
      costDiv.style.cssText =
        "font-size:13px; font-weight:bold; color:var(--accent-yellow);";
      costDiv.textContent = Number(item.cost || item.price || 0).toLocaleString("ru-RU");

      tdMin.appendChild(qtyDiv);
      tdMin.appendChild(costDiv);

      trTop.appendChild(tdMain);
      trTop.appendChild(tdMin);
      frag.appendChild(trTop);

      // Строка 2: Кликабельные ячейки атрибутов + кнопка "Изменить параметры"
      const trAttrs = document.createElement("tr");
      trAttrs.style.borderBottom = "1px solid var(--border-light)";
      if (!isRowSelected) trAttrs.classList.add("exp-row-unchecked");

      const tdAttrs = document.createElement("td");
      tdAttrs.colSpan = isExportBranch ? 3 : 2;
      tdAttrs.style.cssText = "padding: 0 8px 12px 8px; border-top: none;";

      const itemIssuesSet = dictIssues.issuesByItem.get(index) || new Set();

      if (parsedAttrs && typeof parsedAttrs === "object") {
        const attrKeys = Object.keys(parsedAttrs).filter((k) => {
          const lk = String(k || "").trim().toLowerCase();
          return (
            lk &&
            !lk.startsWith("_") &&
            !["doc_no", "invoice_no", "document_id"].includes(lk)
          );
        });

        if (attrKeys.length > 0) {
          const attrsList = document.createElement("div");
          attrsList.className = "preview-attrs-list";

          attrKeys.forEach((k) => {
            const displayKey = window.formatAttrDisplayKey(k);
            const fullVal = String(parsedAttrs[k] || "");
            const shortVal =
              fullVal.length > 36 ? fullVal.substring(0, 36) + "..." : fullVal;
            const isWarn = itemIssuesSet.has(k);

            const attrBtn = document.createElement("button");
            attrBtn.type = "button";
            attrBtn.className = isWarn
              ? "preview-attr-row preview-attr-row--warn"
              : "preview-attr-row preview-attr-row--ok";
            if (isWarn) attrBtn.title = cellWarnHint;

            const mainLine = document.createElement("div");
            mainLine.className = "preview-attr-row-main";

            const keySpan = document.createElement("span");
            keySpan.className = "preview-attr-key";
            keySpan.textContent = `${displayKey}:`;

            const valSpan = document.createElement("span");
            valSpan.className = "preview-attr-val";
            valSpan.textContent = isWarn ? `⚠️ ${shortVal}` : shortVal;

            mainLine.appendChild(keySpan);
            mainLine.appendChild(valSpan);
            attrBtn.appendChild(mainLine);

            if (isWarn) {
              const hintDiv = document.createElement("div");
              hintDiv.className = "preview-attr-hint";
              hintDiv.textContent = cellWarnHint;
              attrBtn.appendChild(hintDiv);
            }

            attrBtn.addEventListener("click", () => {
              window.openDirectCellEditor(index, k);
            });

            attrsList.appendChild(attrBtn);
          });

          tdAttrs.appendChild(attrsList);
        }
      }

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.style.cssText =
        "width: 100%; background: var(--bg-card); border: 1px dashed var(--border-light); color: var(--text-muted); cursor: pointer; border-radius: 4px; font-size: 11px; margin-top: 10px; padding: 10px;";
      editBtn.appendChild(document.createTextNode("✏ "));
      const editSpan = document.createElement("span");
      editSpan.setAttribute("data-i18n", "inc_edit_params");
      editSpan.textContent = editBtnLabel;
      editBtn.appendChild(editSpan);
      editBtn.addEventListener("click", () => {
        window.openEditorMain(index);
      });

      tdAttrs.appendChild(editBtn);
      trAttrs.appendChild(tdAttrs);
      frag.appendChild(trAttrs);
    });

    if (visibleIndices.length === 0 && isExportBranch) {
      const emptyTr = document.createElement("tr");
      const emptyTd = document.createElement("td");
      emptyTd.colSpan = 3;
      emptyTd.style.cssText =
        "padding: 24px 12px; text-align: center; color: var(--text-muted); font-size: 13px;";
      emptyTd.textContent = tr("exp_no_matching_rows");
      emptyTr.appendChild(emptyTd);
      frag.appendChild(emptyTr);
    }

    tbody.appendChild(frag);
  }

  window._exportVisibleIndices = visibleIndices;
  if (isExportBranch) {
    window.updateExportSelectionUI(dictIssues, visibleIndices);
  }
  if (typeof window.scheduleHScrollRefresh === "function") {
    window.scheduleHScrollRefresh(tableContainerEl);
  }
};

// === ОТРИСОВКА ГЛАВНОЙ ТАБЛИЦЫ ===
window.renderPreviewTable = function () {
  const state = window.mapper2State || {};
  const t = translations[currentLang] || translations["ru"];
  const tr = getSheetPreviewTranslator();
  const isExportBranch = window.isKaspiExportMode === true;
  const ctx = window.currentExportContext || {};

  if (typeof window.syncIncomeModalHeader === "function") {
    window.syncIncomeModalHeader(isExportBranch);
  }

  if (typeof window.autoCleanInvoiceAttributes === "function") {
    window.autoCleanInvoiceAttributes();
  }

  const tabs = document.getElementById("mapperTabsContainer");
  if (tabs) tabs.style.display = "none";

  const currency = document.getElementById("mapperCurrencyBlock");
  if (currency) currency.style.display = "none";

  const curInputForPreview = document.getElementById("invoiceCurrency");
  if (curInputForPreview && curInputForPreview.value) {
    syncCurrencyDisplayUI(curInputForPreview.value);
  }

  let realDocNo = state.docNo;
  if (isExportBranch && ctx.mode === "full_template") {
    realDocNo = tr("exp_full_cat_doc_label");
  } else if (isExportBranch && ctx.doc_no) {
    realDocNo = ctx.doc_no;
  } else {
    let sourceItems =
      isExportBranch &&
      window.kaspiExportItems &&
      window.kaspiExportItems.length > 0
        ? window.kaspiExportItems
        : window.parsedInvoiceData;

    if (sourceItems && sourceItems.length > 0) {
      let firstItem = sourceItems[0];
      realDocNo =
        firstItem.doc_no ||
        firstItem.invoice_no ||
        firstItem.document_id ||
        firstItem.docId ||
        state.docNo;
    }
  }

  const metaContainer = document.getElementById("invoiceMetadata");
  if (metaContainer) {
    metaContainer.textContent = "";
    const metaBox = document.createElement("div");
    metaBox.className = "invoice-meta-box";

    const addMetaItem = (labelKey, fallbackLabel, valText, valI18nKey) => {
      const wrap = document.createElement("div");
      const lbl = document.createElement("span");
      lbl.setAttribute("data-i18n", labelKey);
      lbl.style.color = "var(--text-muted)";
      lbl.textContent = t[labelKey] || fallbackLabel;
      const b = document.createElement("b");
      b.style.color = "var(--accent-yellow)";
      if (valI18nKey) b.setAttribute("data-i18n", valI18nKey);
      b.textContent = String(valText);
      wrap.appendChild(lbl);
      wrap.appendChild(document.createTextNode(" "));
      wrap.appendChild(b);
      metaBox.appendChild(wrap);
    };

    const metaSupplier =
      isExportBranch && ctx.mode === "full_template"
        ? ctx.templateName || state.supplier || tr("inc_not_specified")
        : state.supplier || tr("inc_not_specified");

    addMetaItem(
      "inc_supplier",
      "Пост:",
      metaSupplier,
      !metaSupplier ? "inc_not_specified" : "",
    );
    addMetaItem("inc_doc_short", "Док:", realDocNo || "");
    addMetaItem("inc_pos", "Поз:", (window.parsedInvoiceData || []).length);
    metaContainer.appendChild(metaBox);
  }

  // Кнопка возврата к разметке таблицы (строго только в ветке приёмки при наличии сохранённой книги)
  const backToLayoutBtn = document.getElementById("btnBackToLayoutPreview");
  if (backToLayoutBtn) {
    const canReopenLayout =
      !isExportBranch &&
      Array.isArray(state.workbookSheets) &&
      state.workbookSheets.length > 0;
    backToLayoutBtn.style.display = canReopenLayout ? "inline-flex" : "none";
  }

  // Тулбар предпросмотра и колонка чекбоксов — СТРОГО только в ветке выгрузки
  const toolbarEl = document.getElementById("exportPreviewToolbar");
  const selectAllTh = document.getElementById("previewSelectAllTh");
  if (toolbarEl) {
    toolbarEl.style.display = isExportBranch ? "flex" : "none";
  }
  if (selectAllTh) {
    selectAllTh.style.display = isExportBranch ? "" : "none";
  }

  if (isExportBranch) {
    (window.parsedInvoiceData || []).forEach((it) => {
      if (it && it._exportSelected === undefined) it._exportSelected = true;
    });

    const searchInput = document.getElementById("exportPreviewSearchInput");
    if (searchInput && document.activeElement !== searchInput) {
      searchInput.value = window._exportPreviewSearch || "";
    }
    if (searchInput) {
      searchInput.placeholder = tr("exp_preview_search_ph");
    }
    const clearBtn = document.getElementById("exportPreviewSearchClear");
    if (clearBtn) {
      clearBtn.style.display = window._exportPreviewSearch ? "block" : "none";
    }

    const stockToggleWrap = document.getElementById("exportStockToggleWrap");
    const stockCb = document.getElementById("exportOnlyInStockCb");
    if (stockToggleWrap) {
      stockToggleWrap.style.display =
        ctx.mode === "full_template" ? "flex" : "none";
    }
    if (stockCb) {
      stockCb.checked = window._exportOnlyInStock !== false;
    }

    window.bindExportPreviewToolbarEvents();
  }

  window.renderPreviewTableRowsOnly();

  const step3 = document.getElementById("invoicePreviewArea");

  if (isExportBranch) {
    const sendBtn = document.getElementById("sendInvoiceBtn");
    if (sendBtn) sendBtn.style.setProperty("display", "none", "important");

    if (step3) {
      const allBtns = step3.querySelectorAll("button");
      allBtns.forEach((b) => {
        const txt = b.innerText.trim().toUpperCase();
        if (
          (txt?.includes("НАЗАД") || txt?.includes("АРТҚА")) &&
          b.id !== "kaspiMapperBackBtn" &&
          b.id !== "kaspiBackToMapperBtn"
        ) {
          b.style.setProperty("display", "none", "important");
        }
      });
    }

    const exportBtns = document.getElementById("exportActionButtons");

    if (exportBtns && step3) {
      exportBtns.style.display = "flex";
      exportBtns.style.flexDirection = "row";
      exportBtns.style.flexWrap = "wrap";
      exportBtns.style.gap = "8px";
      step3.appendChild(exportBtns);

      let backBtn = document.getElementById("kaspiBackToMapperBtn");
      if (!backBtn) {
        backBtn = document.createElement("button");
        backBtn.id = "kaspiBackToMapperBtn";
        backBtn.type = "button";
        backBtn.style.background = "transparent";
        backBtn.style.color = "var(--text-main)";
        backBtn.style.border = "1px solid var(--border-light)";
        backBtn.style.padding = "12px 15px";
        backBtn.style.minHeight = "42px";
        backBtn.style.borderRadius = "6px";
        backBtn.style.fontWeight = "bold";
        backBtn.style.cursor = "pointer";
        backBtn.style.boxSizing = "border-box";
        backBtn.setAttribute("data-i18n", "kaspi_mapper_back");
        backBtn.textContent = tr("kaspi_mapper_back");

        backBtn.onclick = function (e) {
          e.preventDefault();
          document.getElementById("invoicePreviewArea").style.display = "none";
          document.getElementById("mapper2Area").style.display = "flex";

          const mapperBackBtn = document.getElementById("kaspiMapperBackBtn");
          if (mapperBackBtn) {
            mapperBackBtn.style.display = "block";
          }
        };

        exportBtns.insertBefore(backBtn, exportBtns.firstChild);
      }

      // Кнопка «↩ Вернуть к выгрузке» — строго в режиме exported_batch
      let revertBtn = document.getElementById("kaspiRevertExportBtn");
      if (!revertBtn) {
        revertBtn = document.createElement("button");
        revertBtn.id = "kaspiRevertExportBtn";
        revertBtn.type = "button";
        revertBtn.className = "exp-revert-action-btn";
        revertBtn.setAttribute("data-i18n", "exp_btn_revert_to_pending");
        revertBtn.textContent = tr("exp_btn_revert_to_pending");

        revertBtn.onclick = async function (e) {
          e.preventDefault();
          const activeCtx = window.currentExportContext || {};
          if (!activeCtx.doc_no) return;
          const trNow = getSheetPreviewTranslator();
          const msg = trNow("exp_revert_confirm", { doc: activeCtx.doc_no });
          if (!confirm(msg)) return;
          await window.revertKaspiExportBatch(activeCtx.doc_no, {
            fromPreview: true,
          });
        };

        exportBtns.appendChild(revertBtn);
      }
      const showRevert =
        ctx.mode === "exported_batch" && Boolean(String(ctx.doc_no || "").trim());
      revertBtn.style.display = showRevert ? "block" : "none";

      let resetBtn = document.getElementById("kaspiResetExportBtn");
      if (!resetBtn) {
        resetBtn = document.createElement("button");
        resetBtn.id = "kaspiResetExportBtn";
        resetBtn.type = "button";
        resetBtn.style.background = "var(--bg-danger-dim)";
        resetBtn.style.color = "var(--accent-red)";
        resetBtn.style.border = "1px solid var(--accent-red)";
        resetBtn.style.padding = "10px 14px";
        resetBtn.style.minHeight = "40px";
        resetBtn.style.borderRadius = "6px";
        resetBtn.style.fontWeight = "bold";
        resetBtn.style.cursor = "pointer";
        resetBtn.style.boxSizing = "border-box";
        resetBtn.setAttribute("data-i18n", "kaspi_reset_invoice");
        resetBtn.textContent = tr("kaspi_reset_invoice");

        resetBtn.onclick = function (e) {
          e.preventDefault();
          const trNow = getSheetPreviewTranslator();
          const confirmMsg = trNow("kaspi_reset_confirm");
          if (!confirm(confirmMsg)) return;

          const activeCtx = window.currentExportContext || {};
          const reloadHash = activeCtx.hash || window.currentExportHash;
          if (!reloadHash) return;

          window.parsedInvoiceData = [];
          window.kaspiExportItems = [];
          if (window.mapper2State) window.mapper2State.colMap = {};

          window.handleCardSelectForExport(
            {
              mode: activeCtx.mode || "pending_batch",
              doc_no: activeCtx.doc_no || "",
              hash: reloadHash,
              templateName: activeCtx.templateName || "",
              supplier: activeCtx.supplier || "",
              fileName: activeCtx.fileName || "",
              date: activeCtx.date || "",
            },
            null,
          );
        };

        exportBtns.appendChild(resetBtn);
      }

      Array.from(exportBtns.children).forEach((child) => {
        if (child.id === "kaspiBackToMapperBtn") {
          child.style.flex = "1";
          child.style.display = "block";
        } else if (child.id === "generateExportBtn") {
          child.style.flex = "2";
          child.style.setProperty("display", "block", "important");
        } else if (child.id === "kaspiRevertExportBtn") {
          child.style.flex = "0 0 100%";
          child.style.display = showRevert ? "block" : "none";
        } else if (child.id === "kaspiResetExportBtn") {
          child.style.flex = "0 0 100%";
          child.style.display = "block";
        } else if (child.tagName.toUpperCase() === "BUTTON") {
          child.style.setProperty("display", "none", "important");
        }
      });

      if (typeof window.applyLanguage === "function") {
        window.applyLanguage(
          typeof currentLang !== "undefined" ? currentLang : "ru",
        );
      }
      // Обновляем динамические счётчики и подпись кнопки скачивания ПОСЛЕ applyLanguage
      window.updateExportSelectionUI();
    }
  } else {
    // ВЕТКА ПРИЕМКИ (и «Только База», и «База + Маркет»): всегда показываем sendInvoiceBtn, скрываем exportActionButtons и generateExportBtn
    const exportBtns = document.getElementById("exportActionButtons");
    if (exportBtns) {
      exportBtns.style.setProperty("display", "none", "important");
    }
    const genBtn = document.getElementById("generateExportBtn");
    if (genBtn) {
      genBtn.style.setProperty("display", "none", "important");
    }
    const expBackBtn = document.getElementById("kaspiBackToMapperBtn");
    if (expBackBtn) expBackBtn.style.display = "none";
    const expResetBtn = document.getElementById("kaspiResetExportBtn");
    if (expResetBtn) expResetBtn.style.display = "none";
    const expRevertBtn = document.getElementById("kaspiRevertExportBtn");
    if (expRevertBtn) expRevertBtn.style.display = "none";

    const showIncomeControls = () => {
      const sendBtn = document.getElementById("sendInvoiceBtn");
      if (sendBtn) {
        sendBtn.style.setProperty("display", "block", "important");
        sendBtn.style.visibility = "visible";
        sendBtn.removeAttribute("hidden");

        const parent = sendBtn.parentElement;
        if (parent && parent.id !== "invoicePreviewArea") {
          parent.style.setProperty("display", "flex", "important");
          parent.style.width = "100%";
        }
      }

      if (step3) {
        const allBtns = step3.querySelectorAll("button");
        allBtns.forEach((b) => {
          const txt = b.innerText.trim().toUpperCase();
          if (txt?.includes("НАЗАД") || txt?.includes("АРТҚА")) {
            if (b.id !== "kaspiBackToMapperBtn") {
              b.style.setProperty("display", "block", "important");
            }
          }
        });
      }
    };

    showIncomeControls();
    setTimeout(showIncomeControls, 100);
  }
};

// === 1. ГЛАВНОЕ ОКНО РЕДАКТИРОВАНИЯ ===
window.normalizeParamLabel = function (label) {
  return String(label || "")
    .replace(/\*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
};

window.buildEditorFieldCatalog = function () {
  const tpl = window.currentTemplateData || window.lastTemplateData || null;
  const sysToHuman =
    (window.mapper2State && window.mapper2State.sysToHumanMap) || {};
  const dicts =
    window.kaspiDicts ||
    (window.mapper2State && window.mapper2State.dictionary) ||
    {};

  const fields = [];
  const bySysKey = {};
  const byHumanExact = {};
  const byNormLabel = {};

  const resolveDictFor = (humanName, sysKey) => {
    const cleanHum = String(humanName || "").replace(/\*/g, "").trim();
    const candidates = [
      String(humanName || "").trim().toLowerCase(),
      cleanHum.toLowerCase(),
      String(sysKey || "").trim().toLowerCase(),
    ].filter(Boolean);

    const foundKey = Object.keys(dicts).find((dk) => {
      const c = String(dk || "").trim().toLowerCase();
      return candidates.includes(c);
    });
    if (!foundKey) return null;

    let d = dicts[foundKey];
    if (d && !Array.isArray(d) && typeof d === "object") {
      d = Object.values(d);
    }
    return Array.isArray(d) && d.length > 0 ? d : null;
  };

  const registerField = (sysKey, humanName, isReq) => {
    const rawSys = String(sysKey || "").trim();
    const rawHum = String(humanName || "").trim();
    const canonicalKey = rawHum || rawSys;
    if (!canonicalKey) return;

    const cleanDisplayKey = canonicalKey.replace(/\*/g, "").trim();
    const normLabel = window.normalizeParamLabel(cleanDisplayKey);
    const lowerSys = rawSys.toLowerCase();

    const existing =
      (rawSys && bySysKey[rawSys]) ||
      byHumanExact[canonicalKey] ||
      (normLabel && byNormLabel[normLabel]);
    if (existing) {
      if (rawSys && !bySysKey[rawSys]) bySysKey[rawSys] = existing;
      if (isReq) existing.isReq = true;
      return;
    }

    const isSku =
      lowerSys === "merchant_sku" ||
      lowerSys.includes("sku") ||
      normLabel === "артикул";
    const forcedReq =
      Boolean(isReq) || normLabel === "бренд" || normLabel === "артикул";
    const dictArr = resolveDictFor(canonicalKey, rawSys);

    const entry = {
      canonicalKey,
      sysKey: rawSys,
      cleanDisplayKey,
      normLabel,
      isReq: forcedReq,
      isSku,
      isDict: Boolean(dictArr && dictArr.length > 0),
      dict: dictArr,
    };

    fields.push(entry);
    if (rawSys) bySysKey[rawSys] = entry;
    byHumanExact[canonicalKey] = entry;
    if (normLabel) byNormLabel[normLabel] = entry;
  };

  const useKaspiTemplate =
    window.isKaspiExportMode === true || window.currentImportMode === "kaspi";

  if (
    useKaspiTemplate &&
    tpl &&
    Array.isArray(tpl.systemKeys) &&
    Array.isArray(tpl.humanNames)
  ) {
    const reqs = Array.isArray(tpl.requirements) ? tpl.requirements : [];
    for (let i = 0; i < tpl.systemKeys.length; i++) {
      const sKey = tpl.systemKeys[i];
      const hName = tpl.humanNames[i];
      if (!sKey && !hName) continue;
      const reqText = String(reqs[i] || "").toLowerCase();
      const isReq =
        reqText.includes("обязательн") && !reqText.includes("необязательн");
      registerField(sKey, hName, isReq);
    }
  } else if (useKaspiTemplate && Object.keys(sysToHuman).length > 0) {
    Object.keys(sysToHuman).forEach((sKey) => {
      registerField(sKey, sysToHuman[sKey], false);
    });
  }

  return { fields, bySysKey, byHumanExact, byNormLabel, resolveDictFor };
};

window.openEditorMain = function (index) {
  window.currentEditIndex = index;
  const item = window.parsedInvoiceData[index];
  window.tempAttrs = {};
  window.tempClearedKeys = new Set(
    item && Array.isArray(item._clearedAttrs) ? item._clearedAttrs : [],
  );

  let rawAttrs = {};
  if (item && item.attributes) {
    try {
      rawAttrs =
        typeof item.attributes === "string"
          ? JSON.parse(item.attributes)
          : item.attributes;
    } catch (e) {}
  }

  const catalog = window.buildEditorFieldCatalog();
  const SERVICE_ATTR_KEYS = new Set(["doc_no", "invoice_no", "document_id"]);

  if (rawAttrs && typeof rawAttrs === "object") {
    Object.keys(rawAttrs).forEach((k) => {
      const rawVal = rawAttrs[k];
      if (
        rawVal === undefined ||
        rawVal === null ||
        rawVal === "undefined" ||
        rawVal === "null"
      ) {
        return;
      }
      const val = String(rawVal).trim();
      if (!val) return;
      if (SERVICE_ATTR_KEYS.has(String(k).toLowerCase())) return;

      const normK = window.normalizeParamLabel(k);
      const entry =
        catalog.byHumanExact[k] ||
        catalog.bySysKey[k] ||
        (normK && catalog.byNormLabel[normK]);

      if (entry) {
        if (entry.isSku) return;
        const targetKey = entry.canonicalKey;
        if (!window.tempAttrs[targetKey] || k === entry.canonicalKey) {
          window.tempAttrs[targetKey] = val;
        }
      } else {
        window.tempAttrs[k] = val;
      }
    });
  }

  renderEditorMainUI(item);
};

window.renderEditorMainUI = function (item) {
  const lang = window.currentLang || localStorage.getItem("pos_lang") || "ru";
  const t =
    typeof translations !== "undefined" && translations[lang]
      ? translations[lang]
      : {};

  const catalog = window.buildEditorFieldCatalog();
  const clearedSet = window.tempClearedKeys || new Set();

  let mandatoryEmpty = [];
  let mandatoryFilled = [];
  let mandatorySku = [];
  let optionalEmpty = [];
  let optionalFilled = [];

  const seenCanonical = new Set();

  const getCleanAttrVal = (key) => {
    let rawVal = window.tempAttrs ? window.tempAttrs[key] : "";
    if (
      rawVal === "undefined" ||
      rawVal === "null" ||
      rawVal === null ||
      rawVal === undefined
    ) {
      rawVal = "";
    }
    return String(rawVal).trim();
  };

  // 1. Все параметры активного шаблона — строго по 1 разу на параметр (канонический ключ = humanName)
  catalog.fields.forEach((entry) => {
    seenCanonical.add(entry.canonicalKey);

    let val = getCleanAttrVal(entry.canonicalKey);
    const lowerSys = entry.sysKey.toLowerCase();

    if (
      val === "" &&
      item &&
      !entry.isSku &&
      !clearedSet.has(entry.canonicalKey) &&
      !clearedSet.has(entry.sysKey)
    ) {
      if (
        lowerSys === "name" ||
        lowerSys === "model" ||
        entry.normLabel === "название товара" ||
        entry.normLabel === "название модели" ||
        entry.normLabel === "наименование"
      ) {
        val = String(item.item_name || item.name || item.title || "").trim();
      }
    }

    if (entry.isSku) {
      val = t.inc_auto_fill || "Заполняется автоматически";
    }

    const isOutOfDict =
      !entry.isSku &&
      entry.isDict &&
      val !== "" &&
      typeof window.matchValueInKaspiDict === "function" &&
      !window.matchValueInKaspiDict(val, entry.dict).matched;

    const fieldObj = {
      canonicalKey: entry.canonicalKey,
      cleanDisplayKey: entry.cleanDisplayKey,
      val: val,
      isSku: entry.isSku,
      isReq: entry.isReq,
      isDict: entry.isDict,
      isOutOfDict: isOutOfDict,
      previewVal: val.length > 30 ? val.substring(0, 30) + "..." : val,
    };

    if (entry.isSku) {
      mandatorySku.push(fieldObj);
    } else if (entry.isReq) {
      if (!val) mandatoryEmpty.push(fieldObj);
      else mandatoryFilled.push(fieldObj);
    } else {
      if (!val) optionalEmpty.push(fieldObj);
      else optionalFilled.push(fieldObj);
    }
  });

  // 2. Возможные дополнительные атрибуты вне шаблона (без дублирования параметров шаблона)
  if (window.tempAttrs) {
    Object.keys(window.tempAttrs).forEach((k) => {
      if (seenCanonical.has(k)) return;
      const val = getCleanAttrVal(k);
      if (!val) return;

      let displayKey = k
        .split("*")
        .pop()
        .replace(/tires/gi, "")
        .replace(/additional/gi, "")
        .replace(/general/gi, "")
        .replace(/\./g, "")
        .trim();
      if (!displayKey) displayKey = k;
      const cleanDisplayKey = displayKey.replace(/\*/g, "").trim();
      const normLabel = window.normalizeParamLabel(cleanDisplayKey);

      if (normLabel === "артикул" || k.toLowerCase().includes("sku")) return;

      const isReq = normLabel === "бренд";
      const dictArr = catalog.resolveDictFor(cleanDisplayKey, k);
      const fieldObj = {
        canonicalKey: k,
        cleanDisplayKey: cleanDisplayKey,
        val: val,
        isSku: false,
        isReq: isReq,
        isDict: Boolean(dictArr && dictArr.length > 0),
        previewVal: val.length > 30 ? val.substring(0, 30) + "..." : val,
      };

      if (isReq) mandatoryFilled.push(fieldObj);
      else optionalFilled.push(fieldObj);
    });
  }

  // 3. Отрисовка строк параметров (через CSS-классы и переменные темы)
  const renderList = (fields) => {
    let html = "";
    fields.forEach((f) => {
      const reqStar = f.isReq
        ? '<span class="editor-req-star">*</span>'
        : "";

      let rightSideHtml = "";
      if (f.isSku) {
        rightSideHtml = `<div class="editor-badge editor-badge--locked" data-i18n="inc_auto_fill">${t.inc_auto_fill || "Заполняется автоматически"}</div>`;
      } else if (f.val) {
        const safePreview = String(f.previewVal)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        rightSideHtml = f.isOutOfDict
          ? `<div class="editor-badge editor-badge--warn">⚠️ ${safePreview}</div>`
          : `<div class="editor-badge editor-badge--filled">✓ ${safePreview}</div>`;
      } else {
        const badgeKey = f.isDict ? "inc_dict_badge" : "inc_input_badge";
        const actionText = f.isDict
          ? t.inc_dict_badge || "Справочник"
          : t.inc_input_badge || "Ввод";
        rightSideHtml = `<div class="editor-badge editor-badge--empty" data-i18n="${badgeKey}">${actionText}</div>`;
      }

      const encodedKey = encodeURIComponent(f.canonicalKey);
      const onclickAttr = f.isSku
        ? ""
        : `onclick="window.openEditorField(decodeURIComponent('${encodedKey}'))"`;
      const rowClass = f.isSku
        ? "editor-param-row editor-param-row--locked"
        : "editor-param-row";
      const arrowIcon = f.isSku
        ? ""
        : '<div class="editor-row-arrow">&#10095;</div>';

      html += `
          <div class="${rowClass}" ${onclickAttr}>
              <div class="editor-param-left">
                  <div class="editor-param-name">
                      <span>${f.cleanDisplayKey}${reqStar}</span>
                  </div>
              </div>
              <div class="editor-param-right">
                  ${rightSideHtml}
                  ${arrowIcon}
              </div>
          </div>`;
    });
    return html;
  };

  // 4. Вариант А: сначала незаполненные красные, затем заполненные зелёные, системный «Артикул» в конце обязательных
  let finalHtml = "";
  const mandatoryAll = mandatoryEmpty.concat(mandatoryFilled, mandatorySku);
  const optionalAll = optionalEmpty.concat(optionalFilled);

  if (mandatoryAll.length > 0) {
    finalHtml +=
      `<div class="editor-section-header editor-section-header--required">
        <span class="editor-section-dot"></span>
        <span data-i18n="inc_mandatory_params">${t.inc_mandatory_params || "Обязательные параметры"}</span>
      </div>` + renderList(mandatoryAll);
  }

  if (optionalAll.length > 0) {
    finalHtml +=
      `<div class="editor-section-header editor-section-header--optional">
        <span class="editor-section-dot"></span>
        <span data-i18n="inc_optional_params">${t.inc_optional_params || "Дополнительные параметры"}</span>
      </div>` + renderList(optionalAll);
  }

  let modalContainer = document.getElementById("modalContainer");
  if (!modalContainer) {
    modalContainer = document.createElement("div");
    modalContainer.id = "modalContainer";
    document.body.appendChild(modalContainer);
  }

  modalContainer.innerHTML = `
        <div id="editorMainModal" class="kaspi-modal-overlay">
            <div class="kaspi-modal-header">
                <span onclick="event.stopPropagation(); window.currentEditIndex = null; document.getElementById('modalContainer').innerHTML='';" class="editor-action-cancel" data-i18n="inc_cancel">${t.inc_cancel || "ОТМЕНА"}</span>
                <b class="editor-modal-title" data-i18n="inc_item_params">${t.inc_item_params || "Товар и параметры"}</b>
                <span onclick="event.stopPropagation(); window.saveAllEdits();" class="editor-action-save" data-i18n="inc_ready">${t.inc_ready || "ГОТОВО"}</span>
            </div>
            <div class="kaspi-modal-subheader">
                <div class="editor-subheader-name hscroll-text"></div>
            </div>
            <div class="editor-modal-body">
                ${finalHtml || `<div class="editor-empty-state" data-i18n="inc_no_params">${t.inc_no_params || "Нет доступных параметров"}</div>`}
            </div>
        </div>
    `;

  const subheaderNameEl = modalContainer.querySelector(".editor-subheader-name");
  if (subheaderNameEl) {
    subheaderNameEl.textContent = String((item && (item.item_name || item.name)) || "");
    subheaderNameEl.scrollLeft = 0;
  }
  const subheaderEl = modalContainer.querySelector(".kaspi-modal-subheader");
  if (subheaderEl && item) {
    const complexSources = window.collectUniqueComplexRawSources(item);
    const rawHintEl = buildRawSourceHintElement(complexSources, t);
    if (rawHintEl) {
      subheaderEl.appendChild(rawHintEl);
    }
  }
  if (typeof window.scheduleHScrollRefresh === "function") {
    window.scheduleHScrollRefresh(modalContainer);
  }
};

window.saveAllEdits = function () {
  const item = window.parsedInvoiceData[window.currentEditIndex];
  if (!item) {
    const mc = document.getElementById("modalContainer");
    if (mc) mc.innerHTML = "";
    return;
  }

  const catalog = window.buildEditorFieldCatalog();
  const cleanAttrs = {};
  const clearedSet = window.tempClearedKeys || new Set();

  if (window.tempAttrs && typeof window.tempAttrs === "object") {
    Object.keys(window.tempAttrs).forEach((k) => {
      const rawVal = window.tempAttrs[k];
      if (rawVal === undefined || rawVal === null) return;
      const val = String(rawVal).trim();
      if (!val) return;

      const normK = window.normalizeParamLabel(k);
      const entry =
        catalog.byHumanExact[k] ||
        catalog.bySysKey[k] ||
        (normK && catalog.byNormLabel[normK]);

      if (entry) {
        if (entry.isSku) return;
        cleanAttrs[entry.canonicalKey] = val;
      } else {
        if (normK === "артикул" || k.toLowerCase().includes("sku")) return;
        cleanAttrs[k] = val;
      }
    });
  }

  // Сохраняем правки строго для текущего одного товара (без массового перетирания остальных позиций)
  item.attributes =
    Object.keys(cleanAttrs).length > 0 ? JSON.stringify(cleanAttrs) : "";
  item._attributesObj = Object.assign({}, cleanAttrs);
  item._clearedAttrs = Array.from(clearedSet);

  // Синхронизируем плоские поля объекта (важно для ветки выгрузки и silentUpdateAttributesBackend)
  const PROTECTED_ITEM_FIELDS = new Set([
    "doc_no",
    "supplier",
    "item_id",
    "item_name",
    "qty",
    "quantity",
    "cost",
    "price",
    "cbm",
    "weight",
    "raw_logistics",
    "rawSourceByKey",
    "__raw_sources__",
    "staff_id",
    "id",
    "name",
    "desc",
    "description",
    "barcode",
    "hash",
    "category",
    "sku",
    "merchant_sku",
    "title",
    "attributes",
    "kaspi_attributes",
    "params",
    "export_metadata",
    "sourceRowIndexes",
    "_sourceRowIndexes",
    "_hasCollisions",
    "_collisionsList",
    "_attributesObj",
    "_clearedAttrs",
  ]);

  catalog.fields.forEach((entry) => {
    if (entry.isSku) return;
    const canKey = entry.canonicalKey;
    const sysKey = entry.sysKey;
    const val = cleanAttrs[canKey];

    if (sysKey && sysKey !== canKey && !PROTECTED_ITEM_FIELDS.has(sysKey)) {
      delete item[sysKey];
    }

    if (!PROTECTED_ITEM_FIELDS.has(canKey)) {
      if (val !== undefined && val !== "") {
        if (window.isKaspiExportMode || item[canKey] !== undefined) {
          item[canKey] = val;
        }
      } else if (clearedSet.has(canKey) || (sysKey && clearedSet.has(sysKey))) {
        delete item[canKey];
      }
    }
  });

  // Синхронизируем invoiceGroups в ветке приёмки
  if (
    !window.isKaspiExportMode &&
    window.invoiceGroups &&
    item.doc_no &&
    window.invoiceGroups[item.doc_no] &&
    Array.isArray(window.invoiceGroups[item.doc_no].items)
  ) {
    const grpItems = window.invoiceGroups[item.doc_no].items;
    const grpItem =
      grpItems.find((gi) => gi === item) || grpItems[window.currentEditIndex];
    if (grpItem) {
      grpItem.attributes = item.attributes;
      grpItem._attributesObj = Object.assign({}, cleanAttrs);
      grpItem._clearedAttrs = item._clearedAttrs.slice();
    }
  }

  window.currentEditIndex = null;
  document.getElementById("modalContainer").innerHTML = "";
  window.renderPreviewTable();
};

// === 2. ПОЛНОЭКРАННОЕ ОКНО ПРАВКИ ОДНОГО ПОЛЯ ===
window.openEditorField = function (canonicalKey, options = {}) {
  const tr = getSheetPreviewTranslator();
  const directSave = Boolean(options && options.directSave);
  window.currentFieldDirectSave = directSave;

  const catalog = window.buildEditorFieldCatalog();
  const normK = window.normalizeParamLabel(canonicalKey);
  const entry =
    catalog.byHumanExact[canonicalKey] ||
    catalog.bySysKey[canonicalKey] ||
    (normK && catalog.byNormLabel[normK]);

  const resolvedKey = entry ? entry.canonicalKey : canonicalKey;
  const sysKey = entry ? entry.sysKey : "";
  const displayKey = entry
    ? entry.cleanDisplayKey
    : window.formatAttrDisplayKey(canonicalKey);

  let val =
    (window.tempAttrs && window.tempAttrs[resolvedKey]) ||
    (sysKey && window.tempAttrs && window.tempAttrs[sysKey]) ||
    "";
  val = String(val || "").trim();

  // Если это Название товара/модели и значение ещё не переопределено вручную — подставляем текущее имя товара
  if (val === "" && window.parsedInvoiceData && window.currentEditIndex !== null) {
    const curItem = window.parsedInvoiceData[window.currentEditIndex];
    const clearedSet = window.tempClearedKeys || new Set();
    const lowerSys = String(sysKey || "").toLowerCase();
    const lowerDisp = window.normalizeParamLabel(displayKey);
    if (
      curItem &&
      !clearedSet.has(resolvedKey) &&
      (lowerSys === "name" ||
        lowerSys === "model" ||
        lowerDisp === "название товара" ||
        lowerDisp === "название модели" ||
        lowerDisp === "наименование")
    ) {
      val = String(curItem.item_name || curItem.name || curItem.title || "").trim();
    }
  }

  // === 1. ПАРСИНГ ЛИМИТОВ ИЗ НАЗВАНИЯ ===
  let minChars = 0;
  let maxChars = 0;

  let minMatch = displayKey.match(/мин[^\d]*(\d[\d\s]*)/i);
  if (minMatch) minChars = parseInt(minMatch[1].replace(/\s/g, ""), 10);

  let maxMatch = displayKey.match(/макс[^\d]*(\d[\d\s]*)/i);
  if (maxMatch) maxChars = parseInt(maxMatch[1].replace(/\s/g, ""), 10);

  let dict =
    (entry && entry.dict) ||
    catalog.resolveDictFor(resolvedKey, sysKey) ||
    (typeof window.resolveKaspiDictForAttr === "function"
      ? window.resolveKaspiDictForAttr(resolvedKey, sysKey)
      : null);

  const isDictField = Boolean(dict && dict.length > 0);
  window.currentFieldIsDict = isDictField;
  window.currentFieldSelectedVal = val;
  window.currentFieldDict = isDictField ? dict : [];

  window.clearSingleField = function (min, max) {
    if (window.currentFieldIsDict) {
      window.currentFieldSelectedVal = "";
      const searchInput = document.getElementById("singleFieldSearchInput");
      if (searchInput) {
        searchInput.value = "";
        window.filterDictList(searchInput);
        searchInput.focus();
      } else {
        window.renderEditorDictList("");
      }
      return;
    }

    const input = document.getElementById("singleFieldInput");
    if (input) {
      input.value = "";
      if (typeof window.updateCharCount === "function") {
        window.updateCharCount(min || 0, max || 0);
      }
      input.focus();
    }
  };

  window.validateAndSaveField = function (key, min, max) {
    if (window.currentFieldIsDict) {
      return window.saveSingleField(key);
    }

    const input = document.getElementById("singleFieldInput");
    if (!input) return window.saveSingleField(key);

    const len = input.value.trim().length;
    if (len > 0) {
      if (min > 0 && len < min) {
        return window.showKaspiNotice(tr("err_min_chars") + min, {
          type: "warning",
        });
      }
      if (max > 0 && len > max) {
        return window.showKaspiNotice(tr("err_max_chars") + max, {
          type: "warning",
        });
      }
    }
    window.saveSingleField(key);
  };

  window.updateCharCount = function (min, max) {
    const el = document.getElementById("singleFieldInput");
    const counter = document.getElementById("charCounterSpan");
    if (!el || !counter) return;

    const len = el.value.trim().length;
    counter.classList.remove(
      "editor-char-counter--error",
      "editor-char-counter--ok",
    );

    if ((min > 0 && len > 0 && len < min) || (max > 0 && len > max)) {
      counter.classList.add("editor-char-counter--error");
    } else if (len > 0) {
      counter.classList.add("editor-char-counter--ok");
    }

    counter.textContent = len + (max > 0 ? " / " + max : "");
  };

  const oldFieldModal = document.getElementById("editorFieldModal");
  if (oldFieldModal) oldFieldModal.remove();

  const fieldModal = document.createElement("div");
  fieldModal.id = "editorFieldModal";
  fieldModal.className = "kaspi-modal-overlay";

  // Header (DOM API / textContent — XSS-safe)
  const headerDiv = document.createElement("div");
  headerDiv.className = "kaspi-modal-header";

  const backSpan = document.createElement("span");
  backSpan.className = "kaspi-dict-back";
  const backArrow = document.createElement("span");
  backArrow.textContent = "❮";
  backSpan.appendChild(backArrow);
  backSpan.addEventListener("click", () => {
    fieldModal.remove();
    if (directSave) {
      window.currentEditIndex = null;
      const mc = document.getElementById("modalContainer");
      if (mc) mc.textContent = "";
    }
  });

  const titleWrap = document.createElement("div");
  titleWrap.className = "editor-field-header-title";

  const titleB = document.createElement("b");
  titleB.className = "editor-field-title-text";
  titleB.textContent = displayKey;
  titleWrap.appendChild(titleB);

  if (isDictField) {
    const countDiv = document.createElement("div");
    countDiv.id = "editorDictCountInfo";
    countDiv.className = "kaspi-dict-count";
    const countLbl = document.createElement("span");
    countLbl.id = "editorDictCountText";
    countLbl.setAttribute("data-i18n", "dict_total");
    countLbl.textContent = tr("dict_total");
    const countNum = document.createElement("span");
    countNum.id = "editorDictTotalCount";
    countNum.textContent = String(dict.length);
    countDiv.appendChild(countLbl);
    countDiv.appendChild(document.createTextNode(" "));
    countDiv.appendChild(countNum);
    titleWrap.appendChild(countDiv);
  } else if (minChars > 0 || maxChars > 0) {
    const charCounter = document.createElement("div");
    charCounter.id = "charCounterSpan";
    charCounter.className = "editor-char-counter";
    charCounter.textContent = "0";
    titleWrap.appendChild(charCounter);
  }

  const saveSpan = document.createElement("span");
  saveSpan.className = "editor-action-save";
  saveSpan.setAttribute("data-i18n", "inc_save");
  saveSpan.textContent = tr("inc_save");
  saveSpan.addEventListener("click", () => {
    window.validateAndSaveField(resolvedKey, minChars, maxChars);
  });

  headerDiv.appendChild(backSpan);
  headerDiv.appendChild(titleWrap);
  headerDiv.appendChild(saveSpan);
  fieldModal.appendChild(headerDiv);

  // Controls
  const controlsDiv = document.createElement("div");
  controlsDiv.className = "editor-field-controls";

  const activeEditItem =
    window.parsedInvoiceData &&
    window.currentEditIndex !== null &&
    window.currentEditIndex !== undefined
      ? window.parsedInvoiceData[window.currentEditIndex]
      : null;
  if (activeEditItem) {
    const fieldRawSrc = window.resolveItemRawSourceForField(
      activeEditItem,
      resolvedKey,
      sysKey,
    );
    const hintEntries =
      fieldRawSrc && !isRedundantRawSourceHint(fieldRawSrc, displayKey, val)
        ? [fieldRawSrc]
        : window
            .collectUniqueComplexRawSources(activeEditItem)
            .filter((e) => !isRedundantRawSourceHint(e, displayKey, val));
    const fieldRawHintEl =
      hintEntries.length > 0 ? buildRawSourceHintElement(hintEntries, tr) : null;
    if (fieldRawHintEl) {
      controlsDiv.appendChild(fieldRawHintEl);
    }
  }

  let searchInput = null;
  if (isDictField) {
    searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.id = "singleFieldSearchInput";
    searchInput.className = "kaspi-input-field";
    searchInput.value = val;
    searchInput.setAttribute("data-i18n-placeholder", "inc_search_enter");
    searchInput.placeholder = tr("inc_search_enter");
    searchInput.addEventListener("input", () => {
      window.filterDictList(searchInput);
    });
    controlsDiv.appendChild(searchInput);
  }

  const clearBtn = document.createElement("div");
  clearBtn.className = "kaspi-dict-clear-btn";
  const clearX = document.createElement("span");
  clearX.textContent = "✖";
  const clearLbl = document.createElement("span");
  clearLbl.setAttribute("data-i18n", "inc_clear_selection");
  clearLbl.textContent = tr("inc_clear_selection");
  clearBtn.appendChild(clearX);
  clearBtn.appendChild(document.createTextNode(" "));
  clearBtn.appendChild(clearLbl);
  clearBtn.addEventListener("click", () => {
    window.clearSingleField(minChars, maxChars);
  });
  controlsDiv.appendChild(clearBtn);
  fieldModal.appendChild(controlsDiv);

  if (isDictField) {
    // Зона произвольного значения (позволяет ввести любой текст, даже если его нет в values)
    const customWrap = document.createElement("div");
    customWrap.id = "editorCustomValWrap";
    customWrap.className = "editor-custom-val-wrap";
    customWrap.style.display = "none";
    fieldModal.appendChild(customWrap);

    const listWrap = document.createElement("div");
    listWrap.className = "editor-field-list-wrap";
    const ul = document.createElement("ul");
    ul.id = "dictList";
    ul.className = "editor-field-list";
    listWrap.appendChild(ul);
    fieldModal.appendChild(listWrap);

    let mc = document.getElementById("modalContainer");
    if (!mc) {
      mc = document.createElement("div");
      mc.id = "modalContainer";
      document.body.appendChild(mc);
    }
    mc.appendChild(fieldModal);

    if (searchInput) {
      const selectIfMatchesCurrent = () => {
        const curSel = String(window.currentFieldSelectedVal || "").trim();
        if (curSel && searchInput.value.trim() === curSel) {
          searchInput.select();
        }
      };
      searchInput.addEventListener("focus", selectIfMatchesCurrent);
      searchInput.addEventListener("click", () => {
        if (searchInput.selectionStart === searchInput.selectionEnd) {
          selectIfMatchesCurrent();
        }
      });
    }

    ul.addEventListener("click", (e) => {
      const li = e.target.closest("li[data-dict-idx]");
      if (!li) return;
      const idx = parseInt(li.getAttribute("data-dict-idx"), 10);
      const dictArr = window.currentFieldDict || [];
      if (!isNaN(idx) && idx >= 0 && idx < dictArr.length) {
        window.selectPreviewDictValue(String(dictArr[idx]));
      }
    });

    ul.addEventListener(
      "touchstart",
      () => {
        if (searchInput) searchInput.blur();
      },
      { passive: true },
    );

    window.renderEditorDictList("");
    window.updateEditorCustomValueBox(val);

    setTimeout(() => {
      const activeLi = document.querySelector("#dictList .kaspi-dict-item.is-selected");
      if (activeLi && typeof activeLi.scrollIntoView === "function") {
        activeLi.scrollIntoView({ block: "nearest" });
      }
    }, 20);
  } else {
    const taWrap = document.createElement("div");
    taWrap.className = "editor-field-textarea-wrap";
    const ta = document.createElement("textarea");
    ta.id = "singleFieldInput";
    ta.className = "kaspi-input-field editor-field-textarea";
    ta.setAttribute("data-i18n-placeholder", "inc_enter_text");
    ta.placeholder = tr("inc_enter_text");
    ta.value = val;
    if (minChars > 0 || maxChars > 0) {
      ta.addEventListener("input", () => {
        window.updateCharCount(minChars, maxChars);
      });
    }
    taWrap.appendChild(ta);
    fieldModal.appendChild(taWrap);

    let mc = document.getElementById("modalContainer");
    if (!mc) {
      mc = document.createElement("div");
      mc.id = "modalContainer";
      document.body.appendChild(mc);
    }
    mc.appendChild(fieldModal);

    if (minChars > 0 || maxChars > 0) {
      setTimeout(() => {
        if (window.updateCharCount) window.updateCharCount(minChars, maxChars);
      }, 10);
    }
  }
};

window.updateEditorCustomValueBox = function (typedStr) {
  const wrap = document.getElementById("editorCustomValWrap");
  if (!wrap) return;

  const tr = getSheetPreviewTranslator();
  const cleanTyped = String(typedStr || "").trim();
  const dict = window.currentFieldDict || [];

  wrap.textContent = "";
  if (!cleanTyped) {
    wrap.style.display = "none";
    return;
  }

  const matchCheck =
    typeof window.matchValueInKaspiDict === "function"
      ? window.matchValueInKaspiDict(cleanTyped, dict)
      : { matched: dict.some((d) => String(d).trim().toLowerCase() === cleanTyped.toLowerCase()) };

  if (matchCheck.matched) {
    wrap.style.display = "none";
    return;
  }

  wrap.style.display = "flex";
  const isAlreadySelected =
    String(window.currentFieldSelectedVal || "").trim() === cleanTyped;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = isAlreadySelected
    ? "editor-custom-val-btn is-selected"
    : "editor-custom-val-btn";
  btn.textContent = `✍️ ${tr("dict_use_custom_value", { val: cleanTyped })}`;
  btn.addEventListener("click", () => {
    window.currentFieldSelectedVal = cleanTyped;
    const searchInput = document.getElementById("singleFieldSearchInput");
    if (searchInput) searchInput.value = cleanTyped;
    window.updateEditorCustomValueBox(cleanTyped);
    window.renderEditorDictList("");
  });

  const warnNote = document.createElement("div");
  warnNote.className = "editor-custom-val-warn";
  warnNote.textContent = tr("dict_custom_value_warn");

  wrap.appendChild(btn);
  wrap.appendChild(warnNote);
};

// === ЕДИНЫЙ РЕНДЕР И УМНЫЙ ПОИСК СПРАВОЧНИКА В «ТОВАР И ПАРАМЕТРЫ» (XSS-safe) ===
window.renderEditorDictList = function (queryStr) {
  const ul = document.getElementById("dictList");
  if (!ul) return;

  const filter = String(queryStr || "").toLowerCase().trim();
  const dict = window.currentFieldDict || [];
  const selectedVal = String(window.currentFieldSelectedVal || "").trim();
  const tr = getSheetPreviewTranslator();

  const updateEditorDictCounter = (count) => {
    const countText = document.getElementById("editorDictCountText");
    const totalCount = document.getElementById("editorDictTotalCount");
    if (countText && totalCount) {
      const countKey = filter === "" ? "dict_total" : "dict_found";
      countText.setAttribute("data-i18n", countKey);
      countText.textContent = filter === "" ? tr("dict_total") : tr("dict_found");
      totalCount.textContent = String(count);
    }
  };

  const buildItemNode = (idx, rawStr, matchQuery) => {
    const isSelected = selectedVal !== "" && rawStr === selectedVal;
    const li = document.createElement("li");
    li.setAttribute("data-dict-idx", String(idx));
    li.className = isSelected ? "kaspi-dict-item is-selected" : "kaspi-dict-item";

    const labelSpan = document.createElement("span");
    if (matchQuery) {
      const lowerRaw = rawStr.toLowerCase();
      let pos = 0;
      let hit = lowerRaw.indexOf(matchQuery, pos);
      while (hit !== -1) {
        if (hit > pos) {
          labelSpan.appendChild(document.createTextNode(rawStr.slice(pos, hit)));
        }
        const b = document.createElement("b");
        b.className = "editor-dict-match";
        b.textContent = rawStr.slice(hit, hit + matchQuery.length);
        labelSpan.appendChild(b);
        pos = hit + matchQuery.length;
        hit = lowerRaw.indexOf(matchQuery, pos);
      }
      if (pos < rawStr.length) {
        labelSpan.appendChild(document.createTextNode(rawStr.slice(pos)));
      }
    } else {
      labelSpan.textContent = rawStr;
    }

    li.appendChild(labelSpan);

    if (isSelected) {
      const chk = document.createElement("span");
      chk.className = "kaspi-dict-check";
      chk.textContent = "✔";
      li.appendChild(chk);
    }
    return li;
  };

  ul.textContent = "";
  const frag = document.createDocumentFragment();

  if (!filter) {
    updateEditorDictCounter(dict.length);
    dict.forEach((d, idx) => {
      frag.appendChild(buildItemNode(idx, String(d), ""));
    });
    ul.appendChild(frag);
    return;
  }

  let startsWith = [];
  let wordStart = [];
  let includes = [];
  const safeFilter = filter.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wordStartRegex = new RegExp(`(^|[\\s\\/\\-\\_])` + safeFilter);

  dict.forEach((d, idx) => {
    const strD = String(d);
    const lowerD = strD.toLowerCase();
    if (lowerD.startsWith(filter)) {
      startsWith.push({ idx, strD });
    } else if (wordStartRegex.test(lowerD)) {
      wordStart.push({ idx, strD });
    } else if (lowerD.includes(filter)) {
      includes.push({ idx, strD });
    }
  });

  const combined = [...startsWith, ...wordStart, ...includes];
  updateEditorDictCounter(combined.length);

  if (combined.length === 0) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "kaspi-dict-empty";
    emptyDiv.setAttribute("data-i18n", "dict_not_found");
    emptyDiv.textContent = tr("dict_not_found");
    ul.appendChild(emptyDiv);
    return;
  }

  combined.forEach((item) => {
    frag.appendChild(buildItemNode(item.idx, item.strD, filter));
  });
  ul.appendChild(frag);
};

window.filterDictList = function (input) {
  const val = input ? input.value : "";
  window.renderEditorDictList(val);
  window.updateEditorCustomValueBox(val);
};

window.selectPreviewDictValue = function (val) {
  const cleanVal = String(val || "").trim();
  window.currentFieldSelectedVal = cleanVal;
  const searchInput = document.getElementById("singleFieldSearchInput");
  if (searchInput) {
    searchInput.value = cleanVal;
  }
  window.updateEditorCustomValueBox(cleanVal);
  // Не фильтруем список при выборе пункта — весь список остаётся доступен для смены выбора
  window.renderEditorDictList("");
};

window.saveSingleField = function (canonicalKey) {
  let newVal = "";
  if (window.currentFieldIsDict) {
    const searchInput = document.getElementById("singleFieldSearchInput");
    const typedVal = searchInput ? searchInput.value.trim() : "";
    const selectedVal = String(window.currentFieldSelectedVal || "").trim();
    const rawCandidate = typedVal !== "" ? typedVal : selectedVal;

    if (rawCandidate !== "") {
      const dict = window.currentFieldDict || [];
      const matchRes =
        typeof window.matchValueInKaspiDict === "function"
          ? window.matchValueInKaspiDict(rawCandidate, dict)
          : { matched: false, value: rawCandidate };
      // Если введённое значение канонично совпадает со справочником — берём каноничную строку из values,
      // иначе сохраняем ровно введённый пользователем произвольный текст
      newVal = matchRes.matched ? matchRes.value : rawCandidate;
    } else {
      newVal = "";
    }
  } else {
    const input = document.getElementById("singleFieldInput");
    newVal = input ? input.value.trim() : "";
  }

  const catalog = window.buildEditorFieldCatalog();
  const normK = window.normalizeParamLabel(canonicalKey);
  const entry =
    catalog.byHumanExact[canonicalKey] ||
    catalog.bySysKey[canonicalKey] ||
    (normK && catalog.byNormLabel[normK]);

  const resolvedKey = entry ? entry.canonicalKey : canonicalKey;
  const sysKey = entry ? entry.sysKey : "";

  if (!window.tempAttrs) window.tempAttrs = {};
  if (!window.tempClearedKeys) window.tempClearedKeys = new Set();

  // Удаляем возможный устаревший технический ключ-дубль
  if (sysKey && sysKey !== resolvedKey) {
    delete window.tempAttrs[sysKey];
  }

  if (newVal !== "") {
    window.tempAttrs[resolvedKey] = newVal;
    window.tempClearedKeys.delete(resolvedKey);
    if (sysKey) window.tempClearedKeys.delete(sysKey);
  } else {
    delete window.tempAttrs[resolvedKey];
    window.tempClearedKeys.add(resolvedKey);
    if (sysKey) window.tempClearedKeys.add(sysKey);
  }

  const isDirectSave = Boolean(window.currentFieldDirectSave);
  window.currentFieldDirectSave = false;

  const fieldModal = document.getElementById("editorFieldModal");
  if (fieldModal) fieldModal.remove();

  if (isDirectSave) {
    window.saveAllEdits();
  } else {
    window.renderEditorMainUI(window.parsedInvoiceData[window.currentEditIndex]);
  }
};

window.openAttributeEditor = function (index) {
  let item = window.parsedInvoiceData[index];
  let currentAttrs = {};

  if (item.attributes) {
    try {
      currentAttrs = JSON.parse(item.attributes);
    } catch (e) {}
  }

  let attrString = Object.keys(currentAttrs)
    .map((k) => `${k}: ${currentAttrs[k]}`)
    .join("\n");

  // Создаем красивую HTML-модалку, если ее еще нет
  let modal = document.getElementById("attrEditModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "attrEditModal";
    modal.style.cssText =
      "position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.8); z-index:999999; display:flex; align-items:center; justify-content:center; padding: 20px 20px calc(20px + env(safe-area-inset-bottom, 0px)); box-sizing:border-box; overflow-y:auto; -webkit-overflow-scrolling:touch; backdrop-filter:blur(3px);";
    modal.innerHTML = `
            <div style="background:var(--bg-panel, #222); width:100%; max-width:400px; max-height:90dvh; overflow-y:auto; border-radius:10px; display:flex; flex-direction:column; box-shadow: 0 10px 25px rgba(0,0,0,0.5);">
                <div style="padding:15px; border-bottom:1px solid var(--border-light, #333); display:flex; justify-content:space-between; align-items:center; gap:10px;">
                    <b style="color:var(--text-main, #fff); font-size: 15px;">Параметры товара</b>
                    <button type="button" class="modal-close-btn" onclick="document.getElementById('attrEditModal').style.display='none'" aria-label="Close">×</button>
                </div>
                <div style="padding:15px;">
                    <div id="attrEditName" style="color:var(--accent-blue); font-weight:bold; font-size:13px; margin-bottom:10px; word-break:break-word;"></div>
                    <p style="color:#aaa; font-size:11px; margin-bottom:10px; line-height: 1.4;">Введите параметры в формате <b>Ключ: Значение</b> (каждый с новой строки).<br>Например:<br>Шипованность: Да<br>Сезонность: Летняя</p>
                    <textarea id="attrEditTextarea" rows="6" style="width:100%; padding:10px; background:#111; color:#fff; border:1px solid #444; border-radius:6px; font-family:monospace; font-size:13px; outline:none; box-sizing:border-box; resize:none;"></textarea>
                </div>
                <div style="padding:15px; border-top:1px solid var(--border-light, #333); display:flex; gap:10px;">
                    <button onclick="document.getElementById('attrEditModal').style.display='none'" style="flex:1; padding:10px; background:#333; color:#fff; border:none; border-radius:6px; cursor:pointer;">Отмена</button>
                    <button id="attrEditSaveBtn" style="flex:1; padding:10px; background:var(--accent-green, #4CAF50); color:#fff; border:none; border-radius:6px; cursor:pointer; font-weight:bold;">Сохранить</button>
                </div>
            </div>
        `;
    document.body.appendChild(modal);
  }

  // Заполняем модалку данными текущего товара
  document.getElementById("attrEditName").innerText = item.item_name;
  document.getElementById("attrEditTextarea").value = attrString;
  modal.style.display = "flex";

  // Обработчик сохранения
  document.getElementById("attrEditSaveBtn").onclick = function () {
    let result = document.getElementById("attrEditTextarea").value;
    let newAttrs = {};

    result.split("\n").forEach((line) => {
      let parts = line.split(":");
      if (parts.length >= 2) {
        let key = parts[0].trim();
        let val = parts.slice(1).join(":").trim();
        if (key && val) newAttrs[key] = val;
      }
    });

    item.attributes =
      Object.keys(newAttrs).length > 0 ? JSON.stringify(newAttrs) : "";
    window.invoiceGroups[item.doc_no].items[index].attributes = item.attributes;

    window.renderPreviewTable();
    modal.style.display = "none";
  };
};

window.editRowAttributes = function (index) {
  let item = window.parsedInvoiceData[index];
  let currentAttrs = {};
  if (item.attributes) {
    try {
      currentAttrs = JSON.parse(item.attributes);
    } catch (e) {}
  }

  // Здесь мы используем стандартный prompt браузера для быстрого редактирования.
  // Если нужно добавить новое поле (например, Шипы), пишем "Шипованность: Да".
  let attrString = Object.keys(currentAttrs)
    .map((k) => `${k}: ${currentAttrs[k]}`)
    .join("\n");

  let result = prompt(
    `Редактирование параметров для:\n${item.item_name}\n\nВведите параметры в формате "Ключ: Значение" (каждый с новой строки). Например:\nШипованность: Да\nRunFlat: Нет`,
    attrString,
  );

  if (result !== null) {
    let newAttrs = {};
    result.split("\n").forEach((line) => {
      let parts = line.split(":");
      if (parts.length >= 2) {
        let key = parts[0].trim();
        let val = parts.slice(1).join(":").trim();
        if (key && val) newAttrs[key] = val;
      }
    });

    // Обновляем данные в массиве и перерисовываем таблицу
    item.attributes =
      Object.keys(newAttrs).length > 0 ? JSON.stringify(newAttrs) : "";
    window.invoiceGroups[item.doc_no].items[index].attributes = item.attributes;

    window.renderPreviewTable();
  }
};

// Функция возврата к настройкам маппера (переопределяем старую)
window.showMapperArea = function () {
  document.getElementById("mapper2Area").style.display = "flex";
  document.getElementById("invoicePreviewArea").style.display = "none";
};

function computeItemAttrFingerprint(rawAttrs) {
  let obj = {};
  if (rawAttrs && typeof rawAttrs === "object" && !Array.isArray(rawAttrs)) {
    obj = rawAttrs;
  } else if (typeof rawAttrs === "string" && rawAttrs.trim()) {
    try {
      const parsed = JSON.parse(rawAttrs);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed;
      }
    } catch (_) {}
  }
  const SKIP = new Set(["doc_no", "invoice_no", "document_id"]);
  const parts = [];
  Object.keys(obj)
    .sort()
    .forEach((k) => {
      const ck = String(k || "").trim();
      const lk = ck.toLowerCase();
      if (!ck || ck.startsWith("_") || SKIP.has(lk)) return;
      const val = obj[k];
      if (val === null || val === undefined || typeof val === "object") return;
      const cv = String(val).replace(/\s+/g, " ").trim().toLowerCase();
      if (!cv) return;
      parts.push(lk + "=" + cv);
    });
  if (parts.length === 0) return "";
  const str = parts.join("|");
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

function normalizeRawSourceItemId(rawId) {
  const s = String(rawId || "").trim().toLowerCase();
  if (!s || s === "auto" || /^\d{13}$/.test(s)) return "";
  return s;
}

function normalizeRawSourceItemName(rawName) {
  return String(rawName || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .slice(0, 60);
}

function buildSavedRawSourcesForExportMeta(itemsList, maxCharsBudget) {
  const list = Array.isArray(itemsList) ? itemsList : [];
  const budget = typeof maxCharsBudget === "number" && maxCharsBudget > 0 ? maxCharsBudget : 32000;
  const saved = [];
  let approxChars = 2;

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== "object") continue;
    const complexEntries =
      typeof window.collectUniqueComplexRawSources === "function"
        ? window.collectUniqueComplexRawSources(item)
        : [];
    if (!complexEntries || complexEntries.length === 0) continue;

    const sourcesMap = {};
    complexEntries.forEach((entry) => {
      if (!entry || !entry.value) return;
      const key = String(entry.header || "").trim() || "_";
      sourcesMap[key] = String(entry.value).trim();
    });
    if (Object.keys(sourcesMap).length === 0) continue;

    const rec = { s: sourcesMap };
    const normId = normalizeRawSourceItemId(item.item_id || item.sku || item.id);
    if (normId) rec.id = normId;
    const bc = String(item.barcode || "").trim();
    if (/^\d{13}$/.test(bc)) rec.bc = bc;
    const normNm = normalizeRawSourceItemName(item.item_name || item.name || item.title);
    if (normNm) rec.nm = normNm;
    const fp = computeItemAttrFingerprint(item._attributesObj || item.attributes);
    if (fp) rec.fp = fp;

    const entryLen = JSON.stringify(rec).length + 1;
    if (approxChars + entryLen > budget) break;
    approxChars += entryLen;
    saved.push(rec);
  }
  return saved;
}

function findSavedRawSourcesForDbItem(savedList, dbItem, parsedAttrs) {
  if (!Array.isArray(savedList) || savedList.length === 0 || !dbItem) return null;

  const bc = String(dbItem.barcode || dbItem.ean || "").trim();
  const normId = normalizeRawSourceItemId(dbItem.item_id || dbItem.id || dbItem.sku);
  const normNm = normalizeRawSourceItemName(dbItem.item_name || dbItem.name || dbItem.title);
  const fp = computeItemAttrFingerprint(parsedAttrs || dbItem.attributes);

  const toEntries = (sObj) => {
    if (!sObj || typeof sObj !== "object") return null;
    const arr = [];
    Object.keys(sObj).forEach((k) => {
      const val = String(sObj[k] || "").trim();
      if (!val) return;
      arr.push({ header: k === "_" ? "" : String(k).trim(), value: val });
    });
    return arr.length > 0 ? arr : null;
  };

  if (/^\d{13}$/.test(bc)) {
    const byBc = savedList.find((e) => e && e.bc === bc);
    if (byBc && byBc.s) return toEntries(byBc.s);
  }

  if (normId) {
    const idHits = savedList.filter((e) => e && e.id === normId);
    if (idHits.length === 1) return toEntries(idHits[0].s);
    if (idHits.length > 1) {
      const exact =
        (fp && idHits.find((e) => e.fp === fp)) ||
        (normNm && idHits.find((e) => e.nm === normNm)) ||
        idHits[0];
      if (exact && exact.s) return toEntries(exact.s);
    }
  }

  if (normNm && fp) {
    const byNmFp = savedList.find((e) => e && e.nm === normNm && e.fp === fp);
    if (byNmFp && byNmFp.s) return toEntries(byNmFp.s);
  }

  if (fp) {
    const fpHits = savedList.filter((e) => e && e.fp === fp);
    if (fpHits.length === 1) return toEntries(fpHits[0].s);
  }

  if (normNm) {
    const nmHits = savedList.filter((e) => e && e.nm === normNm);
    if (nmHits.length === 1) return toEntries(nmHits[0].s);
  }

  return null;
}

// === ФУНКЦИЯ-СБОРЩИК МЕТАДАННЫХ ДЛЯ KASPI (ИСПРАВЛЕННАЯ) ===
window.buildKaspiExportMetadata = function (itemsForDoc) {
  let complexParams = Object.assign({}, window.kaspiComplexParamsState || {});

  const rawDictSource =
    (window.mapper2State && window.mapper2State.dictValues) ||
    complexParams.dictValues ||
    {};
  const cleanDictValues = {};
  Object.keys(rawDictSource).forEach((k) => {
    const v = rawDictSource[k];
    // В export_metadata пишем только реальные строковые константы/справочники Маппера-2 (без массивов Synonyms)
    if (typeof v === "string" && v.trim() !== "") {
      cleanDictValues[k] = v.trim();
    }
  });

  if (window.mapper2State) {
    complexParams.splitRules =
      window.mapper2State.splitRules || complexParams.splitRules || {};
  }
  complexParams.dictValues = cleanDictValues;

  let finalMapping = {};
  if (window.mapper2State && window.mapper2State.colMap) {
    for (let key in window.mapper2State.colMap) {
      let val = window.mapper2State.colMap[key];
      if (
        window.isKaspiExportMode &&
        val !== "" &&
        val !== null &&
        !isNaN(val)
      ) {
        finalMapping[key] = key;
      } else {
        finalMapping[key] = val;
      }
    }
  }

  const baseMeta = {
    raw_headers:
      (window.mapper2State && window.mapper2State.invoiceHeaders) ||
      window.rawExcelHeaders ||
      [],
    saved_mapping: finalMapping,
    saved_complex_params: complexParams,
  };

  const baseLen = JSON.stringify(baseMeta).length;
  const remainingBudget = Math.max(0, 44000 - baseLen);
  const sourceItems = Array.isArray(itemsForDoc)
    ? itemsForDoc
    : window.parsedInvoiceData || [];
  const savedRawSources =
    remainingBudget > 256
      ? buildSavedRawSourcesForExportMeta(sourceItems, Math.min(32000, remainingBudget))
      : [];
  if (savedRawSources.length > 0) {
    baseMeta.saved_raw_sources = savedRawSources;
  }

  return JSON.stringify(baseMeta);
};

async function sendInvoiceToBackend() {
  // Жесткая защита: в ветке выгрузки из базы повторное оприходование запрещено
  if (window.isKaspiExportMode === true) {
    console.warn("sendInvoiceToBackend заблокирован в режиме выгрузки Kaspi");
    return;
  }

  const trSend = getSheetPreviewTranslator();
  if (!window.parsedInvoiceData || window.parsedInvoiceData.length === 0)
    return window.showKaspiNotice(trSend("inc_empty_cart"), { type: "warning" });

  // Сквозная гарантия утверждённых supplier и docNo из mapper2State (без мёртвого #ui-doc-no)
  const stSend = window.mapper2State || {};
  const confirmedDocNo = String(stSend.docNo || "").trim();
  const confirmedSupplier = String(stSend.supplier || "").trim();
  const docKeys = Object.keys(window.invoiceGroups || {});

  if (docKeys.length === 1 && confirmedDocNo) {
    if (confirmedDocNo !== docKeys[0]) {
      window.invoiceGroups[confirmedDocNo] = window.invoiceGroups[docKeys[0]];
      delete window.invoiceGroups[docKeys[0]];
    }
    const grp = window.invoiceGroups[confirmedDocNo];
    if (grp) {
      if (confirmedSupplier) grp.supplier = confirmedSupplier;
      if (Array.isArray(grp.items)) {
        grp.items.forEach((it) => {
          it.doc_no = confirmedDocNo;
          if (confirmedSupplier) it.supplier = confirmedSupplier;
        });
      }
    }
  }

  // ⚡ ПОЛУЧАЕМ ТЕКСТ И ХЭШ ШАБЛОНА ТОЛЬКО ДЛЯ РЕЖИМА «БАЗА + МАРКЕТ»
  const isKaspiIncome = window.currentImportMode === "kaspi";
  let selectedCategory = "";
  let selectedHash = "";
  let marketStatusToSend = "";
  let autoGeneratedMapper = {};

  if (isKaspiIncome) {
    const templateDropdown = document.getElementById("kaspiTemplateSelect");
    if (templateDropdown && templateDropdown.selectedIndex !== -1) {
      const opt = templateDropdown.options[templateDropdown.selectedIndex];
      if (opt && opt.value && opt.value !== "new" && opt.value !== "new_template") {
        selectedCategory = opt.getAttribute("data-name") || opt.text.trim();
        selectedHash =
          opt.getAttribute("data-hash") || opt.getAttribute("value") || "";
      }
    }
    if (!selectedHash && window.currentTemplateData && window.currentTemplateData.templateHash) {
      selectedHash = window.currentTemplateData.templateHash;
    }
    marketStatusToSend = selectedHash ? "pending" : "";

    if (selectedCategory && window.parsedInvoiceData.length > 0) {
      try {
        const sampleItem = window.parsedInvoiceData[0];
        let itemAttrs = {};
        if (sampleItem.attributes) {
          itemAttrs = JSON.parse(sampleItem.attributes);
        }
        Object.keys(itemAttrs).forEach((key) => {
          autoGeneratedMapper[key] = "json_" + key;
        });
      } catch (e) {
        console.error("Ошибка при сборке маппера:", e);
      }
    }
  }

  // Работаем строго с кнопкой проведения прихода (sendInvoiceBtn)
  const btn = document.getElementById("sendInvoiceBtn");
  const statusContainer = document.getElementById("status-container");
  const statusBar = document.getElementById("status-bar");
  const statusText = document.getElementById("status-text");
  const statusPercent = document.getElementById("status-percent");

  if (btn) {
      btn.disabled = true;
      btn.style.opacity = "0.5";
  }
  statusContainer.style.display = "block";

  let currentDisplayPct = 5;
  statusBar.style.width = "5%";
  statusPercent.innerText = "5%";

  const totalSteps = Object.keys(window.invoiceGroups).length;
  let currentStep = 0;

  for (let docNo of Object.keys(window.invoiceGroups)) {
    currentStep++;
    let group = window.invoiceGroups[docNo];

    let targetPct = Math.round((currentStep / totalSteps) * 95);
    statusText.innerText = translations[currentLang].inc_status_db;

    let fakeProgress = setInterval(() => {
      let remaining = targetPct - currentDisplayPct;
      if (remaining > 0) {
        let step = Math.max(1, Math.floor(remaining / 10));
        currentDisplayPct += step;
        statusBar.style.width = currentDisplayPct + "%";
        statusPercent.innerText = currentDisplayPct + "%";

        if (currentDisplayPct > 20 && currentDisplayPct < 50)
          statusText.innerText = translations[currentLang].inc_status_write;
        if (currentDisplayPct >= 50 && currentDisplayPct < 85)
          statusText.innerText = translations[currentLang].inc_status_drive;
        if (currentDisplayPct >= 85)
          statusText.innerText = translations[currentLang].inc_status_almost;
      }
    }, 600);

    try {
      let uniqueFileId =
        window.mapper2State && window.mapper2State.fileHash
          ? window.mapper2State.fileHash
          : String(docNo).replace(/\s/g, "_");
      let fp =
        "FP_" +
        uniqueFileId +
        "_" +
        group.items.length +
        "шт_" +
        group.items.reduce((sum, i) => sum + (Number(i.qty) || 0), 0) +
        "кол";
      group.items.forEach((item) => (item.file_code = fp));

      // ⚡ СОБИРАЕМ ИСТОРИЮ ЭКСПОРТА И КОЛОНОК ДЛЯ БАЗЫ (ТОЛЬКО В РЕЖИМЕ «БАЗА + МАРКЕТ»)
      const exportMetadataJSON =
        isKaspiIncome && typeof window.buildKaspiExportMetadata === "function"
          ? window.buildKaspiExportMetadata(group.items)
          : "";
      const currencyEl = document.getElementById("invoiceCurrency");
      const finalCurrency = currencyEl ? currencyEl.value : "KZT";
      const resolvedFileName = String(
        window.currentImportFileName ||
          (window.mapper2State && window.mapper2State.fileName) ||
          (Array.isArray(group.originalFiles) &&
            group.originalFiles[0] &&
            group.originalFiles[0].fileName) ||
          "",
      ).trim();

      const isInitial =
        Boolean(window.mapper2State && window.mapper2State.isInitialStock) ||
        isInitialStockUpload(
          resolvedFileName,
          window.mapper2State && window.mapper2State.selectedSheetName,
        );
      // Собираем компактные метаданные источника листа и 1-based диапазонов строк Excel для Shipments!N (batch_meta.source)
      const sentRowNums = [];
      (group.items || []).forEach((it) => {
        if (it && Number.isInteger(it._excelRowNum) && it._excelRowNum >= 1) {
          sentRowNums.push(it._excelRowNum);
        }
      });
      const rowNumsForSource =
        sentRowNums.length > 0
          ? sentRowNums
          : Array.isArray(window.mapper2State && window.mapper2State.invoiceRowExcelNums)
            ? window.mapper2State.invoiceRowExcelNums
            : [];
      const rowRanges = compressRowNumsToRanges(rowNumsForSource);
      const sourceSheetName = String(
        (window.mapper2State && window.mapper2State.selectedSheetName) || "",
      ).trim();
      const sourceSheetSig = String(
        (window.mapper2State && window.mapper2State.selectedSheetSig) || "",
      ).trim();
      const sourceMeta =
        sourceSheetName || sourceSheetSig || rowRanges.length > 0
          ? {
              sheet: sourceSheetName,
              sheet_sig: sourceSheetSig,
              row_ranges: rowRanges,
            }
          : null;

      const requestPayload = {
        master_url: APPS_SCRIPT_URL,
        api_key: CLIENT_API_KEY,
        session_token: typeof window.getSessionToken === "function" ? window.getSessionToken() : (localStorage.getItem("session_token") || ""),
        action: "income",
        data: group.items,
        files: group.originalFiles,
        fileName: resolvedFileName,
        docNo: docNo,
        currency: finalCurrency,
        fingerprint: fp,
        logistics_block: group.logistics_block || "",
        market_category: selectedCategory, // Имя категории (только для «База + Маркет»)
        template_hash: selectedHash, // Хэш шаблона (только для «База + Маркет»)
        market_status: marketStatusToSend, // "pending" для «База + Маркет», "" для «Только База»
        kaspi_mapper: autoGeneratedMapper,
        export_metadata: exportMetadataJSON, // Данные колонок и сплиттеров для базы
      };
      if (sourceMeta) {
        requestPayload.sourceMeta = sourceMeta;
      }
      if (isInitial) {
        requestPayload.is_initial_stock = true;
        requestPayload.vat = 0;
      }

      const response = await fetch(GATEWAY_URL, {
        method: "POST",
        body: JSON.stringify(requestPayload),
      });

      const res = await response.json();
      clearInterval(fakeProgress);

      if (res && res.error === "AUTH_EXPIRED") {
        if (typeof window.handleAuthExpired === "function") window.handleAuthExpired(res.message);
        throw new Error(res.message || "Сессия истекла");
      }
      if (res && res.error === "BUFFER_QUOTA_EXCEEDED") {
        const quotaMsg =
          (translations[currentLang] && translations[currentLang].buffer_quota_exceeded) ||
          res.message ||
          res.error;
        throw new Error(quotaMsg);
      }
      if (!res.success) {
        throw new Error(res.message || res.error);
      }
      if (res.sync_warning && typeof window.maybeShowPullSyncWarning === "function") {
        window.maybeShowPullSyncWarning(res.sync_warning);
      }
    } catch (err) {
      clearInterval(fakeProgress);
      statusText.innerText = translations[currentLang].inc_server_err;
      statusText.style.color = "var(--accent-red)";

      let errorMsg = err.message;
      let dupMatch = errorMsg.match(/Накладная с номером (.*?) уже была/i);
      if (dupMatch && dupMatch[1]) {
        errorMsg = translations[currentLang].server_dup.replace(
          "{0}",
          dupMatch[1].trim(),
        );
      } else if (errorMsg.includes("База не привязана")) {
        errorMsg = translations[currentLang].server_no_db;
      } else if (errorMsg.includes("с точно таким же составом")) {
        errorMsg = translations[currentLang].server_dup_fp;
      }

      await window.showKaspiNotice(trSend("inc_send_err") + errorMsg, {
        type: "error",
      });
      if (btn) {
        btn.disabled = false;
        btn.style.opacity = "1";
      }
      return;
    }
  }

  statusBar.style.width = "100%";
  statusPercent.innerText = "100%";
  statusText.innerText = translations[currentLang].inc_status_done;
  statusText.style.color = "var(--accent-green)";

  setTimeout(async () => {
    await window.showKaspiNotice(trSend("inc_all_done"), { type: "success" });

    // ⚡ ФИКС: Жестко прячем блок сопоставления и экраны превью
    const idsToHide = [
      "exportMapperArea",
      "mapper2Area",
      "invoicePreviewArea",
    ];

    idsToHide.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = "none";
    });

    window.parsedInvoiceData = [];
    window.invoiceGroups = {};
    window.currentImportFileName = "";

    const fileInput = document.getElementById("invoiceFileInput");
    if (fileInput) {
      fileInput.value = "";
      if (typeof updateFileNameCompactUI === "function")
        updateFileNameCompactUI(fileInput);
    }

    const tbody = document.getElementById("invoiceTableBody");
    if (tbody) tbody.innerHTML = "";
    const metadata = document.getElementById("invoiceMetadata");
    if (metadata) metadata.innerHTML = "";

    statusContainer.style.display = "none";
    statusBar.style.width = "0%";
    statusPercent.innerText = "0%";

    window.mapper2State = window.mapper2State || {};
    window.mapper2State.history = [];
    window.mapper2State.isInitialStock = false;
    window.mapper2State.shipmentsIndex = null;
    window.mapper2State.invoiceRowExcelNums = [];
    window.mapper2State.selectedSheetSig = "";

    if (typeof window.navigateIncomeStep === "function") {
      window.navigateIncomeStep(1, true);
    }

    toggleIncomeModule();
    if (typeof window.refreshPosData === "function") {
      window.refreshPosData(true, false, { showSpinner: true });
    } else if (typeof load === "function") {
      load();
    }
  }, 800);

  if (btn) {
    btn.disabled = false;
    btn.style.opacity = "1";
  }
}

// === АВТОМАТИЧЕСКИЙ ПОДБОР ЗНАЧЕНИЙ ИЗ СЛОВАРЯ ===
window.autoCleanInvoiceAttributes = function () {
  if (!window.parsedInvoiceData || !window.kaspiDicts) return;

  window.parsedInvoiceData.forEach((item) => {
    if (!item.attributes) return;

    try {
      let attrs =
        typeof item.attributes === "string"
          ? JSON.parse(item.attributes)
          : Object.assign({}, item.attributes);
      let changed = false;

      for (let key in attrs) {
        let rawValue = attrs[key];
        if (!rawValue) continue;

        let displayKey =
          typeof window.formatAttrDisplayKey === "function"
            ? window.formatAttrDisplayKey(key)
            : key;
        let dict =
          typeof window.resolveKaspiDictForAttr === "function"
            ? window.resolveKaspiDictForAttr(displayKey, key)
            : null;

        if (dict && Array.isArray(dict) && typeof window.matchValueInKaspiDict === "function") {
          const res = window.matchValueInKaspiDict(rawValue, dict);
          if (res.matched && res.value && res.value !== rawValue) {
            attrs[key] = res.value;
            changed = true;
          }
        }
      }

      if (changed) {
        item.attributes = JSON.stringify(attrs);
        item._attributesObj = attrs;
      }
    } catch (e) {
      console.error("Ошибка авто-очистки атрибутов:", e);
    }
  });
};

// === СОСТОЯНИЕ И РЕНДЕР ОКНА ЭКСПОРТА (#export-modal) ===
window.exportModalState = {
  activeTab: "pending",
  selectedTemplateHash: "all",
  pendingBatches: [],
  exportedBatches: [],
  templatesSummary: [],
  kaspiAccounts: [],
};
window.currentExportContext = null;

window.switchExportModalTab = function (tab) {
  const nextTab = tab === "exported" ? "exported" : "pending";
  window.exportModalState.activeTab = nextTab;
  window.renderExportModalView();
};

window.selectExportTemplateChip = function (hash) {
  window.exportModalState.selectedTemplateHash = hash || "all";
  window.renderExportModalView();
};

window.revertKaspiExportBatch = async function (docNo, opts = {}) {
  const cleanDocNo = String(docNo || "").trim();
  if (!cleanDocNo) return;
  const tr = getSheetPreviewTranslator();

  if (typeof window.showLoading === "function") {
    window.showLoading(tr("exp_reverting_status"), "exp_reverting_status");
  }

  try {
    const url =
      typeof APPS_SCRIPT_URL !== "undefined"
        ? APPS_SCRIPT_URL
        : window.APPS_SCRIPT_URL;
    const response = await fetch(url, {
      method: "POST",
      body: JSON.stringify({
        action: "revertKaspiExportBackend",
        api_key: CLIENT_API_KEY,
        session_token:
          typeof window.getSessionToken === "function"
            ? window.getSessionToken()
            : localStorage.getItem("session_token") || "",
        doc_no: cleanDocNo,
      }),
    });
    const res = await response.json();
    if (res && res.error === "AUTH_EXPIRED") {
      if (typeof window.handleAuthExpired === "function") {
        window.handleAuthExpired(res.message);
      }
      return;
    }
    if (!res || !res.success) {
      throw new Error((res && (res.error || res.message)) || tr("err_server"));
    }

    if (typeof window.hideLoading === "function") window.hideLoading();

    await window.showKaspiNotice(
      tr("exp_revert_success", {
        doc: cleanDocNo,
        count: Number(res.revertedCount) || 0,
      }),
      { type: "success" },
    );

    if (opts && opts.fromPreview) {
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
      window.currentExportContext = null;
      await window.openExportModal({ tab: "pending" });
    } else {
      await window.openExportModal({
        tab: window.exportModalState.activeTab || "exported",
        keepFilter: true,
      });
    }
  } catch (e) {
    console.error("Ошибка отката партии выгрузки:", e);
    if (typeof window.hideLoading === "function") window.hideLoading();
    await window.showKaspiNotice(tr("exp_revert_error") + (e.message || ""), {
      type: "error",
    });
  }
};

window.renderExportModalView = function () {
  const tr = getSheetPreviewTranslator();
  const st = window.exportModalState;
  const activeTab = st.activeTab === "exported" ? "exported" : "pending";
  const pendingList = Array.isArray(st.pendingBatches) ? st.pendingBatches : [];
  const exportedList = Array.isArray(st.exportedBatches) ? st.exportedBatches : [];
  const summaryList = Array.isArray(st.templatesSummary) ? st.templatesSummary : [];

  // 1. Вкладки с живыми счётчиками
  const tabPendingEl = document.getElementById("exportTabPending");
  const tabExportedEl = document.getElementById("exportTabExported");
  if (tabPendingEl) {
    tabPendingEl.textContent = tr("exp_tab_pending", {
      count: pendingList.length,
    });
    tabPendingEl.classList.toggle("is-active", activeTab === "pending");
    tabPendingEl.setAttribute("aria-selected", activeTab === "pending" ? "true" : "false");
  }
  if (tabExportedEl) {
    tabExportedEl.textContent = tr("exp_tab_exported", {
      count: exportedList.length,
    });
    tabExportedEl.classList.toggle("is-active", activeTab === "exported");
    tabExportedEl.setAttribute("aria-selected", activeTab === "exported" ? "true" : "false");
  }

  // 2. Фильтры-чипы по шаблонам
  const tplMap = new Map();
  const sourceForChips = activeTab === "pending" ? pendingList : exportedList;
  sourceForChips.forEach((b) => {
    if (b && b.template_hash && !tplMap.has(b.template_hash)) {
      tplMap.set(
        b.template_hash,
        b.template_name || tr("exp_unknown_template"),
      );
    }
  });
  if (activeTab === "exported") {
    summaryList.forEach((s) => {
      if (s && s.template_hash && !tplMap.has(s.template_hash)) {
        tplMap.set(
          s.template_hash,
          s.template_name || tr("exp_unknown_template"),
        );
      }
    });
  }

  const uniqueTemplates = Array.from(tplMap.entries())
    .map(([hash, name]) => ({ hash, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));

  if (
    st.selectedTemplateHash !== "all" &&
    !tplMap.has(st.selectedTemplateHash)
  ) {
    st.selectedTemplateHash = "all";
  }

  const chipsEl = document.getElementById("exportTemplateChips");
  if (chipsEl) {
    chipsEl.textContent = "";
    if (uniqueTemplates.length > 1) {
      chipsEl.style.display = "flex";

      const allBtn = document.createElement("button");
      allBtn.type = "button";
      allBtn.className =
        st.selectedTemplateHash === "all"
          ? "exp-chip-btn is-active"
          : "exp-chip-btn";
      allBtn.textContent = tr("exp_filter_all");
      allBtn.addEventListener("click", () =>
        window.selectExportTemplateChip("all"),
      );
      chipsEl.appendChild(allBtn);

      uniqueTemplates.forEach((tpl) => {
        const chipBtn = document.createElement("button");
        chipBtn.type = "button";
        chipBtn.className =
          st.selectedTemplateHash === tpl.hash
            ? "exp-chip-btn is-active"
            : "exp-chip-btn";
        chipBtn.textContent = tpl.name;
        chipBtn.addEventListener("click", () =>
          window.selectExportTemplateChip(tpl.hash),
        );
        chipsEl.appendChild(chipBtn);
      });
    } else {
      chipsEl.style.display = "none";
    }
  }

  // 3. Кнопка «Выгрузить всю категорию заново» (только во вкладке «Выгруженные»)
  const fullCatBox = document.getElementById("exportFullCategoryBox");
  if (fullCatBox) {
    fullCatBox.textContent = "";
    let targetSummary = null;
    if (activeTab === "exported") {
      if (st.selectedTemplateHash !== "all") {
        targetSummary =
          summaryList.find((s) => s.template_hash === st.selectedTemplateHash) ||
          null;
      } else if (summaryList.length === 1) {
        targetSummary = summaryList[0];
      }
    }

    if (targetSummary) {
      fullCatBox.style.display = "flex";

      const topRow = document.createElement("div");
      topRow.className = "exp-full-cat-top";

      const nameEl = document.createElement("span");
      nameEl.className = "exp-full-cat-name hscroll-text";
      nameEl.textContent =
        targetSummary.template_name || tr("exp_unknown_template");

      const stockEl = document.createElement("span");
      stockEl.className = "exp-full-cat-stock";
      stockEl.textContent = tr("exp_full_cat_stock_info", {
        inStock: Number(targetSummary.in_stock_count) || 0,
        total: Number(targetSummary.total_unique) || 0,
      });

      topRow.appendChild(nameEl);
      topRow.appendChild(stockEl);

      const fullBtn = document.createElement("button");
      fullBtn.type = "button";
      fullBtn.className = "exp-full-cat-btn";
      fullBtn.textContent = "🔄 " + tr("exp_full_cat_btn");
      fullBtn.addEventListener("click", () => {
        window.handleCardSelectForExport(
          {
            mode: "full_template",
            doc_no: "",
            hash: targetSummary.template_hash,
            templateName:
              targetSummary.template_name || tr("exp_unknown_template"),
            supplier: "",
            fileName: "",
            date: "",
          },
          fullBtn,
        );
      });

      fullCatBox.appendChild(topRow);
      fullCatBox.appendChild(fullBtn);
    } else {
      fullCatBox.style.display = "none";
    }
  }

  // 4. Список карточек: строго 1 карточка = 1 накладная (doc_no)
  const container = document.getElementById("exportCardsContainer");
  if (!container) return;
  container.textContent = "";

  const activeList = activeTab === "pending" ? pendingList : exportedList;
  const filtered =
    st.selectedTemplateHash === "all"
      ? activeList
      : activeList.filter(
          (b) => b && b.template_hash === st.selectedTemplateHash,
        );

  if (filtered.length === 0) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "exp-empty-state";
    emptyDiv.textContent =
      activeTab === "pending"
        ? tr("exp_empty_pending")
        : tr("exp_empty_exported");
    container.appendChild(emptyDiv);
    return;
  }

  const frag = document.createDocumentFragment();
  filtered.forEach((batch) => {
    const card = document.createElement("div");
    card.className = "export-card exp-batch-card";

    // Верхняя строка: название шаблона + даты
    const topRow = document.createElement("div");
    topRow.className = "exp-batch-top";

    const titleEl = document.createElement("div");
    titleEl.className = "exp-batch-title hscroll-text";
    titleEl.textContent = batch.template_name || tr("exp_unknown_template");

    const datesEl = document.createElement("div");
    datesEl.className = "exp-batch-dates";
    if (batch.date) {
      const dateSpan = document.createElement("span");
      dateSpan.textContent = String(batch.date);
      datesEl.appendChild(dateSpan);
    }
    if (activeTab === "exported" && batch.exported_at) {
      const expAtStr = String(batch.exported_at).trim().slice(0, 16);
      const expAtSpan = document.createElement("span");
      expAtSpan.className = "exp-batch-exported-at";
      expAtSpan.textContent = tr("exp_exported_at_short", { date: expAtStr });
      datesEl.appendChild(expAtSpan);
    }

    topRow.appendChild(titleEl);
    topRow.appendChild(datesEl);
    card.appendChild(topRow);

    // Средняя строка: doc_no + поставщик и/или имя файла (компактно)
    const metaRow = document.createElement("div");
    metaRow.className = "exp-batch-meta";

    const rawDoc = String(batch.doc_no || "").trim();
    if (rawDoc && !rawDoc.startsWith("NO-DOC-")) {
      const docPill = document.createElement("span");
      docPill.className = "exp-batch-doc-pill";
      docPill.textContent = `${tr("exp_doc_prefix")} ${rawDoc}`;
      metaRow.appendChild(docPill);
    }

    const metaParts = [];
    if (batch.supplier) metaParts.push(String(batch.supplier).trim());
    if (batch.file_name) metaParts.push(String(batch.file_name).trim());
    if (metaParts.length > 0) {
      const metaText = document.createElement("span");
      metaText.className = "exp-batch-meta-text hscroll-text";
      metaText.textContent = metaParts.join(" · ");
      metaText.title = metaParts.join(" · ");
      metaRow.appendChild(metaText);
    }

    if (metaRow.childNodes.length > 0) {
      card.appendChild(metaRow);
    }

    // Нижняя строка: счётчики и кнопки действий
    const footerRow = document.createElement("div");
    footerRow.className = "exp-batch-footer";

    const countsBox = document.createElement("div");
    countsBox.className = "exp-batch-counts";

    const mainCount = document.createElement("span");
    mainCount.className =
      activeTab === "exported"
        ? "exp-batch-count-main exp-batch-count-main--done"
        : "exp-batch-count-main";
    mainCount.textContent =
      activeTab === "pending"
        ? tr("exp_batch_pending_count", { count: Number(batch.pending_count) || 0 })
        : tr("exp_batch_exported_count", { count: Number(batch.exported_count) || 0 });
    countsBox.appendChild(mainCount);

    if (activeTab === "pending" && Number(batch.exported_count) > 0) {
      const subCount = document.createElement("span");
      subCount.className = "exp-batch-count-sub";
      subCount.textContent = tr("exp_batch_already_exported", {
        count: Number(batch.exported_count) || 0,
      });
      countsBox.appendChild(subCount);
    }

    const actionsBox = document.createElement("div");
    actionsBox.className = "exp-batch-actions";

    if (activeTab === "exported") {
      const revertBtn = document.createElement("button");
      revertBtn.type = "button";
      revertBtn.className = "exp-batch-btn-revert";
      revertBtn.textContent = tr("exp_btn_revert");
      revertBtn.addEventListener("click", async () => {
        const msg = tr("exp_revert_confirm", { doc: rawDoc });
        if (!confirm(msg)) return;
        await window.revertKaspiExportBatch(rawDoc);
      });
      actionsBox.appendChild(revertBtn);
    }

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className =
      activeTab === "exported"
        ? "exp-batch-btn-open exp-batch-btn-open--done"
        : "exp-batch-btn-open";
    openBtn.textContent = tr("exp_btn_open");
    openBtn.addEventListener("click", () => {
      window.handleCardSelectForExport(
        {
          mode: activeTab === "pending" ? "pending_batch" : "exported_batch",
          doc_no: batch.doc_no,
          hash: batch.template_hash,
          templateName: batch.template_name || tr("exp_unknown_template"),
          supplier: batch.supplier || "",
          fileName: batch.file_name || "",
          date: batch.date || "",
        },
        openBtn,
      );
    });
    actionsBox.appendChild(openBtn);

    footerRow.appendChild(countsBox);
    footerRow.appendChild(actionsBox);
    card.appendChild(footerRow);

    frag.appendChild(card);
  });

  container.appendChild(frag);
  if (typeof window.scheduleHScrollRefresh === "function") {
    window.scheduleHScrollRefresh(document.getElementById("export-modal"));
  }
};

// 1. Открытие модалки экспорта и загрузка партий по контракту Этапа 1
window.openExportModal = async function (options = {}) {
  // 🔥 ЖЕСТКИЙ СБРОС СТЕЙТА: Включаем режим ЭКСПОРТА KASPI 🔥
  window.isKaspiExportMode = true;
  window.parsedInvoiceData = [];
  window.kaspiExportItems = [];

  window.mapper2State = window.mapper2State || {};
  window.mapper2State.colMap = {};
  window.mapper2State.clearedKeys = {};
  window.mapper2State.smartRulesApplied = false;
  window.mapper2State.memorySplitsLoaded = false;
  window.mapper2State.appliedTemplateHash = null;
  window.mapper2State.isInitialStock = false;

  if (options && (options.tab === "pending" || options.tab === "exported")) {
    window.exportModalState.activeTab = options.tab;
  } else if (!options || !options.keepTab) {
    window.exportModalState.activeTab = "pending";
  }
  if (!options || !options.keepFilter) {
    window.exportModalState.selectedTemplateHash = "all";
  }

  const modal = document.getElementById("export-modal");
  const container = document.getElementById("exportCardsContainer");
  const btnArea = document.getElementById("exportActionButtons");
  const chipsEl = document.getElementById("exportTemplateChips");
  const fullCatBox = document.getElementById("exportFullCategoryBox");

  if (modal) modal.style.display = "flex";
  if (btnArea) btnArea.style.display = "none";
  if (container) container.textContent = "";
  if (chipsEl) chipsEl.style.display = "none";
  if (fullCatBox) fullCatBox.style.display = "none";

  const tr = getSheetPreviewTranslator();
  const textLoading = tr("loading_export_data");
  const textNetworkError = tr("export_network_error");

  if (typeof window.showLoading === "function") {
    window.showLoading(textLoading, "loading_export_data");
  }

  try {
    const url =
      typeof APPS_SCRIPT_URL !== "undefined"
        ? APPS_SCRIPT_URL
        : window.APPS_SCRIPT_URL;
    const response = await fetch(url, {
      method: "POST",
      body: JSON.stringify({
        action: "getPendingExportsBackend",
        api_key: CLIENT_API_KEY,
        session_token:
          typeof window.getSessionToken === "function"
            ? window.getSessionToken()
            : localStorage.getItem("session_token") || "",
      }),
    });
    const res = await response.json();
    if (res && res.error === "AUTH_EXPIRED") {
      if (typeof window.handleAuthExpired === "function") {
        window.handleAuthExpired(res.message);
      }
      return;
    }

    if (res && res.success) {
      window.exportModalState.pendingBatches = Array.isArray(res.pendingBatches)
        ? res.pendingBatches
        : [];
      window.exportModalState.exportedBatches = Array.isArray(res.exportedBatches)
        ? res.exportedBatches
        : [];
      window.exportModalState.templatesSummary = Array.isArray(res.templatesSummary)
        ? res.templatesSummary
        : [];
      window.exportModalState.kaspiAccounts = Array.isArray(res.kaspiAccounts)
        ? res.kaspiAccounts
        : [];
      window.renderExportModalView();
    } else if (container) {
      const errDiv = document.createElement("div");
      errDiv.className = "exp-empty-state";
      errDiv.textContent =
        (res && res.error) || tr("export_no_batches");
      container.appendChild(errDiv);
    }
  } catch (e) {
    console.error("Ошибка загрузки данных для экспорта:", e);
    if (container) {
      const errDiv = document.createElement("div");
      errDiv.className = "exp-empty-state";
      errDiv.style.color = "var(--accent-red)";
      errDiv.textContent = textNetworkError;
      container.appendChild(errDiv);
    }
  } finally {
    if (typeof window.hideLoading === "function") window.hideLoading();
    if (
      typeof applyLanguage === "function" &&
      typeof currentLang !== "undefined"
    ) {
      applyLanguage(currentLang);
    }
  }
};

window.closeExportModal = function () {
  window.isKaspiExportMode = false;
  window.currentExportContext = null;
  const modal = document.getElementById("export-modal");
  const btnArea = document.getElementById("exportActionButtons");
  const mapperArea = document.getElementById("exportMapperArea");

  if (modal) modal.style.display = "none";
  if (btnArea) btnArea.style.display = "none";
  if (mapperArea) mapperArea.style.display = "none";
};

// Вспомогательная строгая дедупликация очереди выгрузки Kaspi по kaspi_sku || barcode
// Отдает предпочтение наиболее полной и свежей записи по атрибутам, объединяя sourceRowIndexes всех дублей.
window.deduplicateKaspiExportItems = function (items, fallbackRowIndexes = []) {
  const safeItems = Array.isArray(items) ? items : [];
  const safeFallbackRows = Array.isArray(fallbackRowIndexes)
    ? fallbackRowIndexes
    : [];

  const cleanSkuVal = (val) => {
    const s = String(val || "").trim();
    const u = s.toUpperCase();
    return s && u !== "AUTO" && u !== "UNKNOWN" ? s : "";
  };

  const parseAttrs = (item) => {
    let base = {};
    try {
      const raw =
        item.attributes || item.kaspi_attributes || item.params || "{}";
      const parsed = typeof raw === "string" ? JSON.parse(raw || "{}") : raw;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        base = Object.assign({}, parsed);
        delete base._kaspi;
      }
    } catch (e) {}
    if (
      item._attributesObj &&
      typeof item._attributesObj === "object" &&
      !Array.isArray(item._attributesObj)
    ) {
      Object.keys(item._attributesObj).forEach((k) => {
        if (k === "_kaspi" || String(k).startsWith("_")) return;
        const v = item._attributesObj[k];
        if (v !== null && v !== undefined && String(v).trim() !== "") {
          base[k] = v;
        }
      });
    }
    return base;
  };

  const countNonEmpty = (obj) => {
    let cnt = 0;
    Object.keys(obj || {}).forEach((k) => {
      if (k === "_kaspi" || String(k).startsWith("_")) return;
      const v = obj[k];
      if (v !== null && v !== undefined && String(v).trim() !== "") cnt++;
    });
    return cnt;
  };

  const mergeAttrs = (baseObj, priorityObj) => {
    const out = {};
    Object.keys(baseObj || {}).forEach((k) => {
      if (k === "_kaspi" || String(k).startsWith("_")) return;
      const v = baseObj[k];
      if (v !== null && v !== undefined && String(v).trim() !== "") out[k] = v;
    });
    Object.keys(priorityObj || {}).forEach((k) => {
      if (k === "_kaspi" || String(k).startsWith("_")) return;
      const v = priorityObj[k];
      if (v !== null && v !== undefined && String(v).trim() !== "") out[k] = v;
    });
    return out;
  };

  const extractRowIndexes = (item, idx) => {
    const set = new Set();
    const sources = [].concat(
      Array.isArray(item.sourceRowIndexes) ? item.sourceRowIndexes : [],
      Array.isArray(item._sourceRowIndexes) ? item._sourceRowIndexes : [],
    );
    if (item.rowIndex !== undefined && item.rowIndex !== null) {
      sources.push(item.rowIndex);
    }
    if (sources.length === 0 && safeFallbackRows[idx] !== undefined) {
      sources.push(safeFallbackRows[idx]);
    }
    sources.forEach((r) => {
      const n = parseInt(r, 10);
      if (!isNaN(n) && n >= 3) set.add(n);
    });
    return Array.from(set);
  };

  const result = [];
  const bySkuKey = {};
  const allRowsSet = new Set();
  let mergedCount = 0;

  safeItems.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== "object") return;

    const item = Object.assign({}, rawItem);
    const cleanBc = cleanSkuVal(item.barcode || item.ean);
    const cleanKaspiSku = cleanSkuVal(item.kaspi_sku);
    const cleanPrimarySku =
      cleanSkuVal(item.primary_kaspi_sku) ||
      (typeof window.parseCleanSingleSku === "function"
        ? window.parseCleanSingleSku(cleanKaspiSku)
        : cleanKaspiSku);
    const skuMap =
      item.kaspi_sku_map && typeof item.kaspi_sku_map === "object"
        ? item.kaspi_sku_map
        : typeof window.parseKaspiSkuCell === "function"
          ? window.parseKaspiSkuCell(cleanKaspiSku)
          : { defaultSku: cleanKaspiSku, byCabinet: {}, allSkus: cleanKaspiSku ? [cleanKaspiSku] : [] };
    item.barcode = cleanBc;
    item.kaspi_sku = cleanKaspiSku;
    item.primary_kaspi_sku = cleanPrimarySku;
    item.kaspi_sku_map = skuMap;

    const rowIdxList = extractRowIndexes(item, idx);
    item.sourceRowIndexes = rowIdxList.slice();
    rowIdxList.forEach((r) => allRowsSet.add(r));

    const attrs = parseAttrs(item);
    const attrCount = countNonEmpty(attrs);
    item.attributes = JSON.stringify(attrs);

    const dedupKey = cleanPrimarySku || cleanBc;

    // Строки с пустым kaspi_sku и barcode не склеиваем между собой
    if (!dedupKey) {
      result.push(item);
      return;
    }

    if (!bySkuKey[dedupKey]) {
      bySkuKey[dedupKey] = {
        item: item,
        attrs: attrs,
        attrCount: attrCount,
      };
      result.push(item);
      return;
    }

    mergedCount++;
    const existingRef = bySkuKey[dedupKey];
    const existingItem = existingRef.item;

    const combinedRows = new Set(existingItem.sourceRowIndexes || []);
    rowIdxList.forEach((r) => combinedRows.add(r));
    existingItem.sourceRowIndexes = Array.from(combinedRows).sort(
      (a, b) => a - b,
    );

    const incomingWins = attrCount >= existingRef.attrCount;
    const mergedAttrObj = incomingWins
      ? mergeAttrs(existingRef.attrs, attrs)
      : mergeAttrs(attrs, existingRef.attrs);

    existingRef.attrs = mergedAttrObj;
    existingRef.attrCount = countNonEmpty(mergedAttrObj);
    existingItem.attributes = JSON.stringify(mergedAttrObj);
    if (existingItem._attributesObj || item._attributesObj) {
      existingItem._attributesObj = Object.assign({}, mergedAttrObj);
    }

    Object.keys(mergedAttrObj).forEach((k) => {
      if (
        incomingWins ||
        existingItem[k] === undefined ||
        existingItem[k] === "" ||
        existingItem[k] === null
      ) {
        if (
          ![
            "barcode",
            "kaspi_sku",
            "kaspi_sku_map",
            "primary_kaspi_sku",
            "current_qty",
            "rowIndex",
            "sourceRowIndexes",
            "_sourceRowIndexes",
            "attributes",
            "_attributesObj",
            "_exportSelected",
          ].includes(k)
        ) {
          existingItem[k] = mergedAttrObj[k];
        }
      }
    });

    const incPrice = Number(item.price || item.cost || 0);
    const curPrice = Number(existingItem.price || existingItem.cost || 0);

    if (incomingWins) {
      if (item.doc_no) existingItem.doc_no = item.doc_no;
      if (item.item_id) existingItem.item_id = item.item_id;
      if (item.id) existingItem.id = item.id;
      if (item.hash) existingItem.hash = item.hash;
      if (item.name) existingItem.name = item.name;
      if (item.item_name) existingItem.item_name = item.item_name;
      if (item.barcode) existingItem.barcode = item.barcode;
      if (item.kaspi_sku) existingItem.kaspi_sku = item.kaspi_sku;
      if (item.primary_kaspi_sku) existingItem.primary_kaspi_sku = item.primary_kaspi_sku;
      if (item.kaspi_sku_map) existingItem.kaspi_sku_map = item.kaspi_sku_map;
      if (item.current_qty !== undefined) existingItem.current_qty = item.current_qty;
      if (item.rowIndex !== undefined && item.rowIndex !== null) existingItem.rowIndex = item.rowIndex;
      if (incPrice > 0) {
        if (item.price !== undefined) existingItem.price = item.price;
        if (item.cost !== undefined) existingItem.cost = item.cost;
      }
      if (item.export_metadata) {
        existingItem.export_metadata = item.export_metadata;
      }
    } else {
      if (!existingItem.doc_no && item.doc_no) existingItem.doc_no = item.doc_no;
      if (!existingItem.hash && item.hash) existingItem.hash = item.hash;
      if (!existingItem.name && item.name) existingItem.name = item.name;
      if (!existingItem.item_name && item.item_name) {
        existingItem.item_name = item.item_name;
      }
      if (!existingItem.barcode && item.barcode) existingItem.barcode = item.barcode;
      if (!existingItem.kaspi_sku && item.kaspi_sku) existingItem.kaspi_sku = item.kaspi_sku;
      if (!existingItem.primary_kaspi_sku && item.primary_kaspi_sku) existingItem.primary_kaspi_sku = item.primary_kaspi_sku;
      if (!existingItem.kaspi_sku_map && item.kaspi_sku_map) existingItem.kaspi_sku_map = item.kaspi_sku_map;
      if (existingItem.current_qty === undefined && item.current_qty !== undefined) {
        existingItem.current_qty = item.current_qty;
      }
      if (!(curPrice > 0) && incPrice > 0) {
        if (item.price !== undefined) existingItem.price = item.price;
        if (item.cost !== undefined) existingItem.cost = item.cost;
      }
      if (!existingItem.export_metadata && item.export_metadata) {
        existingItem.export_metadata = item.export_metadata;
      }
    }
  });

  return {
    items: result,
    mergedCount: mergedCount,
    allRowIndexes: Array.from(allRowsSet).sort((a, b) => a - b),
  };
};

// 2. Обработка выбора партии / категории для выгрузки (контракт Этапа 1)
// Принимает объект { mode, doc_no, hash, templateName, supplier, fileName, date }
// или (для обратной совместимости) позиционные (hash, btnElement, isExported)
window.handleCardSelectForExport = async function (
  batchOrHash,
  btnElement,
  legacyIsExported = false,
) {
  const isObjArg =
    batchOrHash && typeof batchOrHash === "object" && !Array.isArray(batchOrHash);

  const reqMode = isObjArg
    ? String(batchOrHash.mode || "pending_batch").trim()
    : legacyIsExported
      ? "exported_batch"
      : "pending_batch";
  const reqDocNo = isObjArg ? String(batchOrHash.doc_no || "").trim() : "";
  const selectedHash = isObjArg
    ? String(batchOrHash.hash || "").trim()
    : String(batchOrHash || "").trim();
  const reqTemplateName = isObjArg
    ? String(batchOrHash.templateName || "").trim()
    : "";
  const reqSupplier = isObjArg ? String(batchOrHash.supplier || "").trim() : "";
  const reqFileName = isObjArg ? String(batchOrHash.fileName || "").trim() : "";
  const reqDate = isObjArg ? String(batchOrHash.date || "").trim() : "";

  window.currentExportHash = selectedHash;
  const btnArea = document.getElementById("exportActionButtons");

  if (!selectedHash) {
    if (btnArea) btnArea.style.display = "none";
    return;
  }

  window.currentExportContext = {
    mode: reqMode,
    doc_no: reqMode === "full_template" ? "" : reqDocNo,
    hash: selectedHash,
    templateName: reqTemplateName,
    supplier: reqSupplier,
    fileName: reqFileName,
    date: reqDate,
  };
  window._exportPreviewSearch = "";
  window._exportOnlyInStock = true;
  window._previewOnlyOutOfDict = false;

  const allCards = document.querySelectorAll(".export-card");
  allCards.forEach((card) => card.classList.remove("is-selected"));
  if (btnElement) {
    const selectedCard = btnElement.closest(".export-card");
    if (selectedCard) selectedCard.classList.add("is-selected");
  }

  if (typeof window.showLoading === "function") {
    window.showLoading(null, "kaspi_loading");
  }

  try {
    const url =
      typeof APPS_SCRIPT_URL !== "undefined"
        ? APPS_SCRIPT_URL
        : window.APPS_SCRIPT_URL;

    const payload = {
      action: "getKaspiExportItemsBackend",
      api_key: CLIENT_API_KEY,
      session_token:
        typeof window.getSessionToken === "function"
          ? window.getSessionToken()
          : localStorage.getItem("session_token") || "",
      mode: reqMode,
      doc_no: reqMode === "full_template" ? "" : reqDocNo,
      hash: selectedHash,
      onlyInStock: false,
    };

    const response = await fetch(url, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const text = await response.text();

    let res;
    try {
      res = JSON.parse(text);
    } catch (e) {
      console.error("Сервер вернул не JSON:", text);
      throw new Error("Server error: " + text.substring(0, 150));
    }
    if (res && res.error === "AUTH_EXPIRED") {
      if (typeof window.handleAuthExpired === "function") {
        window.handleAuthExpired(res.message);
      }
      return;
    }

    if (
      res &&
      res.success &&
      res.templateBase64 &&
      res.items &&
      res.items.length > 0
    ) {
      window.currentExportContext.templateName =
        res.templateName ||
        window.currentExportContext.templateName ||
        (res.templateConfig && res.templateConfig.templateName) ||
        "";

      // 1. Расшифровка Base64
      try {
        let base64Data = res.templateBase64;
        if (base64Data.includes(",")) base64Data = base64Data.split(",")[1];
        base64Data = base64Data.replace(/[^A-Za-z0-9+/=]/g, "");
        while (base64Data.length % 4 !== 0) base64Data += "=";

        const binaryString = window.atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        window.rawKaspiTemplateBuffer = bytes.buffer;
      } catch (decodeErr) {
        console.error("Ошибка очистки Base64:", decodeErr);
        const trDec = getSheetPreviewTranslator();
        throw new Error(trDec("kaspi_tpl_parse_err"));
      }

      // 2. === НАШ ЦИКЛ ЭКСПОРТА (С ЗАЩИТНОЙ ДЕДУПЛИКАЦИЕЙ ПО SKU/BARCODE) ===
      const dedupedExport = window.deduplicateKaspiExportItems(
        res.items,
        res.rowIndexes,
      );
      window.kaspiExportItems = dedupedExport.items;
      window.kaspiExportConfig = res.templateConfig;
      window.currentTemplateData = res.templateConfig;
      window.kaspiExportRowIndexes =
        dedupedExport.allRowIndexes.length > 0
          ? dedupedExport.allRowIndexes
          : Array.isArray(res.rowIndexes)
            ? res.rowIndexes
            : [];
      window.kaspiTargetSheetName = res.templateConfig.targetSheetName || null;

      // Включаем флаг экспорта (отключит оприходование)
      window.isKaspiExportMode = true;
      if (typeof window.syncIncomeModalHeader === "function") {
        window.syncIncomeModalHeader(true);
      }

      const exportModal = document.getElementById("export-modal");
      if (exportModal) exportModal.style.display = "none";

      function showParents(elementId) {
        const FLEX_IDS = new Set([
          "income-modal",
          "incomeModalCard",
          "tab-import",
          "mapper2Area",
          "invoicePreviewArea",
        ]);
        const tabNew = document.getElementById("tab-new-product");
        if (tabNew) tabNew.style.display = "none";

        let el = document.getElementById(elementId);
        while (el && el.tagName !== "BODY") {
          const isFlexTarget =
            FLEX_IDS.has(el.id) ||
            el.classList.contains("income-modal-card") ||
            el.classList.contains("income-modal-overlay");
          if (
            window.getComputedStyle(el).display === "none" ||
            el.style.display === "none" ||
            (isFlexTarget && el.style.display !== "flex")
          ) {
            el.style.display = isFlexTarget ? "flex" : "block";
          }
          el = el.parentElement;
        }
      }

      // === ВИРТУАЛЬНАЯ РАСПАКОВКА ===
      const parsedExportMetaCache = new Map();
      const getParsedItemExportMeta = (rawMetaStr) => {
        const str = String(rawMetaStr || "").trim();
        if (!str) return null;
        if (parsedExportMetaCache.has(str)) return parsedExportMetaCache.get(str);
        let parsed = null;
        try {
          parsed = JSON.parse(str);
        } catch (_) {}
        parsedExportMetaCache.set(str, parsed);
        return parsed;
      };

      const trExpName = getSheetPreviewTranslator();

      window.parsedInvoiceData = window.kaspiExportItems.map((dbItem) => {
        let attrs = {};
        try {
          let rawAttr =
            dbItem.attributes ||
            dbItem.kaspi_attributes ||
            dbItem.params ||
            "{}";
          attrs = typeof rawAttr === "string" ? JSON.parse(rawAttr) : rawAttr;
          if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) {
            attrs = {};
          } else {
            attrs = Object.assign({}, attrs);
            delete attrs._kaspi;
          }
        } catch (e) {
          attrs = {};
        }

        const flatItem = Object.assign({}, dbItem, {
          item_name:
            dbItem.item_name ||
            dbItem.name ||
            dbItem.title ||
            trExpName("inc_unnamed_item"),
          item_id: dbItem.item_id || dbItem.id || dbItem.sku || "AUTO",
          qty:
            Number(dbItem.qty) ||
            Number(dbItem.quantity) ||
            Number(dbItem.available_qty) ||
            0,
          current_qty:
            Number(
              dbItem.current_qty !== undefined
                ? dbItem.current_qty
                : dbItem.qty,
            ) || 0,
          cost:
            Number(dbItem.cost) ||
            Number(dbItem.price) ||
            Number(dbItem.price_in) ||
            Number(dbItem.buy_price) ||
            0,
          barcode: String(dbItem.barcode || dbItem.ean || "").trim(),
          kaspi_sku: String(dbItem.kaspi_sku || "").trim(),
          primary_kaspi_sku: String(
            dbItem.primary_kaspi_sku ||
              (typeof window.parseCleanSingleSku === "function"
                ? window.parseCleanSingleSku(dbItem.kaspi_sku)
                : ""),
          ).trim(),
          kaspi_sku_map:
            dbItem.kaspi_sku_map && typeof dbItem.kaspi_sku_map === "object"
              ? dbItem.kaspi_sku_map
              : typeof window.parseKaspiSkuCell === "function"
                ? window.parseKaspiSkuCell(dbItem.kaspi_sku)
                : { defaultSku: "", byCabinet: {}, allSkus: [] },
          rowIndex: dbItem.rowIndex !== undefined ? dbItem.rowIndex : null,
          sourceRowIndexes: Array.isArray(dbItem.sourceRowIndexes)
            ? dbItem.sourceRowIndexes.slice()
            : [],
          _exportSelected: true,
        });

        for (const [key, value] of Object.entries(attrs)) {
          if (key === "_kaspi" || String(key).startsWith("_")) continue;
          if (flatItem[key] === undefined) {
            flatItem[key] = value;
          }
        }

        const itemMeta = getParsedItemExportMeta(
          dbItem.export_metadata || res.export_metadata || "",
        );
        if (itemMeta && Array.isArray(itemMeta.saved_raw_sources)) {
          const restoredRawSources = findSavedRawSourcesForDbItem(
            itemMeta.saved_raw_sources,
            flatItem,
            attrs,
          );
          if (restoredRawSources && restoredRawSources.length > 0) {
            flatItem.rawSourceByKey = { __raw_sources__: restoredRawSources };
            dbItem.rawSourceByKey = { __raw_sources__: restoredRawSources };
          }
        }

        flatItem.attributes = JSON.stringify(attrs);
        return flatItem;
      });

      // Удаляем системную колонку attributes и служебные поля для Маппера
      const EXCLUDED_EXPORT_HEADERS = new Set([
        "attributes",
        "kaspi_attributes",
        "params",
        "sourcerowindexes",
        "_sourcerowindexes",
        "rowindex",
        "kaspi_sku",
        "kaspi_sku_map",
        "primary_kaspi_sku",
        "current_qty",
        "_exportselected",
        "_kaspi",
        "doc_no",
        "export_metadata",
        "hash",
        "item_hash",
        "supplier",
        "raw_logistics",
        "rawsourcebykey",
        "__raw_sources__",
        "staff_id",
        "category",
        "title",
        "file_code",
      ]);
      const allHeaders = new Set();
      window.parsedInvoiceData.forEach((item) => {
        Object.keys(item).forEach((k) => {
          const lk = String(k || "").trim().toLowerCase();
          if (lk && !lk.startsWith("_") && !EXCLUDED_EXPORT_HEADERS.has(lk)) {
            allHeaders.add(k);
          }
        });
      });
      const extractedHeaders = Array.from(allHeaders);

      // ПАРСИМ СОХРАНЕННЫЕ МЕТАДАННЫЕ ИЗ БАЗЫ (ТВОЯ ПАМЯТЬ КНОПОК)
      let savedMeta = {};
      const itemWithMeta = window.kaspiExportItems.find(
        (it) => it && it.export_metadata,
      );
      const rawMetaSource =
        (itemWithMeta && itemWithMeta.export_metadata) ||
        res.export_metadata ||
        "";
      if (rawMetaSource) {
        try {
          savedMeta = JSON.parse(rawMetaSource);
        } catch (e) {
          console.error("Ошибка парсинга export_metadata", e);
        }
      }

      window.mapper2State = Object.assign(
        {
          colMap: {},
          dictValues: {},
          splitRules: {},
          clearedKeys: {},
          smartRulesApplied: false,
          memorySplitsLoaded: false,
          appliedTemplateHash: null,
          invoiceHeaders: extractedHeaders,
          invoiceRows: window.parsedInvoiceData.map((item) =>
            extractedHeaders.map((h) => item[h]),
          ),
        },
        res.templateConfig || {},
      );

      // ЖЕСТКО ВОССТАНАВЛИВАЕМ СПЛИТТЕРЫ И СЛОВАРИ ПОВЕРХ ШАБЛОНА
      if (savedMeta.saved_complex_params) {
        if (savedMeta.saved_complex_params.splitRules) {
          window.mapper2State.splitRules =
            savedMeta.saved_complex_params.splitRules;
        }
        if (savedMeta.saved_complex_params.dictValues) {
          window.mapper2State.dictValues =
            savedMeta.saved_complex_params.dictValues;
        }
      }
      if (savedMeta.saved_mapping) {
        window.mapper2State.colMap = Object.assign(
          {},
          savedMeta.saved_mapping,
          window.mapper2State.colMap,
        );
      }

      window.kaspiComplexParamsState = {
        splitRules: window.mapper2State.splitRules || {},
        dictValues: window.mapper2State.dictValues || {},
      };

      // === ВОССТАНОВЛЕНИЕ ЗАГОЛОВКОВ ===
      window.mapper2State.supplier =
        reqSupplier ||
        (res.batch_meta && res.batch_meta.supplier) ||
        window.currentExportContext.templateName ||
        "Kaspi";
      let origDoc =
        reqMode === "full_template"
          ? trExpName("exp_full_cat_doc_label")
          : reqDocNo ||
            (res.items && res.items[0] && (res.items[0].doc_no || res.items[0].invoice_no || res.items[0].document_id)) ||
            window.currentExportContext.templateName ||
            "";
      window.mapper2State.docNo = origDoc;

      if (res.templateConfig && res.templateConfig.systemKeys) {
        window.mapper2State.sysToHumanMap = {};
        for (let i = 0; i < res.templateConfig.systemKeys.length; i++) {
          const sKey = res.templateConfig.systemKeys[i];
          const hName = res.templateConfig.humanNames[i];
          if (sKey && hName) window.mapper2State.sysToHumanMap[sKey] = hName;
        }
        window.GLOBAL_KASPI_DICT = window.mapper2State.sysToHumanMap;
      }
      // =========================================================

      const step1 = document.getElementById("uploadStepArea");
      const step2 = document.getElementById("mapper2Area");
      const step3 = document.getElementById("invoicePreviewArea");

      if (step1) step1.style.display = "none";

      if (!res.templateConfig) res.templateConfig = {};
      if (!res.templateConfig.mapping) res.templateConfig.mapping = {};

      // 0. Очищаем colMap перед пересборкой по распакованным колонкам из БД
      window.mapper2State.colMap = {};
      res.templateConfig.mapping = {};

      // 1. Универсальная привязка ВСЕХ параметров по extractedHeaders (не дублируем humanName и sysKey в colMap)
      extractedHeaders.forEach((header, idx) => {
        res.templateConfig.mapping[header] = header;

        let mappedToSysKey = false;
        if (res.templateConfig.humanNames && res.templateConfig.systemKeys) {
          let humanIdx = res.templateConfig.humanNames.indexOf(header);
          if (humanIdx !== -1) {
            let sysKey = res.templateConfig.systemKeys[humanIdx];
            if (sysKey && sysKey !== "merchant_sku") {
              window.mapper2State.colMap[sysKey] = idx;
              mappedToSysKey = true;
            }
          }
        }

        if (!mappedToSysKey) {
          window.mapper2State.colMap[header] = idx;
        }
      });

      // 2. Восстанавливаем сплиттеры и dictValues; не затираем сохранённые индивидуальные значения из БД старым глобальным dictValues
      if (savedMeta.saved_complex_params) {
        const restoredSplitRules =
          savedMeta.saved_complex_params.splitRules || {};
        const rawRestoredDict = savedMeta.saved_complex_params.dictValues || {};
        const restoredDictValues = {};
        Object.keys(rawRestoredDict).forEach((dKey) => {
          const val = rawRestoredDict[dKey];
          if (typeof val === "string" && val.trim() !== "") {
            restoredDictValues[dKey] = val.trim();
          }
        });

        Object.keys(restoredDictValues).forEach((dKey) => {
          const mappedIdx = window.mapper2State.colMap[dKey];
          if (mappedIdx !== undefined && mappedIdx >= 0) {
            const headerName = extractedHeaders[mappedIdx];
            const hasDbValues = window.parsedInvoiceData.some(
              (it) =>
                it &&
                it[headerName] !== undefined &&
                it[headerName] !== null &&
                String(it[headerName]).trim() !== "",
            );
            if (hasDbValues) {
              delete restoredDictValues[dKey];
            }
          }
        });

        res.templateConfig.splitRules = restoredSplitRules;
        res.templateConfig.dictValues = restoredDictValues;
        window.mapper2State.splitRules = restoredSplitRules;
        window.mapper2State.dictValues = restoredDictValues;
        window.kaspiComplexParamsState = {
          splitRules: restoredSplitRules,
          dictValues: restoredDictValues,
        };
      }

      // 3. Жестко привязываем базовые поля
      const baseFieldsMap = {
        name: ["item_name", "name", "title", "Наименование", "Название"],
        item_id: ["item_id", "id", "sku"],
        price: ["cost", "price", "price_in", "Цена"],
        qty: ["qty", "quantity", "Количество"],
        barcode: ["barcode", "ean", "Штрихкод"],
        brand: ["brand", "Бренд"],
      };

      Object.keys(baseFieldsMap).forEach((targetKey) => {
        let possibleNames = baseFieldsMap[targetKey];
        for (let pName of possibleNames) {
          let idx = extractedHeaders.indexOf(pName);
          if (idx !== -1) {
            res.templateConfig.mapping[targetKey] = targetKey;
            window.mapper2State.colMap[targetKey] = idx;
            break;
          }
        }
      });

      // 4. Глубокая очистка цен и количества
      let priceIdx = window.mapper2State.colMap["price"];
      let qtyIdx = window.mapper2State.colMap["qty"];
      let priceKey = extractedHeaders[priceIdx];
      let qtyKey = extractedHeaders[qtyIdx];

      window.parsedInvoiceData.forEach((item) => {
        if (priceKey) {
          let cleanPrice = String(item[priceKey] || "")
            .replace(/\s/g, "")
            .replace(/,/g, ".")
            .replace(/[^\d.-]/g, "");
          item[priceKey] = cleanPrice === "" ? 0 : Number(cleanPrice);
        }
        if (qtyKey) {
          let cleanQty = String(item[qtyKey] || "")
            .replace(/\s/g, "")
            .replace(/,/g, ".")
            .replace(/[^\d.-]/g, "");
          item[qtyKey] = cleanQty === "" ? 0 : Number(cleanQty);
        }
        if (!item.rawSourceByKey && String(item.raw_logistics || "").trim()) {
          const splitHeaders = Object.keys(
            window.mapper2State.splitRules || {},
          ).filter((k) => k !== "__anchors__" && k !== "__rel__");
          item.rawSourceByKey = {
            __raw_logistics__: {
              header: splitHeaders.length === 1 ? splitHeaders[0] : "",
              value: String(item.raw_logistics).replace(/\s+/g, " ").trim(),
            },
          };
        }
      });

      window.mapper2State.invoiceRows = window.parsedInvoiceData.map((item) =>
        extractedHeaders.map((h) => item[h]),
      );

      // === Рендерим маппер с готовыми данными ===
      window.renderMapper2Cards(res.templateConfig);

      const exportBtnArea = document.getElementById("exportActionButtons");

      // Маршрутизация:
      // pending_batch -> #mapper2Area (Шаг 2)
      // exported_batch и full_template -> сразу #invoicePreviewArea
      if (reqMode === "exported_batch" || reqMode === "full_template") {
        if (step2) step2.style.display = "none";
        if (step3) step3.style.display = "flex";
        showParents("invoicePreviewArea");
        if (typeof window.resetMapper2ModalLayout === "function") {
          window.resetMapper2ModalLayout({ resetScroll: true });
        }
        window.renderPreviewTable();
      } else {
        if (step3) step3.style.display = "none";
        if (exportBtnArea) exportBtnArea.style.display = "none";
        if (step2) step2.style.display = "flex";
        showParents("mapper2Area");
        if (typeof window.resetMapper2ModalLayout === "function") {
          window.resetMapper2ModalLayout({ resetScroll: true });
        }
      }
    } else {
      const trExp = getSheetPreviewTranslator();
      const err = res.error || trExp("kaspi_export_no_items");
      window.showKaspiNotice(trExp("kaspi_export_server_err") + err, {
        type: "error",
      });
      if (btnArea) btnArea.style.display = "none";
    }
  } catch (e) {
    console.error("Полная ошибка загрузки данных партии:", e);
    const trExp = getSheetPreviewTranslator();
    window.showKaspiNotice(trExp("kaspi_export_critical_err") + e.message, {
      type: "error",
    });
  } finally {
    if (typeof window.hideLoading === "function") window.hideLoading();
  }
};

window.askCategoryName = function (defaultText, options = {}) {
  return new Promise((resolve) => {
    const modal = document.getElementById("custom-prompt-modal");
    const input = document.getElementById("custom-prompt-input");
    const btnOk = document.getElementById("custom-prompt-ok");
    const btnCancel = document.getElementById("custom-prompt-cancel");
    const logBlock = document.getElementById("custom-prompt-logistics-block");
    const logSelect = document.getElementById("custom-prompt-logistics-select");
    const logHint = document.getElementById("custom-prompt-logistics-hint");

    const showLogistics = Boolean(options && options.showLogistics);
    const suggestedBlock = String((options && options.suggestedBlock) || "").trim();

    // Сбрасываем старые обработчики кликов, чтобы они не дублировались
    btnOk.onclick = null;
    btnCancel.onclick = null;
    input.onkeydown = null;

    // Вставляем дефолтное название (имя файла)
    input.value = defaultText || "";

    // Блок группы логистики показывается ТОЛЬКО в сценарии загрузки/настройки шаблона Kaspi
    if (logBlock) {
      if (showLogistics) {
        logBlock.style.display = "block";
        if (logSelect && typeof window.populateLogisticsSelect === "function") {
          window.populateLogisticsSelect(logSelect, suggestedBlock);
        }
        if (logHint) {
          logHint.style.display = suggestedBlock ? "block" : "none";
        }
      } else {
        logBlock.style.display = "none";
        if (logHint) logHint.style.display = "none";
      }
    }

    if (typeof window.applyLanguage === "function") {
      window.applyLanguage(
        typeof currentLang !== "undefined" ? currentLang : "ru",
      );
    }

    modal.style.display = "flex";

    // Задержка 100мс нужна, чтобы iOS Safari успел отрендерить окно перед фокусом
    setTimeout(() => {
      input.focus();
      input.select(); // Тот самый магический метод выделения текста!
    }, 100);

    const closeModal = (confirmed) => {
      modal.style.display = "none";
      // Обязательно скрываем блок логистики при закрытии модалки
      if (logBlock) logBlock.style.display = "none";
      if (logHint) logHint.style.display = "none";

      if (!confirmed) {
        resolve(null);
        return;
      }

      const cleanName = input.value.trim();
      if (!cleanName) {
        resolve(null);
        return;
      }

      if (showLogistics) {
        resolve({
          categoryName: cleanName,
          logisticsBlock: logSelect ? String(logSelect.value || "").trim() : "",
        });
      } else {
        resolve(cleanName);
      }
    };

    btnOk.onclick = () => closeModal(true);
    btnCancel.onclick = () => closeModal(false);

    // Позволяем нажать Enter на клавиатуре вместо кнопки ОК
    input.onkeydown = (e) => {
      if (e.key === "Enter") closeModal(true);
    };
  });
};

// Функция отправки шаблона Kaspi на сервер
async function saveKaspiTemplateBackend(categoryName, buffer, headersObj) {
  // 1. Конвертируем сырой ArrayBuffer в строку Base64
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64Data = window.btoa(binary);

  // 2. Формируем пакет данных (Ключи строго синхронизированы с Code.gs)
  const payload = {
    action: "saveKaspiTemplate",
    api_key: typeof CLIENT_API_KEY !== "undefined" ? CLIENT_API_KEY : "",
    category: categoryName,
    headersJson: JSON.stringify(headersObj), // <-- ИСПРАВЛЕНО: теперь ключи совпадают
    fileBase64: base64Data,
  };

  // 3. Отправляем через шлюз
  const response = await window.smartFetch(APPS_SCRIPT_URL, payload, null, 1);

  if (!response || !response.success) {
    throw new Error(
      response
        ? response.error || response.message
        : "Сервер не ответил при сохранении шаблона",
    );
  }

  return response;
}

// Обработка загрузки файла шаблона Kaspi
window.handleTemplateUpload = async function (event) {
  const file = event.target.files[0];
  if (!file) return;

  const fileInput = document.getElementById("templateFileInput");
  const fileNameSpan = document.getElementById("templateFileName");
  const modal = document.getElementById("newTemplateModal");
  if (modal) modal.style.display = "none";

  if (typeof window.showLoading === "function") {
    window.showLoading(
      typeof translations !== "undefined" && translations[currentLang]
        ? translations[currentLang].msg_analyze_template
        : "Анализ шаблона...",
    );
  }

  if (fileNameSpan) {
    fileNameSpan.removeAttribute("data-i18n");
    fileNameSpan.innerText = `⏳ Анализ шаблона...`;
    fileNameSpan.style.color = "var(--accent-blue)";
  }
  if (fileInput) fileInput.disabled = true;

  setTimeout(() => {
    const reader = new FileReader();
    reader.onload = async function (e) {
      try {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(e.target.result);

        const getSafeText = (cell) => {
          if (!cell || cell.value === null || cell.value === undefined)
            return "";
          if (typeof cell.value === "object") {
            if (cell.value.richText)
              return cell.value.richText
                .map((rt) => rt.text)
                .join("")
                .trim();
            if (cell.value.result !== undefined)
              return String(cell.value.result).trim();
          }
          return String(cell.value).trim();
        };

        let targetSheet = workbook.worksheets.find(
          (s) => s.name.toLowerCase() === "attributes",
        );
        if (!targetSheet)
          targetSheet =
            workbook.worksheets.length > 1
              ? workbook.worksheets[1]
              : workbook.worksheets[0];
        window.kaspiTargetSheetName = targetSheet.name;

        const jsonData = [];
        targetSheet.eachRow((row, rowNumber) => {
          if (rowNumber > 20) return;
          let rowData = [];
          const maxCols =
            targetSheet.columnCount > 0 ? targetSheet.columnCount : 100;
          for (let i = 1; i <= maxCols; i++) {
            rowData.push(getSafeText(row.getCell(i)));
          }
          jsonData.push(rowData);
        });

        let requirements = [],
          systemKeys = [],
          humanNames = [];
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
          if (typeof window.hideLoading === "function") window.hideLoading();
          const trTpl = getSheetPreviewTranslator();
          window.showKaspiNotice(trTpl("kaspi_tpl_parse_err"), {
            type: "error",
          });
          if (fileNameSpan) {
            fileNameSpan.innerText = "📄 Загрузить пустой шаблон (.xml, .xlsx)";
            fileNameSpan.style.color = "var(--text-main)";
          }
          return;
        }

        while (humanNames.length > 0 && !humanNames[humanNames.length - 1])
          humanNames.pop();
        while (systemKeys.length > 0 && !systemKeys[systemKeys.length - 1])
          systemKeys.pop();
        while (requirements.length > 0 && !requirements[requirements.length - 1])
          requirements.pop();

        const hashData = new TextEncoder().encode(systemKeys.join("|"));
        const hashBuffer = await crypto.subtle.digest("SHA-256", hashData);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const templateHash =
          "hash_" +
          hashArray
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("")
            .substring(0, 12);

        // === ПРОВЕРКА ДУБЛИКАТА ПО ХЭШУ ДО ВВОДА КАТЕГОРИИ ===
        if (
          !window.kaspiTemplatesLoaded &&
          typeof window.loadKaspiTemplatesFromServer === "function"
        ) {
          try {
            await window.loadKaspiTemplatesFromServer(true);
          } catch (e) {}
        }

        const templateSelect = document.getElementById("kaspiTemplateSelect");
        let existingByHashName = "";

        if (Array.isArray(window.kaspiTemplatesList)) {
          const dupItem = window.kaspiTemplatesList.find(
            (item) => item && item.hash && item.hash === templateHash,
          );
          if (dupItem && dupItem.name) existingByHashName = dupItem.name;
        }

        if (!existingByHashName && templateSelect) {
          const dupOpt = Array.from(templateSelect.options).find(
            (opt) =>
              !opt.disabled &&
              opt.value !== "" &&
              opt.value !== "new_template" &&
              (opt.getAttribute("data-hash") === templateHash ||
                opt.value === templateHash),
          );
          if (dupOpt) {
            existingByHashName = (
              dupOpt.getAttribute("data-name") ||
              dupOpt.text ||
              ""
            ).trim();
          }
        }

        if (existingByHashName) {
          if (typeof window.hideLoading === "function") window.hideLoading();
          if (fileInput) fileInput.value = "";
          if (fileNameSpan) {
            fileNameSpan.innerText = "📄 Загрузить пустой шаблон (.xml, .xlsx)";
            fileNameSpan.style.color = "var(--text-main)";
          }
          const trDup = getSheetPreviewTranslator();
          const dupMsg = trDup("kaspi_tpl_dup_exists_hint").replace(
            "{name}",
            existingByHashName,
          );
          window.showKaspiNotice(dupMsg, { type: "warning" });
          return;
        }

        window.rawKaspiTemplateBuffer = e.target.result;

        let valuesData = [];
        let valuesSheet = workbook.worksheets.find(
          (s) =>
            s.name.toLowerCase() === "values" ||
            s.name.toLowerCase() === "value" ||
            s.name.toLowerCase() === "значения",
        );
        if (valuesSheet) {
          valuesSheet.eachRow((row) => {
            let rData = [];
            const maxCols =
              valuesSheet.columnCount > 0 ? valuesSheet.columnCount : 50;
            for (let i = 1; i <= maxCols; i++) {
              rData.push(getSafeText(row.getCell(i)));
            }
            valuesData.push(rData);
          });
        }

        if (typeof window.hideLoading === "function") window.hideLoading();

        const defaultCategory = file.name
          .replace(".xlsx", "")
          .replace(".xls", "")
          .replace(".xlsm", "")
          .trim();

        const kaspiTemplateCategory =
          typeof window.extractKaspiTemplateCategory === "function"
            ? window.extractKaspiTemplateCategory(valuesData)
            : "";
        const suggestedLogisticsBlock =
          typeof window.suggestLogisticsBlock === "function"
            ? window.suggestLogisticsBlock(
                kaspiTemplateCategory,
                defaultCategory,
              )
            : "";

        const promptResult = await window.askCategoryName(defaultCategory, {
          showLogistics: true,
          suggestedBlock: suggestedLogisticsBlock,
        });

        let categoryName =
          promptResult && typeof promptResult === "object"
            ? promptResult.categoryName
            : promptResult;
        const chosenLogisticsBlock =
          promptResult && typeof promptResult === "object"
            ? String(promptResult.logisticsBlock || "").trim()
            : suggestedLogisticsBlock;

        if (!categoryName) {
          if (fileInput) fileInput.value = "";
          if (fileNameSpan) {
            fileNameSpan.innerText = "Загрузка отменена";
            fileNameSpan.style.color = "var(--text-main)";
          }
          return;
        }

        // Проверяем совпадение имени категории с уже загруженными шаблонами
        const normalizedCatName = categoryName.trim().toLowerCase();
        let nameExists = false;
        if (Array.isArray(window.kaspiTemplatesList)) {
          nameExists = window.kaspiTemplatesList.some(
            (item) =>
              item &&
              String(item.name || "")
                .trim()
                .toLowerCase() === normalizedCatName,
          );
        }
        if (!nameExists && templateSelect) {
          nameExists = Array.from(templateSelect.options).some((opt) => {
            if (opt.disabled || !opt.value || opt.value === "new_template") {
              return false;
            }
            const optName = (
              opt.getAttribute("data-name") ||
              opt.text ||
              ""
            )
              .trim()
              .toLowerCase();
            return optName === normalizedCatName;
          });
        }

        if (nameExists) {
          if (fileInput) fileInput.value = "";
          if (fileNameSpan) {
            fileNameSpan.innerText = "📄 Загрузить пустой шаблон (.xml, .xlsx)";
            fileNameSpan.style.color = "var(--text-main)";
          }
          const trNameDup = getSheetPreviewTranslator();
          window.showKaspiNotice(trNameDup("kaspi_dup_error"), {
            type: "warning",
          });
          return;
        }

        let isDuplicate = false;

        if (typeof window.showLoading === "function")
          window.showLoading("Сохранение...");
        if (fileNameSpan) {
          fileNameSpan.innerText = `⏳ Сохранение...`;
          fileNameSpan.style.color = "var(--accent-blue)";
        }

        let dictionary = {};
        if (valuesData.length > 0) {
          const headersRow = valuesData[0];
          headersRow.forEach((header, colIndex) => {
            if (!header) return;
            let colName = String(header).trim();
            let colValues = [];
            for (let i = 1; i < valuesData.length; i++) {
              let cellValue = valuesData[i][colIndex];
              if (
                cellValue !== undefined &&
                cellValue !== null &&
                cellValue !== ""
              ) {
                colValues.push(String(cellValue).trim());
              }
            }
            let uniqueValues = [...new Set(colValues)];
            if (uniqueValues.length > 0) {
              dictionary[colName] = uniqueValues;
            }
          });
        }

        const extractedHeaders = {
          templateHash: templateHash,
          humanNames: humanNames,
          systemKeys: systemKeys,
          requirements: requirements,
          dictionary: dictionary,
          kaspiCategory: kaspiTemplateCategory,
        };

        let binary = "";
        const bytes = new Uint8Array(e.target.result);
        const len = bytes.byteLength;
        for (let i = 0; i < len; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const base64String = window.btoa(binary);

        const payload = {
          action: "saveKaspiTemplate",
          api_key:
            typeof CLIENT_API_KEY !== "undefined"
              ? CLIENT_API_KEY
              : window.CLIENT_API_KEY || "",
          category: categoryName,
          headersJson: JSON.stringify(extractedHeaders),
          fileBase64: base64String,
          logisticsBlock: chosenLogisticsBlock,
        };

        const res = await window.smartFetch(
          typeof APPS_SCRIPT_URL !== "undefined"
            ? APPS_SCRIPT_URL
            : window.APPS_SCRIPT_URL || "",
          payload,
        );

        if (res && res.success) {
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
          try {
            localStorage.removeItem("kaspiTemplatesCache");
          } catch (e) {}

          if (Array.isArray(window.kaspiTemplatesList)) {
            const idx = window.kaspiTemplatesList.findIndex(
              (item) =>
                item.name === categoryName || item.hash === templateHash,
            );
            const entry = {
              name: categoryName,
              hash: templateHash,
              logisticsBlock: chosenLogisticsBlock || "",
            };
            if (idx !== -1) window.kaspiTemplatesList[idx] = entry;
            else window.kaspiTemplatesList.push(entry);
          }

          if (templateSelect) {
            if (!isDuplicate) {
              const newOption = document.createElement("option");
              newOption.value = templateHash;
              newOption.text = categoryName;
              newOption.setAttribute("data-hash", templateHash);
              newOption.setAttribute("data-name", categoryName);
              if (chosenLogisticsBlock) {
                newOption.setAttribute("data-logistics", chosenLogisticsBlock);
              }
              templateSelect.appendChild(newOption);
            }
            templateSelect.value = templateHash;
          }

          if (typeof window.renderKaspiManagerList === "function") {
            window.renderKaspiManagerList(false);
          }

          // Разблокируем загрузку накладной Excel в ветке приемки (не открывая кнопки экспорта)
          if (typeof window.setUploadButtonState === "function") {
            window.setUploadButtonState(
              true,
              "inc_upload_excel",
              "Загрузите файл Excel",
              "📁",
            );
          }
        } else {
          if (res && res.error === "kaspi_dup_hash") {
            const trSrvDup = getSheetPreviewTranslator();
            const srvDupMsg = trSrvDup("kaspi_tpl_dup_exists_hint").replace(
              "{name}",
              res.existingName || "",
            );
            window.showKaspiNotice(srvDupMsg, { type: "warning" });
            if (fileNameSpan) {
              fileNameSpan.innerText = "📄 Загрузить пустой шаблон (.xml, .xlsx)";
              fileNameSpan.style.color = "var(--text-main)";
            }
            return;
          }
          throw new Error(res ? res.error : "Пустой ответ от сервера");
        }

        if (fileNameSpan) {
          fileNameSpan.innerText = `✅ Шаблон готов (${categoryName})`;
          fileNameSpan.style.color = "var(--accent-green)";
        }
      } catch (err) {
        console.error(err);
        const trTpl = getSheetPreviewTranslator();
        window.showKaspiNotice(trTpl("kaspi_file_read_err") + err.message, {
          type: "error",
        });
        if (fileNameSpan) {
          fileNameSpan.innerText = "📄 Загрузить пустой шаблон (.xml, .xlsx)";
          fileNameSpan.style.color = "var(--text-main)";
        }
      } finally {
        if (fileInput) {
          fileInput.disabled = false;
          fileInput.value = "";
        }
        if (typeof window.hideLoading === "function") window.hideLoading();
      }
    };
    reader.readAsArrayBuffer(file);
  }, 50);
};

// 1. ОТРИСОВКА ИНТЕРФЕЙСА (Берет переводы из глобальной базы)
function renderMapperUI(
  systemKeys,
  humanNames,
  valuesData,
  requirements,
  dynamicKeys,
) {
  const mapperArea = document.getElementById("exportMapperArea");
  mapperArea.innerHTML = "";

  // 1. Базовые системные поля (Оставляем как есть, с переводами)
  const internalFields = [
    { id: "", name: t("opt_skip", "-- Не выгружать --") },
    { id: "barcode", name: t("f_barcode", "Штрихкод / SKU") },
    { id: "name", name: t("f_name", "Название") },
    { id: "price", name: t("f_price", "Цена") },
    { id: "qty", name: t("f_qty", "Остаток партии") },
    { id: "weight", name: t("f_weight", "Вес, кг") },
    { id: "volume", name: t("f_volume", "Объем, м3") },
  ];

  // 2. Очищаем атрибуты БД от дубликатов системных полей
  if (dynamicKeys && Array.isArray(dynamicKeys) && dynamicKeys.length > 0) {
    // Черный список ключей из БД, которые мы скрываем, чтобы не дублировать
    const ignoredKeys = [
      "штрихкод",
      "наименование",
      "код товара",
      "кол-во",
      "базовая цена",
      "цена со скидкой",
      "объем (cbm)",
      "вес (кг)",
      "цена",
      "артикул поставщика",
    ];

    dynamicKeys.forEach((key) => {
      if (!ignoredKeys.includes(key.toLowerCase().trim())) {
        internalFields.push({ id: `json_${key}`, name: `${key} (из БД)` });
      }
    });
  }

  // Переменная для отслеживания уже занятых полей (чтобы решить проблему двух колонок "Вес")
  const usedAutoValues = new Set();

  let html = `<h4 style="margin-bottom: 10px; color: var(--text-muted); font-size: 13px;" data-i18n="map_title">${t("map_title", "СОПОСТАВЛЕНИЕ КОЛОНОК:")}</h4>`;

  for (let i = 0; i < humanNames.length; i++) {
    const sysKey = systemKeys[i];
    const humName = humanNames[i];

    if (!humName && !sysKey) continue;

    const safeHumName = humName || "Без названия";
    const cleanColNameForData = safeHumName.replace(/"/g, "&quot;");

    const reqText =
      requirements && requirements[i]
        ? String(requirements[i]).toLowerCase()
        : "";
    const isRequired =
      reqText.includes("обязательн") && !reqText.includes("необязательн");
    const reqAsterisk = isRequired
      ? '<span style="color: #ef4444; margin-left: 4px;">*</span>'
      : "";
    const borderStyle = isRequired
      ? "border-left: 4px solid #ef4444;"
      : "border-left: 4px solid var(--accent-blue, #3b82f6);";

    let allUniqueValues = [];
    if (valuesData && valuesData.length > 0 && humName) {
      for (let row of valuesData) {
        if (row[humName] && !allUniqueValues.includes(row[humName])) {
          allUniqueValues.push(row[humName]);
        }
      }
    }
    window.kaspiDicts[i] = allUniqueValues;

    let examplesHtml = "";
    if (allUniqueValues.length > 0) {
      const examples = allUniqueValues.slice(0, 3);
      let examplesText = examples.join("<br>");
      if (allUniqueValues.length > 3) {
        examplesText += '<br><span style="color:#888;">...</span>';
      }
      examplesHtml = `<div style="font-size: 11px; color: var(--accent-blue); margin-top: 6px; white-space: normal; line-height: 1.4;"><i>${examplesText}</i></div>`;
    }

    // Запрашиваем переводы для групп и кнопок
    let optionsHtml = `<optgroup label="${t("grp_db", "Поля из базы данных")}">`;
    optionsHtml += internalFields
      .map((f) => `<option value="${f.id}">${f.name}</option>`)
      .join("");
    optionsHtml += `</optgroup>`;

    if (allUniqueValues.length > 0) {
      optionsHtml += `<optgroup label="${t("grp_kaspi", "Справочник Каспи")}">`;
      if (allUniqueValues.length <= 50) {
        optionsHtml += allUniqueValues
          .map((val) => `<option value="static_${val}">📌 ${val}</option>`)
          .join("");
      } else {
        optionsHtml += `<option value="open_dict">🔍 ${t("opt_search", "Найти в справочнике")} (${allUniqueValues.length})...</option>`;
      }
      optionsHtml += `</optgroup>`;
    } else {
      optionsHtml += `<optgroup label="${t("grp_custom", "Свое значение")}">`;
      optionsHtml += `<option value="custom_input">✏️ ${t("opt_manual", "Ввести вручную...")}</option>`;
      optionsHtml += `</optgroup>`;
    }

    // === УМНЫЙ АВТОМАППИНГ ===
    const sys = (sysKey || "").toLowerCase();
    const hum = (humName || "").toLowerCase();
    let autoSelectValue = "";

    // 1. Жесткие правила
    if (sys === "merchant_sku" || hum.includes("артикул"))
      autoSelectValue = "barcode";
    else if (sys === "name" || hum.includes("название"))
      autoSelectValue = "name";
    else if (sys === "price" || hum.includes("цена")) autoSelectValue = "price";
    else if (sys === "brand" || hum.includes("бренд"))
      autoSelectValue = "json_Бренд";

    // 2. Мягкий поиск
    if (!autoSelectValue && dynamicKeys && dynamicKeys.length > 0) {
      for (let k of dynamicKeys) {
        const lowerK = k.toLowerCase();
        if (hum.includes(lowerK) || sys.includes(lowerK)) {
          autoSelectValue = `json_${k}`;
          break;
        }
      }
    }

    // 3. ЗАЩИТА: Если мы уже привязали это значение выше, сбрасываем его (решает проблему двух полей "Вес")
    if (autoSelectValue) {
      if (usedAutoValues.has(autoSelectValue)) {
        autoSelectValue = "";
      } else {
        usedAutoValues.add(autoSelectValue);
      }
    }

    // Внедряем автовыбор прямо в HTML
    let finalOptionsHtml = optionsHtml;
    if (autoSelectValue) {
      finalOptionsHtml = finalOptionsHtml.replace(
        `value="${autoSelectValue}"`,
        `value="${autoSelectValue}" selected`,
      );
    }
    // =========================

    html += `
        <div class="mapper-row" style="display: flex; gap: 10px; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; padding: 10px 10px 10px 6px; background: var(--bg-panel); border: 1px solid var(--border-light); ${borderStyle} border-radius: 6px; transition: background 0.2s ease;">
            <div style="flex: 1; overflow-x: auto; white-space: nowrap; -webkit-overflow-scrolling: touch; padding-bottom: 4px; margin-top: 4px;">
                <div style="font-size: 13px; font-weight: bold;">${safeHumName}${reqAsterisk}</div>
                <div style="font-size: 11px; color: var(--text-muted);">${sysKey || "-"}</div>
                ${examplesHtml}
            </div>
            <div style="flex-shrink: 0; width: 140px;">
                <select class="mapper-select" data-col-index="${i}" data-sys-key="${sysKey}" data-col-name="${cleanColNameForData}" onchange="handleSelectChange(this)" style="width: 100%; padding: 6px; background: var(--bg-body); color: var(--text-main); border: 1px solid var(--border-main); border-radius: 4px; font-size: 13px; outline: none;">
                    ${finalOptionsHtml}
                </select>
            </div>
        </div>
        `;
  }

  mapperArea.innerHTML = html;
  mapperArea.style.display = "flex";
  document.getElementById("generateExportBtn").style.display = "block";

  // === ИМИТАЦИЯ КЛИКА ДЛЯ ОБНОВЛЕНИЯ ЦВЕТОВ ===
  setTimeout(() => {
    const selects = mapperArea.querySelectorAll(".mapper-select");
    selects.forEach((select) => {
      // Если поле было выбрано автоматически, прогоняем его через вашу функцию смены цвета
      if (select.value !== "" && typeof handleSelectChange === "function") {
        handleSelectChange(select);
      }
    });
  }, 50); // Небольшая задержка, чтобы DOM успел отрисоваться
}

// 2. ДИСПЕТЧЕР КЛИКОВ (Новая функция для надежной обработки действий)
function handleSelectChange(selectElem) {
  const val = selectElem.value;
  const colIndex = selectElem.getAttribute("data-col-index");
  const colName = selectElem.getAttribute("data-col-name");

  // Если выбрали открытие модалки
  if (val === "open_dict") {
    selectElem.value = ""; // Сбрасываем значение селекта
    openDictionaryModal(colIndex, colName); // Открываем модалку
  }
  // Если выбрали системный ручной ввод
  else if (val === "custom_input") {
    selectElem.value = "";
    const customVal = prompt(`Введите значение для поля "${colName}":`);
    if (customVal && customVal.trim() !== "") {
      const valId = `static_${customVal.trim()}`;
      let opt = document.createElement("option");
      opt.value = valId;
      opt.innerHTML = `✏️ ${customVal.trim()}`;
      opt.style.background = "#fefce8";
      opt.style.color = "#854d0e";
      selectElem.appendChild(opt);
      selectElem.value = valId;
    }
  }

  // В самом конце всегда обновляем цвета и блокировки
  updateSelectStates();
}

// 3. КОНТРОЛЬ ЦВЕТОВ И БЛОКИРОВОК (Очищенная функция)
function updateSelectStates() {
  const selects = document.querySelectorAll(".mapper-select");
  const selectedValues = Array.from(selects)
    .map((s) => s.value)
    .filter((v) => v !== "" && !v.startsWith("static_"));

  selects.forEach((select) => {
    const row = select.closest(".mapper-row");
    row.style.background =
      select.value !== "" ? "rgba(40, 167, 69, 0.15)" : "var(--bg-panel)";

    Array.from(select.options).forEach((opt) => {
      if (
        opt.value === "" ||
        opt.value.startsWith("static_") ||
        opt.value === "open_dict" ||
        opt.value === "custom_input"
      ) {
        opt.disabled = false;
      } else if (
        selectedValues.includes(opt.value) &&
        select.value !== opt.value
      ) {
        opt.disabled = true;
      } else {
        opt.disabled = false;
      }
    });
  });
}

function toggleDropdown() {
  const list = document.getElementById("dropdownList");
  const header = document.getElementById("dropdownHeader");
  list.classList.toggle("show");
  header.classList.toggle("active");
}

function syncCurrencyDisplayUI(value) {
  const normalized = String(value || "").trim().toUpperCase();
  if (!normalized) return;

  const selectedCodeEl = document.getElementById("dropdownSelectedCode");
  if (selectedCodeEl) selectedCodeEl.textContent = normalized;

  const items = document.querySelectorAll(".currency-minimal-item");
  items.forEach((item) => {
    item.classList.toggle(
      "selected",
      String(item.textContent || "").trim().toUpperCase() === normalized,
    );
  });

  const headerSpan = document.getElementById("dynamicCurrencySpan");
  if (headerSpan) headerSpan.textContent = normalized;
}

function selectCurrency(value) {
  const normalized = String(value || "").trim().toUpperCase();
  if (!normalized) return;

  const currencyEl = document.getElementById("invoiceCurrency");
  if (currencyEl) {
    const canSet =
      currencyEl.tagName !== "SELECT" ||
      Array.from(currencyEl.options || []).some(
        (opt) => String(opt.value || "").trim().toUpperCase() === normalized,
      );
    if (!canSet) return;
    currencyEl.value = normalized;
    currencyEl.dispatchEvent(new Event("change", { bubbles: true }));
  }

  syncCurrencyDisplayUI(normalized);

  const listEl = document.getElementById("dropdownList");
  if (listEl) listEl.classList.remove("show");
  const headerEl = document.getElementById("dropdownHeader");
  if (headerEl) headerEl.classList.remove("active");
}
window.selectCurrency = selectCurrency;

// Глобальный объект для хранения словарей Каспи
window.kaspiDicts = {};

window.checkMapperReadiness = function () {
  const st = window.mapper2State || {};
  const cm = st.colMap || {};
  const dv = st.dictValues || {};
  const hasStrDv = (k) => typeof dv[k] === "string" && dv[k].trim() !== "";

  const hasQty = cm["qty"] !== undefined || hasStrDv("qty");
  const hasPrice =
    cm["price"] !== undefined ||
    cm["cost"] !== undefined ||
    hasStrDv("price") ||
    hasStrDv("cost");
  const hasName =
    cm["name"] !== undefined ||
    cm["model"] !== undefined ||
    hasStrDv("name") ||
    hasStrDv("model");

  const btn = document.getElementById("applyMapper2Btn");
  if (btn) {
    if (hasQty && hasPrice && hasName) {
      btn.style.backgroundColor = "var(--accent-green, #2ecc71)";
      btn.style.color = "#000";
      btn.style.opacity = "1";
      btn.style.pointerEvents = "auto";
    } else {
      btn.style.backgroundColor = "";
      btn.style.opacity = "0.5";
      btn.style.pointerEvents = "none";
    }
  }
};

// =========================================================================
// ЭТАП 3Б: МОДАЛКА ИМПОРТА ПРАЙС-ЛИСТА KASPI (3-ВКЛАДОЧНАЯ СВЕРКА + .XLSX)
// =========================================================================
(function initKaspiPriceImportModule() {
  const CUSTOM_CAT_SENTINEL = "__CUSTOM_CATEGORY__";

  window.kaspiPriceImportState = {
    step: 1,
    accounts: [],
    categories: [],
    items: [],
    selectedCabinetId: "1",
    fileName: "",
    rawRows: [],
    ppColumns: [],
    hasPPCols: false,
    cabinetPPCol: "",
    hideOutOfSale: false,
    activeTab: "found",
    searchQuery: "",
    defaultNewCategory: "",
    customNewCategory: "",
    reconciled: [],
    pickerRowUid: null,
    lastSyncResult: null,
    didMutateCatalog: false,
    didMutateExportList: false,
  };

  function trKpi(key, params) {
    const tr = getSheetPreviewTranslator();
    return tr(key, params);
  }

  function normSkuKey(val) {
    return String(val === null || val === undefined ? "" : val)
      .trim()
      .toLowerCase();
  }

  function parseKaspiPriceNum(val) {
    if (typeof val === "number") return Number.isFinite(val) ? val : 0;
    const cleaned = String(val === null || val === undefined ? "" : val)
      .replace(/[\u00A0\s]/g, "")
      .replace(/[^\d.,-]/g, "")
      .replace(",", ".");
    const n = parseFloat(cleaned);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  function isTruthyPPValue(val) {
    const s = String(val === null || val === undefined ? "" : val)
      .trim()
      .toLowerCase();
    return s === "yes" || s === "да" || s === "иә" || s === "true" || s === "1";
  }

  function detectCabinetPPCol(account, availablePPCols) {
    if (!account || !Array.isArray(availablePPCols) || availablePPCols.length === 0) {
      return "";
    }
    const storeId = String(account.store_id || "").trim();
    if (!storeId) return "";
    const tailMatch = storeId.match(/(?:^|[_-])(pp\d+)$/i) || storeId.match(/(pp\d+)/i);
    if (!tailMatch) return "";
    const candidate = tailMatch[1].toUpperCase();
    return availablePPCols.includes(candidate) ? candidate : "";
  }

  function getSelectedAccountObj() {
    const st = window.kaspiPriceImportState;
    return (
      st.accounts.find((a) => String(a.cabinet_id) === String(st.selectedCabinetId)) ||
      st.accounts[0] ||
      {
        cabinet_id: "1",
        name: trKpi("kpi_cabinet_default"),
        merchant_id: "",
        store_id: "",
        status: "active",
      }
    );
  }

  function formatAccountOptionLabel(acc) {
    const cabId = String(acc.cabinet_id || "1").trim();
    const baseName = String(acc.name || "").trim() || trKpi("kpi_cabinet_default");
    let label = `${baseName} (#${cabId})`;
    const storeId = String(acc.store_id || "").trim();
    if (storeId) label += ` · ${storeId}`;
    const isActive = String(acc.status || "").trim().toLowerCase() === "active";
    if (!isActive) label += ` (${trKpi("kpi_cabinet_inactive")})`;
    return label;
  }

  // --- Утилиты нормализации и защиты размеров для клиентской сверки ---
  const GENERIC_STOP_WORDS = new Set([
    "шина",
    "шины",
    "автошина",
    "автошины",
    "покрышка",
    "покрышки",
    "резина",
    "летняя",
    "летние",
    "зимняя",
    "зимние",
    "всесезонная",
    "всесезонные",
    "шипованная",
    "шипованные",
    "фрикционная",
    "диск",
    "диски",
    "литой",
    "литые",
    "штампованный",
    "штампованные",
    "колесный",
    "колесные",
    "tire",
    "tyre",
    "wheel",
    "rim",
  ]);

  function extractSizeSignature(text) {
    const str = String(text || "");
    const rawMatches = [];
    const sizes = [];

    // 1. Стандартный шинный размер: 205/55 R16, 205/55R16, 205/55/16, 315/80 R22.5, 205/55 ZR17
    const tireRegex =
      /(?:^|[^\d])(\d{3})\s*[\/\\xх×-]\s*(\d{2,3})\s*(?:z?r|\/|-|\s+)?\s*r?\s*(\d{2}(?:[.,]\d)?)(?:\s*c)?(?=$|[^\d])/gi;
    let m;
    while ((m = tireRegex.exec(str)) !== null) {
      const w = parseInt(m[1], 10);
      const p = parseInt(m[2], 10);
      const d = String(m[3]).replace(",", ".");
      const dNum = parseFloat(d);
      if (w >= 115 && w <= 455 && p >= 25 && p <= 100 && dNum >= 10 && dNum <= 30) {
        sizes.push(`${w}/${p}r${d}`);
        rawMatches.push(m[0]);
      }
    }

    // 2. Полнопрофильные / грузовые шины без высоты профиля: 185 R14C, 11R22.5, 10.00R20, 7.50 R16
    if (sizes.length === 0) {
      const fullProfRegex =
        /(?:^|[^\d])(\d{1,3}(?:[.,]\d{1,2})?)\s*r\s*(\d{2}(?:[.,]\d)?)(?:\s*c)?(?=$|[^\d])/gi;
      while ((m = fullProfRegex.exec(str)) !== null) {
        const wRaw = String(m[1]).replace(",", ".");
        const d = String(m[2]).replace(",", ".");
        const dNum = parseFloat(d);
        if (dNum >= 12 && dNum <= 30) {
          sizes.push(`${wRaw}r${d}`);
          rawMatches.push(m[0]);
        }
      }
    }

    // 3. Размеры дисков: 6.5x16 / 7Jx17 + сверловка 5x114.3
    if (sizes.length === 0) {
      const rimDimRegex =
        /(?:^|[^\d])(\d{1,2}(?:[.,]\d{1,2})?)\s*j?\s*[xх×*]\s*(\d{2})(?=$|[^\d])/gi;
      const pcdRegex =
        /(?:^|[^\d])([4568])\s*[xх×*]\s*(\d{2,3}(?:[.,]\d)?)(?=$|[^\d])/gi;
      let rimDim = "";
      let pcd = "";
      while ((m = rimDimRegex.exec(str)) !== null) {
        const wNum = parseFloat(String(m[1]).replace(",", "."));
        const dNum = parseInt(m[2], 10);
        if (wNum >= 4 && wNum <= 14 && dNum >= 12 && dNum <= 26) {
          rimDim = `${wNum}x${dNum}`;
          rawMatches.push(m[0]);
          break;
        }
      }
      while ((m = pcdRegex.exec(str)) !== null) {
        const bolts = parseInt(m[1], 10);
        const dia = parseFloat(String(m[2]).replace(",", "."));
        if (dia >= 98 && dia <= 205) {
          pcd = `${bolts}x${dia}`;
          rawMatches.push(m[0]);
          break;
        }
      }
      if (rimDim || pcd) {
        sizes.push([rimDim, pcd].filter(Boolean).join("|"));
      }
    }

    return {
      primary: sizes[0] || "",
      all: sizes,
      rawMatches: rawMatches,
    };
  }

  function compactAlphaNum(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^a-zа-я0-9]/gi, "");
  }

  function stripSizeMatches(text, rawMatches) {
    let out = String(text || "");
    if (Array.isArray(rawMatches)) {
      rawMatches.forEach((rm) => {
        if (rm) out = out.split(rm).join(" ");
      });
    }
    return out;
  }

  function tokenizeCore(text) {
    const raw = String(text || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^a-zа-я0-9]+/gi, " ")
      .trim();
    if (!raw) return [];
    const tokens = raw.split(/\s+/).filter(Boolean);
    const filtered = tokens.filter((tok) => !GENERIC_STOP_WORDS.has(tok));
    return filtered.length > 0 ? filtered : tokens;
  }

  function buildNormalizedSignature(fullName, explicitBrand) {
    const brandRaw = String(explicitBrand || "").trim();
    const brandCompact = compactAlphaNum(brandRaw);
    const combinedRaw = [brandRaw, String(fullName || "").trim()].filter(Boolean).join(" ");
    const sizeInfo = extractSizeSignature(combinedRaw);
    const withoutSizeName = stripSizeMatches(fullName || "", sizeInfo.rawMatches);
    const nameTokens = tokenizeCore(withoutSizeName);
    const brandTokens = tokenizeCore(brandRaw);

    // Полный набор токенов без дублей бренда
    const allTokens = [];
    const seen = new Set();
    brandTokens.concat(nameTokens).forEach((tok) => {
      if (!seen.has(tok)) {
        seen.add(tok);
        allTokens.push(tok);
      }
    });

    // Склейка бренд + модель без пробелов/дефисов (без повторного префикса бренда)
    const nameCompactNoSize = compactAlphaNum(nameTokens.join(""));
    const fullCompactNoSize =
      brandCompact && !nameCompactNoSize.includes(brandCompact)
        ? brandCompact + nameCompactNoSize
        : nameCompactNoSize || brandCompact;

    // Модель без бренда (для проверки при разном порядке слов)
    let modelOnlyCompact = nameCompactNoSize;
    if (brandCompact && modelOnlyCompact.includes(brandCompact)) {
      modelOnlyCompact = modelOnlyCompact.replace(brandCompact, "");
    }
    const modelTokens = nameTokens.filter(
      (tok) => !brandTokens.includes(tok),
    );

    return {
      brandCompact: brandCompact,
      sizePrimary: sizeInfo.primary,
      fullCompactNoSize: fullCompactNoSize,
      modelOnlyCompact: modelOnlyCompact,
      allTokens: allTokens,
      modelTokens: modelTokens.length > 0 ? modelTokens : nameTokens,
    };
  }

  function checkCabinetSkuConflict(dbItem, cabinetId, newSku, allCabIds, primaryCabId) {
    const parsed =
      dbItem.kaspi_sku_parsed && typeof dbItem.kaspi_sku_parsed === "object"
        ? dbItem.kaspi_sku_parsed
        : typeof window.parseKaspiSkuCell === "function"
          ? window.parseKaspiSkuCell(dbItem.kaspi_sku)
          : { defaultSku: String(dbItem.kaspi_sku || "").trim(), byCabinet: {}, allSkus: [] };

    const normNew = normSkuKey(newSku);
    const cab = String(cabinetId || "").trim();
    const byCab = parsed.byCabinet || {};
    const byCabKeys = Object.keys(byCab);

    if (cab && byCab[cab]) {
      if (normSkuKey(byCab[cab]) !== normNew) {
        return { isConflict: true, existingSku: String(byCab[cab]).trim() };
      }
      return { isConflict: false, existingSku: "" };
    }

    if (byCabKeys.length === 0 && parsed.defaultSku) {
      if (normSkuKey(parsed.defaultSku) !== normNew) {
        // Конфликт при единственном кабинете ИЛИ при совпадении с первым/основным кабинетом
        const isSingleCabinet = !Array.isArray(allCabIds) || allCabIds.length <= 1;
        if (isSingleCabinet || !cab || cab === String(primaryCabId || "")) {
          return { isConflict: true, existingSku: String(parsed.defaultSku).trim() };
        }
      }
    }

    return { isConflict: false, existingSku: "" };
  }

  function isRowActiveForSale(rawRow) {
    const st = window.kaspiPriceImportState;
    if (!st.hasPPCols || !rawRow.ppMap) return true;
    if (st.cabinetPPCol && rawRow.ppMap[st.cabinetPPCol]) {
      return Boolean(rawRow.ppMap[st.cabinetPPCol].isYes);
    }
    return Boolean(rawRow.isActiveAny);
  }

  function reconcileKaspiPriceRows() {
    const st = window.kaspiPriceImportState;
    const cabinetId = String(st.selectedCabinetId || "1").trim();
    const activeAccounts = st.accounts.filter(
      (a) => String(a.status || "").trim().toLowerCase() === "active",
    );
    const effectiveAccounts = activeAccounts.length > 0 ? activeAccounts : st.accounts;
    const allCabIds = effectiveAccounts
      .map((a) => String(a.cabinet_id || "").trim())
      .filter(Boolean);
    const primaryCabId = allCabIds[0] || "1";

    // Индексируем каталог POS
    const dbPrepared = (st.items || []).map((item) => {
      const parsedSku =
        item.kaspi_sku_parsed && typeof item.kaspi_sku_parsed === "object"
          ? item.kaspi_sku_parsed
          : typeof window.parseKaspiSkuCell === "function"
            ? window.parseKaspiSkuCell(item.kaspi_sku)
            : { defaultSku: String(item.kaspi_sku || "").trim(), byCabinet: {}, allSkus: [] };

      return {
        item: item,
        normId: normSkuKey(item.item_id),
        normBarcode: normSkuKey(item.barcode),
        parsedSku: parsedSku,
        sig: buildNormalizedSignature(item.name, item.brand),
      };
    });

    const byBarcodeMap = new Map();
    const byItemIdMap = new Map();
    dbPrepared.forEach((entry) => {
      if (entry.normBarcode && !byBarcodeMap.has(entry.normBarcode)) {
        byBarcodeMap.set(entry.normBarcode, entry);
      }
      if (entry.normId && !byItemIdMap.has(entry.normId)) {
        byItemIdMap.set(entry.normId, entry);
      }
    });

    const claimedItemIds = new Set();

    st.reconciled = (st.rawRows || []).map((row, idx) => {
      const normSku = normSkuKey(row.sku);
      const rowSig = buildNormalizedSignature(row.model, row.brand);
      const uid = `kpi_${idx}_${normSku}`;

      // 1. ПРИОРИТЕТ 1: Уже привязан к этому кабинету
      let alreadyLinkedEntry = null;
      for (let i = 0; i < dbPrepared.length; i++) {
        const entry = dbPrepared[i];
        const byCab = entry.parsedSku.byCabinet || {};
        const cabSku = byCab[cabinetId];
        if (cabSku && normSkuKey(cabSku) === normSku) {
          alreadyLinkedEntry = entry;
          break;
        }
        if (
          !cabSku &&
          entry.parsedSku.defaultSku &&
          normSkuKey(entry.parsedSku.defaultSku) === normSku
        ) {
          alreadyLinkedEntry = entry;
          break;
        }
      }

      if (alreadyLinkedEntry) {
        claimedItemIds.add(alreadyLinkedEntry.normId);
        return {
          uid: uid,
          row: row,
          tab: "found",
          status: "already_linked",
          matchedItem: alreadyLinkedEntry.item,
          conflictSku: "",
          checked: false,
          locked: true,
        };
      }

      // 2. ПРИОРИТЕТ 2: Точное совпадение (barcode === sku, item_id === sku, или 100% нормализованные токены)
      let exactEntry = null;
      if (normSku && byBarcodeMap.has(normSku)) {
        exactEntry = byBarcodeMap.get(normSku);
      } else if (normSku && byItemIdMap.has(normSku)) {
        exactEntry = byItemIdMap.get(normSku);
      }

      if (!exactEntry && rowSig.fullCompactNoSize) {
        for (let i = 0; i < dbPrepared.length; i++) {
          const entry = dbPrepared[i];
          const dbSig = entry.sig;

          // Защита размеров: если оба размера распознаны и различаются — НИКОГДА не связывать!
          if (rowSig.sizePrimary && dbSig.sizePrimary && rowSig.sizePrimary !== dbSig.sizePrimary) {
            continue;
          }
          // Если у одного есть размер шины/диска, а у другого вообще нет — не считаем 100% точным
          if ((rowSig.sizePrimary && !dbSig.sizePrimary) || (!rowSig.sizePrimary && dbSig.sizePrimary)) {
            continue;
          }

          // Вариант А: полная склейка бренд+модель 100% совпадает (Ecogreen66 == Ecogreen 66)
          if (
            dbSig.fullCompactNoSize &&
            rowSig.fullCompactNoSize === dbSig.fullCompactNoSize
          ) {
            exactEntry = entry;
            break;
          }

          // Вариант Б: бренд совпадает (или содержится в названии БД) + модель без пробелов/дефисов 100% совпадает
          const brandMatched =
            rowSig.brandCompact &&
            rowSig.brandCompact.length >= 2 &&
            (dbSig.brandCompact === rowSig.brandCompact ||
              dbSig.fullCompactNoSize.includes(rowSig.brandCompact));

          if (brandMatched) {
            const dbModelClean = dbSig.fullCompactNoSize.replace(rowSig.brandCompact, "");
            const rowModelClean = rowSig.modelOnlyCompact || rowSig.fullCompactNoSize.replace(rowSig.brandCompact, "");
            if (dbModelClean && rowModelClean && dbModelClean === rowModelClean) {
              exactEntry = entry;
              break;
            }
          }

          // Вариант В: 100% совпадение отсортированных токенов (при разном порядке слов)
          if (
            rowSig.allTokens.length >= 2 &&
            rowSig.allTokens.length === dbSig.allTokens.length
          ) {
            const aSorted = rowSig.allTokens.slice().sort().join("|");
            const bSorted = dbSig.allTokens.slice().sort().join("|");
            if (aSorted === bSorted) {
              exactEntry = entry;
              break;
            }
          }
        }
      }

      if (exactEntry) {
        const conflict = checkCabinetSkuConflict(
          exactEntry.item,
          cabinetId,
          row.sku,
          allCabIds,
          primaryCabId,
        );
        if (conflict.isConflict) {
          return {
            uid: uid,
            row: row,
            tab: "similar",
            status: "conflict",
            matchedItem: exactEntry.item,
            conflictSku: conflict.existingSku,
            checked: false,
            locked: false,
          };
        }
        if (claimedItemIds.has(exactEntry.normId)) {
          return {
            uid: uid,
            row: row,
            tab: "similar",
            status: "dup_target",
            matchedItem: exactEntry.item,
            conflictSku: "",
            checked: false,
            locked: false,
          };
        }
        claimedItemIds.add(exactEntry.normId);
        return {
          uid: uid,
          row: row,
          tab: "found",
          status: "exact",
          matchedItem: exactEntry.item,
          conflictSku: "",
          checked: true,
          locked: false,
        };
      }

      // 3. ПРИОРИТЕТ 3: Похожие / Конфликты (нечёткое совпадение с жёсткой защитой размеров)
      let bestCandidate = null;
      let bestScore = 0;

      for (let i = 0; i < dbPrepared.length; i++) {
        const entry = dbPrepared[i];
        const dbSig = entry.sig;

        // СТРОГАЯ ЗАЩИТА РАЗМЕРОВ: разные размеры НИКОГДА не связывать!
        if (rowSig.sizePrimary && dbSig.sizePrimary && rowSig.sizePrimary !== dbSig.sizePrimary) {
          continue;
        }

        const sizeMatched = Boolean(
          rowSig.sizePrimary &&
            dbSig.sizePrimary &&
            rowSig.sizePrimary === dbSig.sizePrimary,
        );
        const oneSidedSize = Boolean(
          (rowSig.sizePrimary && !dbSig.sizePrimary) ||
            (!rowSig.sizePrimary && dbSig.sizePrimary),
        );

        const brandMatched = Boolean(
          rowSig.brandCompact &&
            rowSig.brandCompact.length >= 2 &&
            (dbSig.brandCompact === rowSig.brandCompact ||
              dbSig.fullCompactNoSize.includes(rowSig.brandCompact)),
        );

        // Считаем пересечение токенов модели
        const dbTokSet = new Set(dbSig.allTokens);
        const rowModelToks = rowSig.modelTokens;
        let commonModelToks = 0;
        rowModelToks.forEach((t) => {
          if (dbTokSet.has(t)) commonModelToks++;
        });

        const unionSize = new Set(rowSig.allTokens.concat(dbSig.allTokens)).size || 1;
        let commonAllToks = 0;
        rowSig.allTokens.forEach((t) => {
          if (dbTokSet.has(t)) commonAllToks++;
        });
        const jaccard = commonAllToks / unionSize;

        // Проверка вхождения склеенной модели (Ecogreen66 внутри Ecogreen66XL)
        const rowMC = rowSig.modelOnlyCompact || rowSig.fullCompactNoSize;
        const dbMC = dbSig.modelOnlyCompact || dbSig.fullCompactNoSize;
        const compactSubMatch = Boolean(
          rowMC.length >= 4 &&
            dbMC.length >= 4 &&
            (dbMC.includes(rowMC) || rowMC.includes(dbMC)),
        );

        let score = 0;
        if (sizeMatched && brandMatched && (commonModelToks >= 1 || compactSubMatch)) {
          score = 0.72 + Math.min(0.25, jaccard * 0.25) + (compactSubMatch ? 0.08 : 0);
        } else if (sizeMatched && (compactSubMatch || jaccard >= 0.45)) {
          score = 0.62 + Math.min(0.25, jaccard * 0.25);
        } else if (!oneSidedSize && brandMatched && (compactSubMatch || jaccard >= 0.45)) {
          score = 0.58 + Math.min(0.28, jaccard * 0.28);
        } else if (!oneSidedSize && jaccard >= 0.6 && commonAllToks >= 2) {
          score = 0.55 + Math.min(0.3, jaccard * 0.3);
        }

        if (score > bestScore) {
          bestScore = score;
          bestCandidate = entry;
        }
      }

      if (bestCandidate && bestScore >= 0.55) {
        const conflict = checkCabinetSkuConflict(
          bestCandidate.item,
          cabinetId,
          row.sku,
          allCabIds,
          primaryCabId,
        );
        return {
          uid: uid,
          row: row,
          tab: "similar",
          status: conflict.isConflict ? "conflict" : "similar",
          matchedItem: bestCandidate.item,
          conflictSku: conflict.existingSku,
          checked: false,
          locked: false,
        };
      }

      // 4. ПРИОРИТЕТ 4: Нет в базе POS
      return {
        uid: uid,
        row: row,
        tab: "new",
        status: "new",
        matchedItem: null,
        conflictSku: "",
        checked: false,
        locked: false,
      };
    });
  }

  function getActiveReconciledList() {
    const st = window.kaspiPriceImportState;
    if (!st.hideOutOfSale || !st.hasPPCols) return st.reconciled;
    return st.reconciled.filter((rec) => isRowActiveForSale(rec.row));
  }

  function renderKaspiCabinetSelectors() {
    const st = window.kaspiPriceImportState;
    const sel1 = document.getElementById("kpiCabinetSelect");
    const sel2 = document.getElementById("kpiCabinetSelectStep2");
    const noteEl = document.getElementById("kpiCabinetInactiveNote");

    const list =
      st.accounts.length > 0
        ? st.accounts
        : [
            {
              cabinet_id: "1",
              name: trKpi("kpi_cabinet_default"),
              merchant_id: "",
              store_id: "",
              status: "active",
            },
          ];

    [sel1, sel2].forEach((sel) => {
      if (!sel) return;
      sel.textContent = "";
      list.forEach((acc) => {
        const opt = document.createElement("option");
        opt.value = String(acc.cabinet_id || "1");
        opt.textContent = formatAccountOptionLabel(acc);
        if (String(acc.status || "").trim().toLowerCase() !== "active") {
          opt.style.color = "var(--text-muted)";
        }
        sel.appendChild(opt);
      });
      sel.value = String(st.selectedCabinetId || list[0].cabinet_id || "1");
    });

    const curAcc = getSelectedAccountObj();
    if (noteEl) {
      const isInactive =
        curAcc && String(curAcc.status || "").trim().toLowerCase() !== "active";
      noteEl.style.display = isInactive ? "block" : "none";
    }
  }

  function renderKaspiCategorySelector() {
    const st = window.kaspiPriceImportState;
    const sel = document.getElementById("kpiDefaultCategorySelect");
    const customInput = document.getElementById("kpiCustomCategoryInput");
    if (!sel) return;

    sel.textContent = "";
    const cats = Array.isArray(st.categories) ? st.categories : [];
    cats.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      sel.appendChild(opt);
    });

    const customOpt = document.createElement("option");
    customOpt.value = CUSTOM_CAT_SENTINEL;
    customOpt.textContent = trKpi("kpi_new_cat_custom_opt");
    sel.appendChild(customOpt);

    if (cats.length > 0 && st.defaultNewCategory !== CUSTOM_CAT_SENTINEL) {
      if (!st.defaultNewCategory || !cats.includes(st.defaultNewCategory)) {
        st.defaultNewCategory = cats[0];
      }
      sel.value = st.defaultNewCategory;
      if (customInput) customInput.style.display = "none";
    } else {
      st.defaultNewCategory = CUSTOM_CAT_SENTINEL;
      sel.value = CUSTOM_CAT_SENTINEL;
      if (customInput) {
        customInput.style.display = "block";
        customInput.value = st.customNewCategory || "";
      }
    }
  }

  function getResolvedNewItemCategory() {
    const st = window.kaspiPriceImportState;
    const rawCat =
      st.defaultNewCategory === CUSTOM_CAT_SENTINEL
        ? String(st.customNewCategory || "").trim()
        : String(st.defaultNewCategory || "").trim();
    if (typeof window.normalizeCategory === "function") {
      return window.normalizeCategory(rawCat);
    }
    const lower = rawCat.toLowerCase();
    if (
      !rawCat ||
      rawCat === "0" ||
      lower === "не выбрано" ||
      lower === "без категории" ||
      lower === "санатсыз"
    ) {
      return "Без категории";
    }
    return rawCat;
  }

  function setKpiModalStep(stepNum) {
    const st = window.kaspiPriceImportState;
    st.step = stepNum;
    const s1 = document.getElementById("kpiStep1");
    const s2 = document.getElementById("kpiStep2");
    const s3 = document.getElementById("kpiStep3");
    if (s1) s1.style.display = stepNum === 1 ? "flex" : "none";
    if (s2) s2.style.display = stepNum === 2 ? "flex" : "none";
    if (s3) s3.style.display = stepNum === 3 ? "flex" : "none";
  }

  function updateKpiSummaryAndTabsUI() {
    const st = window.kaspiPriceImportState;
    const activeList = getActiveReconciledList();
    const hiddenOosCount = st.reconciled.length - activeList.length;

    let foundCount = 0;
    let similarCount = 0;
    let newCount = 0;
    let linkSelectedCount = 0;
    let createSelectedCount = 0;

    activeList.forEach((rec) => {
      if (rec.tab === "found") {
        foundCount++;
        if (rec.checked && !rec.locked && rec.matchedItem) linkSelectedCount++;
      } else if (rec.tab === "similar") {
        similarCount++;
        if (rec.checked && !rec.locked && rec.matchedItem) linkSelectedCount++;
      } else {
        newCount++;
        if (rec.checked) createSelectedCount++;
      }
    });

    const tabFound = document.getElementById("kpiTabFound");
    const tabSimilar = document.getElementById("kpiTabSimilar");
    const tabNew = document.getElementById("kpiTabNew");

    if (tabFound) {
      tabFound.textContent = "✅ " + trKpi("kpi_tab_found", { count: foundCount });
      tabFound.classList.toggle("is-active", st.activeTab === "found");
      tabFound.setAttribute("aria-selected", st.activeTab === "found" ? "true" : "false");
    }
    if (tabSimilar) {
      tabSimilar.textContent = "⚠️ " + trKpi("kpi_tab_similar", { count: similarCount });
      tabSimilar.classList.toggle("is-active", st.activeTab === "similar");
      tabSimilar.setAttribute("aria-selected", st.activeTab === "similar" ? "true" : "false");
    }
    if (tabNew) {
      tabNew.textContent = "🆕 " + trKpi("kpi_tab_new", { count: newCount });
      tabNew.classList.toggle("is-active", st.activeTab === "new");
      tabNew.setAttribute("aria-selected", st.activeTab === "new" ? "true" : "false");
    }

    const newToolbar = document.getElementById("kpiNewTabToolbar");
    if (newToolbar) {
      newToolbar.style.display = st.activeTab === "new" ? "flex" : "none";
    }

    const oosWrap = document.getElementById("kpiHideOosWrap");
    const oosLabel = document.getElementById("kpiHideOosLabel");
    const oosToggle = document.getElementById("kpiHideOosToggle");
    const oosBadge = document.getElementById("kpiOosHiddenCount");
    if (oosWrap) {
      oosWrap.style.display = st.hasPPCols ? "flex" : "none";
    }
    if (oosLabel) {
      oosLabel.textContent = st.cabinetPPCol
        ? trKpi("kpi_hide_oos_pp_label", { pp: st.cabinetPPCol })
        : trKpi("kpi_hide_oos_label");
    }
    if (oosToggle) {
      oosToggle.checked = Boolean(st.hideOutOfSale);
    }
    if (oosBadge) {
      oosBadge.textContent =
        st.hideOutOfSale && hiddenOosCount > 0
          ? trKpi("kpi_oos_hidden_note", { count: hiddenOosCount })
          : "";
    }

    const summaryEl = document.getElementById("kpiSummaryCounts");
    if (summaryEl) {
      summaryEl.textContent = trKpi("kpi_summary_counts", {
        link: linkSelectedCount,
        create: createSelectedCount,
      });
    }

    const applyBtn = document.getElementById("kpiApplyBtn");
    if (applyBtn) {
      applyBtn.disabled = linkSelectedCount + createSelectedCount === 0;
    }
  }

  function matchesKpiSearch(rec, qLower) {
    if (!qLower) return true;
    const fields = [
      rec.row.sku,
      rec.row.model,
      rec.row.brand,
      rec.matchedItem ? rec.matchedItem.name : "",
      rec.matchedItem ? rec.matchedItem.item_id : "",
      rec.matchedItem ? rec.matchedItem.barcode : "",
    ];
    for (let i = 0; i < fields.length; i++) {
      if (String(fields[i] || "").toLowerCase().includes(qLower)) return true;
    }
    return false;
  }

  function buildSaleStatusBadge(rawRow) {
    const st = window.kaspiPriceImportState;
    if (!st.hasPPCols) return null;
    const active = isRowActiveForSale(rawRow);
    const badge = document.createElement("span");
    badge.className = active
      ? "kpi-badge kpi-badge--sale-on"
      : "kpi-badge kpi-badge--sale-off";
    const prefix = st.cabinetPPCol ? `${st.cabinetPPCol}: ` : "";
    badge.textContent =
      prefix + (active ? trKpi("kpi_sale_status_on") : trKpi("kpi_sale_status_off"));
    return badge;
  }

  function buildKaspiMetaRow(rawRow) {
    const meta = document.createElement("div");
    meta.className = "kpi-row-meta";

    const skuB = document.createElement("span");
    skuB.className = "kpi-badge kpi-badge--sku";
    skuB.textContent = `SKU: ${rawRow.sku}`;
    meta.appendChild(skuB);

    if (rawRow.brand) {
      const brSpan = document.createElement("span");
      brSpan.textContent = rawRow.brand;
      meta.appendChild(brSpan);
    }

    if (rawRow.price > 0) {
      const prB = document.createElement("span");
      prB.className = "kpi-badge kpi-badge--price";
      prB.textContent = `${Number(rawRow.price).toLocaleString("ru-RU")} ₸`;
      meta.appendChild(prB);
    }

    const saleB = buildSaleStatusBadge(rawRow);
    if (saleB) meta.appendChild(saleB);

    return meta;
  }

  function buildPosItemBox(dbItem) {
    const box = document.createElement("div");
    box.className = "kpi-pair-box";

    const lbl = document.createElement("div");
    lbl.className = "kpi-pair-label";
    lbl.textContent = trKpi("kpi_row_pos_label");
    box.appendChild(lbl);

    const nm = document.createElement("div");
    nm.className = "kpi-pair-name hscroll-text";
    nm.textContent = String(dbItem.name || "");
    box.appendChild(nm);

    const meta = document.createElement("div");
    meta.className = "kpi-row-meta";
    const parts = [];
    if (dbItem.item_id) parts.push(`ID: ${dbItem.item_id}`);
    if (dbItem.barcode && dbItem.barcode !== dbItem.item_id) {
      parts.push(`EAN: ${dbItem.barcode}`);
    }
    parts.push(
      trKpi("kpi_picker_qty", {
        qty: (Number(dbItem.current_qty) || 0).toLocaleString("ru-RU"),
      }),
    );
    if (Number(dbItem.price) > 0) {
      parts.push(`${Number(dbItem.price).toLocaleString("ru-RU")} ₸`);
    }
    meta.textContent = parts.join(" · ");
    box.appendChild(meta);

    return box;
  }

  function renderKaspiPriceCardsList() {
    const st = window.kaspiPriceImportState;
    const container = document.getElementById("kpiCardsList");
    if (!container) return;

    container.textContent = "";
    const qLower = String(st.searchQuery || "").trim().toLowerCase();
    const activeList = getActiveReconciledList();
    const visible = activeList.filter(
      (rec) => rec.tab === st.activeTab && matchesKpiSearch(rec, qLower),
    );

    if (visible.length === 0) {
      const empty = document.createElement("div");
      empty.className = "kpi-empty-state";
      empty.textContent = trKpi("kpi_empty_tab");
      container.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();

    visible.forEach((rec) => {
      const card = document.createElement("div");
      card.className = "kpi-row-card";
      if (rec.locked) card.classList.add("is-locked");
      else if (rec.checked) card.classList.add("is-checked");
      if (rec.status === "conflict") card.classList.add("is-conflict");

      if (rec.tab === "found") {
        const top = document.createElement("div");
        top.className = "kpi-row-top";

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "kpi-row-check";
        cb.checked = Boolean(rec.checked);
        cb.disabled = Boolean(rec.locked);
        cb.addEventListener("change", () => {
          rec.checked = Boolean(cb.checked);
          card.classList.toggle("is-checked", rec.checked);
          updateKpiSummaryAndTabsUI();
        });
        top.appendChild(cb);

        const body = document.createElement("div");
        body.className = "kpi-row-body";

        const titleRow = document.createElement("div");
        titleRow.className = "kpi-row-title hscroll-text";
        titleRow.textContent = rec.row.model;
        body.appendChild(titleRow);

        const metaRow = buildKaspiMetaRow(rec.row);
        const stBadge = document.createElement("span");
        if (rec.status === "already_linked") {
          stBadge.className = "kpi-badge kpi-badge--linked";
          stBadge.textContent = trKpi("kpi_badge_already_linked");
        } else if (rec.status === "manual") {
          stBadge.className = "kpi-badge kpi-badge--ok";
          stBadge.textContent = trKpi("kpi_badge_manual");
        } else {
          stBadge.className = "kpi-badge kpi-badge--ok";
          stBadge.textContent = trKpi("kpi_badge_exact");
        }
        metaRow.appendChild(stBadge);
        body.appendChild(metaRow);

        top.appendChild(body);
        card.appendChild(top);

        if (rec.matchedItem) {
          card.appendChild(buildPosItemBox(rec.matchedItem));
        }

        if (!rec.locked) {
          const actions = document.createElement("div");
          actions.className = "kpi-card-actions";
          const pickBtn = document.createElement("button");
          pickBtn.type = "button";
          pickBtn.className = "kpi-mini-btn";
          pickBtn.textContent = trKpi("kpi_action_pick_other");
          pickBtn.addEventListener("click", () => window.openKaspiItemPicker(rec.uid));
          actions.appendChild(pickBtn);
          card.appendChild(actions);
        }
      } else if (rec.tab === "similar") {
        // Блок Прайс Kaspi
        const kaspiBox = document.createElement("div");
        kaspiBox.className = "kpi-pair-box";

        const kLbl = document.createElement("div");
        kLbl.className = "kpi-pair-label";
        kLbl.textContent = trKpi("kpi_row_kaspi_label");
        kaspiBox.appendChild(kLbl);

        const kName = document.createElement("div");
        kName.className = "kpi-pair-name hscroll-text";
        kName.textContent = rec.row.model;
        kaspiBox.appendChild(kName);

        const kMeta = buildKaspiMetaRow(rec.row);
        const warnBadge = document.createElement("span");
        warnBadge.className = "kpi-badge kpi-badge--warn";
        if (rec.status === "conflict") {
          warnBadge.textContent = trKpi("kpi_badge_conflict", {
            sku: rec.conflictSku || "",
          });
        } else if (rec.status === "dup_target") {
          warnBadge.textContent = trKpi("kpi_badge_dup_target");
        } else {
          warnBadge.textContent = trKpi("kpi_badge_similar");
        }
        kMeta.appendChild(warnBadge);
        kaspiBox.appendChild(kMeta);
        card.appendChild(kaspiBox);

        // Блок Предложенный товар из базы
        if (rec.matchedItem) {
          card.appendChild(buildPosItemBox(rec.matchedItem));
        }

        // Действия: Подтвердить / Выбрать другой / В новые
        const actions = document.createElement("div");
        actions.className = "kpi-card-actions";

        const confirmLbl = document.createElement("label");
        confirmLbl.className = "kpi-confirm-label";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "kpi-row-check";
        cb.checked = Boolean(rec.checked);
        cb.disabled = !rec.matchedItem;
        cb.addEventListener("change", () => {
          rec.checked = Boolean(cb.checked);
          card.classList.toggle("is-checked", rec.checked);
          updateKpiSummaryAndTabsUI();
        });
        const cbSpan = document.createElement("span");
        cbSpan.textContent = trKpi("kpi_action_confirm");
        confirmLbl.appendChild(cb);
        confirmLbl.appendChild(cbSpan);
        actions.appendChild(confirmLbl);

        const pickBtn = document.createElement("button");
        pickBtn.type = "button";
        pickBtn.className = "kpi-mini-btn kpi-mini-btn--accent";
        pickBtn.textContent = trKpi("kpi_action_pick_other");
        pickBtn.addEventListener("click", () => window.openKaspiItemPicker(rec.uid));
        actions.appendChild(pickBtn);

        const toNewBtn = document.createElement("button");
        toNewBtn.type = "button";
        toNewBtn.className = "kpi-mini-btn";
        toNewBtn.textContent = trKpi("kpi_action_to_new");
        toNewBtn.addEventListener("click", () => {
          rec.tab = "new";
          rec.status = "new";
          rec.matchedItem = null;
          rec.conflictSku = "";
          rec.checked = false;
          renderKaspiPriceImportStep2();
        });
        actions.appendChild(toNewBtn);

        card.appendChild(actions);
      } else {
        // Вкладка «Нет в базе»
        const top = document.createElement("div");
        top.className = "kpi-row-top";

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "kpi-row-check";
        cb.checked = Boolean(rec.checked);
        cb.addEventListener("change", () => {
          rec.checked = Boolean(cb.checked);
          card.classList.toggle("is-checked", rec.checked);
          updateKpiSummaryAndTabsUI();
        });
        top.appendChild(cb);

        const body = document.createElement("div");
        body.className = "kpi-row-body";

        const titleRow = document.createElement("div");
        titleRow.className = "kpi-row-title hscroll-text";
        titleRow.textContent = rec.row.model;
        body.appendChild(titleRow);

        body.appendChild(buildKaspiMetaRow(rec.row));
        top.appendChild(body);
        card.appendChild(top);

        const actions = document.createElement("div");
        actions.className = "kpi-card-actions";
        const linkBtn = document.createElement("button");
        linkBtn.type = "button";
        linkBtn.className = "kpi-mini-btn kpi-mini-btn--accent";
        linkBtn.textContent = trKpi("kpi_action_link_existing");
        linkBtn.addEventListener("click", () => window.openKaspiItemPicker(rec.uid));
        actions.appendChild(linkBtn);
        card.appendChild(actions);
      }

      frag.appendChild(card);
    });

    container.appendChild(frag);
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(container);
    }
  }

  function renderKaspiPriceImportStep2() {
    const st = window.kaspiPriceImportState;
    const metaEl = document.getElementById("kpiFileMetaLine");
    if (metaEl) {
      metaEl.textContent = trKpi("kpi_file_info", {
        file: st.fileName,
        count: st.rawRows.length,
      });
    }
    renderKaspiCabinetSelectors();
    renderKaspiCategorySelector();
    updateKpiSummaryAndTabsUI();
    renderKaspiPriceCardsList();
  }

  async function loadKaspiPriceImportDataFromBackend() {
    const st = window.kaspiPriceImportState;
    if (typeof window.showLoading === "function") {
      window.showLoading(trKpi("kpi_loading_data"), "kpi_loading_data");
    }

    try {
      const url =
        typeof APPS_SCRIPT_URL !== "undefined"
          ? APPS_SCRIPT_URL
          : window.APPS_SCRIPT_URL;
      const res = await window.smartFetch(url, {
        action: "getKaspiPriceImportDataBackend",
        api_key: CLIENT_API_KEY,
      });

      if (res && res.error === "AUTH_EXPIRED") {
        if (typeof window.handleAuthExpired === "function") {
          window.handleAuthExpired(res.message);
        }
        return false;
      }
      if (!res || !res.success) {
        throw new Error((res && (res.error || res.message)) || trKpi("err_server"));
      }

      st.accounts = Array.isArray(res.accounts) ? res.accounts : [];
      st.categories = Array.isArray(res.categories) ? res.categories : [];
      st.items = Array.isArray(res.items) ? res.items : [];

      // Автовыбор кабинета: 1 активный -> автовыбор; несколько -> первый активный; все неактивны -> первый; пусто -> "1"
      const activeAccs = st.accounts.filter(
        (a) => String(a.status || "").trim().toLowerCase() === "active",
      );
      if (activeAccs.length >= 1) {
        st.selectedCabinetId = String(activeAccs[0].cabinet_id || "1");
      } else if (st.accounts.length >= 1) {
        st.selectedCabinetId = String(st.accounts[0].cabinet_id || "1");
      } else {
        st.selectedCabinetId = "1";
      }

      return true;
    } catch (e) {
      console.error("Ошибка загрузки getKaspiPriceImportDataBackend:", e);
      await window.showKaspiNotice(trKpi("kpi_load_error") + (e.message || ""), {
        type: "error",
      });
      return false;
    } finally {
      if (typeof window.hideLoading === "function") window.hideLoading();
    }
  }

  async function refreshExportModalSilently() {
    try {
      const url =
        typeof APPS_SCRIPT_URL !== "undefined"
          ? APPS_SCRIPT_URL
          : window.APPS_SCRIPT_URL;
      const res = await window.smartFetch(url, {
        action: "getPendingExportsBackend",
        api_key: CLIENT_API_KEY,
      });
      if (res && res.success && window.exportModalState) {
        window.exportModalState.pendingBatches = Array.isArray(res.pendingBatches)
          ? res.pendingBatches
          : [];
        window.exportModalState.exportedBatches = Array.isArray(res.exportedBatches)
          ? res.exportedBatches
          : [];
        window.exportModalState.templatesSummary = Array.isArray(res.templatesSummary)
          ? res.templatesSummary
          : [];
        window.exportModalState.kaspiAccounts = Array.isArray(res.kaspiAccounts)
          ? res.kaspiAccounts
          : [];
        if (typeof window.renderExportModalView === "function") {
          window.renderExportModalView();
        }
      }
    } catch (e) {
      console.warn("Тихое обновление #export-modal не удалось:", e);
    }
  }

  // --- Публичные обработчики модалки ---

  window.openKaspiPriceImportModal = async function () {
    const st = window.kaspiPriceImportState;
    st.fileName = "";
    st.rawRows = [];
    st.ppColumns = [];
    st.hasPPCols = false;
    st.cabinetPPCol = "";
    st.hideOutOfSale = false;
    st.activeTab = "found";
    st.searchQuery = "";
    st.reconciled = [];
    st.pickerRowUid = null;
    st.lastSyncResult = null;
    st.didMutateCatalog = false;
    st.didMutateExportList = false;

    const modal = document.getElementById("kaspi-price-import-modal");
    const errBox = document.getElementById("kpiStep1Error");
    const fileInput = document.getElementById("kpiFileInput");
    const searchInput = document.getElementById("kpiSearchInput");
    if (errBox) {
      errBox.style.display = "none";
      errBox.textContent = "";
    }
    if (fileInput) fileInput.value = "";
    if (searchInput) searchInput.value = "";

    setKpiModalStep(1);
    if (modal) modal.style.display = "flex";

    const ok = await loadKaspiPriceImportDataFromBackend();
    if (!ok) {
      if (modal) modal.style.display = "none";
      return;
    }

    renderKaspiCabinetSelectors();
    renderKaspiCategorySelector();
    if (typeof applyLanguage === "function" && typeof currentLang !== "undefined") {
      applyLanguage(currentLang);
    }
  };

  window.closeKaspiPriceImportModal = function () {
    const st = window.kaspiPriceImportState;
    const modal = document.getElementById("kaspi-price-import-modal");
    const picker = document.getElementById("kpiItemPickerOverlay");
    if (picker) picker.style.display = "none";
    if (modal) modal.style.display = "none";

    if (st.didMutateCatalog) {
      st.didMutateCatalog = false;
      if (typeof window.refreshPosData === "function") {
        window.refreshPosData(true, false, { showSpinner: true });
      } else if (typeof window.load === "function") {
        window.load(false);
      }
    }
  };

  window.resetKaspiPriceImportToStep1 = async function () {
    const st = window.kaspiPriceImportState;
    const fileInput = document.getElementById("kpiFileInput");
    const errBox = document.getElementById("kpiStep1Error");
    if (fileInput) fileInput.value = "";
    if (errBox) {
      errBox.style.display = "none";
      errBox.textContent = "";
    }

    st.fileName = "";
    st.rawRows = [];
    st.ppColumns = [];
    st.hasPPCols = false;
    st.cabinetPPCol = "";
    st.reconciled = [];
    st.searchQuery = "";
    const searchInput = document.getElementById("kpiSearchInput");
    if (searchInput) searchInput.value = "";

    setKpiModalStep(1);
    await loadKaspiPriceImportDataFromBackend();
    renderKaspiCabinetSelectors();
    renderKaspiCategorySelector();
  };

  window.onKaspiPriceCabinetChange = function (forcedVal) {
    const st = window.kaspiPriceImportState;
    const sel1 = document.getElementById("kpiCabinetSelect");
    const nextCab =
      forcedVal !== undefined && forcedVal !== null
        ? String(forcedVal)
        : sel1
          ? String(sel1.value || "1")
          : "1";
    st.selectedCabinetId = nextCab;
    st.cabinetPPCol = detectCabinetPPCol(getSelectedAccountObj(), st.ppColumns);
    renderKaspiCabinetSelectors();

    if (st.rawRows.length > 0 && st.step === 2) {
      reconcileKaspiPriceRows();
      renderKaspiPriceImportStep2();
    }
  };

  window.handleKaspiPriceFileUpload = async function (event) {
    const input = event && event.target ? event.target : document.getElementById("kpiFileInput");
    const file = input && input.files ? input.files[0] : null;
    if (!file) return;

    const st = window.kaspiPriceImportState;
    const errBox = document.getElementById("kpiStep1Error");
    const showStep1Err = async (msg) => {
      if (errBox && st.step === 1) {
        errBox.textContent = msg;
        errBox.style.display = "block";
      }
      await window.showKaspiNotice(msg, { type: "error" });
    };

    if (errBox) {
      errBox.style.display = "none";
      errBox.textContent = "";
    }

    try {
      const arrayBuf = await file.arrayBuffer();
      const wb = XLSX.read(new Uint8Array(arrayBuf), { type: "array" });
      const firstSheetName = wb.SheetNames && wb.SheetNames[0];
      if (!firstSheetName || !wb.Sheets[firstSheetName]) {
        throw new Error(trKpi("kpi_err_empty_file"));
      }
      const ws = wb.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

      // Строгая валидация шапки: ищем строку заголовков с обязательными SKU и model
      let headerRowIdx = -1;
      let colSku = -1;
      let colModel = -1;
      let colBrand = -1;
      let colPrice = -1;
      let colPreorder = -1;
      let ppCols = [];

      const scanLimit = Math.min(matrix.length, 10);
      for (let r = 0; r < scanLimit; r++) {
        const row = Array.isArray(matrix[r]) ? matrix[r] : [];
        let foundSku = -1;
        let foundModel = -1;
        let foundBrand = -1;
        let foundPrice = -1;
        let foundPreorder = -1;
        const foundPP = [];

        for (let c = 0; c < row.length; c++) {
          const h = String(row[c] === null || row[c] === undefined ? "" : row[c])
            .trim()
            .toLowerCase();
          if (!h) continue;
          if (h === "sku" && foundSku === -1) foundSku = c;
          else if (h === "model" && foundModel === -1) foundModel = c;
          else if (h === "brand" && foundBrand === -1) foundBrand = c;
          else if (h === "price" && foundPrice === -1) foundPrice = c;
          else if (h === "preorder" && foundPreorder === -1) foundPreorder = c;
          else if (/^pp\d+$/i.test(h)) {
            foundPP.push({ key: h.toUpperCase(), idx: c });
          }
        }

        if (foundSku !== -1 && foundModel !== -1) {
          headerRowIdx = r;
          colSku = foundSku;
          colModel = foundModel;
          colBrand = foundBrand;
          colPrice = foundPrice;
          colPreorder = foundPreorder;
          ppCols = foundPP;
          break;
        }
      }

      if (headerRowIdx === -1) {
        if (input) input.value = "";
        await showStep1Err(trKpi("kpi_err_invalid_headers"));
        return;
      }

      const parsedRows = [];
      const seenSkuInFile = new Set();

      for (let r = headerRowIdx + 1; r < matrix.length; r++) {
        const row = Array.isArray(matrix[r]) ? matrix[r] : [];
        const sku = String(row[colSku] === null || row[colSku] === undefined ? "" : row[colSku]).trim();
        const model = String(row[colModel] === null || row[colModel] === undefined ? "" : row[colModel]).trim();
        if (!sku && !model) continue;
        if (!sku || !model) continue;

        const normSku = sku.toLowerCase();
        if (seenSkuInFile.has(normSku)) continue;
        seenSkuInFile.add(normSku);

        const brand =
          colBrand !== -1
            ? String(row[colBrand] === null || row[colBrand] === undefined ? "" : row[colBrand]).trim()
            : "";
        const price = colPrice !== -1 ? parseKaspiPriceNum(row[colPrice]) : 0;
        const preorder =
          colPreorder !== -1
            ? String(row[colPreorder] === null || row[colPreorder] === undefined ? "" : row[colPreorder]).trim()
            : "";

        const ppMap = {};
        let isActiveAny = false;
        ppCols.forEach((pp) => {
          const rawVal = row[pp.idx];
          const yes = isTruthyPPValue(rawVal);
          ppMap[pp.key] = { raw: String(rawVal || "").trim(), isYes: yes };
          if (yes) isActiveAny = true;
        });

        parsedRows.push({
          rowIdx: r + 1,
          sku: sku,
          model: model,
          brand: brand,
          price: price,
          preorder: preorder,
          ppMap: ppMap,
          isActiveAny: ppCols.length > 0 ? isActiveAny : true,
        });
      }

      if (parsedRows.length === 0) {
        if (input) input.value = "";
        await showStep1Err(trKpi("kpi_err_empty_file"));
        return;
      }

      st.fileName = file.name || "Kaspi_Price.xlsx";
      st.rawRows = parsedRows;
      st.ppColumns = ppCols.map((p) => p.key);
      st.hasPPCols = ppCols.length > 0;
      st.cabinetPPCol = detectCabinetPPCol(getSelectedAccountObj(), st.ppColumns);
      st.hideOutOfSale = false;
      st.searchQuery = "";
      st.activeTab = "found";

      const searchInput = document.getElementById("kpiSearchInput");
      if (searchInput) searchInput.value = "";
      if (input) input.value = "";

      reconcileKaspiPriceRows();
      setKpiModalStep(2);
      renderKaspiPriceImportStep2();
    } catch (e) {
      console.error("Ошибка чтения прайс-листа Kaspi:", e);
      if (input) input.value = "";
      await showStep1Err(trKpi("kpi_err_read_file") + (e.message || ""));
    }
  };

  window.toggleKaspiHideOutOfSale = function (checked) {
    window.kaspiPriceImportState.hideOutOfSale = Boolean(checked);
    updateKpiSummaryAndTabsUI();
    renderKaspiPriceCardsList();
  };

  window.switchKaspiPriceImportTab = function (tab) {
    const valid = tab === "similar" || tab === "new" ? tab : "found";
    window.kaspiPriceImportState.activeTab = valid;
    updateKpiSummaryAndTabsUI();
    renderKaspiPriceCardsList();
  };

  window.onKaspiPriceSearchInput = function (val) {
    window.kaspiPriceImportState.searchQuery = String(val || "");
    renderKaspiPriceCardsList();
  };

  window.onKaspiNewCategorySelectChange = function (val) {
    const st = window.kaspiPriceImportState;
    st.defaultNewCategory = String(val || "");
    const customInput = document.getElementById("kpiCustomCategoryInput");
    if (customInput) {
      customInput.style.display =
        st.defaultNewCategory === CUSTOM_CAT_SENTINEL ? "block" : "none";
      if (st.defaultNewCategory === CUSTOM_CAT_SENTINEL) {
        customInput.focus();
      }
    }
  };

  window.onKaspiCustomCategoryInput = function (val) {
    window.kaspiPriceImportState.customNewCategory = String(val || "");
  };

  window.toggleAllKaspiNewItems = function (checked) {
    const st = window.kaspiPriceImportState;
    const qLower = String(st.searchQuery || "").trim().toLowerCase();
    const activeList = getActiveReconciledList();
    activeList.forEach((rec) => {
      if (rec.tab === "new" && matchesKpiSearch(rec, qLower)) {
        rec.checked = Boolean(checked);
      }
    });
    updateKpiSummaryAndTabsUI();
    renderKaspiPriceCardsList();
  };

  // --- Компактный пикер товара из базы POS ---
  window.openKaspiItemPicker = function (rowUid) {
    const st = window.kaspiPriceImportState;
    const rec = st.reconciled.find((r) => r.uid === rowUid);
    if (!rec) return;

    st.pickerRowUid = rowUid;
    const overlay = document.getElementById("kpiItemPickerOverlay");
    const srcEl = document.getElementById("kpiPickerSourceInfo");
    const input = document.getElementById("kpiPickerSearchInput");

    if (srcEl) {
      srcEl.textContent = `${rec.row.sku} · ${rec.row.model}${rec.row.brand ? ` (${rec.row.brand})` : ""}`;
      srcEl.scrollLeft = 0;
    }
    if (input) input.value = "";
    if (overlay) overlay.style.display = "flex";
    window.renderKaspiItemPickerList("");
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(overlay);
    }
    if (input) setTimeout(() => input.focus(), 50);
  };

  window.closeKaspiItemPicker = function () {
    window.kaspiPriceImportState.pickerRowUid = null;
    const overlay = document.getElementById("kpiItemPickerOverlay");
    if (overlay) overlay.style.display = "none";
  };

  window.renderKaspiItemPickerList = function (query) {
    const st = window.kaspiPriceImportState;
    const listEl = document.getElementById("kpiPickerList");
    if (!listEl) return;

    listEl.textContent = "";
    const qLower = String(query || "").trim().toLowerCase();
    const tokens = qLower ? qLower.split(/\s+/).filter(Boolean) : [];

    const matched = (st.items || []).filter((it) => {
      if (tokens.length === 0) return true;
      const haystack = [
        it.name,
        it.item_id,
        it.barcode,
        it.kaspi_sku,
        it.brand,
        it.category,
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });

    if (matched.length === 0) {
      const empty = document.createElement("div");
      empty.className = "kpi-empty-state";
      empty.textContent = trKpi("kpi_picker_empty");
      listEl.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    const limit = Math.min(matched.length, 80);

    for (let i = 0; i < limit; i++) {
      const it = matched[i];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "kpi-picker-item";

      const nm = document.createElement("div");
      nm.className = "kpi-picker-item-name hscroll-text";
      nm.textContent = String(it.name || "");
      btn.appendChild(nm);

      const meta = document.createElement("div");
      meta.className = "kpi-picker-item-meta";
      const parts = [];
      if (it.item_id) parts.push(`ID: ${it.item_id}`);
      if (it.barcode && it.barcode !== it.item_id) parts.push(`EAN: ${it.barcode}`);
      if (it.kaspi_sku) parts.push(`Kaspi: ${it.kaspi_sku}`);
      parts.push(
        trKpi("kpi_picker_qty", {
          qty: (Number(it.current_qty) || 0).toLocaleString("ru-RU"),
        }),
      );
      if (Number(it.price) > 0) {
        parts.push(`${Number(it.price).toLocaleString("ru-RU")} ₸`);
      }
      meta.textContent = parts.join(" · ");
      btn.appendChild(meta);

      btn.addEventListener("click", () => {
        const rec = st.reconciled.find((r) => r.uid === st.pickerRowUid);
        if (rec) {
          rec.matchedItem = it;
          rec.tab = "found";
          rec.status = "manual";
          rec.conflictSku = "";
          rec.checked = true;
          rec.locked = false;
        }
        window.closeKaspiItemPicker();
        renderKaspiPriceImportStep2();
      });

      frag.appendChild(btn);
    }

    listEl.appendChild(frag);
    if (typeof window.scheduleHScrollRefresh === "function") {
      window.scheduleHScrollRefresh(listEl);
    }
  };

  // --- Шаг 3: Применение синхронизации ---
  window.applyKaspiPriceImport = async function () {
    const st = window.kaspiPriceImportState;
    const activeList = getActiveReconciledList();
    const newItemCat = getResolvedNewItemCategory() || "Без категории";

    const linkUpdates = [];
    const newItems = [];

    activeList.forEach((rec) => {
      if ((rec.tab === "found" || rec.tab === "similar") && rec.checked && !rec.locked && rec.matchedItem) {
        linkUpdates.push({
          item_id: String(rec.matchedItem.item_id || "").trim(),
          kaspi_sku: String(rec.row.sku || "").trim(),
        });
      } else if (rec.tab === "new" && rec.checked) {
        newItems.push({
          kaspi_sku: String(rec.row.sku || "").trim(),
          name: String(rec.row.model || "").trim(),
          brand: String(rec.row.brand || "").trim(),
          category: newItemCat || "Без категории",
          price: Number(rec.row.price) || 0,
        });
      }
    });

    if (linkUpdates.length === 0 && newItems.length === 0) return;

    const accLabel = formatAccountOptionLabel(getSelectedAccountObj());
    const confirmMsg = trKpi("kpi_confirm_apply", {
      cabinet: accLabel,
      link: linkUpdates.length,
      create: newItems.length,
    });
    if (!confirm(confirmMsg)) return;

    if (typeof window.showLoading === "function") {
      window.showLoading(trKpi("kpi_syncing_status"), "kpi_syncing_status");
    }

    try {
      const url =
        typeof APPS_SCRIPT_URL !== "undefined"
          ? APPS_SCRIPT_URL
          : window.APPS_SCRIPT_URL;
      const res = await window.smartFetch(url, {
        action: "syncKaspiPriceListBackend",
        api_key: CLIENT_API_KEY,
        cabinet_id: String(st.selectedCabinetId || "1"),
        linkUpdates: linkUpdates,
        newItems: newItems,
      });

      if (res && res.error === "AUTH_EXPIRED") {
        if (typeof window.handleAuthExpired === "function") {
          window.handleAuthExpired(res.message);
        }
        return;
      }
      if (!res || !res.success) {
        throw new Error((res && (res.error || res.message)) || trKpi("err_server"));
      }

      st.lastSyncResult = res;
      if ((Number(res.createdCount) || 0) > 0) {
        st.didMutateCatalog = true;
      }
      if ((Number(res.linkedCount) || 0) > 0 || (Number(res.markedPendingCount) || 0) > 0) {
        st.didMutateExportList = true;
      }

      // Рендерим экран результата (Шаг 3)
      const statsEl = document.getElementById("kpiResultStats");
      if (statsEl) {
        statsEl.textContent = "";
        const metrics = [
          { val: Number(res.linkedCount) || 0, key: "kpi_res_linked", color: "var(--accent-green)" },
          { val: Number(res.markedPendingCount) || 0, key: "kpi_res_pending_cleared", color: "var(--accent-blue)" },
          { val: Number(res.createdCount) || 0, key: "kpi_res_created", color: "var(--accent-yellow)" },
          { val: Number(res.skippedCount) || 0, key: "kpi_res_skipped", color: "var(--text-muted)" },
        ];
        metrics.forEach((m) => {
          const box = document.createElement("div");
          box.className = "kpi-stat-box";
          const valDiv = document.createElement("div");
          valDiv.className = "kpi-stat-val";
          valDiv.style.color = m.color;
          valDiv.textContent = String(m.val);
          const lblDiv = document.createElement("div");
          lblDiv.className = "kpi-stat-lbl";
          lblDiv.textContent = trKpi(m.key);
          box.appendChild(valDiv);
          box.appendChild(lblDiv);
          statsEl.appendChild(box);
        });
      }

      const createdItems = Array.isArray(res.createdItems) ? res.createdItems : [];
      const initBox = document.getElementById("kpiInitialStockBox");
      if (initBox) {
        initBox.style.display = createdItems.length > 0 ? "flex" : "none";
      }

      setKpiModalStep(3);
      if (typeof window.hideLoading === "function") window.hideLoading();

      // Тихо обновляем список #export-modal на заднем плане
      refreshExportModalSilently();
    } catch (e) {
      console.error("Ошибка syncKaspiPriceListBackend:", e);
      if (typeof window.hideLoading === "function") window.hideLoading();
      await window.showKaspiNotice(trKpi("kpi_sync_error") + (e.message || ""), {
        type: "error",
      });
    }
  };

  // --- Генератор шаблона начальных остатков (.xlsx) через ExcelJS ---
  window.downloadKaspiInitialStockTemplate = async function () {
    const st = window.kaspiPriceImportState;
    const res = st.lastSyncResult;
    const createdItems = res && Array.isArray(res.createdItems) ? res.createdItems : [];
    if (createdItems.length === 0) return;

    try {
      if (typeof ExcelJS === "undefined") {
        throw new Error("ExcelJS is not loaded");
      }

      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Initial_Stock");

      const headers = [
        "Артикул",
        "Наименование",
        "Артикул Kaspi",
        "Категория",
        "Кол-во",
        "Цена закупа",
      ];

      sheet.columns = [
        { header: headers[0], key: "item_id", width: 18 },
        { header: headers[1], key: "name", width: 42 },
        { header: headers[2], key: "kaspi_sku", width: 20 },
        { header: headers[3], key: "category", width: 22 },
        { header: headers[4], key: "qty", width: 14 },
        { header: headers[5], key: "cost", width: 18 },
      ];

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FF1F2937" } };
      headerRow.alignment = { vertical: "middle", horizontal: "center" };
      headerRow.height = 24;
      headerRow.eachCell((cell, colNum) => {
        const isInputCol = colNum === 5 || colNum === 6;
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: isInputCol ? "FFFBE6A2" : "FFE5E7EB" },
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFD1D5DB" } },
          bottom: { style: "thin", color: { argb: "FF9CA3AF" } },
          left: { style: "thin", color: { argb: "FFD1D5DB" } },
          right: { style: "thin", color: { argb: "FFD1D5DB" } },
        };
      });

      const inputFill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFDF5D7" },
      };
      const inputBorder = {
        top: { style: "thin", color: { argb: "FFE2C97E" } },
        bottom: { style: "thin", color: { argb: "FFE2C97E" } },
        left: { style: "thin", color: { argb: "FFE2C97E" } },
        right: { style: "thin", color: { argb: "FFE2C97E" } },
      };

      createdItems.forEach((it) => {
        const row = sheet.addRow([
          String(it.item_id || it.barcode || ""),
          String(it.name || ""),
          String(it.kaspi_sku || ""),
          String(it.category || ""),
          null,
          null,
        ]);

        // Текстовый формат для EAN-13 и Kaspi SKU, чтобы Excel не превращал их в 2E+12
        row.getCell(1).numFmt = "@";
        row.getCell(3).numFmt = "@";

        // Подсветка пустых колонок для заполнения пользователем
        const qtyCell = row.getCell(5);
        const costCell = row.getCell(6);
        qtyCell.numFmt = "#,##0";
        costCell.numFmt = "#,##0";
        qtyCell.fill = inputFill;
        costCell.fill = inputFill;
        qtyCell.border = inputBorder;
        costCell.border = inputBorder;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, "0");
      const dd = String(now.getDate()).padStart(2, "0");
      const fileName = `Initial_Stock_Kaspi_${yyyy}-${mm}-${dd}.xlsx`;

      if (typeof window.downloadExcelBlobSmart === "function") {
        await window.downloadExcelBlobSmart(blob, fileName);
      } else {
        const downloadUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = downloadUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 60000);
      }
    } catch (e) {
      console.error("Ошибка генерации шаблона начальных остатков:", e);
      await window.showKaspiNotice(trKpi("kpi_initial_stock_err") + (e.message || ""), {
        type: "error",
      });
    }
  };
})();
