// @ts-nocheck
const APP_LANGUAGE_STORAGE_KEY = "@aichatpro/app-language";

// Analytics relay: this page ships verbatim (no bundler), so the message name
// and surface duplicate src/types/analytics.ts — keep them in sync.
const ANALYTICS_CAPTURE_MESSAGE = "aichat:analytics-capture";

const trackAnalytics = (event, properties) => {
  try {
    chrome.runtime
      .sendMessage({
        type: ANALYTICS_CAPTURE_MESSAGE,
        event,
        surface: "welcome",
        properties,
      })
      .catch(() => {});
  } catch {
    // No extension runtime (plain page preview) — analytics is best-effort.
  }
};

const FALLBACK_COPY = {
  title1: "AI Chat Installed",
  title2: "Successfully",
  tab: "New tab",
  url: "chrome://new-tab-page",
  extensionsTitle: "Extensions",
  extensionName: "AI Chat",
  manageExtensions: "Manage Extensions",
  instruction: "Click the puzzle icon in the Chrome toolbar and pin AI Chat",
  button: "Open Chat",
};

const LOCALIZATION = {
  "am": {
    title1: "AI Chat ተጭኗል",
    title2: "በተሳካ ሁኔታ",
    tab: "አዲስ ትር",
    url: "chrome://new-tab-page",
    extensionsTitle: "ቅጥያዎች",
    extensionName: "AI Chat",
    manageExtensions: "ቅጥያዎችን ያስተዳድሩ",
    instruction: "በChrome የመሣሪያ አሞሌ ላይ ያለውን የእንቆቅልሽ ምልክት ይጫኑና AI Chatን ይሰኩ",
    button: "ውይይት ክፈት",
  },
  "ar": {
    title1: "تم تثبيت AI Chat",
    title2: "بنجاح",
    tab: "علامة تبويب جديدة",
    url: "chrome://new-tab-page",
    extensionsTitle: "الإضافات",
    extensionName: "AI Chat",
    manageExtensions: "إدارة الإضافات",
    instruction: "انقر على رمز الأحجية في شريط أدوات Chrome وثبّت AI Chat",
    button: "فتح الدردشة",
  },
  "bg": {
    title1: "AI Chat е инсталиран",
    title2: "Успешно",
    tab: "Нов раздел",
    url: "chrome://new-tab-page",
    extensionsTitle: "Разширения",
    extensionName: "AI Chat",
    manageExtensions: "Управление на разширенията",
    instruction: "Натиснете иконата с пъзела в лентата с инструменти на Chrome и закачете AI Chat",
    button: "Отвори чата",
  },
  "bn": {
    title1: "AI Chat ইনস্টল হয়েছে",
    title2: "সফলভাবে",
    tab: "নতুন ট্যাব",
    url: "chrome://new-tab-page",
    extensionsTitle: "এক্সটেনশন",
    extensionName: "AI Chat",
    manageExtensions: "এক্সটেনশন পরিচালনা করুন",
    instruction: "Chrome টুলবারে পাজল আইকনে ক্লিক করে AI Chat পিন করুন",
    button: "চ্যাট খুলুন",
  },
  "ca": {
    title1: "AI Chat instal·lat",
    title2: "Correctament",
    tab: "Pestanya nova",
    url: "chrome://new-tab-page",
    extensionsTitle: "Complements",
    extensionName: "AI Chat",
    manageExtensions: "Gestiona les extensions",
    instruction: "Feu clic a la icona del trencaclosques de la barra d’eines de Chrome i fixeu-hi AI Chat",
    button: "Obre el xat",
  },
  "cs": {
    title1: "AI Chat nainstalován",
    title2: "Úspěšně",
    tab: "Nová karta",
    url: "chrome://new-tab-page",
    extensionsTitle: "Rozšíření",
    extensionName: "AI Chat",
    manageExtensions: "Spravovat rozšíření",
    instruction: "Klikněte na ikonu puzzle na liště Chrome a připněte AI Chat",
    button: "Otevřít chat",
  },
  "da": {
    title1: "AI Chat er installeret",
    title2: "Gennemført",
    tab: "Ny fane",
    url: "chrome://new-tab-page",
    extensionsTitle: "Udvidelser",
    extensionName: "AI Chat",
    manageExtensions: "Administrer udvidelser",
    instruction: "Klik på puslespilsikonet i Chrome-værktøjslinjen, og fastgør AI Chat",
    button: "Åbn chat",
  },
  "de": {
    title1: "AI Chat installiert",
    title2: "Erfolgreich",
    tab: "Neuer Tab",
    url: "chrome://new-tab-page",
    extensionsTitle: "Erweiterungen",
    extensionName: "AI Chat",
    manageExtensions: "Erweiterungen verwalten",
    instruction: "Klicken Sie auf das Puzzle-Symbol in der Chrome-Symbolleiste und heften Sie AI Chat an",
    button: "Chat öffnen",
  },
  "de-DE": {
    title1: "AI Chat installiert",
    title2: "Erfolgreich",
    tab: "Neuer Tab",
    url: "chrome://new-tab-page",
    extensionsTitle: "Erweiterungen",
    extensionName: "AI Chat",
    manageExtensions: "Erweiterungen verwalten",
    instruction: "Klicken Sie auf das Puzzle-Symbol in der Chrome-Symbolleiste und heften Sie AI Chat an",
    button: "Chat öffnen",
  },
  "el": {
    title1: "Το AI Chat εγκαταστάθηκε",
    title2: "Με επιτυχία",
    tab: "Νέα καρτέλα",
    url: "chrome://new-tab-page",
    extensionsTitle: "Επεκτάσεις",
    extensionName: "AI Chat",
    manageExtensions: "Διαχείριση επεκτάσεων",
    instruction: "Κάντε κλικ στο εικονίδιο παζλ στη γραμμή εργαλείων του Chrome και καρφιτσώστε το AI Chat",
    button: "Άνοιγμα συνομιλίας",
  },
  "en": {
    title1: "AI Chat Installed",
    title2: "Successfully",
    tab: "New tab",
    url: "chrome://new-tab-page",
    extensionsTitle: "Extensions",
    extensionName: "AI Chat",
    manageExtensions: "Manage Extensions",
    instruction: "Click the puzzle icon in the Chrome toolbar and pin AI Chat",
    button: "Open Chat",
  },
  "es": {
    title1: "AI Chat instalado",
    title2: "correctamente",
    tab: "Pestaña nueva",
    url: "chrome://new-tab-page",
    extensionsTitle: "Extensiones",
    extensionName: "AI Chat",
    manageExtensions: "Gestionar extensiones",
    instruction: "Haz clic en el icono de rompecabezas de la barra de herramientas de Chrome y fija AI Chat",
    button: "Abrir chat",
  },
  "es-419": {
    title1: "AI Chat instalado",
    title2: "correctamente",
    tab: "Pestaña nueva",
    url: "chrome://new-tab-page",
    extensionsTitle: "Extensiones",
    extensionName: "AI Chat",
    manageExtensions: "Gestionar extensiones",
    instruction: "Haz clic en el icono de rompecabezas de la barra de herramientas de Chrome y fija AI Chat",
    button: "Abrir chat",
  },
  "es-ES": {
    title1: "AI Chat instalado",
    title2: "correctamente",
    tab: "Pestaña nueva",
    url: "chrome://new-tab-page",
    extensionsTitle: "Extensiones",
    extensionName: "AI Chat",
    manageExtensions: "Gestionar extensiones",
    instruction: "Haz clic en el icono de rompecabezas de la barra de herramientas de Chrome y fija AI Chat",
    button: "Abrir chat",
  },
  "et": {
    title1: "AI Chat on installitud",
    title2: "Edukalt",
    tab: "Uus vaheleht",
    url: "chrome://new-tab-page",
    extensionsTitle: "Laiendused",
    extensionName: "AI Chat",
    manageExtensions: "Halda laiendusi",
    instruction: "Klõpsa Chrome’i tööriistaribal pusleikoonil ja kinnita AI Chat",
    button: "Ava vestlus",
  },
  "fa": {
    title1: "AI Chat نصب شد",
    title2: "با موفقیت",
    tab: "برگه جدید",
    url: "chrome://new-tab-page",
    extensionsTitle: "افزونه‌ها",
    extensionName: "AI Chat",
    manageExtensions: "مدیریت افزونه‌ها",
    instruction: "روی نماد پازل در نوار ابزار Chrome کلیک کنید و AI Chat را سنجاق کنید",
    button: "باز کردن چت",
  },
  "fi": {
    title1: "AI Chat on asennettu",
    title2: "Onnistuneesti",
    tab: "Uusi välilehti",
    url: "chrome://new-tab-page",
    extensionsTitle: "Laajennukset",
    extensionName: "AI Chat",
    manageExtensions: "Hallitse laajennuksia",
    instruction: "Napsauta Chromen työkalupalkin palapelikuvaketta ja kiinnitä AI Chat",
    button: "Avaa chat",
  },
  "fil": {
    title1: "Matagumpay na",
    title2: "na-install ang AI Chat",
    tab: "Bagong tab",
    url: "chrome://new-tab-page",
    extensionsTitle: "Mga extension",
    extensionName: "AI Chat",
    manageExtensions: "Pamahalaan ang mga extension",
    instruction: "I-click ang icon na puzzle sa Chrome toolbar at i-pin ang AI Chat",
    button: "Buksan ang Chat",
  },
  "fr": {
    title1: "AI Chat est installé",
    title2: "avec succès",
    tab: "Nouvel onglet",
    url: "chrome://new-tab-page",
    extensionsTitle: "Modules complémentaires",
    extensionName: "AI Chat",
    manageExtensions: "Gérer les extensions",
    instruction: "Cliquez sur l’icône en forme de puzzle dans la barre d’outils Chrome et épinglez AI Chat",
    button: "Ouvrir le chat",
  },
  "fr-FR": {
    title1: "AI Chat est installé",
    title2: "avec succès",
    tab: "Nouvel onglet",
    url: "chrome://new-tab-page",
    extensionsTitle: "Modules complémentaires",
    extensionName: "AI Chat",
    manageExtensions: "Gérer les extensions",
    instruction: "Cliquez sur l’icône en forme de puzzle dans la barre d’outils Chrome et épinglez AI Chat",
    button: "Ouvrir le chat",
  },
  "gu": {
    title1: "AI Chat ઇન્સ્ટોલ થયું",
    title2: "સફળતાપૂર્વક",
    tab: "નવો ટૅબ",
    url: "chrome://new-tab-page",
    extensionsTitle: "એક્સ્ટેન્શન્સ",
    extensionName: "AI Chat",
    manageExtensions: "એક્સ્ટેન્શન્સ મેનેજ કરો",
    instruction: "Chrome ટૂલબારમાં પઝલ આઇકન પર ક્લિક કરો અને AI Chat પિન કરો",
    button: "ચૅટ ખોલો",
  },
  "he": {
    title1: "AI Chat הותקן",
    title2: "בהצלחה",
    tab: "כרטיסייה חדשה",
    url: "chrome://new-tab-page",
    extensionsTitle: "תוספים",
    extensionName: "AI Chat",
    manageExtensions: "ניהול תוספים",
    instruction: "לחצו על סמל הפאזל בסרגל הכלים של Chrome והצמידו את AI Chat",
    button: "פתיחת הצ׳אט",
  },
  "hi": {
    title1: "AI Chat इंस्टॉल हो गया",
    title2: "सफलतापूर्वक",
    tab: "नया टैब",
    url: "chrome://new-tab-page",
    extensionsTitle: "एक्सटेंशन",
    extensionName: "AI Chat",
    manageExtensions: "एक्सटेंशन प्रबंधित करें",
    instruction: "Chrome टूलबार में पहेली आइकन पर क्लिक करें और AI Chat को पिन करें",
    button: "चैट खोलें",
  },
  "hr": {
    title1: "AI Chat je instaliran",
    title2: "Uspješno",
    tab: "Nova kartica",
    url: "chrome://new-tab-page",
    extensionsTitle: "Proširenja",
    extensionName: "AI Chat",
    manageExtensions: "Upravljanje proširenjima",
    instruction: "Kliknite ikonu slagalice na alatnoj traci Chromea i prikvačite AI Chat",
    button: "Otvori chat",
  },
  "hu": {
    title1: "Az AI Chat telepítve",
    title2: "Sikeresen",
    tab: "Új lap",
    url: "chrome://new-tab-page",
    extensionsTitle: "Bővítmények",
    extensionName: "AI Chat",
    manageExtensions: "Bővítmények kezelése",
    instruction: "Kattintson a Chrome eszköztárának puzzle ikonjára, és rögzítse az AI Chatet",
    button: "Csevegés megnyitása",
  },
  "id": {
    title1: "AI Chat telah",
    title2: "berhasil dipasang",
    tab: "Tab baru",
    url: "chrome://new-tab-page",
    extensionsTitle: "Ekstensi",
    extensionName: "AI Chat",
    manageExtensions: "Kelola Ekstensi",
    instruction: "Klik ikon puzzle di toolbar Chrome dan sematkan AI Chat",
    button: "Buka Chat",
  },
  "it": {
    title1: "AI Chat installato",
    title2: "correttamente",
    tab: "Nuova scheda",
    url: "chrome://new-tab-page",
    extensionsTitle: "Estensioni",
    extensionName: "AI Chat",
    manageExtensions: "Gestisci estensioni",
    instruction: "Fai clic sull’icona del puzzle nella barra degli strumenti di Chrome e aggiungi AI Chat",
    button: "Apri chat",
  },
  "it-IT": {
    title1: "AI Chat installato",
    title2: "correttamente",
    tab: "Nuova scheda",
    url: "chrome://new-tab-page",
    extensionsTitle: "Estensioni",
    extensionName: "AI Chat",
    manageExtensions: "Gestisci estensioni",
    instruction: "Fai clic sull’icona del puzzle nella barra degli strumenti di Chrome e aggiungi AI Chat",
    button: "Apri chat",
  },
  "ja": {
    title1: "AI Chat のインストールが",
    title2: "完了しました",
    tab: "新しいタブ",
    url: "chrome://new-tab-page",
    extensionsTitle: "拡張機能",
    extensionName: "AI Chat",
    manageExtensions: "拡張機能を管理",
    instruction: "Chrome ツールバーのパズルアイコンをクリックして AI Chat を固定",
    button: "チャットを開く",
  },
  "ja-JP": {
    title1: "AI Chat のインストールが",
    title2: "完了しました",
    tab: "新しいタブ",
    url: "chrome://new-tab-page",
    extensionsTitle: "拡張機能",
    extensionName: "AI Chat",
    manageExtensions: "拡張機能を管理",
    instruction: "Chrome ツールバーのパズルアイコンをクリックして AI Chat を固定",
    button: "チャットを開く",
  },
  "kn": {
    title1: "AI Chat ಅನ್ನು ಸ್ಥಾಪಿಸಲಾಗಿದೆ",
    title2: "ಯಶಸ್ವಿಯಾಗಿ",
    tab: "ಹೊಸ ಟ್ಯಾಬ್",
    url: "chrome://new-tab-page",
    extensionsTitle: "ವಿಸ್ತರಣೆಗಳು",
    extensionName: "AI Chat",
    manageExtensions: "ವಿಸ್ತರಣೆಗಳನ್ನು ನಿರ್ವಹಿಸಿ",
    instruction: "Chrome ಟೂಲ್‌ಬಾರ್‌ನಲ್ಲಿರುವ ಪಜಲ್ ಐಕಾನ್ ಕ್ಲಿಕ್ ಮಾಡಿ ಮತ್ತು AI Chat ಅನ್ನು ಪಿನ್ ಮಾಡಿ",
    button: "ಚಾಟ್ ತೆರೆಯಿರಿ",
  },
  "ko": {
    title1: "AI Chat이",
    title2: "성공적으로 설치되었습니다",
    tab: "새 탭",
    url: "chrome://new-tab-page",
    extensionsTitle: "확장 프로그램",
    extensionName: "AI Chat",
    manageExtensions: "확장 프로그램 관리",
    instruction: "Chrome 툴바의 퍼즐 아이콘을 클릭하고 AI Chat을 고정하세요",
    button: "채팅 열기",
  },
  "ko-KR": {
    title1: "AI Chat이",
    title2: "성공적으로 설치되었습니다",
    tab: "새 탭",
    url: "chrome://new-tab-page",
    extensionsTitle: "확장 프로그램",
    extensionName: "AI Chat",
    manageExtensions: "확장 프로그램 관리",
    instruction: "Chrome 툴바의 퍼즐 아이콘을 클릭하고 AI Chat을 고정하세요",
    button: "채팅 열기",
  },
  "lt": {
    title1: "„AI Chat“ įdiegta",
    title2: "Sėkmingai",
    tab: "Naujas skirtukas",
    url: "chrome://new-tab-page",
    extensionsTitle: "Plėtiniai",
    extensionName: "AI Chat",
    manageExtensions: "Tvarkyti plėtinius",
    instruction: "Spustelėkite dėlionės piktogramą „Chrome“ įrankių juostoje ir prisegkite „AI Chat“",
    button: "Atidaryti pokalbį",
  },
  "lv": {
    title1: "AI Chat ir instalēts",
    title2: "Veiksmīgi",
    tab: "Jauna cilne",
    url: "chrome://new-tab-page",
    extensionsTitle: "Paplašinājumi",
    extensionName: "AI Chat",
    manageExtensions: "Pārvaldīt paplašinājumus",
    instruction: "Chrome rīkjoslā noklikšķiniet uz puzles ikonas un piespraudiet AI Chat",
    button: "Atvērt tērzēšanu",
  },
  "ml": {
    title1: "AI Chat ഇൻസ്റ്റാൾ ചെയ്തു",
    title2: "വിജയകരമായി",
    tab: "പുതിയ ടാബ്",
    url: "chrome://new-tab-page",
    extensionsTitle: "എക്സ്റ്റൻഷനുകൾ",
    extensionName: "AI Chat",
    manageExtensions: "എക്സ്റ്റൻഷനുകൾ മാനേജ് ചെയ്യുക",
    instruction: "Chrome ടൂൾബാറിലെ പസിൽ ഐക്കണിൽ ക്ലിക്ക് ചെയ്ത് AI Chat പിൻ ചെയ്യുക",
    button: "ചാറ്റ് തുറക്കുക",
  },
  "mr": {
    title1: "AI Chat इंस्टॉल झाले",
    title2: "यशस्वीरीत्या",
    tab: "नवीन टॅब",
    url: "chrome://new-tab-page",
    extensionsTitle: "एक्स्टेंशन्स",
    extensionName: "AI Chat",
    manageExtensions: "एक्स्टेंशन्स व्यवस्थापित करा",
    instruction: "Chrome टूलबारमधील कोडे चिन्हावर क्लिक करा आणि AI Chat पिन करा",
    button: "चॅट उघडा",
  },
  "ms": {
    title1: "AI Chat telah",
    title2: "berjaya dipasang",
    tab: "Tab baharu",
    url: "chrome://new-tab-page",
    extensionsTitle: "Sambungan",
    extensionName: "AI Chat",
    manageExtensions: "Urus Sambungan",
    instruction: "Klik ikon teka-teki pada bar alat Chrome dan sematkan AI Chat",
    button: "Buka Sembang",
  },
  "nl": {
    title1: "AI Chat geïnstalleerd",
    title2: "Voltooid",
    tab: "Nieuw tabblad",
    url: "chrome://new-tab-page",
    extensionsTitle: "Extensies",
    extensionName: "AI Chat",
    manageExtensions: "Extensies beheren",
    instruction: "Klik op het puzzelstukpictogram in de Chrome-werkbalk en zet AI Chat vast",
    button: "Chat openen",
  },
  "no": {
    title1: "AI Chat er installert",
    title2: "Vellykket",
    tab: "Ny fane",
    url: "chrome://new-tab-page",
    extensionsTitle: "Utvidelser",
    extensionName: "AI Chat",
    manageExtensions: "Administrer utvidelser",
    instruction: "Klikk på puslespillikonet i Chrome-verktøylinjen og fest AI Chat",
    button: "Åpne chat",
  },
  "pl": {
    title1: "AI Chat zainstalowano",
    title2: "Pomyślnie",
    tab: "Nowa karta",
    url: "chrome://new-tab-page",
    extensionsTitle: "Rozszerzenia",
    extensionName: "AI Chat",
    manageExtensions: "Zarządzaj rozszerzeniami",
    instruction: "Kliknij ikonę puzzla na pasku narzędzi Chrome i przypnij AI Chat",
    button: "Otwórz czat",
  },
  "pt": {
    title1: "AI Chat instalado",
    title2: "Com êxito",
    tab: "Novo separador",
    url: "chrome://new-tab-page",
    extensionsTitle: "Extensões",
    extensionName: "AI Chat",
    manageExtensions: "Gerir extensões",
    instruction: "Clique no ícone do puzzle na barra de ferramentas do Chrome e fixe o AI Chat",
    button: "Abrir chat",
  },
  "pt-BR": {
    title1: "AI Chat instalado",
    title2: "Com êxito",
    tab: "Novo separador",
    url: "chrome://new-tab-page",
    extensionsTitle: "Extensões",
    extensionName: "AI Chat",
    manageExtensions: "Gerir extensões",
    instruction: "Clique no ícone do puzzle na barra de ferramentas do Chrome e fixe o AI Chat",
    button: "Abrir chat",
  },
  "pt-PT": {
    title1: "AI Chat instalado",
    title2: "Com êxito",
    tab: "Novo separador",
    url: "chrome://new-tab-page",
    extensionsTitle: "Extensões",
    extensionName: "AI Chat",
    manageExtensions: "Gerir extensões",
    instruction: "Clique no ícone do puzzle na barra de ferramentas do Chrome e fixe o AI Chat",
    button: "Abrir chat",
  },
  "ro": {
    title1: "AI Chat a fost instalat",
    title2: "Cu succes",
    tab: "Filă nouă",
    url: "chrome://new-tab-page",
    extensionsTitle: "Extensii",
    extensionName: "AI Chat",
    manageExtensions: "Gestionați extensiile",
    instruction: "Faceți clic pe pictograma puzzle din bara de instrumente Chrome și fixați AI Chat",
    button: "Deschideți chatul",
  },
  "ru": {
    title1: "AI Chat установлен",
    title2: "Успешно",
    tab: "Новая вкладка",
    url: "chrome://new-tab-page",
    extensionsTitle: "Расширения",
    extensionName: "AI Chat",
    manageExtensions: "Управление расширениями",
    instruction: "Нажмите значок пазла на панели инструментов Chrome и закрепите AI Chat",
    button: "Открыть чат",
  },
  "ru-RU": {
    title1: "AI Chat установлен",
    title2: "Успешно",
    tab: "Новая вкладка",
    url: "chrome://new-tab-page",
    extensionsTitle: "Расширения",
    extensionName: "AI Chat",
    manageExtensions: "Управление расширениями",
    instruction: "Нажмите значок пазла на панели инструментов Chrome и закрепите AI Chat",
    button: "Открыть чат",
  },
  "sk": {
    title1: "AI Chat je nainštalovaný",
    title2: "Úspešne",
    tab: "Nová karta",
    url: "chrome://new-tab-page",
    extensionsTitle: "Rozšírenia",
    extensionName: "AI Chat",
    manageExtensions: "Spravovať rozšírenia",
    instruction: "Kliknite na ikonu skladačky na paneli Chrome a pripnite AI Chat",
    button: "Otvoriť chat",
  },
  "sl": {
    title1: "AI Chat je nameščen",
    title2: "Uspešno",
    tab: "Nov zavihek",
    url: "chrome://new-tab-page",
    extensionsTitle: "Razširitve",
    extensionName: "AI Chat",
    manageExtensions: "Upravljanje razširitev",
    instruction: "Kliknite ikono sestavljanke v orodni vrstici Chroma in pripnite AI Chat",
    button: "Odpri klepet",
  },
  "sr": {
    title1: "AI Chat је инсталиран",
    title2: "Успешно",
    tab: "Нова картица",
    url: "chrome://new-tab-page",
    extensionsTitle: "Екстензије",
    extensionName: "AI Chat",
    manageExtensions: "Управљај екстензијама",
    instruction: "Кликните на икону слагалице на Chrome траци са алаткама и закачите AI Chat",
    button: "Отвори ћаскање",
  },
  "sv": {
    title1: "AI Chat installerat",
    title2: "Slutfört",
    tab: "Ny flik",
    url: "chrome://new-tab-page",
    extensionsTitle: "Tillägg",
    extensionName: "AI Chat",
    manageExtensions: "Hantera tillägg",
    instruction: "Klicka på pusselikonen i Chromes verktygsfält och fäst AI Chat",
    button: "Öppna chatten",
  },
  "sw": {
    title1: "AI Chat Imesakinishwa",
    title2: "Kwa Mafanikio",
    tab: "Kichupo kipya",
    url: "chrome://new-tab-page",
    extensionsTitle: "Viendelezi",
    extensionName: "AI Chat",
    manageExtensions: "Dhibiti viendelezi",
    instruction: "Bofya ikoni ya fumbo kwenye upau wa zana wa Chrome na ubandike AI Chat",
    button: "Fungua Gumzo",
  },
  "ta": {
    title1: "AI Chat நிறுவப்பட்டது",
    title2: "வெற்றிகரமாக",
    tab: "புதிய தாவல்",
    url: "chrome://new-tab-page",
    extensionsTitle: "நீட்டிப்புகள்",
    extensionName: "AI Chat",
    manageExtensions: "நீட்டிப்புகளை நிர்வகிக்கவும்",
    instruction: "Chrome கருவிப்பட்டியில் உள்ள புதிர் ஐகானைக் கிளிக் செய்து AI Chat-ஐப் பின் செய்யவும்",
    button: "அரட்டையைத் திறக்கவும்",
  },
  "te": {
    title1: "AI Chat ఇన్‌స్టాల్ చేయబడింది",
    title2: "విజయవంతంగా",
    tab: "కొత్త ట్యాబ్",
    url: "chrome://new-tab-page",
    extensionsTitle: "ఎక్స్‌టెన్షన్‌లు",
    extensionName: "AI Chat",
    manageExtensions: "ఎక్స్‌టెన్షన్‌లను నిర్వహించండి",
    instruction: "Chrome టూల్‌బార్‌లోని పజిల్ చిహ్నంపై క్లిక్ చేసి AI Chatను పిన్ చేయండి",
    button: "చాట్ తెరవండి",
  },
  "th": {
    title1: "ติดตั้ง AI Chat แล้ว",
    title2: "เรียบร้อย",
    tab: "แท็บใหม่",
    url: "chrome://new-tab-page",
    extensionsTitle: "ส่วนขยาย",
    extensionName: "AI Chat",
    manageExtensions: "จัดการส่วนขยาย",
    instruction: "คลิกไอคอนจิ๊กซอว์ในแถบเครื่องมือ Chrome แล้วปักหมุด AI Chat",
    button: "เปิดแชท",
  },
  "tr": {
    title1: "AI Chat yüklendi",
    title2: "Başarıyla",
    tab: "Yeni sekme",
    url: "chrome://new-tab-page",
    extensionsTitle: "Uzantılar",
    extensionName: "AI Chat",
    manageExtensions: "Uzantıları yönet",
    instruction: "Chrome araç çubuğundaki yapboz simgesine tıklayıp AI Chat’i sabitleyin",
    button: "Sohbeti aç",
  },
  "tr-TR": {
    title1: "AI Chat yüklendi",
    title2: "Başarıyla",
    tab: "Yeni sekme",
    url: "chrome://new-tab-page",
    extensionsTitle: "Uzantılar",
    extensionName: "AI Chat",
    manageExtensions: "Uzantıları yönet",
    instruction: "Chrome araç çubuğundaki yapboz simgesine tıklayıp AI Chat’i sabitleyin",
    button: "Sohbeti aç",
  },
  "uk": {
    title1: "AI Chat встановлено",
    title2: "Успішно",
    tab: "Нова вкладка",
    url: "chrome://new-tab-page",
    extensionsTitle: "Розширення",
    extensionName: "AI Chat",
    manageExtensions: "Керувати розширеннями",
    instruction: "Натисніть значок пазла на панелі інструментів Chrome і закріпіть AI Chat",
    button: "Відкрити чат",
  },
  "vi": {
    title1: "AI Chat được",
    title2: "cài đặt thành công",
    tab: "Tab mới",
    url: "chrome://new-tab-page",
    extensionsTitle: "Tiện ích mở rộng",
    extensionName: "AI Chat",
    manageExtensions: "Quản lý tiện ích mở rộng",
    instruction: "Nhấp vào biểu tượng mảnh ghép trên thanh công cụ Chrome và ghim AI Chat",
    button: "Mở trò chuyện",
  },
  "zh": {
    title1: "AI Chat 已",
    title2: "成功安装",
    tab: "新标签页",
    url: "chrome://new-tab-page",
    extensionsTitle: "扩展程序",
    extensionName: "AI Chat",
    manageExtensions: "管理扩展程序",
    instruction: "点击 Chrome 工具栏中的拼图图标，然后固定 AI Chat",
    button: "打开聊天",
  },
};

const titleNode = document.getElementById("page-title");
const instructionNode = document.getElementById("instruction");
const openChatButton = document.getElementById("open-chat");
const mockTabNode = document.getElementById("mock-tab");
const mockUrlNode = document.getElementById("mock-url");
const extensionsTitleNode = document.getElementById("extensions-title");
const extensionNameNode = document.getElementById("extension-name");
const manageExtensionsNode = document.getElementById("manage-extensions");

if (
  !(titleNode instanceof HTMLElement) ||
  !(instructionNode instanceof HTMLElement) ||
  !(openChatButton instanceof HTMLButtonElement)
) {
  throw new Error("Welcome page elements are missing");
}

const normalizeLocale = (value) => {
  const normalized = value.trim().replaceAll("_", "-");
  if (!normalized) return "en";
  if (normalized.toLowerCase() === "iw") return "he";
  if (normalized.toLowerCase().startsWith("iw-")) return `he-${normalized.slice(3)}`;
  return normalized;
};

const getStoredLanguage = async () => {
  try {
    const result = await chrome.storage.local.get(APP_LANGUAGE_STORAGE_KEY);
    return typeof result[APP_LANGUAGE_STORAGE_KEY] === "string"
      ? result[APP_LANGUAGE_STORAGE_KEY]
      : undefined;
  } catch {
    return undefined;
  }
};

const resolveLocale = async () => {
  const storedLanguage = await getStoredLanguage();
  const chromeLanguage =
    typeof chrome !== "undefined" && chrome.i18n && typeof chrome.i18n.getUILanguage === "function"
      ? chrome.i18n.getUILanguage()
      : undefined;
  const browserLanguage =
    typeof chromeLanguage === "string" ? chromeLanguage : navigator.language || "en";
  return normalizeLocale(storedLanguage || browserLanguage);
};

/** Maps a requested locale to an available table key: exact, base language, then English. */
const resolveAvailableLocale = (locale) => {
  // hasOwnProperty: stored/browser values are untrusted strings ("constructor" must miss).
  if (Object.prototype.hasOwnProperty.call(LOCALIZATION, locale)) {
    return locale;
  }

  const base = locale.split("-")[0];

  if (base !== locale && Object.prototype.hasOwnProperty.call(LOCALIZATION, base)) {
    return base;
  }

  return "en";
};

const getLocalization = (locale) => LOCALIZATION[resolveAvailableLocale(locale)] || FALLBACK_COPY;

const init = async () => {
  trackAnalytics("$pageview", { $current_url: location.href });

  const requestedLocale = await resolveLocale();
  const locale = resolveAvailableLocale(requestedLocale);
  const copy = getLocalization(requestedLocale);

  document.documentElement.lang = locale;
  document.title = `${copy.title1} ${copy.title2}`;
  titleNode.innerHTML = `<span>${copy.title1}</span> <span class="accent">${copy.title2}</span>`;
  instructionNode.textContent = copy.instruction;
  openChatButton.textContent = copy.button;
  if (mockTabNode instanceof HTMLElement) mockTabNode.textContent = copy.tab;
  if (mockUrlNode instanceof HTMLElement) mockUrlNode.textContent = copy.url;
  if (extensionsTitleNode instanceof HTMLElement)
    extensionsTitleNode.textContent = copy.extensionsTitle;
  if (extensionNameNode instanceof HTMLElement) extensionNameNode.textContent = copy.extensionName;
  if (manageExtensionsNode instanceof HTMLElement)
    manageExtensionsNode.textContent = copy.manageExtensions;

  openChatButton.addEventListener("click", async () => {
    trackAnalytics("welcome_open_chat_clicked");
    // NOTE: no "tabs" permission in the manifest, so tab.url is unavailable —
    // identify the welcome tab by id via getCurrent() instead of URL matching.
    let openedElsewhere = false;
    try {
      if (typeof chrome !== "undefined" && chrome.tabs && chrome.sidePanel) {
        const selfTab = await new Promise((resolve) => {
          try {
            chrome.tabs.getCurrent((tab) => {
              resolve(tab && typeof tab.id === "number" ? tab : null);
            });
          } catch {
            resolve(null);
          }
        });
        const selfId = selfTab && typeof selfTab.id === "number" ? selfTab.id : null;
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab && typeof activeTab.id === "number" && activeTab.id !== selfId) {
          // Welcome is in the background — open the panel on the visible tab.
          await chrome.sidePanel.open({ tabId: activeTab.id });
          openedElsewhere = true;
        } else {
          // Welcome tab itself is active: prefer another tab so the panel
          // survives closing welcome. Restricted pages (chrome://, webstore)
          // reject open() — walk candidates newest-first until one accepts.
          const tabs = await chrome.tabs.query({ currentWindow: true });
          const candidates = tabs.filter((t) => typeof t.id === "number" && t.id !== selfId);
          for (let i = candidates.length - 1; i >= 0; i -= 1) {
            const candidate = candidates[i];
            try {
              await chrome.tabs.update(candidate.id, { active: true });
              await chrome.sidePanel.open({ tabId: candidate.id });
              openedElsewhere = true;
              break;
            } catch {
              // Restricted page — try the next candidate.
            }
          }
          if (!openedElsewhere && selfId !== null) {
            // No other tab available — open the panel on the welcome tab
            // itself and keep welcome open so the panel stays visible.
            await chrome.sidePanel.open({ tabId: selfId });
          }
        }
      }
    } catch {
      // Panel failed to open — keep welcome open so the user can retry.
    } finally {
      if (openedElsewhere) {
        window.close();
        try {
          if (
            typeof chrome !== "undefined" &&
            chrome.tabs &&
            typeof chrome.tabs.getCurrent === "function"
          ) {
            chrome.tabs.getCurrent((tab) => {
              if (tab && typeof tab.id === "number") chrome.tabs.remove(tab.id);
            });
          }
        } catch {
          // window.close() already attempted above — nothing left to do.
        }
      }
    }
  });
};

void init();
