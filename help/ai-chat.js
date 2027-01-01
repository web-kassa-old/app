/* Trade Control — ИИ-мини-чат помощника по документации (help/) */
(function (global) {
    "use strict";

    // Не дублируем виджет внутри iframe оболочки help/index.html
    var isHostedByHelpShell = false;
    try {
        isHostedByHelpShell = Boolean(
            global.parent &&
            global.parent !== global &&
            global.parent.__TC_HELP_SHELL_HOST
        );
    } catch (e) {
        isHostedByHelpShell = false;
    }
    if (isHostedByHelpShell) return;

    // Если это help/index.html, случайно открытый во внешнем iframe (он сразу редиректит), чат не монтируем
    var isEmbeddedShellRedirect = false;
    try {
        if (global.self !== global.top && document.getElementById("help-shell")) {
            isEmbeddedShellRedirect = true;
        }
    } catch (e) {
        isEmbeddedShellRedirect = false;
    }
    if (isEmbeddedShellRedirect) return;

    if (global.__TC_HELP_AI_CHAT_MOUNTED) return;
    global.__TC_HELP_AI_CHAT_MOUNTED = true;

    var AI_ENDPOINT = "https://tc-help-ai.carmcastll8.workers.dev/";
    var MAX_QUESTION_LEN = 400;
    var MAX_CONTEXT_LEN = 8500;
    var MAX_CONTEXT_ITEMS = 8;
    var MAX_HISTORY_ITEMS = 4;
    var MAX_HISTORY_TEXT_LEN = 600;
    var MAX_TRANSLATE_TEXT_LEN = 2500;
    var TRANSLATE_MIN_GAP_MS = 1000;
    var REQUEST_TIMEOUT_MS = 20000;
    var COOLDOWN_MS = 3000;
    var MOBILE_BREAKPOINT = 640;
    var SESSION_STORAGE_KEY = "tc_help_ai_chat_state_v2";

    var UI_STRINGS = {
        ru: {
            fabLabel: "Спросить ИИ",
            title: "ИИ-помощник",
            subtitle: "По справке Trade Control",
            clearTitle: "Очистить диалог",
            closeTitle: "Закрыть чат",
            welcome: "Здравствуйте! Задайте вопрос по работе кассы, приёмке Excel, Kaspi Магазину, отчётам или Google Таблицам — я найду ответ в справке и дам ссылку на нужный раздел.",
            chips: [
                "Как оформить возврат товара?",
                "Как загрузить накладную из Excel?",
                "Как работает резерв для Kaspi?"
            ],
            placeholder: "Задайте вопрос по справке…",
            sendAria: "Отправить вопрос",
            thinking: "Думаю…",
            translating: "Перевожу…",
            translateErrorFallback: "Не удалось перевести ответ — показан оригинал.",
            hintDefault: "Enter — отправить · Shift+Enter — перенос",
            cooldownText: "Подождите {s} сек…",
            networkError: "Не удалось связаться с помощником (ошибка сети или таймаут). Проверьте интернет и попробуйте снова — ваш вопрос сохранён в поле ввода.",
            serverFallback: "Помощник временно недоступен. Попробуйте поиск по FAQ или напишите в поддержку @tc_hub_pos.",
            emptyAnswerFallback: "Не удалось получить ответ. Попробуйте переформулировать вопрос, воспользоваться поиском по FAQ или написать в @tc_hub_pos.",
            linkPrefix: "Ссылка",
            tocHeader: "Основные разделы справки Trade Control:"
        },
        kz: {
            fabLabel: "ЖИ-ден сұрау",
            title: "ЖИ-көмекші",
            subtitle: "Trade Control анықтамасы бойынша",
            clearTitle: "Диалогты тазарту",
            closeTitle: "Чатты жабу",
            welcome: "Сәлеметсіз бе! Касса жұмысы, Excel қабылдау, Kaspi Дүкен, есептер немесе Google Кестелер бойынша сұрағыңызды жазыңыз — анықтамадан жауап тауып, қажетті бөлімге сілтеме беремін.",
            chips: [
                "Тауарды қайтаруды қалай рәсімдейді?",
                "Excel-ден жүкқұжатты қалай жүктейді?",
                "Kaspi резерві қалай жұмыс істейді?"
            ],
            placeholder: "Анықтама бойынша сұрақ жазыңыз…",
            sendAria: "Сұрақты жіберу",
            thinking: "Ойланудамын…",
            translating: "Аударылуда…",
            translateErrorFallback: "Жауапты аудару мүмкін болмады — түпнұсқасы көрсетілген.",
            hintDefault: "Enter — жіберу · Shift+Enter — жаңа жол",
            cooldownText: "{s} сек күтіңіз…",
            networkError: "Көмекшімен байланысу мүмкін болмады (желі қатесі немесе күту уақыты аяқталды). Интернетті тексеріп қайта көріңіз — сұрағыңыз енгізу өрісінде сақталды.",
            serverFallback: "Көмекші уақытша қолжетімсіз. FAQ іздеуін пайдаланып көріңіз немесе @tc_hub_pos қолдауына жазыңыз.",
            emptyAnswerFallback: "Жауап алу мүмкін болмады. Сұрақты басқаша жазып көріңіз, FAQ іздеуін қолданыңыз немесе @tc_hub_pos арнасына жазыңыз.",
            linkPrefix: "Сілтеме",
            tocHeader: "Trade Control анықтамасының негізгі бөлімдері:"
        }
    };

    // Дополнительный индекс разделов и подразделов help/ (дополняет faq-data.js и служит оглавлением при 0 совпадениях)
    var HELP_SECTIONS_TOC = [
        {
            page: "setup",
            hash: "",
            title: { ru: "Запуск и вход", kz: "Іске қосу және кіру" },
            desc: {
                ru: "Установка на Android, iPhone/iPad и ПК, вход по PIN-коду (старт 1111), роли кассира и менеджера, подключение сотрудников по Ссылке магазина, вывод иконки на экран.",
                kz: "Android, iPhone/iPad және компьютерге орнату, PIN-кодпен кіру (бастапқы 1111), кассир мен менеджер рөлдері, қызметкерлерді дүкен сілтемесімен қосу, белгішені экранға шығару."
            }
        },
        {
            page: "pos",
            hash: "",
            title: { ru: "Главный экран кассы (POS)", kz: "Кассаның негізгі экраны (POS)" },
            desc: {
                ru: "Продажа и возврат, редактирование цены в корзине, поиск и сканер штрихкодов, проверка резерва Kaspi, фото товаров, быстрое редактирование и ручной приход, категории и массовая наценка.",
                kz: "Сату және қайтару, себетте бағаны түзету, іздеу және штрихкод сканері, Kaspi резервін тексеру, тауар фотосы, жылдам өңдеу және қолмен кіріс, санаттар мен жаппай үстеме баға."
            }
        },
        {
            page: "income",
            hash: "",
            title: { ru: "Приёмка товара", kz: "Тауар қабылдау" },
            desc: {
                ru: "Вкладки «Импорт Excel» и «Новый товар», валюты (KZT, USD, CNY, EUR, RUB), разметка таблицы, многостраничные книги, разбор склеенных характеристик, синонимы, логистика и расчёт себестоимости.",
                kz: "«Excel импорттау» және «Жаңа тауар» қойындылары, валюталар (KZT, USD, CNY, EUR, RUB), кестені белгілеу, көп парақты файлдар, біріккен сипаттамаларды бөлу, синонимдер, логистика және өзіндік құн."
            }
        },
        {
            page: "kaspi",
            hash: "",
            title: { ru: "Kaspi Магазин", kz: "Kaspi Дүкен" },
            desc: {
                ru: "Импорт действующего прайса Kaspi и шаблон начальных остатков Initial_Stock, шаблоны категорий и выгрузка Excel, несколько кабинетов, синхронизация заказов и XML-остатков, резерв для Kaspi.",
                kz: "Қолданыстағы Kaspi прайсын импорттау және Initial_Stock бастапқы қалдық шаблоны, санат шаблондары мен Excel жүктеп шығару, бірнеше кабинет, тапсырыс пен XML-қалдық синхрондау, Kaspi резерві."
            }
        },
        {
            page: "reports",
            hash: "",
            title: { ru: "Отчёты и синхронизация", kz: "Есептер және синхрондау" },
            desc: {
                ru: "Отчёты за смену и период, оборот и чистая прибыль (для менеджера), 7 карточек оплат, расшифровка по клику, сверка кассы в конце смены, обновление остатков и работа без интернета.",
                kz: "Ауысым мен кезең есептері, айналым мен таза пайда (менеджерге), 7 төлем карточкасы, толық таратылым, ауысым соңында кассаны тексеру, қалдықтарды жаңарту және интернетсіз жұмыс."
            }
        },
        {
            page: "database",
            hash: "",
            title: { ru: "Google Таблицы и база", kz: "Google Кестелер және база" },
            desc: {
                ru: "Папка POS_System_Data на Google Диске, таблицы Trade Control и POS Config, листы и правило замка 🔒, фоновая синхронизация, очистка базы, ночные бэкапы и аварийное восстановление.",
                kz: "Google Дискідегі POS_System_Data бумасы, Trade Control және POS Config кестелері, парақтар мен 🔒 құлып ережесі, фондық синхрондау, базаны тазалау, түнгі көшірмелер және апатты қалпына келтіру."
            }
        },
        {
            page: "faq",
            hash: "",
            title: { ru: "Частые вопросы (FAQ)", kz: "Жиі қойылатын сұрақтар (FAQ)" },
            desc: {
                ru: "43 быстрых ответа с поиском по всем темам Trade Control POS.",
                kz: "Trade Control POS барлық тақырыптары бойынша іздеуі бар 43 жылдам жауап."
            }
        }
    ];

    var SUPPLEMENTAL_DOCS = [
        {
            id: "doc-income-new-item",
            page: "income",
            hash: "#block-ways",
            title: {
                ru: "Как добавить один новый товар вручную без Excel («Новый товар»)",
                kz: "Excel-сіз бір жаңа тауарды қолмен қалай қосуға болады («Жаңа тауар»)"
            },
            keywords: {
                ru: "новый товар вручную добавить одну позицию без excel штрихкод поставщик категория оприходовать на склад",
                kz: "жаңа тауар қолмен бір позиция қосу excel-сіз штрихкод жеткізуші санат қоймаға кіріске алу"
            },
            text: {
                ru: "В верхней части окна приёмки (зелёная кнопка ↓) выберите вкладку «Новый товар». Введите или отсканируйте штрихкод (камерой телефона или Bluetooth-сканером), укажите наименование, поставщика (или добавьте нового), категорию, количество, цену закупа и розничную цену, затем нажмите «Оприходовать на склад». Товар сразу появится на витрине.",
                kz: "Тауар қабылдау терезесінің жоғарғы бөлігінде (жасыл ↓ түймесі) «Жаңа тауар» қойындысын таңдаңыз. Штрихкодты енгізіңіз не сканерлеңіз (телефон камерасымен не Bluetooth-сканермен), атауын, жеткізушіні, санатты, санын, сатып алу және сату бағасын жазып, «Қоймаға кіріске алу» түймесін басыңыз."
            }
        },
        {
            id: "doc-pos-categories-rename",
            page: "pos",
            hash: "#block-categories",
            title: {
                ru: "Переименование, объединение категорий и массовая наценка",
                kz: "Санаттарды қайта атау, біріктіру және жаппай үстеме баға"
            },
            keywords: {
                ru: "категория переименовать объединить слияние категорий наценка процент округление 100 менеджер долгое нажатие",
                kz: "санат қайта атау біріктіру үстеме баға пайыз дөңгелектеу 100 менеджер ұзақ басу"
            },
            text: {
                ru: "Доступно под PIN-кодом менеджера. Удерживайте название нужной категории над каталогом ~1 секунду — откроется меню «Наценка» или «Переименовать». Массовая наценка работает в % или тенге (для всего магазина зажмите «Все»), цена считается от себестоимости с округлением вверх до 100 ₸. Если при переименовании ввести имя уже существующей категории, товары автоматически объединятся в неё.",
                kz: "Менеджер PIN-кодымен қолжетімді. Каталог үстіндегі санат атауын ~1 секунд басып ұстаңыз — «Үстеме баға» немесе «Қайта атау» мәзірі ашылады. Жаппай үстеме баға % не теңгемен есептеліп, 100 ₸-ге дейін жоғары дөңгелектеледі. Бар санаттың атауын жазсаңыз, тауарлар автоматты түрде сол санатқа бірігеді."
            }
        },
        {
            id: "doc-reports-reconcile",
            page: "reports",
            hash: "#block-reconcile",
            title: {
                ru: "Сверка кассы в конце смены (чек-лист)",
                kz: "Ауысым соңында кассаны тексеру (чек-лист)"
            },
            keywords: {
                ru: "сверка кассы закрытие смены конец дня наличные kaspi qr терминал рассрочка перевод расхождения возвраты",
                kz: "кассаны тексеру ауысымды жабу күн соңы қолма-қол kaspi qr терминал бөліп төлеу аударым қайтарулар"
            },
            text: {
                ru: "1) Откройте Настройки ⚙️ → «Отчёты» 📊 за сегодняшний день (для менеджера выберите сегодня в обоих полях дат). 2) Нажмите карточку «Наличные» и сверьте сумму с деньгами в ящике без учёта утреннего размена. 3) Проверьте карточки «Kaspi QR», «Терминал», «Рассрочка» и «Перевод» по Kaspi Pay, POS-терминалу и карте. 4) Переключите тумблер на «Возвраты» и проверьте способ оплаты возвратов.",
                kz: "1) Бүгінгі күнге Параметрлер ⚙️ → «Есептер» 📊 ашыңыз (менеджер екі күн өрісіне бүгінді таңдайды). 2) «Қолма-қол» карточкасын ашып, кассадағы ақшамен салыстырыңыз (таңғы майда ақшасыз). 3) «Kaspi QR», «Терминал», «Бөліп төлеу» және «Аударым» карточкаларын тексеріңіз. 4) «Қайтарулар» қойындысын ашып, төлем тәсілдерін тексеріңіз."
            }
        },
        {
            id: "doc-pos-kaspi-colors",
            page: "pos",
            hash: "#block-kaspi",
            title: {
                ru: "Цвета статусов кнопки «Проверить резерв Kaspi» в корзине",
                kz: "Себеттегі «Kaspi резервін тексеру» түймесінің түс мәртебелері"
            },
            keywords: {
                ru: "цвета статус красный желтый зеленый серый проверить резерв kaspi корзина конфликт заказа",
                kz: "түстер мәртебе қызыл сары жасыл сұр kaspi резервін тексеру себет тапсырыс қайшылығы"
            },
            text: {
                ru: "Результаты проверки резерва Kaspi в корзине: Красный — прямой конфликт с заказом Kaspi, свободного остатка не хватает (продавцу оплата блокируется, менеджер может подтвердить галочкой); Жёлтый — есть активный резерв Kaspi, но свободного товара достаточно; Зелёный — резерв чистый, продавать безопасно; Серый — токен Kaspi не подключён в настройках.",
                kz: "Себеттегі Kaspi резервін тексеру нәтижелері: Қызыл — Kaspi тапсырысымен қайшылық бар, бос қалдық жетпейді (сатушыға төлем бұғатталады, менеджер құсбелгімен растай алады); Сары — белсенді Kaspi резерві бар, бірақ бос тауар жеткілікті; Жасыл — резерв таза, сатуға болады; Сұр — баптауда Kaspi токені қосылмаған."
            }
        },
        {
            id: "doc-kaspi-templates-manage",
            page: "kaspi",
            hash: "#block-export",
            title: {
                ru: "Загрузка, замена и удаление шаблонов категорий Kaspi",
                kz: "Kaspi санат шаблондарын жүктеу, ауыстыру және өшіру"
            },
            keywords: {
                ru: "шаблон категории kaspi загрузить обновить заменить удалить настройки xlsx xlsm логистика",
                kz: "kaspi санат шаблоны жүктеу жаңарту ауыстыру өшіру параметрлер xlsx xlsm логистика"
            },
            text: {
                ru: "Загрузить пустой шаблон категории Kaspi (.xlsx/.xlsm) можно через Настройки ⚙️ → «Шаблоны Kaspi» 🛒 или прямо при приёмке в режиме «База + Kaspi» через пункт «➕ Новый шаблон». В окне «Шаблоны Kaspi» нажмите 🔄 рядом с шаблоном, чтобы заменить его на обновлённый файл от Kaspi, или 🗑️, чтобы удалить.",
                kz: "Kaspi санатының бос шаблонын (.xlsx/.xlsm) Параметрлер ⚙️ → «Kaspi шаблондары» 🛒 арқылы немесе «База + Kaspi» қабылдау кезінде «➕ Жаңа шаблон» арқылы жүктеуге болады. «Kaspi шаблондары» терезесінде 🔄 арқылы шаблонды жаңартуға, ал 🗑️ арқылы өшіруге болады."
            }
        },
        {
            id: "doc-kaspi-orders-sync",
            page: "kaspi",
            hash: "#block-sync",
            title: {
                ru: "Как автоматически синхронизируются заказы и остатки Kaspi (XML-прайс)",
                kz: "Kaspi тапсырыстары мен қалдықтары (XML-прайс) автоматты түрде қалай синхрондалады"
            },
            keywords: {
                ru: "синхронизация заказов каспи kaspi xml прайс автосписание резерв отмена возврат каждые 5 минут 10 минут",
                kz: "каспи тапсырыс синхрондау kaspi xml прайс автоматты шегеру резерв бас тарту қайтару 5 минут 10 минут"
            },
            text: {
                ru: "Касса проверяет заказы Kaspi каждые 5 минут (при 7+ кабинетах — каждые 10 минут): 1) Заказ оформлен — товар временно уходит в резерв; 2) Покупатель получил заказ — резерв закрывается, товар списывается со склада, в отчёте считаются комиссия, доставка и чистая сумма к выплате; 3) Отмена или возврат — товар возвращается на склад. Наличие на витрине Kaspi обновляется по XML-прайсу примерно раз в час.",
                kz: "Касса Kaspi тапсырыстарын әр 5 минут сайын тексереді (7+ кабинетте — әр 10 минут сайын): 1) Тапсырыс түсті — тауар уақытша резервке өтеді; 2) Сатып алушы алды — резерв жабылып, қоймадан есептен шығарылады; 3) Бас тарту не қайтару — тауар қоймаға оралады. Kaspi витринасындағы қалдық XML-прайс арқылы шамамен сағатына бір рет жаңарады."
            }
        },
        {
            id: "doc-db-sheets-structure",
            page: "database",
            hash: "#sheets",
            title: {
                ru: "Структура листов таблиц Trade Control и POS Config",
                kz: "Trade Control және POS Config кестелерінің парақтар құрылымы"
            },
            keywords: {
                ru: "листы таблицы items shipments incomes transactions logistics synonyms system kaspi_accounts kaspi_templates ндс почта копий",
                kz: "кесте парақтары items shipments incomes transactions logistics synonyms system kaspi_accounts kaspi_templates ққс пошта көшірме"
            },
            text: {
                ru: "Таблица Trade Control содержит листы: Items (товары, цены, резерв Kaspi), Shipments (расходы на доставку/таможню, курс, НДС), Incomes (строки приходов), Transactions (продажи и аудит списания партий FIFO), Logistics и Synonyms. Таблица POS Config содержит листы: System (сотрудники и PIN, типы логистики, НДС по умолчанию, число хранимых копий 30), Kaspi_Accounts (кабинеты Kaspi) и Kaspi_Templates (управляется из приложения). Колонки с замком 🔒 редактировать вручную нельзя.",
                kz: "Trade Control кестесіндегі парақтар: Items (тауарлар, бағалар, Kaspi резерві), Shipments (жеткізу/кеден шығындары, бағам, ҚҚС), Incomes (кірістер), Transactions (сатылымдар және FIFO аудиті), Logistics және Synonyms. POS Config кестесінде: System (қызметкерлер мен PIN, логистика, әдепкі ҚҚС, сақтық көшірмелер саны 30), Kaspi_Accounts (Kaspi кабинеттері) және Kaspi_Templates. Құлып 🔒 бар бағандарды қолмен өзгертуге болмайды."
            }
        },
        {
            id: "doc-setup-roles",
            page: "setup",
            hash: "#block-roles",
            title: {
                ru: "Чем отличаются права Кассира (продавца) и Менеджера",
                kz: "Кассир (сатушы) мен Менеджер құқықтарының айырмашылығы"
            },
            keywords: {
                ru: "роли права доступ кассир продавец менеджер владелец отличие s01 m01 прибыль база настройки",
                kz: "рөлдер құқықтар қолжетімділік кассир сатушы менеджер иесі айырмашылық s01 m01 пайда база"
            },
            text: {
                ru: "Кассир (S01, S02…) может делать продажи и возвраты, работать с фото товаров и смотреть отчёт только за сегодняшнюю смену и только по своим чекам (без прибыли и себестоимости). Менеджер (M01, M02…) дополнительно имеет доступ к отчётам за любой период и чистой прибыли, быстрому редактированию товаров, управлению категориями и наценке, приёмке Excel, Kaspi, доступу к базе на Google Диске и ссылке для сотрудников.",
                kz: "Кассир (S01, S02…) сату, қайтару, тауар фотосымен жұмыс істей алады және тек бүгінгі ауысым бойынша өз чектерінің есебін (пайда мен өзіндік құнсыз) көреді. Менеджер (M01, M02…) қосымша кез келген кезең есептері мен таза пайдаға, тауарды жылдам өңдеуге, санаттар мен үстеме бағаға, Excel қабылдауға, Kaspi-ге, Google Дискідегі базаға және қызметкерлер сілтемесіне қол жеткізе алады."
            }
        }
    ];

    var RU_ENDINGS = [
        "иями", "ями", "ами", "овать", "евать", "ться", "ого", "его", "ому", "ему",
        "ыми", "ими", "иях", "ях", "ах", "ией", "ей", "ой", "ую", "юю",
        "ию", "ью", "ия", "ья", "ие", "ье", "ом", "ем", "ам", "ям",
        "ов", "ев", "ий", "ый", "ая", "яя", "ое", "ее", "ые", "ие",
        "ть", "ти", "ся", "сь", "ы", "и", "а", "я", "у", "ю", "е", "о"
    ];

    var KZ_ENDINGS = [
        "ларды", "лерді", "дарды", "дерді", "тарды", "терді",
        "ларға", "лерге", "дарға", "дерге", "тарға", "терге",
        "ларда", "лерде", "дарда", "дерде", "тарда", "терде",
        "лардан", "лерден", "дардан", "дерден", "тардан", "терден",
        "лары", "лері", "дары", "дері", "тары", "тері",
        "ның", "нің", "дың", "дің", "тың", "тің",
        "дан", "ден", "тан", "тен", "нан", "нен",
        "мен", "бен", "пен", "лар", "лер", "дар", "дер", "тар", "тер",
        "ды", "ді", "ты", "ті", "ны", "ні", "да", "де", "та", "те",
        "ға", "ге", "қа", "ке", "ың", "ің", "ым", "ім", "сы", "сі", "уы", "уі"
    ];

    var state = {
        lang: "ru",
        isOpen: false,
        isSending: false,
        cooldownUntil: 0,
        cooldownTimer: null,
        lastRequestAt: 0,
        translateSeq: 0,
        translateAbortController: null,
        translateDelayTimer: null,
        messages: [],
        abortController: null
    };

    var els = {
        root: null,
        fab: null,
        fabLabel: null,
        panel: null,
        title: null,
        subtitle: null,
        clearBtn: null,
        closeBtn: null,
        messages: null,
        form: null,
        input: null,
        sendBtn: null,
        status: null,
        counter: null
    };

    function detectActiveLang() {
        try {
            var htmlLang = String(document.documentElement.getAttribute("lang") || "").trim().toLowerCase();
            if (htmlLang === "kk" || htmlLang === "kz" || htmlLang.indexOf("kk-") === 0 || htmlLang.indexOf("kz-") === 0) {
                return "kz";
            }
            if (htmlLang === "ru" || htmlLang.indexOf("ru-") === 0) {
                return "ru";
            }
        } catch (e) {}

        try {
            if (global.__TC_HELP_READING && typeof global.__TC_HELP_READING.getPageLang === "function") {
                var readingLang = global.__TC_HELP_READING.getPageLang();
                if (readingLang === "kz" || readingLang === "ru") return readingLang;
            }
        } catch (e) {}

        try {
            var p = String(global.location.pathname || "").toLowerCase();
            if (/-kz(\.html?)?$/.test(p)) return "kz";
            if (/-ru(\.html?)?$/.test(p)) return "ru";
        } catch (e) {}

        return "ru";
    }

    function getUi() {
        return UI_STRINGS[state.lang] || UI_STRINGS.ru;
    }

    function stripHtmlToPlain(html) {
        return String(html || "")
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<\/p>/gi, "\n")
            .replace(/<\/li>/gi, "\n")
            .replace(/<li[^>]*>/gi, "- ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/gi, " ")
            .replace(/&amp;/gi, "&")
            .replace(/&lt;/gi, "<")
            .replace(/&gt;/gi, ">")
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/gi, "'")
            .replace(/[ \t]+/g, " ")
            .replace(/\n[ \t]+/g, "\n")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
    }

    function escapeHtml(raw) {
        return String(raw || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function normalizeForSearch(raw) {
        return String(raw || "")
            .toLowerCase()
            .replace(/ё/g, "е")
            .replace(/[^a-z0-9а-яәғқңөұүһі]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function extractTokens(raw) {
        var norm = normalizeForSearch(raw);
        if (!norm) return [];
        var parts = norm.split(" ");
        var out = [];
        var seen = {};
        for (var i = 0; i < parts.length; i++) {
            var w = parts[i];
            if (w.length < 3) continue;
            if (!seen[w]) {
                seen[w] = true;
                out.push(w);
            }
        }
        return out;
    }

    function stemWord(word, lang) {
        var w = String(word || "");
        if (w.length <= 4) return w;
        var primary = lang === "kz" ? KZ_ENDINGS : RU_ENDINGS;
        var secondary = lang === "kz" ? RU_ENDINGS : KZ_ENDINGS;
        var i, suf;

        for (i = 0; i < primary.length; i++) {
            suf = primary[i];
            if (w.length - suf.length >= 3 && w.slice(w.length - suf.length) === suf) {
                return w.slice(0, w.length - suf.length);
            }
        }
        for (i = 0; i < secondary.length; i++) {
            suf = secondary[i];
            if (w.length - suf.length >= 3 && w.slice(w.length - suf.length) === suf) {
                return w.slice(0, w.length - suf.length);
            }
        }
        return w;
    }

    function buildTokenForms(tokens, lang) {
        var forms = [];
        for (var i = 0; i < tokens.length; i++) {
            var tok = tokens[i];
            var st = stemWord(tok, lang);
            var pref = st.length >= 5 ? st.slice(0, Math.min(6, st.length)) : st;
            forms.push({
                raw: tok,
                stem: st,
                prefix: pref
            });
        }
        return forms;
    }

    function countFieldMatches(fieldWords, queryForms) {
        if (!fieldWords.length || !queryForms.length) return 0;
        var hits = 0;
        for (var q = 0; q < queryForms.length; q++) {
            var qf = queryForms[q];
            var matched = false;
            for (var j = 0; j < fieldWords.length; j++) {
                var fw = fieldWords[j];
                if (fw === qf.raw || fw === qf.stem) {
                    matched = true;
                    break;
                }
                if (qf.stem.length >= 4 && fw.indexOf(qf.stem) === 0) {
                    matched = true;
                    break;
                }
                if (fw.length >= 4 && qf.raw.indexOf(fw) === 0 && fw.length >= qf.stem.length - 1) {
                    matched = true;
                    break;
                }
                if (qf.prefix.length >= 4 && fw.indexOf(qf.prefix) === 0) {
                    matched = true;
                    break;
                }
            }
            if (matched) hits++;
        }
        return hits;
    }

    function buildHelpDocLink(page, hash, lang) {
        var safeLang = lang === "kz" ? "kz" : "ru";
        var safePage = String(page || "index").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "") || "index";
        var safeHash = String(hash || "").trim();
        if (safeHash && safeHash.charAt(0) !== "#") safeHash = "#" + safeHash;
        return "help/" + safePage + "-" + safeLang + ".html" + safeHash;
    }

    function collectKnowledgeCorpus(lang) {
        var safeLang = lang === "kz" ? "kz" : "ru";
        var otherLang = safeLang === "kz" ? "ru" : "kz";
        var corpus = [];
        var i;

        var faqData = global.TC_HELP_FAQ;
        if (faqData && Array.isArray(faqData.items)) {
            for (i = 0; i < faqData.items.length; i++) {
                var item = faqData.items[i];
                if (!item) continue;
                var title = (item.q && (item.q[safeLang] || item.q.ru)) || "";
                var body = stripHtmlToPlain((item.a && (item.a[safeLang] || item.a.ru)) || "");
                var kw = ((item.keywords && item.keywords[safeLang]) || "") + " " + ((item.keywords && item.keywords[otherLang]) || "");
                var page = (item.link && item.link.page) || "faq";
                var hash = (item.link && item.link.hash) || "";
                var linkUrl = buildHelpDocLink(page, hash, safeLang);
                corpus.push({
                    title: title,
                    keywords: kw,
                    body: body,
                    link: linkUrl
                });
            }
        }

        for (i = 0; i < SUPPLEMENTAL_DOCS.length; i++) {
            var doc = SUPPLEMENTAL_DOCS[i];
            corpus.push({
                title: doc.title[safeLang] || doc.title.ru,
                keywords: (doc.keywords[safeLang] || "") + " " + (doc.keywords[otherLang] || ""),
                body: doc.text[safeLang] || doc.text.ru,
                link: buildHelpDocLink(doc.page, doc.hash, safeLang)
            });
        }

        return corpus;
    }

    function buildTocFallbackContext(lang) {
        var safeLang = lang === "kz" ? "kz" : "ru";
        var ui = UI_STRINGS[safeLang] || UI_STRINGS.ru;
        var lines = [ui.tocHeader];
        for (var i = 0; i < HELP_SECTIONS_TOC.length; i++) {
            var sec = HELP_SECTIONS_TOC[i];
            var link = buildHelpDocLink(sec.page, sec.hash, safeLang);
            lines.push(
                "- " +
                (sec.title[safeLang] || sec.title.ru) +
                ": " +
                (sec.desc[safeLang] || sec.desc.ru) +
                " (" + ui.linkPrefix + ": " + link + ")"
            );
        }
        return lines.join("\n").slice(0, MAX_CONTEXT_LEN);
    }

    function buildRelevantContext(question, lang) {
        var safeLang = lang === "kz" ? "kz" : "ru";
        var ui = UI_STRINGS[safeLang] || UI_STRINGS.ru;
        var qTokens = extractTokens(question);
        if (!qTokens.length) {
            return buildTocFallbackContext(safeLang);
        }

        var queryForms = buildTokenForms(qTokens, safeLang);
        var corpus = collectKnowledgeCorpus(safeLang);
        var scored = [];

        for (var i = 0; i < corpus.length; i++) {
            var entry = corpus[i];
            var titleWords = extractTokens(entry.title);
            var kwWords = extractTokens(entry.keywords);
            var bodyWords = extractTokens(entry.body);

            var titleHits = countFieldMatches(titleWords, queryForms);
            var kwHits = countFieldMatches(kwWords, queryForms);
            var bodyHits = countFieldMatches(bodyWords, queryForms);

            var score = titleHits * 3 + kwHits * 2 + bodyHits * 1;
            if (score <= 0) continue;

            // Небольшой бонус за покрытие нескольких разных слов запроса
            var distinctHits = Math.max(titleHits, kwHits, bodyHits);
            if (distinctHits > 1) {
                score += distinctHits;
            }

            scored.push({
                entry: entry,
                score: score,
                order: i
            });
        }

        if (!scored.length) {
            return buildTocFallbackContext(safeLang);
        }

        scored.sort(function (a, b) {
            if (b.score !== a.score) return b.score - a.score;
            return a.order - b.order;
        });

        var top = scored.slice(0, MAX_CONTEXT_ITEMS);
        var chunks = [];
        var totalLen = 0;

        for (var k = 0; k < top.length; k++) {
            var rec = top[k].entry;
            var block =
                "### " + rec.title + "\n" +
                rec.body + "\n" +
                ui.linkPrefix + ": " + rec.link;
            var sepLen = chunks.length > 0 ? 2 : 0;

            if (totalLen + sepLen + block.length <= MAX_CONTEXT_LEN) {
                chunks.push(block);
                totalLen += sepLen + block.length;
            } else {
                var remaining = MAX_CONTEXT_LEN - totalLen - sepLen;
                var footer = "\n" + ui.linkPrefix + ": " + rec.link;
                var header = "### " + rec.title + "\n";
                var availBody = remaining - header.length - footer.length - 1;
                if (availBody >= 120) {
                    chunks.push(header + rec.body.slice(0, availBody).trim() + "…" + footer);
                    totalLen = MAX_CONTEXT_LEN;
                }
                break;
            }
        }

        return chunks.length ? chunks.join("\n\n") : buildTocFallbackContext(safeLang);
    }

    function getActiveTheme() {
        try {
            var attr = String(document.documentElement.getAttribute("data-theme") || "").trim().toLowerCase();
            if (attr === "light" || attr === "dark") return attr;
            return document.documentElement.classList.contains("light-theme") ? "light" : "dark";
        } catch (e) {
            return "dark";
        }
    }

    function isCurrentlyInHelpDir() {
        var path = String(global.location.pathname || "").toLowerCase();
        return /\/help(?:\/|$)/i.test(path);
    }

    function getHelpRelativePrefix() {
        var path = String(global.location.pathname || "");
        if (/\/help$/i.test(path)) return path + "/";
        if (/\/help\//i.test(path)) return "./";
        return "./help/";
    }

    // Строгий валидатор и резолвер ссылок из ответов ИИ
    function resolveSafeHelpLink(rawHref) {
        if (typeof rawHref !== "string") return null;
        var trimmed = rawHref.trim();
        if (!trimmed || trimmed.length > 300) return null;
        if (/[\u0000-\u001F\s\\]/.test(trimmed)) return null;
        if (/^(?:javascript|data|vbscript|file|blob|mailto|tel):/i.test(trimmed)) return null;
        if (trimmed.indexOf("//") === 0) return null;
        if (trimmed.indexOf("..") !== -1) return null;

        // 1. Полный HTTPS URL строго на https://tc-hub.cc/...
        if (/^https:\/\//i.test(trimmed)) {
            try {
                var parsed = new URL(trimmed);
                if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== "tc-hub.cc") {
                    return null;
                }
                var p = String(parsed.pathname || "");
                var helpMatch = p.match(/^\/help\/([a-z0-9._-]+\.html?)?$/i);
                if (helpMatch) {
                    var helpFile = helpMatch[1] || ("index-" + state.lang + ".html");
                    var helpHash = parsed.hash || "";
                    return {
                        href: getHelpRelativePrefix() + helpFile + (parsed.search || "") + helpHash,
                        helpFile: helpFile + (parsed.search || ""),
                        helpHash: helpHash,
                        isInternalHelp: true,
                        isExternalOrigin: false
                    };
                }
                return {
                    href: parsed.toString(),
                    helpFile: "",
                    helpHash: parsed.hash || "",
                    isInternalHelp: false,
                    isExternalOrigin: true
                };
            } catch (e) {
                return null;
            }
        }

        // Запрещаем любые другие протоколы (включая http:// и сторонние схемы)
        if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
            return null;
        }

        // 2. Якорь внутри текущей страницы (#anchor)
        if (trimmed.charAt(0) === "#") {
            if (!/^#[a-z0-9._%-]+$/i.test(trimmed)) return null;
            return {
                href: trimmed,
                helpFile: "",
                helpHash: trimmed,
                isInternalHelp: true,
                isExternalOrigin: false
            };
        }

        // 3. Путь внутри help/ или относительный .html#...
        var hashIdx = trimmed.indexOf("#");
        var hashPart = hashIdx >= 0 ? trimmed.slice(hashIdx) : "";
        var beforeHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
        if (hashPart && !/^#[a-z0-9._%-]+$/i.test(hashPart)) return null;

        var queryIdx = beforeHash.indexOf("?");
        var queryPart = queryIdx >= 0 ? beforeHash.slice(queryIdx) : "";
        var pathPart = queryIdx >= 0 ? beforeHash.slice(0, queryIdx) : beforeHash;
        if (queryPart && !/^\?[a-z0-9=&._%-]*$/i.test(queryPart)) return null;

        var cleanedPath = pathPart.replace(/^\.\//, "").replace(/^\/+/, "");
        var hadHelpPrefix = /^help(?:\/|$)/i.test(cleanedPath);
        if (hadHelpPrefix) {
            cleanedPath = cleanedPath.replace(/^help\/?/i, "");
        }

        if (!cleanedPath && hadHelpPrefix) {
            cleanedPath = "index-" + state.lang + ".html";
        }

        // Допускаем только файл внутри help/ вида name.html (без вложенных папок)
        if (!/^[a-z0-9._-]+\.html?$/i.test(cleanedPath)) {
            return null;
        }

        var prefix = isCurrentlyInHelpDir() ? getHelpRelativePrefix() : "./help/";
        return {
            href: prefix + cleanedPath + queryPart + hashPart,
            helpFile: cleanedPath + queryPart,
            helpHash: hashPart,
            isInternalHelp: true,
            isExternalOrigin: false
        };
    }

    // Безопасный рендер inline Markdown (предварительное экранирование HTML + DOM-узлы без сырого innerHTML)
    function appendSafeInlineMarkdown(parent, rawText) {
        // Сначала экранируем HTML-спецсимволы, затем декодируем обратно в текстовые узлы при вставке,
        // чтобы гарантированно исключить любую HTML-инъекцию и не допускать сырой innerHTML
        var escaped = escapeHtml(rawText);
        var tokenRe = /(\*\*([^*\n]+?)\*\*)|(\[([^\]\n]+?)\]\(([^)\s]+?)\))/g;
        var lastIdx = 0;
        var m;

        function unescapeToText(escStr) {
            return String(escStr || "")
                .replace(/&#39;/g, "'")
                .replace(/&quot;/g, '"')
                .replace(/&gt;/g, ">")
                .replace(/&lt;/g, "<")
                .replace(/&amp;/g, "&");
        }

        while ((m = tokenRe.exec(escaped)) !== null) {
            if (m.index > lastIdx) {
                parent.appendChild(document.createTextNode(unescapeToText(escaped.slice(lastIdx, m.index))));
            }

            if (m[1]) {
                var strong = document.createElement("strong");
                strong.textContent = unescapeToText(m[2]);
                parent.appendChild(strong);
            } else if (m[3]) {
                var linkLabel = unescapeToText(m[4]);
                var linkTargetRaw = unescapeToText(m[5]);
                var resolved = resolveSafeHelpLink(linkTargetRaw);
                if (resolved) {
                    var a = document.createElement("a");
                    a.className = "tc-ai-link";
                    a.setAttribute("href", resolved.href);
                    if (resolved.isInternalHelp) {
                        a.setAttribute("data-tc-ai-help-file", resolved.helpFile || "");
                        a.setAttribute("data-tc-ai-help-hash", resolved.helpHash || "");
                    } else if (resolved.isExternalOrigin) {
                        a.setAttribute("target", "_blank");
                        a.setAttribute("rel", "noopener noreferrer");
                    }
                    a.textContent = linkLabel;
                    parent.appendChild(a);
                } else {
                    parent.appendChild(document.createTextNode(linkLabel + " (" + linkTargetRaw + ")"));
                }
            }

            lastIdx = tokenRe.lastIndex;
        }

        if (lastIdx < escaped.length) {
            parent.appendChild(document.createTextNode(unescapeToText(escaped.slice(lastIdx))));
        }
    }

    function renderSafeMarkdownFragment(rawText) {
        var container = document.createElement("div");
        container.className = "tc-ai-md";

        var normalized = String(rawText || "").replace(/\r\n?/g, "\n").trim();
        if (!normalized) return container;

        var lines = normalized.split("\n");
        var currentList = null;
        var currentListType = "";
        var paraLines = [];

        function flushParagraph() {
            if (!paraLines.length) return;
            var p = document.createElement("p");
            for (var i = 0; i < paraLines.length; i++) {
                if (i > 0) p.appendChild(document.createElement("br"));
                appendSafeInlineMarkdown(p, paraLines[i]);
            }
            container.appendChild(p);
            paraLines = [];
        }

        function flushList() {
            if (currentList) {
                container.appendChild(currentList);
                currentList = null;
                currentListType = "";
            }
        }

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            var trimmed = line.trim();

            if (!trimmed) {
                flushParagraph();
                flushList();
                continue;
            }

            var ulMatch = trimmed.match(/^(?:[-*•])\s+(.+)$/);
            if (ulMatch) {
                flushParagraph();
                if (currentListType !== "ul") {
                    flushList();
                    currentList = document.createElement("ul");
                    currentListType = "ul";
                }
                var ulLi = document.createElement("li");
                appendSafeInlineMarkdown(ulLi, ulMatch[1]);
                currentList.appendChild(ulLi);
                continue;
            }

            var olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
            if (olMatch) {
                flushParagraph();
                if (currentListType !== "ol") {
                    flushList();
                    currentList = document.createElement("ol");
                    currentListType = "ol";
                }
                var olLi = document.createElement("li");
                appendSafeInlineMarkdown(olLi, olMatch[1]);
                currentList.appendChild(olLi);
                continue;
            }

            flushList();
            paraLines.push(trimmed);
        }

        flushParagraph();
        flushList();
        return container;
    }

    function createSvgIcon(type) {
        var svgNS = "http://www.w3.org/2000/svg";
        var svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "2");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");

        var p;
        if (type === "spark") {
            p = document.createElementNS(svgNS, "path");
            p.setAttribute("d", "M12 3l1.9 5.3L19 10.2l-5.1 1.9L12 17.4l-1.9-5.3L5 10.2l5.1-1.9L12 3z");
            svg.appendChild(p);
            var p2 = document.createElementNS(svgNS, "path");
            p2.setAttribute("d", "M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z");
            svg.appendChild(p2);
        } else if (type === "trash") {
            var poly1 = document.createElementNS(svgNS, "polyline");
            poly1.setAttribute("points", "3 6 5 6 21 6");
            svg.appendChild(poly1);
            p = document.createElementNS(svgNS, "path");
            p.setAttribute("d", "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6");
            svg.appendChild(p);
            var p3 = document.createElementNS(svgNS, "path");
            p3.setAttribute("d", "M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2");
            svg.appendChild(p3);
        } else if (type === "send") {
            p = document.createElementNS(svgNS, "path");
            p.setAttribute("d", "M22 2L11 13");
            svg.appendChild(p);
            var poly2 = document.createElementNS(svgNS, "polygon");
            poly2.setAttribute("points", "22 2 15 22 11 13 2 9 22 2");
            svg.appendChild(poly2);
        }
        return svg;
    }

    // Обновляет суффиксы внутренних ссылок (-ru.html <-> -kz.html) в Markdown-ответе под целевой язык
    function localizeHelpLinksInMarkdown(markdownText, targetLang) {
        var safeLang = targetLang === "kz" ? "kz" : "ru";
        var otherLang = safeLang === "kz" ? "ru" : "kz";
        var suffixRe = new RegExp("([a-z0-9._-]+)-" + otherLang + "(\\.html?(?:\\?[^)\\s#]*)?(?:#[^)\\s]*)?)$", "i");
        return String(markdownText || "").replace(/(\[[^\]\n]+?\]\()([^)\s]+?)(\))/g, function (full, open, url, close) {
            if (!resolveSafeHelpLink(url)) return full;
            if (!suffixRe.test(url)) return full;
            return open + url.replace(suffixRe, "$1-" + safeLang + "$2") + close;
        });
    }

    function getAssistantDisplayText(msg, lang) {
        if (!msg) return "";
        var safeLang = lang === "kz" ? "kz" : "ru";
        if (msg.variants && typeof msg.variants[safeLang] === "string" && msg.variants[safeLang].trim()) {
            return msg.variants[safeLang];
        }
        return String(msg.text || "");
    }

    function getAssistantSourceText(msg) {
        if (!msg) return "";
        if (msg.variants) {
            if (msg.lang && typeof msg.variants[msg.lang] === "string" && msg.variants[msg.lang].trim()) {
                return msg.variants[msg.lang];
            }
            if (typeof msg.variants.ru === "string" && msg.variants.ru.trim()) return msg.variants.ru;
            if (typeof msg.variants.kz === "string" && msg.variants.kz.trim()) return msg.variants.kz;
        }
        return String(msg.text || "");
    }

    function getLastAssistantMessage() {
        for (var i = state.messages.length - 1; i >= 0; i--) {
            if (state.messages[i] && state.messages[i].role === "assistant") {
                return state.messages[i];
            }
        }
        return null;
    }

    function saveSessionState(extra) {
        try {
            var toStore = [];
            for (var i = 0; i < state.messages.length; i++) {
                var m = state.messages[i];
                if (!m || typeof m.text !== "string") continue;
                if (m.role === "user") {
                    toStore.push({ role: "user", text: m.text });
                } else if (m.role === "assistant") {
                    var cleanVariants = {};
                    if (m.variants && typeof m.variants === "object") {
                        if (typeof m.variants.ru === "string" && m.variants.ru.trim()) cleanVariants.ru = m.variants.ru;
                        if (typeof m.variants.kz === "string" && m.variants.kz.trim()) cleanVariants.kz = m.variants.kz;
                    }
                    var baseLang = m.lang === "kz" ? "kz" : "ru";
                    if (!cleanVariants[baseLang] && m.text.trim()) {
                        cleanVariants[baseLang] = m.text;
                    }
                    toStore.push({
                        role: "assistant",
                        lang: baseLang,
                        text: m.text,
                        variants: cleanVariants
                    });
                }
            }
            var payload = {
                v: 2,
                isOpen: Boolean(state.isOpen),
                lastRequestAt: Number(state.lastRequestAt || 0),
                pendingTranslateLang: extra && typeof extra.pendingTranslateLang === "string" ? extra.pendingTranslateLang : "",
                messages: toStore.slice(-16)
            };
            if (!payload.isOpen && !payload.messages.length && !payload.pendingTranslateLang) {
                global.sessionStorage.removeItem(SESSION_STORAGE_KEY);
            } else {
                global.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
            }
        } catch (e) {}
    }

    function loadSessionState() {
        var empty = { isOpen: false, lastRequestAt: 0, pendingTranslateLang: "", messages: [] };
        try {
            var raw = global.sessionStorage.getItem(SESSION_STORAGE_KEY);
            if (!raw) return empty;
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== "object") return empty;

            var list = Array.isArray(parsed.messages) ? parsed.messages : (Array.isArray(parsed) ? parsed : []);
            var valid = [];
            for (var i = 0; i < list.length; i++) {
                var m = list[i];
                if (!m || typeof m.text !== "string" || !m.text.trim()) continue;
                if (m.role === "user") {
                    valid.push({ role: "user", text: m.text });
                } else if (m.role === "assistant") {
                    var msgLang = m.lang === "kz" ? "kz" : "ru";
                    var variants = {};
                    if (m.variants && typeof m.variants === "object") {
                        if (typeof m.variants.ru === "string" && m.variants.ru.trim()) variants.ru = m.variants.ru;
                        if (typeof m.variants.kz === "string" && m.variants.kz.trim()) variants.kz = m.variants.kz;
                    }
                    if (!variants[msgLang]) {
                        variants[msgLang] = m.text;
                    }
                    valid.push({
                        role: "assistant",
                        lang: msgLang,
                        text: m.text,
                        variants: variants,
                        translating: false,
                        translateError: ""
                    });
                }
            }
            return {
                isOpen: Boolean(parsed.isOpen),
                lastRequestAt: Number(parsed.lastRequestAt || 0) || 0,
                pendingTranslateLang: parsed.pendingTranslateLang === "kz" || parsed.pendingTranslateLang === "ru" ? parsed.pendingTranslateLang : "",
                messages: valid
            };
        } catch (e) {
            return empty;
        }
    }

    function buildHistoryPayload() {
        var clean = [];
        for (var i = 0; i < state.messages.length; i++) {
            var m = state.messages[i];
            if (m && (m.role === "user" || m.role === "assistant") && m.text) {
                var txt = m.role === "assistant" ? getAssistantDisplayText(m, state.lang) : m.text;
                clean.push({
                    role: m.role,
                    text: String(txt).slice(0, MAX_HISTORY_TEXT_LEN)
                });
            }
        }
        return clean.slice(-MAX_HISTORY_ITEMS);
    }

    function scrollMessagesToBottom() {
        if (!els.messages) return;
        els.messages.scrollTop = els.messages.scrollHeight;
    }

    function autoResizeInput() {
        if (!els.input) return;
        els.input.style.height = "auto";
        var nextH = Math.min(104, Math.max(40, els.input.scrollHeight));
        els.input.style.height = nextH + "px";
    }

    function updateComposerState() {
        if (!els.input || !els.sendBtn || !els.counter || !els.status) return;
        var ui = getUi();
        var len = els.input.value.length;
        els.counter.textContent = len + " / " + MAX_QUESTION_LEN;
        els.counter.classList.toggle("is-limit", len >= MAX_QUESTION_LEN - 20);

        var now = Date.now();
        var remainMs = state.cooldownUntil - now;
        var inCooldown = remainMs > 0;
        var hasText = els.input.value.trim().length > 0;

        els.sendBtn.disabled = state.isSending || inCooldown || !hasText;

        if (state.isSending) {
            els.status.textContent = ui.thinking;
        } else if (inCooldown) {
            var secs = Math.max(1, Math.ceil(remainMs / 1000));
            els.status.textContent = ui.cooldownText.replace("{s}", String(secs));
        } else {
            els.status.textContent = ui.hintDefault;
        }

        if (els.messages) {
            var chips = els.messages.querySelectorAll(".tc-ai-chip");
            for (var i = 0; i < chips.length; i++) {
                chips[i].disabled = state.isSending || inCooldown;
            }
        }
    }

    function startCooldown() {
        state.cooldownUntil = Date.now() + COOLDOWN_MS;
        if (state.cooldownTimer) {
            clearInterval(state.cooldownTimer);
        }
        updateComposerState();
        state.cooldownTimer = setInterval(function () {
            if (Date.now() >= state.cooldownUntil) {
                clearInterval(state.cooldownTimer);
                state.cooldownTimer = null;
                state.cooldownUntil = 0;
            }
            updateComposerState();
        }, 250);
    }

    function renderMessages() {
        if (!els.messages) return;
        var ui = getUi();
        while (els.messages.firstChild) {
            els.messages.removeChild(els.messages.firstChild);
        }

        if (state.messages.length === 0) {
            var welcomeWrap = document.createElement("div");
            welcomeWrap.className = "tc-ai-welcome";

            var welcomeBubble = document.createElement("div");
            welcomeBubble.className = "tc-ai-msg tc-ai-msg--assistant";
            welcomeBubble.textContent = ui.welcome;
            welcomeWrap.appendChild(welcomeBubble);

            var chipsWrap = document.createElement("div");
            chipsWrap.className = "tc-ai-chips";
            for (var c = 0; c < ui.chips.length; c++) {
                var chipText = ui.chips[c];
                var chipBtn = document.createElement("button");
                chipBtn.type = "button";
                chipBtn.className = "tc-ai-chip";
                chipBtn.textContent = chipText;
                chipBtn.setAttribute("data-tc-ai-chip", chipText);
                chipsWrap.appendChild(chipBtn);
            }
            welcomeWrap.appendChild(chipsWrap);
            els.messages.appendChild(welcomeWrap);
        } else {
            for (var i = 0; i < state.messages.length; i++) {
                var m = state.messages[i];
                var bubble = document.createElement("div");
                if (m.role === "user") {
                    bubble.className = "tc-ai-msg tc-ai-msg--user";
                    bubble.textContent = m.text;
                } else if (m.role === "error") {
                    bubble.className = "tc-ai-msg tc-ai-msg--error";
                    bubble.textContent = m.text;
                } else {
                    bubble.className = "tc-ai-msg tc-ai-msg--assistant";
                    bubble.appendChild(renderSafeMarkdownFragment(getAssistantDisplayText(m, state.lang)));
                    if (m.translating) {
                        var trStatus = document.createElement("div");
                        trStatus.className = "tc-ai-translate-status";
                        trStatus.setAttribute("role", "status");
                        trStatus.setAttribute("aria-live", "polite");

                        var trDots = document.createElement("span");
                        trDots.className = "tc-ai-dots tc-ai-dots--sm";
                        trDots.setAttribute("aria-hidden", "true");
                        trDots.appendChild(document.createElement("span"));
                        trDots.appendChild(document.createElement("span"));
                        trDots.appendChild(document.createElement("span"));

                        var trText = document.createElement("span");
                        trText.textContent = ui.translating;

                        trStatus.appendChild(trDots);
                        trStatus.appendChild(trText);
                        bubble.appendChild(trStatus);
                    } else if (m.translateError) {
                        var trErr = document.createElement("div");
                        trErr.className = "tc-ai-translate-err";
                        trErr.textContent = m.translateError;
                        bubble.appendChild(trErr);
                    }
                }
                els.messages.appendChild(bubble);
            }
        }

        if (state.isSending) {
            var loadEl = document.createElement("div");
            loadEl.className = "tc-ai-loading";
            loadEl.setAttribute("role", "status");
            loadEl.setAttribute("aria-live", "polite");

            var dots = document.createElement("span");
            dots.className = "tc-ai-dots";
            dots.setAttribute("aria-hidden", "true");
            dots.appendChild(document.createElement("span"));
            dots.appendChild(document.createElement("span"));
            dots.appendChild(document.createElement("span"));

            var lbl = document.createElement("span");
            lbl.textContent = ui.thinking;

            loadEl.appendChild(dots);
            loadEl.appendChild(lbl);
            els.messages.appendChild(loadEl);
        }

        updateComposerState();
        scrollMessagesToBottom();
    }

    function applyUiLanguage() {
        var ui = getUi();
        if (els.fabLabel) els.fabLabel.textContent = ui.fabLabel;
        if (els.fab) els.fab.setAttribute("aria-label", ui.fabLabel);
        if (els.title) els.title.textContent = ui.title;
        if (els.subtitle) els.subtitle.textContent = ui.subtitle;
        if (els.clearBtn) {
            els.clearBtn.setAttribute("title", ui.clearTitle);
            els.clearBtn.setAttribute("aria-label", ui.clearTitle);
        }
        if (els.closeBtn) {
            els.closeBtn.setAttribute("title", ui.closeTitle);
            els.closeBtn.setAttribute("aria-label", ui.closeTitle);
        }
        if (els.input) {
            els.input.setAttribute("placeholder", ui.placeholder);
            els.input.setAttribute("aria-label", ui.placeholder);
        }
        if (els.sendBtn) {
            els.sendBtn.setAttribute("aria-label", ui.sendAria);
            els.sendBtn.setAttribute("title", ui.sendAria);
        }
        renderMessages();
    }

    function syncVisualViewport() {
        if (!els.panel) return;
        if (global.innerWidth > MOBILE_BREAKPOINT) {
            els.panel.style.removeProperty("--tc-ai-vv-height");
            els.panel.style.removeProperty("--tc-ai-vv-top");
            return;
        }
        if (global.visualViewport) {
            var vv = global.visualViewport;
            els.panel.style.setProperty("--tc-ai-vv-height", Math.round(vv.height) + "px");
            els.panel.style.setProperty("--tc-ai-vv-top", Math.max(0, Math.round(vv.offsetTop)) + "px");
            scrollMessagesToBottom();
        }
    }

    function cancelPendingTranslation() {
        state.translateSeq += 1;
        if (state.translateDelayTimer) {
            clearTimeout(state.translateDelayTimer);
            state.translateDelayTimer = null;
        }
        if (state.translateAbortController) {
            try {
                state.translateAbortController.abort();
            } catch (e) {}
            state.translateAbortController = null;
        }
        for (var i = 0; i < state.messages.length; i++) {
            if (state.messages[i] && state.messages[i].role === "assistant") {
                state.messages[i].translating = false;
            }
        }
    }

    function translateLastAssistantMessageIfNeeded(targetLang) {
        var safeLang = targetLang === "kz" ? "kz" : "ru";
        cancelPendingTranslation();

        if (state.isSending) return;
        var lastMsg = getLastAssistantMessage();
        if (!lastMsg) return;

        lastMsg.translateError = "";
        if (!lastMsg.variants || typeof lastMsg.variants !== "object") {
            lastMsg.variants = {};
            lastMsg.variants[lastMsg.lang === "kz" ? "kz" : "ru"] = String(lastMsg.text || "");
        }

        // Если вариант для выбранного языка уже есть — подставляем мгновенно без запроса
        if (typeof lastMsg.variants[safeLang] === "string" && lastMsg.variants[safeLang].trim()) {
            saveSessionState();
            renderMessages();
            return;
        }

        var sourceText = getAssistantSourceText(lastMsg).trim().slice(0, MAX_TRANSLATE_TEXT_LEN);
        if (!sourceText) return;

        var mySeq = ++state.translateSeq;
        lastMsg.translating = true;
        lastMsg.translateError = "";
        renderMessages();

        var runTranslateFetch = function () {
            state.translateDelayTimer = null;
            if (mySeq !== state.translateSeq || state.lang !== safeLang) return;

            var controller = typeof global.AbortController === "function" ? new global.AbortController() : null;
            state.translateAbortController = controller;
            var timedOut = false;
            var timeoutId = setTimeout(function () {
                timedOut = true;
                if (controller) {
                    try {
                        controller.abort();
                    } catch (e) {}
                }
            }, REQUEST_TIMEOUT_MS);

            state.lastRequestAt = Date.now();
            saveSessionState();

            var fetchOpts = {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    mode: "translate",
                    lang: safeLang,
                    text: sourceText
                })
            };
            if (controller) {
                fetchOpts.signal = controller.signal;
            }

            global.fetch(AI_ENDPOINT, fetchOpts)
                .then(function (res) {
                    return res.text().then(function (txt) {
                        var parsed = null;
                        try {
                            parsed = txt ? JSON.parse(txt) : null;
                        } catch (e) {
                            parsed = null;
                        }
                        return { status: res.status, ok: res.ok, data: parsed };
                    });
                })
                .then(function (result) {
                    clearTimeout(timeoutId);
                    if (state.translateAbortController === controller) {
                        state.translateAbortController = null;
                    }
                    state.lastRequestAt = Date.now();

                    // Игнорируем запоздавший ответ, если язык уже переключили обратно или запустили новый запрос
                    if (mySeq !== state.translateSeq || state.lang !== safeLang) {
                        return;
                    }

                    lastMsg.translating = false;
                    var data = result.data;

                    if (result.status === 200 && result.ok && data && data.ok === true && typeof data.answer === "string" && data.answer.trim()) {
                        lastMsg.variants[safeLang] = localizeHelpLinksInMarkdown(data.answer.trim(), safeLang);
                        lastMsg.translateError = "";
                        saveSessionState();
                    } else {
                        var errMsg =
                            data && typeof data.message === "string" && data.message.trim()
                                ? data.message.trim()
                                : getUi().translateErrorFallback;
                        lastMsg.translateError = errMsg;
                    }
                    renderMessages();
                })
                .catch(function (err) {
                    clearTimeout(timeoutId);
                    if (state.translateAbortController === controller) {
                        state.translateAbortController = null;
                    }
                    if (!timedOut && err && err.name === "AbortError") {
                        return;
                    }
                    if (mySeq !== state.translateSeq || state.lang !== safeLang) {
                        return;
                    }
                    lastMsg.translating = false;
                    lastMsg.translateError = getUi().translateErrorFallback;
                    renderMessages();
                });
        };

        var elapsed = Date.now() - Number(state.lastRequestAt || 0);
        var waitMs = elapsed >= 0 && elapsed < TRANSLATE_MIN_GAP_MS ? TRANSLATE_MIN_GAP_MS - elapsed : 0;
        if (waitMs > 0) {
            state.translateDelayTimer = setTimeout(runTranslateFetch, waitMs);
        } else {
            runTranslateFetch();
        }
    }

    function handleLanguageChange(nextLang) {
        var safeLang = nextLang === "kz" ? "kz" : "ru";
        if (safeLang === state.lang) return;
        state.lang = safeLang;
        applyUiLanguage();
        translateLastAssistantMessageIfNeeded(safeLang);
    }

    function openPanel(opts) {
        if (!els.panel || !els.fab) return;
        state.isOpen = true;
        els.panel.hidden = false;
        els.fab.classList.add("is-hidden");
        els.fab.setAttribute("aria-expanded", "true");
        saveSessionState();
        syncVisualViewport();
        renderMessages();
        if (!(opts && opts.skipFocus)) {
            setTimeout(function () {
                if (els.input && state.isOpen && global.innerWidth > MOBILE_BREAKPOINT) {
                    els.input.focus();
                }
            }, 60);
        }
    }

    function closePanel() {
        if (!els.panel || !els.fab) return;
        state.isOpen = false;
        els.panel.hidden = true;
        els.fab.classList.remove("is-hidden");
        els.fab.setAttribute("aria-expanded", "false");
        saveSessionState();
    }

    function clearDialog() {
        cancelPendingTranslation();
        if (state.abortController) {
            try {
                state.abortController.abort();
            } catch (e) {}
            state.abortController = null;
        }
        state.isSending = false;
        state.messages = [];
        saveSessionState();
        renderMessages();
        if (els.input) {
            els.input.focus();
        }
    }

    function sendQuestion(rawQuestion) {
        if (state.isSending || Date.now() < state.cooldownUntil) return;
        var cleanQuestion = String(rawQuestion || "").trim().slice(0, MAX_QUESTION_LEN);
        if (!cleanQuestion) return;

        cancelPendingTranslation();
        var lang = state.lang;
        var historyPayload = buildHistoryPayload();
        var contextPayload = buildRelevantContext(cleanQuestion, lang);
        state.lastRequestAt = Date.now();

        // Оптимистично добавляем вопрос пользователя в ленту;
        // при сетевой ошибке/таймауте вернём текст в поле ввода и не потеряем его
        var userMsg = { role: "user", text: cleanQuestion };
        state.messages.push(userMsg);
        state.isSending = true;

        if (els.input) {
            els.input.value = "";
            autoResizeInput();
        }
        renderMessages();

        var controller = typeof global.AbortController === "function" ? new global.AbortController() : null;
        state.abortController = controller;
        var timedOut = false;
        var timeoutId = setTimeout(function () {
            timedOut = true;
            if (controller) {
                try {
                    controller.abort();
                } catch (e) {}
            }
        }, REQUEST_TIMEOUT_MS);

        var fetchOpts = {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                lang: lang,
                question: cleanQuestion,
                context: contextPayload,
                history: historyPayload
            })
        };
        if (controller) {
            fetchOpts.signal = controller.signal;
        }

        global.fetch(AI_ENDPOINT, fetchOpts)
            .then(function (res) {
                return res
                    .text()
                    .then(function (txt) {
                        var parsed = null;
                        try {
                            parsed = txt ? JSON.parse(txt) : null;
                        } catch (e) {
                            parsed = null;
                        }
                        return { status: res.status, ok: res.ok, data: parsed };
                    });
            })
            .then(function (result) {
                clearTimeout(timeoutId);
                if (state.abortController === controller) {
                    state.abortController = null;
                }
                state.isSending = false;
                state.lastRequestAt = Date.now();

                var data = result.data;
                var latestUi = getUi();

                if (result.status === 200 && result.ok && data && data.ok === true) {
                    var answer = typeof data.answer === "string" ? data.answer.trim() : "";
                    if (answer) {
                        var localizedAnswer = localizeHelpLinksInMarkdown(answer, lang);
                        var variants = {};
                        variants[lang] = localizedAnswer;
                        state.messages.push({
                            role: "assistant",
                            lang: lang,
                            text: localizedAnswer,
                            variants: variants,
                            translating: false,
                            translateError: ""
                        });
                        saveSessionState();
                        if (state.lang !== lang) {
                            translateLastAssistantMessageIfNeeded(state.lang);
                        }
                    } else {
                        state.messages.push({ role: "error", text: latestUi.emptyAnswerFallback });
                    }
                } else {
                    var msg =
                        data && typeof data.message === "string" && data.message.trim()
                            ? data.message.trim()
                            : latestUi.serverFallback;
                    state.messages.push({ role: "error", text: msg });
                }

                startCooldown();
                renderMessages();
            })
            .catch(function (err) {
                clearTimeout(timeoutId);
                if (state.abortController === controller) {
                    state.abortController = null;
                }
                // Если пользователь сам нажал «Очистить», тихо выходим
                if (!timedOut && err && err.name === "AbortError" && !state.isSending) {
                    return;
                }

                state.isSending = false;

                // Убираем несостоявшийся пузырь вопроса и восстанавливаем текст в поле ввода
                if (state.messages.length > 0 && state.messages[state.messages.length - 1] === userMsg) {
                    state.messages.pop();
                }
                if (els.input && !els.input.value.trim()) {
                    els.input.value = cleanQuestion;
                    autoResizeInput();
                }

                state.messages.push({ role: "error", text: getUi().networkError });
                startCooldown();
                renderMessages();
            });
    }

    function handleAnswerLinkClick(e) {
        var anchor = e.target && typeof e.target.closest === "function" ? e.target.closest("a.tc-ai-link") : null;
        if (!anchor) return;

        var isMobile = global.innerWidth <= MOBILE_BREAKPOINT;
        var helpFile = anchor.getAttribute("data-tc-ai-help-file") || "";
        var helpHash = anchor.getAttribute("data-tc-ai-help-hash") || "";

        // Если работаем внутри оболочки help/index.html — открываем ссылку прямо во фрейме справки
        if ((helpFile || helpHash) && typeof global.__TC_HELP_SHELL_OPEN_LINK === "function") {
            e.preventDefault();
            if (isMobile) {
                closePanel();
            }
            global.__TC_HELP_SHELL_OPEN_LINK(helpFile, helpHash);
            return;
        }

        // На прямых контентных страницах пробрасываем актуальную тему в ссылку и сворачиваем чат на мобильных
        if (helpFile) {
            try {
                var rawHref = anchor.getAttribute("href") || "";
                var u = new URL(rawHref, global.location.href);
                u.searchParams.set("theme", getActiveTheme());
                if (rawHref.indexOf("://") === -1) {
                    var basePath = rawHref.split("?")[0].split("#")[0];
                    anchor.setAttribute("href", basePath + u.search + u.hash);
                } else {
                    anchor.setAttribute("href", u.toString());
                }
            } catch (err) {}
        }

        if (isMobile) {
            closePanel();
        }
    }

    function mountWidget() {
        if (!document.body || document.getElementById("tc-ai-chat-root")) return;

        state.lang = detectActiveLang();
        var savedSession = loadSessionState();
        state.messages = savedSession.messages;
        state.lastRequestAt = savedSession.lastRequestAt;
        document.body.classList.add("tc-ai-mounted");

        var root = document.createElement("div");
        root.id = "tc-ai-chat-root";
        root.className = "tc-ai-root";

        // Плавающая кнопка
        var fab = document.createElement("button");
        fab.type = "button";
        fab.id = "tc-ai-fab";
        fab.className = "tc-ai-fab";
        fab.setAttribute("aria-haspopup", "dialog");
        fab.setAttribute("aria-expanded", "false");
        fab.setAttribute("aria-controls", "tc-ai-panel");

        var fabIco = document.createElement("span");
        fabIco.className = "tc-ai-fab-ico";
        fabIco.appendChild(createSvgIcon("spark"));

        var fabLabel = document.createElement("span");
        fabLabel.className = "tc-ai-fab-label";

        fab.appendChild(fabIco);
        fab.appendChild(fabLabel);

        // Панель чата
        var panel = document.createElement("section");
        panel.id = "tc-ai-panel";
        panel.className = "tc-ai-panel";
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-modal", "false");
        panel.setAttribute("aria-labelledby", "tc-ai-title");
        panel.hidden = true;

        var header = document.createElement("header");
        header.className = "tc-ai-header";

        var headerInfo = document.createElement("div");
        headerInfo.className = "tc-ai-header-info";

        var badgeIco = document.createElement("div");
        badgeIco.className = "tc-ai-badge-ico";
        badgeIco.appendChild(createSvgIcon("spark"));

        var titleWrap = document.createElement("div");
        titleWrap.className = "tc-ai-title-wrap";

        var titleEl = document.createElement("div");
        titleEl.id = "tc-ai-title";
        titleEl.className = "tc-ai-title";

        var subtitleEl = document.createElement("div");
        subtitleEl.className = "tc-ai-subtitle";

        titleWrap.appendChild(titleEl);
        titleWrap.appendChild(subtitleEl);
        headerInfo.appendChild(badgeIco);
        headerInfo.appendChild(titleWrap);

        var actions = document.createElement("div");
        actions.className = "tc-ai-header-actions";

        var clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "tc-ai-icon-btn";
        clearBtn.appendChild(createSvgIcon("trash"));

        var closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "tc-ai-icon-btn";
        closeBtn.textContent = "×";

        actions.appendChild(clearBtn);
        actions.appendChild(closeBtn);
        header.appendChild(headerInfo);
        header.appendChild(actions);

        var messagesEl = document.createElement("div");
        messagesEl.className = "tc-ai-messages";
        messagesEl.setAttribute("aria-live", "polite");

        var footer = document.createElement("footer");
        footer.className = "tc-ai-footer";

        var form = document.createElement("form");
        form.className = "tc-ai-form";
        form.setAttribute("novalidate", "");

        var input = document.createElement("textarea");
        input.className = "tc-ai-input";
        input.setAttribute("rows", "1");
        input.setAttribute("maxlength", String(MAX_QUESTION_LEN));
        input.setAttribute("autocomplete", "off");

        var sendBtn = document.createElement("button");
        sendBtn.type = "submit";
        sendBtn.className = "tc-ai-send";
        sendBtn.appendChild(createSvgIcon("send"));

        form.appendChild(input);
        form.appendChild(sendBtn);

        var meta = document.createElement("div");
        meta.className = "tc-ai-meta";

        var statusEl = document.createElement("span");
        statusEl.className = "tc-ai-status";

        var counterEl = document.createElement("span");
        counterEl.className = "tc-ai-counter";

        meta.appendChild(statusEl);
        meta.appendChild(counterEl);

        footer.appendChild(form);
        footer.appendChild(meta);

        panel.appendChild(header);
        panel.appendChild(messagesEl);
        panel.appendChild(footer);

        root.appendChild(fab);
        root.appendChild(panel);
        document.body.appendChild(root);

        els.root = root;
        els.fab = fab;
        els.fabLabel = fabLabel;
        els.panel = panel;
        els.title = titleEl;
        els.subtitle = subtitleEl;
        els.clearBtn = clearBtn;
        els.closeBtn = closeBtn;
        els.messages = messagesEl;
        els.form = form;
        els.input = input;
        els.sendBtn = sendBtn;
        els.status = statusEl;
        els.counter = counterEl;

        // События UI
        fab.addEventListener("click", openPanel);
        closeBtn.addEventListener("click", closePanel);
        clearBtn.addEventListener("click", clearDialog);

        form.addEventListener("submit", function (e) {
            e.preventDefault();
            sendQuestion(input.value);
        });

        input.addEventListener("input", function () {
            if (input.value.length > MAX_QUESTION_LEN) {
                input.value = input.value.slice(0, MAX_QUESTION_LEN);
            }
            autoResizeInput();
            updateComposerState();
        });

        input.addEventListener("keydown", function (e) {
            if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
                e.preventDefault();
                sendQuestion(input.value);
            }
        });

        messagesEl.addEventListener("click", function (e) {
            var chip = e.target && typeof e.target.closest === "function" ? e.target.closest("button[data-tc-ai-chip]") : null;
            if (chip) {
                var q = chip.getAttribute("data-tc-ai-chip") || "";
                if (q) sendQuestion(q);
                return;
            }
            handleAnswerLinkClick(e);
        });

        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && state.isOpen) {
                e.preventDefault();
                closePanel();
                if (els.fab) els.fab.focus();
            }
        });

        // Адаптация под мобильную экранную клавиатуру (visualViewport)
        if (global.visualViewport) {
            global.visualViewport.addEventListener("resize", syncVisualViewport);
            global.visualViewport.addEventListener("scroll", syncVisualViewport);
        }
        global.addEventListener("resize", syncVisualViewport);

        // Автоматическая реакция на переключение языка (RU <-> KZ)
        if (typeof global.MutationObserver === "function" && document.documentElement) {
            var langObserver = new global.MutationObserver(function () {
                var nextLang = detectActiveLang();
                if (nextLang !== state.lang) {
                    handleLanguageChange(nextLang);
                }
            });
            langObserver.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ["lang"]
            });
        }

        global.addEventListener("tc-help-lang-changed", function (ev) {
            var nextLang = ev && ev.detail && ev.detail.lang === "kz" ? "kz" : "ru";
            if (nextLang !== state.lang) {
                handleLanguageChange(nextLang);
            }
        });

        global.__TC_HELP_AI_CHAT = {
            setLang: function (nextLang) {
                handleLanguageChange(nextLang);
            },
            prepareForLangReload: function (targetLang) {
                var safeTarget = targetLang === "kz" ? "kz" : "ru";
                saveSessionState({ pendingTranslateLang: safeTarget });
            },
            open: openPanel,
            close: closePanel,
            clear: clearDialog
        };

        applyUiLanguage();

        // На прямых страницах при переключении RU <-> KZ сразу восстанавливаем открытое окно чата и переводим видимый ответ ИИ
        if (savedSession.isOpen) {
            openPanel({ skipFocus: true });
        }
        var lastBotAfterMount = getLastAssistantMessage();
        if (
            lastBotAfterMount &&
            (savedSession.pendingTranslateLang === state.lang ||
                (savedSession.isOpen && !(lastBotAfterMount.variants && lastBotAfterMount.variants[state.lang])))
        ) {
            saveSessionState({ pendingTranslateLang: "" });
            translateLastAssistantMessageIfNeeded(state.lang);
        } else if (savedSession.pendingTranslateLang) {
            saveSessionState({ pendingTranslateLang: "" });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mountWidget);
    } else {
        mountWidget();
    }
})(window);
