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
        surface: "grant",
        properties,
      })
      .catch(() => {});
  } catch {
    // No extension runtime (plain page preview) — analytics is best-effort.
  }
};

const LOCALIZATION = {
  "am": {
    title: "የAI ውይይት - የማይክሮፎን ፍቃድ",
    idle: "የዚህ ተጨማሪ መሣሪያ ማይክሮፎን እንዲጠቀም ለመፍቀድ ቁልፉን ይጫኑ።",
    description: "የዚህ ተጨማሪ መሣሪያ ማይክሮፎን እንዲጠቀም ለመፍቀድ ቁልፉን ይጫኑ።",
    button: "ማይክሮፎን ፍቀድ",
    requesting: "የማይክሮፎን ፍቃድ እየተጠየቀ ነው...",
    blockedDesc: "Chrome በአሁኑ ጊዜ ለAI Chat ማይክሮፎኑን እየከለከለ ነው። በጥቂት ጠቅታዎች መዳረሻውን መልሰው ማግኘት ይችላሉ።",
    deniedBanner: "መዳረሻ አልተሰጠም። «እንደገና ይሞክሩ» የሚለውን ይጫኑና በChrome ውስጥ «ፍቀድ» የሚለውን ይምረጡ።",
    successDesc: "አሁን በጎን ፓነሉ ውስጥ መልዕክቶችን በቀጥታ ማድመጥ ይችላሉ።",
    successBanner: "AI Chat ማይክሮፎንዎን መጠቀም ይችላል። ይህን ፈቃድ በChrome ቅንብሮች ውስጥ በማንኛውም ጊዜ መሻር ይችላሉ።",
    retryButton: "እንደገና ይሞክሩ",
    settingsButton: "የፈቃድ ቅንብሮችን ክፈት",
    closeButton: "ገጠመ",
    privacyNote: "ድምፅ የሚጠቀመው ንግግርዎን ወደ ጽሑፍ ለመቀየር ብቻ ነው፤ አይቀመጥም።",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ar": {
    title: "دردشة الذكاء الاصطناعي - إذن الميكروفون",
    idle: "انقر الزر للسماح لهذا الامتداد بالوصول إلى الميكروفون.",
    description: "انقر الزر للسماح لهذا الامتداد بالوصول إلى الميكروفون.",
    button: "السماح بالميكروفون",
    requesting: "جارٍ طلب إذن الميكروفون...",
    blockedDesc: "يحظر Chrome حاليًا استخدام الميكروفون في AI Chat. يمكنك استعادة الوصول ببضع نقرات.",
    deniedBanner: "لم يُمنح الوصول. انقر على «حاول مرة أخرى» واختر «السماح» في Chrome.",
    successDesc: "يمكنك الآن إملاء الرسائل مباشرةً في اللوحة الجانبية.",
    successBanner: "يمكن لـ AI Chat استخدام ميكروفونك. يمكنك إلغاء هذا الإذن في أي وقت من إعدادات Chrome.",
    retryButton: "حاول مرة أخرى",
    settingsButton: "فتح إعدادات الأذونات",
    closeButton: "يغلق",
    privacyNote: "يُستخدم الصوت فقط لتحويل كلامك إلى نص ولا يتم حفظه.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "bg": {
    title: "AI чат - Достъп до микрофона",
    idle: "Натиснете бутона, за да разрешите достъп до микрофона за това разширение.",
    description: "Натиснете бутона, за да разрешите достъп до микрофона за това разширение.",
    button: "Разреши микрофона",
    requesting: "Изисква се достъп до микрофона...",
    blockedDesc: "Chrome в момента блокира микрофона за AI Chat. Можете да възстановите достъпа с няколко щраквания.",
    deniedBanner: "Достъпът не е предоставен. Натиснете „Опитай отново“ и изберете „Разрешаване“ в Chrome.",
    successDesc: "Вече можете да диктувате съобщения директно в страничния панел.",
    successBanner: "AI Chat може да използва микрофона ви. Можете да отмените разрешението по всяко време от настройките на Chrome.",
    retryButton: "Опитай отново",
    settingsButton: "Отвори настройките за разрешения",
    closeButton: "затвори",
    privacyNote: "Аудиото се използва само за преобразуване на реч в текст и не се запазва.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "bn": {
    title: "AI চ্যাট - মাইক্রোফোন অনুমতি",
    idle: "এই এক্সটেনশনের জন্য মাইক্রোফোন ব্যবহারের অনুমতি দিতে বোতামটি চাপুন।",
    description: "এই এক্সটেনশনের জন্য মাইক্রোফোন ব্যবহারের অনুমতি দিতে বোতামটি চাপুন।",
    button: "মাইক্রোফোন অনুমতি দিন",
    requesting: "মাইক্রোফোনের অনুমতি চাওয়া হচ্ছে...",
    blockedDesc: "Chrome বর্তমানে AI Chat-এর জন্য মাইক্রোফোন ব্লক করছে। কয়েকটি ক্লিকেই আপনি অ্যাক্সেস পুনরুদ্ধার করতে পারেন।",
    deniedBanner: "অ্যাক্সেস দেওয়া হয়নি। “আবার চেষ্টা করুন”-এ ক্লিক করে Chrome-এ “অনুমতি দিন” নির্বাচন করুন।",
    successDesc: "এখন আপনি সাইড প্যানেলেই বার্তা ডিক্টেট করতে পারবেন।",
    successBanner: "AI Chat আপনার মাইক্রোফোন ব্যবহার করতে পারে। Chrome সেটিংস থেকে যেকোনো সময় এটি প্রত্যাহার করতে পারেন।",
    retryButton: "আবার চেষ্টা করুন",
    settingsButton: "অনুমতির সেটিংস খুলুন",
    closeButton: "বন্ধ",
    privacyNote: "অডিও শুধু আপনার কথাকে টেক্সটে রূপান্তর করতে ব্যবহৃত হয় এবং সংরক্ষণ করা হয় না।",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ca": {
    title: "AI Chat - Accés al micròfon",
    idle: "Feu clic al botó per permetre l'accés al micròfon per a aquesta extensió.",
    description: "Feu clic al botó per permetre l'accés al micròfon per a aquesta extensió.",
    button: "Permet el micròfon",
    requesting: "S'està demanant accés al micròfon...",
    blockedDesc: "Chrome està bloquejant actualment el micròfon per a AI Chat. Podeu restablir-hi l’accés amb un parell de clics.",
    deniedBanner: "No s’ha concedit l’accés. Feu clic a «Torna-ho a provar» i seleccioneu «Permet» a Chrome.",
    successDesc: "Ara podeu dictar missatges directament al tauler lateral.",
    successBanner: "AI Chat pot utilitzar el micròfon. Podeu revocar aquest permís en qualsevol moment a la configuració de Chrome.",
    retryButton: "Torna-ho a provar",
    settingsButton: "Obre la configuració dels permisos",
    closeButton: "Tancar",
    privacyNote: "L’àudio només s’utilitza per convertir la vostra parla en text i no es desa.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "cs": {
    title: "AI Chat - Přístup k mikrofonu",
    idle: "Klikněte na tlačítko a povolte tomuto rozšíření přístup k mikrofonu.",
    description: "Klikněte na tlačítko a povolte tomuto rozšíření přístup k mikrofonu.",
    button: "Povolit mikrofon",
    requesting: "Žádá se o přístup k mikrofonu...",
    blockedDesc: "Chrome momentálně blokuje mikrofon pro AI Chat. Přístup můžete obnovit několika kliknutími.",
    deniedBanner: "Přístup nebyl udělen. Klikněte na „Zkusit znovu“ a v Chromu vyberte „Povolit“.",
    successDesc: "Nyní můžete diktovat zprávy přímo v postranním panelu.",
    successBanner: "AI Chat může používat mikrofon. Povolení můžete kdykoli odvolat v nastavení Chromu.",
    retryButton: "Zkusit znovu",
    settingsButton: "Otevřít nastavení oprávnění",
    closeButton: "Blízko",
    privacyNote: "Zvuk se používá pouze k převodu řeči na text a neukládá se.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "da": {
    title: "AI Chat - Mikrofonadgang",
    idle: "Klik på knappen for at tillade denne udvidelse adgang til mikrofonen.",
    description: "Klik på knappen for at tillade denne udvidelse adgang til mikrofonen.",
    button: "Tillad mikrofon",
    requesting: "Anmoder om mikrofonadgang...",
    blockedDesc: "Chrome blokerer i øjeblikket mikrofonen for AI Chat. Du kan gendanne adgangen med et par klik.",
    deniedBanner: "Adgang blev ikke givet. Klik på »Prøv igen«, og vælg »Tillad« i Chrome.",
    successDesc: "Du kan nu diktere beskeder direkte i sidepanelet.",
    successBanner: "AI Chat kan bruge din mikrofon. Du kan til enhver tid tilbagekalde dette i Chrome-indstillingerne.",
    retryButton: "Prøv igen",
    settingsButton: "Åbn tilladelsesindstillinger",
    closeButton: "Tæt",
    privacyNote: "Lyd bruges kun til at omdanne din tale til tekst og gemmes ikke.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "de": {
    title: "AI Chat - Mikrofonzugriff",
    idle: "Klicken Sie auf die Schaltfläche, um dieser Erweiterung den Zugriff auf das Mikrofon zu erlauben.",
    description: "Klicken Sie auf die Schaltfläche, um dieser Erweiterung den Zugriff auf das Mikrofon zu erlauben.",
    button: "Mikrofon erlauben",
    requesting: "Mikrofonzugriff wird angefordert...",
    blockedDesc: "Chrome blockiert derzeit das Mikrofon für AI Chat. Sie können den Zugriff mit wenigen Klicks wiederherstellen.",
    deniedBanner: "Der Zugriff wurde nicht gewährt. Klicken Sie auf „Erneut versuchen“ und wählen Sie in Chrome „Zulassen“ aus.",
    successDesc: "Sie können jetzt Nachrichten direkt im Seitenbereich diktieren.",
    successBanner: "AI Chat kann Ihr Mikrofon verwenden. Sie können dies jederzeit in den Chrome-Einstellungen widerrufen.",
    retryButton: "Erneut versuchen",
    settingsButton: "Berechtigungseinstellungen öffnen",
    closeButton: "Schließen",
    privacyNote: "Audio wird nur verwendet, um Ihre Sprache in Text umzuwandeln, und nicht gespeichert.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "de-DE": {
    title: "AI Chat - Mikrofonzugriff",
    idle: "Klicken Sie auf die Schaltfläche, um dieser Erweiterung den Zugriff auf das Mikrofon zu erlauben.",
    description: "Klicken Sie auf die Schaltfläche, um dieser Erweiterung den Zugriff auf das Mikrofon zu erlauben.",
    button: "Mikrofon erlauben",
    requesting: "Mikrofonzugriff wird angefordert...",
    blockedDesc: "Chrome blockiert derzeit das Mikrofon für AI Chat. Sie können den Zugriff mit wenigen Klicks wiederherstellen.",
    deniedBanner: "Der Zugriff wurde nicht gewährt. Klicken Sie auf „Erneut versuchen“ und wählen Sie in Chrome „Zulassen“ aus.",
    successDesc: "Sie können jetzt Nachrichten direkt im Seitenbereich diktieren.",
    successBanner: "AI Chat kann Ihr Mikrofon verwenden. Sie können dies jederzeit in den Chrome-Einstellungen widerrufen.",
    retryButton: "Erneut versuchen",
    settingsButton: "Berechtigungseinstellungen öffnen",
    closeButton: "Schließen",
    privacyNote: "Audio wird nur verwendet, um Ihre Sprache in Text umzuwandeln, und nicht gespeichert.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "el": {
    title: "AI Chat - Πρόσβαση στο μικρόφωνο",
    idle: "Κάντε κλικ στο κουμπί για να επιτρέψετε σε αυτήν την επέκταση πρόσβαση στο μικρόφωνο.",
    description: "Κάντε κλικ στο κουμπί για να επιτρέψετε σε αυτήν την επέκταση πρόσβαση στο μικρόφωνο.",
    button: "Επιτρέψτε το μικρόφωνο",
    requesting: "Ζητείται πρόσβαση στο μικρόφωνο...",
    blockedDesc: "Το Chrome αποκλείει προς το παρόν το μικρόφωνο για το AI Chat. Μπορείτε να επαναφέρετε την πρόσβαση με λίγα κλικ.",
    deniedBanner: "Η πρόσβαση δεν παραχωρήθηκε. Κάντε κλικ στην επιλογή «Δοκιμή ξανά» και επιλέξτε «Να επιτρέπεται» στο Chrome.",
    successDesc: "Μπορείτε πλέον να υπαγορεύετε μηνύματα απευθείας στην πλαϊνή γραμμή.",
    successBanner: "Το AI Chat μπορεί να χρησιμοποιεί το μικρόφωνό σας. Μπορείτε να ανακαλέσετε την άδεια ανά πάσα στιγμή από τις ρυθμίσεις του Chrome.",
    retryButton: "Δοκιμή ξανά",
    settingsButton: "Άνοιγμα ρυθμίσεων αδειών",
    closeButton: "Κοντά",
    privacyNote: "Ο ήχος χρησιμοποιείται μόνο για τη μετατροπή της ομιλίας σε κείμενο και δεν αποθηκεύεται.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "en": {
    title: "Allow microphone access",
    idle: "Chrome will show a permission request. Select “Allow” to dictate messages in the side panel.",
    description: "Chrome will show a permission request. Select “Allow” to dictate messages in the side panel.",
    button: "Allow microphone",
    requesting: "Requesting microphone access...",
    blockedDesc: "Chrome is currently blocking the microphone for AI Chat. You can restore access in a couple of clicks.",
    deniedBanner: "Access was not granted. Click “Try again” and select “Allow” in Chrome.",
    successDesc: "You can now dictate messages right in the side panel.",
    successBanner: "AI Chat can use your microphone. You can revoke this anytime in Chrome settings.",
    retryButton: "Try again",
    settingsButton: "Open permission settings",
    closeButton: "Close",
    privacyNote: "Audio is used only to turn your speech into text and is not saved.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "es": {
    title: "AI Chat - Acceso al micrófono",
    idle: "Haz clic en el botón para permitir el acceso al micrófono para esta extensión.",
    description: "Haz clic en el botón para permitir el acceso al micrófono para esta extensión.",
    button: "Permitir micrófono",
    requesting: "Solicitando acceso al micrófono...",
    blockedDesc: "Chrome está bloqueando actualmente el micrófono de AI Chat. Puedes recuperar el acceso con un par de clics.",
    deniedBanner: "No se concedió el acceso. Haz clic en «Intentar de nuevo» y selecciona «Permitir» en Chrome.",
    successDesc: "Ahora puedes dictar mensajes directamente en el panel lateral.",
    successBanner: "AI Chat puede usar tu micrófono. Puedes revocar este permiso en cualquier momento desde la configuración de Chrome.",
    retryButton: "Intentar de nuevo",
    settingsButton: "Abrir la configuración de permisos",
    closeButton: "Cerrar",
    privacyNote: "El audio solo se utiliza para convertir tu voz en texto y no se guarda.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "es-419": {
    title: "AI Chat - Acceso al micrófono",
    idle: "Haz clic en el botón para permitir el acceso al micrófono para esta extensión.",
    description: "Haz clic en el botón para permitir el acceso al micrófono para esta extensión.",
    button: "Permitir micrófono",
    requesting: "Solicitando acceso al micrófono...",
    blockedDesc: "Chrome está bloqueando actualmente el micrófono de AI Chat. Puedes recuperar el acceso con un par de clics.",
    deniedBanner: "No se concedió el acceso. Haz clic en «Intentar de nuevo» y selecciona «Permitir» en Chrome.",
    successDesc: "Ahora puedes dictar mensajes directamente en el panel lateral.",
    successBanner: "AI Chat puede usar tu micrófono. Puedes revocar este permiso en cualquier momento desde la configuración de Chrome.",
    retryButton: "Intentar de nuevo",
    settingsButton: "Abrir la configuración de permisos",
    closeButton: "Cerrar",
    privacyNote: "El audio solo se utiliza para convertir tu voz en texto y no se guarda.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "es-ES": {
    title: "AI Chat - Acceso al micrófono",
    idle: "Haz clic en el botón para permitir el acceso al micrófono para esta extensión.",
    description: "Haz clic en el botón para permitir el acceso al micrófono para esta extensión.",
    button: "Permitir micrófono",
    requesting: "Solicitando acceso al micrófono...",
    blockedDesc: "Chrome está bloqueando actualmente el micrófono de AI Chat. Puedes recuperar el acceso con un par de clics.",
    deniedBanner: "No se concedió el acceso. Haz clic en «Intentar de nuevo» y selecciona «Permitir» en Chrome.",
    successDesc: "Ahora puedes dictar mensajes directamente en el panel lateral.",
    successBanner: "AI Chat puede usar tu micrófono. Puedes revocar este permiso en cualquier momento desde la configuración de Chrome.",
    retryButton: "Intentar de nuevo",
    settingsButton: "Abrir la configuración de permisos",
    closeButton: "Cerrar",
    privacyNote: "El audio solo se utiliza para convertir tu voz en texto y no se guarda.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "et": {
    title: "AI Chat - Mikrofoni juurdepääs",
    idle: "Klõpsa nuppu, et lubada sellel laiendusel mikrofoni kasutada.",
    description: "Klõpsa nuppu, et lubada sellel laiendusel mikrofoni kasutada.",
    button: "Luba mikrofon",
    requesting: "Mikrofoni juurdepääsu küsitakse...",
    blockedDesc: "Chrome blokeerib praegu AI Chati mikrofoni. Juurdepääsu saab taastada paari klõpsuga.",
    deniedBanner: "Juurdepääsu ei antud. Klõpsa „Proovi uuesti“ ja vali Chrome’is „Luba“.",
    successDesc: "Nüüd saad sõnumeid otse külgpaneelil dikteerida.",
    successBanner: "AI Chat saab sinu mikrofoni kasutada. Saad selle loa Chrome’i seadetes igal ajal tühistada.",
    retryButton: "Proovi uuesti",
    settingsButton: "Ava loa seaded",
    closeButton: "Sule",
    privacyNote: "Heli kasutatakse ainult kõne tekstiks teisendamiseks ja seda ei salvestata.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "fa": {
    title: "گفت‌وگوی هوش مصنوعی - دسترسی به میکروفون",
    idle: "برای اجازه دادن به این افزونه برای استفاده از میکروفون، روی دکمه کلیک کنید.",
    description: "برای اجازه دادن به این افزونه برای استفاده از میکروفون، روی دکمه کلیک کنید.",
    button: "اجازه دسترسی به میکروفون",
    requesting: "در حال درخواست دسترسی به میکروفون...",
    blockedDesc: "Chrome در حال حاضر میکروفون را برای AI Chat مسدود کرده است. می‌توانید با چند کلیک دسترسی را بازیابی کنید.",
    deniedBanner: "دسترسی داده نشد. روی «دوباره تلاش کنید» کلیک کنید و در Chrome گزینه «اجازه دادن» را انتخاب کنید.",
    successDesc: "اکنون می‌توانید پیام‌ها را مستقیماً در پنل کناری دیکته کنید.",
    successBanner: "AI Chat می‌تواند از میکروفون شما استفاده کند. هر زمان بخواهید می‌توانید این اجازه را در تنظیمات Chrome لغو کنید.",
    retryButton: "دوباره تلاش کنید",
    settingsButton: "باز کردن تنظیمات مجوزها",
    closeButton: "بستن",
    privacyNote: "صدا فقط برای تبدیل گفتار شما به متن استفاده می‌شود و ذخیره نمی‌شود.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "fi": {
    title: "AI Chat - Mikrofonin käyttöoikeus",
    idle: "Napsauta painiketta salliaksesi mikrofonin käytön tälle laajennukselle.",
    description: "Napsauta painiketta salliaksesi mikrofonin käytön tälle laajennukselle.",
    button: "Salli mikrofoni",
    requesting: "Pyydetään mikrofonin käyttöoikeutta...",
    blockedDesc: "Chrome estää tällä hetkellä AI Chatin mikrofonin käytön. Voit palauttaa käyttöoikeuden muutamalla napsautuksella.",
    deniedBanner: "Käyttöoikeutta ei myönnetty. Napsauta ”Yritä uudelleen” ja valitse Chromessa ”Salli”.",
    successDesc: "Voit nyt sanella viestejä suoraan sivupaneelissa.",
    successBanner: "AI Chat voi käyttää mikrofoniasi. Voit peruuttaa luvan milloin tahansa Chromen asetuksissa.",
    retryButton: "Yritä uudelleen",
    settingsButton: "Avaa käyttöoikeusasetukset",
    closeButton: "Lähellä",
    privacyNote: "Ääntä käytetään vain puheen muuntamiseen tekstiksi, eikä sitä tallenneta.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "fil": {
    title: "AI Chat - Access sa mikropono",
    idle: "I-click ang button para payagan ang extension na ito na gumamit ng mikropono.",
    description: "I-click ang button para payagan ang extension na ito na gumamit ng mikropono.",
    button: "Payagan ang mikropono",
    requesting: "Humihingi ng access sa mikropono...",
    blockedDesc: "Kasalukuyang bina-block ng Chrome ang mikropono para sa AI Chat. Maaari mong ibalik ang access sa ilang pag-click lamang.",
    deniedBanner: "Hindi naibigay ang access. I-click ang “Subukang muli” at piliin ang “Payagan” sa Chrome.",
    successDesc: "Maaari ka nang magdikta ng mga mensahe mismo sa side panel.",
    successBanner: "Maaaring gamitin ng AI Chat ang iyong mikropono. Maaari mong bawiin ang pahintulot anumang oras sa mga setting ng Chrome.",
    retryButton: "Subukang muli",
    settingsButton: "Buksan ang mga setting ng pahintulot",
    closeButton: "Isara",
    privacyNote: "Ginagamit lamang ang audio upang gawing teksto ang iyong pananalita at hindi ito sine-save.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "fr": {
    title: "AI Chat - Accès au micro",
    idle: "Cliquez sur le bouton pour autoriser cette extension à utiliser le microphone.",
    description: "Cliquez sur le bouton pour autoriser cette extension à utiliser le microphone.",
    button: "Autoriser le micro",
    requesting: "Demande d'accès au microphone...",
    blockedDesc: "Chrome bloque actuellement le microphone d’AI Chat. Vous pouvez rétablir l’accès en quelques clics.",
    deniedBanner: "Accès non accordé. Cliquez sur « Réessayer », puis sélectionnez « Autoriser » dans Chrome.",
    successDesc: "Vous pouvez maintenant dicter des messages directement dans le panneau latéral.",
    successBanner: "AI Chat peut utiliser votre microphone. Vous pouvez révoquer cette autorisation à tout moment dans les paramètres de Chrome.",
    retryButton: "Réessayer",
    settingsButton: "Ouvrir les paramètres d’autorisation",
    closeButton: "Fermer",
    privacyNote: "L’audio sert uniquement à convertir votre voix en texte et n’est pas conservé.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "fr-FR": {
    title: "AI Chat - Accès au micro",
    idle: "Cliquez sur le bouton pour autoriser cette extension à utiliser le microphone.",
    description: "Cliquez sur le bouton pour autoriser cette extension à utiliser le microphone.",
    button: "Autoriser le micro",
    requesting: "Demande d'accès au microphone...",
    blockedDesc: "Chrome bloque actuellement le microphone d’AI Chat. Vous pouvez rétablir l’accès en quelques clics.",
    deniedBanner: "Accès non accordé. Cliquez sur « Réessayer », puis sélectionnez « Autoriser » dans Chrome.",
    successDesc: "Vous pouvez maintenant dicter des messages directement dans le panneau latéral.",
    successBanner: "AI Chat peut utiliser votre microphone. Vous pouvez révoquer cette autorisation à tout moment dans les paramètres de Chrome.",
    retryButton: "Réessayer",
    settingsButton: "Ouvrir les paramètres d’autorisation",
    closeButton: "Fermer",
    privacyNote: "L’audio sert uniquement à convertir votre voix en texte et n’est pas conservé.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "gu": {
    title: "AI Chat - માઇક્રોફોન પ્રવેશ",
    idle: "આ એક્સ્ટેન્શન માટે માઇક્રોફોન વાપરવાની મંજૂરી આપવા બટન ક્લિક કરો.",
    description: "આ એક્સ્ટેન્શન માટે માઇક્રોફોન વાપરવાની મંજૂરી આપવા બટન ક્લિક કરો.",
    button: "માઇક્રોફોન મંજૂર કરો",
    requesting: "માઇક્રોફોન પ્રવેશ માંગવામાં આવે છે...",
    blockedDesc: "Chrome હાલમાં AI Chat માટે માઇક્રોફોનને બ્લૉક કરી રહ્યું છે. થોડા ક્લિકમાં ઍક્સેસ પુનઃસ્થાપિત કરી શકો છો.",
    deniedBanner: "ઍક્સેસ આપવામાં આવી નથી. “ફરી પ્રયાસ કરો” પર ક્લિક કરો અને Chrome માં “મંજૂરી આપો” પસંદ કરો.",
    successDesc: "હવે તમે સીધા સાઇડ પેનલમાં સંદેશા બોલીને લખાવી શકો છો.",
    successBanner: "AI Chat તમારા માઇક્રોફોનનો ઉપયોગ કરી શકે છે. Chrome સેટિંગ્સમાં તમે ગમે ત્યારે ઍક્સેસ રદ કરી શકો છો.",
    retryButton: "ફરી પ્રયાસ કરો",
    settingsButton: "મંજૂરી સેટિંગ્સ ખોલો",
    closeButton: "બંધ કરો",
    privacyNote: "ઑડિયોનો ઉપયોગ ફક્ત તમારા વાણી-ઇનપુટને ટેક્સ્ટમાં ફેરવવા માટે થાય છે અને તેને સાચવવામાં આવતો નથી.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "he": {
    title: "AI Chat - גישה למיקרופון",
    idle: "לחצו על הכפתור כדי לאפשר לתוסף זה גישה למיקרופון.",
    description: "לחצו על הכפתור כדי לאפשר לתוסף זה גישה למיקרופון.",
    button: "לאפשר מיקרופון",
    requesting: "מתבצשת בקשה לגישה למיקרופון...",
    blockedDesc: "Chrome חוסם כרגע את המיקרופון עבור AI Chat. תוכלו לשחזר את הגישה בכמה לחיצות.",
    deniedBanner: "הגישה לא אושרה. לחצו על «נסו שוב» ובחרו «אפשר» ב-Chrome.",
    successDesc: "כעת תוכלו להכתיב הודעות ישירות בחלונית הצדדית.",
    successBanner: "AI Chat יכול להשתמש במיקרופון שלכם. ניתן לבטל את ההרשאה הזו בכל עת בהגדרות Chrome.",
    retryButton: "נסו שוב",
    settingsButton: "פתיחת הגדרות ההרשאות",
    closeButton: "לִסְגוֹר",
    privacyNote: "השמע משמש רק להמרת הדיבור שלכם לטקסט ואינו נשמר.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "hi": {
    title: "AI Chat - माइक्रोफ़ोन पहुंच",
    idle: "इस एक्सटेंशन को माइक्रोफ़ोन की अनुमति देने के लिए बटन पर क्लिक करें।",
    description: "इस एक्सटेंशन को माइक्रोफ़ोन की अनुमति देने के लिए बटन पर क्लिक करें।",
    button: "माइक्रोफ़ोन अनुमति दें",
    requesting: "माइक्रोफ़ोन अनुमति मांगी जा रही है...",
    blockedDesc: "Chrome वर्तमान में AI Chat के लिए माइक्रोफ़ोन को ब्लॉक कर रहा है। आप कुछ क्लिक में पहुँच बहाल कर सकते हैं।",
    deniedBanner: "पहुँच नहीं दी गई। “पुनः प्रयास करें” पर क्लिक करें और Chrome में “अनुमति दें” चुनें।",
    successDesc: "अब आप सीधे साइड पैनल में संदेश बोलकर लिखवा सकते हैं।",
    successBanner: "AI Chat आपके माइक्रोफ़ोन का उपयोग कर सकता है। आप Chrome की सेटिंग में कभी भी अनुमति रद्द कर सकते हैं।",
    retryButton: "पुनः प्रयास करें",
    settingsButton: "अनुमति सेटिंग खोलें",
    closeButton: "बंद करना",
    privacyNote: "ऑडियो का उपयोग केवल आपकी आवाज़ को टेक्स्ट में बदलने के लिए किया जाता है और इसे सहेजा नहीं जाता।",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "hr": {
    title: "AI Chat - Pristup mikrofonu",
    idle: "Kliknite gumb da biste ovoj ekstenziji dopustili pristup mikrofonu.",
    description: "Kliknite gumb da biste ovoj ekstenziji dopustili pristup mikrofonu.",
    button: "Dopusti mikrofon",
    requesting: "Zatražen je pristup mikrofonu...",
    blockedDesc: "Chrome trenutačno blokira mikrofon za AI Chat. Pristup možete vratiti s nekoliko klikova.",
    deniedBanner: "Pristup nije odobren. Kliknite „Pokušaj ponovno” i odaberite „Dopusti” u Chromeu.",
    successDesc: "Sada možete diktirati poruke izravno u bočnoj traci.",
    successBanner: "AI Chat može koristiti vaš mikrofon. Dopuštenje možete opozvati u bilo kojem trenutku u postavkama Chromea.",
    retryButton: "Pokušaj ponovno",
    settingsButton: "Otvori postavke dopuštenja",
    closeButton: "Zatvoriti",
    privacyNote: "Zvuk se koristi samo za pretvaranje govora u tekst i ne sprema se.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "hu": {
    title: "AI Chat - Mikrofonhozzáférés",
    idle: "Kattintson a gombra, hogy engedélyezze a bővítménynek a mikrofon használatát.",
    description: "Kattintson a gombra, hogy engedélyezze a bővítménynek a mikrofon használatát.",
    button: "Mikrofon engedélyezése",
    requesting: "Mikrofonhozzáférés kérése...",
    blockedDesc: "A Chrome jelenleg blokkolja az AI Chat mikrofonját. Néhány kattintással visszaállíthatja a hozzáférést.",
    deniedBanner: "A hozzáférést nem engedélyezték. Kattintson az „Újra” gombra, majd válassza az „Engedélyezés” lehetőséget a Chrome-ban.",
    successDesc: "Mostantól közvetlenül az oldalsávban diktálhat üzeneteket.",
    successBanner: "Az AI Chat használhatja a mikrofonját. Az engedélyt bármikor visszavonhatja a Chrome beállításaiban.",
    retryButton: "Újra",
    settingsButton: "Engedélybeállítások megnyitása",
    closeButton: "Közeli",
    privacyNote: "A hang csak a beszéd szöveggé alakítására szolgál, és nem kerül mentésre.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "id": {
    title: "AI Chat - Akses mikrofon",
    idle: "Klik tombol untuk mengizinkan ekstensi ini menggunakan mikrofon.",
    description: "Klik tombol untuk mengizinkan ekstensi ini menggunakan mikrofon.",
    button: "Izinkan mikrofon",
    requesting: "Meminta akses mikrofon...",
    blockedDesc: "Chrome saat ini memblokir mikrofon untuk AI Chat. Anda dapat memulihkan akses hanya dengan beberapa klik.",
    deniedBanner: "Akses tidak diberikan. Klik “Coba lagi”, lalu pilih “Izinkan” di Chrome.",
    successDesc: "Kini Anda dapat mendiktekan pesan langsung di panel samping.",
    successBanner: "AI Chat dapat menggunakan mikrofon Anda. Anda dapat mencabutnya kapan saja di setelan Chrome.",
    retryButton: "Coba lagi",
    settingsButton: "Buka setelan izin",
    closeButton: "Menutup",
    privacyNote: "Audio hanya digunakan untuk mengubah ucapan Anda menjadi teks dan tidak disimpan.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "it": {
    title: "AI Chat - Accesso al microfono",
    idle: "Fai clic sul pulsante per consentire a questa estensione di usare il microfono.",
    description: "Fai clic sul pulsante per consentire a questa estensione di usare il microfono.",
    button: "Consenti microfono",
    requesting: "Richiesta accesso al microfono...",
    blockedDesc: "Chrome sta bloccando il microfono per AI Chat. Puoi ripristinare l’accesso in pochi clic.",
    deniedBanner: "Accesso non concesso. Fai clic su «Riprova» e seleziona «Consenti» in Chrome.",
    successDesc: "Ora puoi dettare i messaggi direttamente nel pannello laterale.",
    successBanner: "AI Chat può usare il tuo microfono. Puoi revocare questa autorizzazione in qualsiasi momento nelle impostazioni di Chrome.",
    retryButton: "Riprova",
    settingsButton: "Apri le impostazioni delle autorizzazioni",
    closeButton: "Chiudi",
    privacyNote: "L’audio viene usato solo per trasformare la tua voce in testo e non viene salvato.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "it-IT": {
    title: "AI Chat - Accesso al microfono",
    idle: "Fai clic sul pulsante per consentire a questa estensione di usare il microfono.",
    description: "Fai clic sul pulsante per consentire a questa estensione di usare il microfono.",
    button: "Consenti microfono",
    requesting: "Richiesta accesso al microfono...",
    blockedDesc: "Chrome sta bloccando il microfono per AI Chat. Puoi ripristinare l’accesso in pochi clic.",
    deniedBanner: "Accesso non concesso. Fai clic su «Riprova» e seleziona «Consenti» in Chrome.",
    successDesc: "Ora puoi dettare i messaggi direttamente nel pannello laterale.",
    successBanner: "AI Chat può usare il tuo microfono. Puoi revocare questa autorizzazione in qualsiasi momento nelle impostazioni di Chrome.",
    retryButton: "Riprova",
    settingsButton: "Apri le impostazioni delle autorizzazioni",
    closeButton: "Chiudi",
    privacyNote: "L’audio viene usato solo per trasformare la tua voce in testo e non viene salvato.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ja": {
    title: "AI Chat - マイクアクセス",
    idle: "この拡張機能にマイクの使用を許可するにはボタンをクリックしてください。",
    description: "この拡張機能にマイクの使用を許可するにはボタンをクリックしてください。",
    button: "マイクを許可",
    requesting: "マイクへのアクセスを要求しています...",
    blockedDesc: "現在、Chrome は AI Chat のマイクをブロックしています。数回クリックするだけでアクセスを復元できます。",
    deniedBanner: "アクセスが許可されませんでした。「もう一度試す」をクリックし、Chrome で「許可」を選択してください。",
    successDesc: "サイドパネルですぐにメッセージを音声入力できるようになりました。",
    successBanner: "AI Chat はマイクを使用できます。Chrome の設定からいつでも取り消せます。",
    retryButton: "もう一度試す",
    settingsButton: "権限設定を開く",
    closeButton: "閉じる",
    privacyNote: "音声はテキストへの変換にのみ使用され、保存されません。",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ja-JP": {
    title: "AI Chat - マイクアクセス",
    idle: "この拡張機能にマイクの使用を許可するにはボタンをクリックしてください。",
    description: "この拡張機能にマイクの使用を許可するにはボタンをクリックしてください。",
    button: "マイクを許可",
    requesting: "マイクへのアクセスを要求しています...",
    blockedDesc: "現在、Chrome は AI Chat のマイクをブロックしています。数回クリックするだけでアクセスを復元できます。",
    deniedBanner: "アクセスが許可されませんでした。「もう一度試す」をクリックし、Chrome で「許可」を選択してください。",
    successDesc: "サイドパネルですぐにメッセージを音声入力できるようになりました。",
    successBanner: "AI Chat はマイクを使用できます。Chrome の設定からいつでも取り消せます。",
    retryButton: "もう一度試す",
    settingsButton: "権限設定を開く",
    closeButton: "閉じる",
    privacyNote: "音声はテキストへの変換にのみ使用され、保存されません。",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "kn": {
    title: "AI ಚಾಟ್ - ಮೈಕ್ರೋಫೋನ್ ಪ್ರವೇಶ",
    idle: "ಈ ವಿಸ್ತರಣೆಗೆ ಮೈಕ್ರೋಫೋನ್ ಬಳಕೆಯನ್ನು ಅನುಮತಿಸಲು ಬಟನ್ ಒತ್ತಿರಿ.",
    description: "ಈ ವಿಸ್ತರಣೆಗೆ ಮೈಕ್ರೋಫೋನ್ ಬಳಕೆಯನ್ನು ಅನುಮತಿಸಲು ಬಟನ್ ಒತ್ತಿರಿ.",
    button: "ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿಸಿ",
    requesting: "ಮೈಕ್ರೋಫೋನ್ ಪ್ರವೇಶವನ್ನು ಕೇಳಲಾಗುತ್ತಿದೆ...",
    blockedDesc: "Chrome ಪ್ರಸ್ತುತ AI Chat ಗಾಗಿ ಮೈಕ್ರೋಫೋನ್ ಅನ್ನು ನಿರ್ಬಂಧಿಸುತ್ತಿದೆ. ಕೆಲವು ಕ್ಲಿಕ್‌ಗಳಲ್ಲಿ ನೀವು ಪ್ರವೇಶವನ್ನು ಮರುಸ್ಥಾಪಿಸಬಹುದು.",
    deniedBanner: "ಪ್ರವೇಶ ನೀಡಲಾಗಿಲ್ಲ. “ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ” ಕ್ಲಿಕ್ ಮಾಡಿ ಮತ್ತು Chrome ನಲ್ಲಿ “ಅನುಮತಿಸಿ” ಆಯ್ಕೆಮಾಡಿ.",
    successDesc: "ಈಗ ನೀವು ಸೈಡ್ ಪ್ಯಾನೆಲ್‌ನಲ್ಲೇ ಸಂದೇಶಗಳನ್ನು ಡಿಕ್ಟೇಟ್ ಮಾಡಬಹುದು.",
    successBanner: "AI Chat ನಿಮ್ಮ ಮೈಕ್ರೋಫೋನ್ ಬಳಸಬಹುದು. Chrome ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಯಾವಾಗ ಬೇಕಾದರೂ ಪ್ರವೇಶವನ್ನು ಹಿಂಪಡೆಯಬಹುದು.",
    retryButton: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    settingsButton: "ಅನುಮತಿ ಸೆಟ್ಟಿಂಗ್‌ಗಳನ್ನು ತೆರೆಯಿರಿ",
    closeButton: "ಮುಚ್ಚಿ",
    privacyNote: "ಆಡಿಯೊವನ್ನು ನಿಮ್ಮ ಮಾತನ್ನು ಪಠ್ಯವಾಗಿ ಪರಿವರ್ತಿಸಲು ಮಾತ್ರ ಬಳಸಲಾಗುತ್ತದೆ ಮತ್ತು ಉಳಿಸಲಾಗುವುದಿಲ್ಲ.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ko": {
    title: "AI Chat - 마이크 접근",
    idle: "이 확장 프로그램이 마이크를 사용할 수 있도록 버튼을 클릭하세요.",
    description: "이 확장 프로그램이 마이크를 사용할 수 있도록 버튼을 클릭하세요.",
    button: "마이크 허용",
    requesting: "마이크 접근을 요청하는 중...",
    blockedDesc: "현재 Chrome에서 AI Chat의 마이크 사용이 차단되어 있습니다. 몇 번만 클릭하면 액세스를 복원할 수 있습니다.",
    deniedBanner: "권한이 허용되지 않았습니다. “다시 시도”를 클릭한 다음 Chrome에서 “허용”을 선택하세요.",
    successDesc: "이제 사이드 패널에서 바로 메시지를 받아쓸 수 있습니다.",
    successBanner: "AI Chat에서 마이크를 사용할 수 있습니다. Chrome 설정에서 언제든지 권한을 취소할 수 있습니다.",
    retryButton: "다시 시도",
    settingsButton: "권한 설정 열기",
    closeButton: "닫기",
    privacyNote: "음성은 텍스트로 변환하는 데만 사용되며 저장되지 않습니다.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ko-KR": {
    title: "AI Chat - 마이크 접근",
    idle: "이 확장 프로그램이 마이크를 사용할 수 있도록 버튼을 클릭하세요.",
    description: "이 확장 프로그램이 마이크를 사용할 수 있도록 버튼을 클릭하세요.",
    button: "마이크 허용",
    requesting: "마이크 접근을 요청하는 중...",
    blockedDesc: "현재 Chrome에서 AI Chat의 마이크 사용이 차단되어 있습니다. 몇 번만 클릭하면 액세스를 복원할 수 있습니다.",
    deniedBanner: "권한이 허용되지 않았습니다. “다시 시도”를 클릭한 다음 Chrome에서 “허용”을 선택하세요.",
    successDesc: "이제 사이드 패널에서 바로 메시지를 받아쓸 수 있습니다.",
    successBanner: "AI Chat에서 마이크를 사용할 수 있습니다. Chrome 설정에서 언제든지 권한을 취소할 수 있습니다.",
    retryButton: "다시 시도",
    settingsButton: "권한 설정 열기",
    closeButton: "닫기",
    privacyNote: "음성은 텍스트로 변환하는 데만 사용되며 저장되지 않습니다.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "lt": {
    title: "AI Chat - Mikrofono prieiga",
    idle: "Spustelėkite mygtuką, kad leistumėte šiam plėtiniui naudoti mikrofoną.",
    description: "Spustelėkite mygtuką, kad leistumėte šiam plėtiniui naudoti mikrofoną.",
    button: "Leisti mikrofoną",
    requesting: "Prašoma mikrofono prieigos...",
    blockedDesc: "„Chrome“ šiuo metu blokuoja „AI Chat“ mikrofoną. Prieigą galite atkurti keliais spustelėjimais.",
    deniedBanner: "Prieiga nesuteikta. Spustelėkite „Bandyti dar kartą“ ir „Chrome“ pasirinkite „Leisti“.",
    successDesc: "Dabar galite diktuoti pranešimus tiesiai šoniniame skydelyje.",
    successBanner: "„AI Chat“ gali naudoti jūsų mikrofoną. Šį leidimą bet kada galite atšaukti „Chrome“ nustatymuose.",
    retryButton: "Bandyti dar kartą",
    settingsButton: "Atidaryti leidimų nustatymus",
    closeButton: "Uždaryti",
    privacyNote: "Garsas naudojamas tik jūsų kalbai paversti tekstu ir nėra išsaugomas.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "lv": {
    title: "AI Chat - Mikrofona piekļuve",
    idle: "Noklikšķiniet uz pogas, lai atļautu šim paplašinājumam piekļūt mikrofonam.",
    description: "Noklikšķiniet uz pogas, lai atļautu šim paplašinājumam piekļūt mikrofonam.",
    button: "Atļaut mikrofonu",
    requesting: "Tiek pieprasīta piekļuve mikrofonam...",
    blockedDesc: "Chrome pašlaik bloķē AI Chat mikrofonu. Piekļuvi varat atjaunot ar dažiem klikšķiem.",
    deniedBanner: "Piekļuve netika piešķirta. Noklikšķiniet uz “Mēģināt vēlreiz” un pārlūkā Chrome izvēlieties “Atļaut”.",
    successDesc: "Tagad varat diktēt ziņojumus tieši sānu panelī.",
    successBanner: "AI Chat var izmantot jūsu mikrofonu. Jebkurā laikā varat to atsaukt Chrome iestatījumos.",
    retryButton: "Mēģināt vēlreiz",
    settingsButton: "Atvērt atļauju iestatījumus",
    closeButton: "Aizvērt",
    privacyNote: "Audio tiek izmantots tikai jūsu runas pārvēršanai tekstā un netiek saglabāts.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ml": {
    title: "AI ചാറ്റ് - മൈക്രോഫോൺ ആക്സസ്",
    idle: "ഈ എക്‌സ്‌റ്റൻഷന് മൈക്രോഫോൺ ഉപയോഗിക്കാൻ അനുമതി നൽകാൻ ബട്ടൺ ക്ലിക്ക് ചെയ്യുക.",
    description: "ഈ എക്‌സ്‌റ്റൻഷന് മൈക്രോഫോൺ ഉപയോഗിക്കാൻ അനുമതി നൽകാൻ ബട്ടൺ ക്ലിക്ക് ചെയ്യുക.",
    button: "മൈക്രോഫോൺ അനുവദിക്കുക",
    requesting: "മൈക്രോഫോൺ അനുമതി ചോദിക്കുന്നു...",
    blockedDesc: "Chrome ഇപ്പോൾ AI Chat-നുള്ള മൈക്രോഫോൺ തടയുകയാണ്. ഏതാനും ക്ലിക്കുകളിലൂടെ ആക്‌സസ് പുനഃസ്ഥാപിക്കാം.",
    deniedBanner: "ആക്‌സസ് അനുവദിച്ചില്ല. “വീണ്ടും ശ്രമിക്കുക” ക്ലിക്ക് ചെയ്ത് Chrome-ൽ “അനുവദിക്കുക” തിരഞ്ഞെടുക്കുക.",
    successDesc: "ഇപ്പോൾ സൈഡ് പാനലിൽ തന്നെ സന്ദേശങ്ങൾ ഡിക്റ്റേറ്റ് ചെയ്യാം.",
    successBanner: "AI Chat-ന് നിങ്ങളുടെ മൈക്രോഫോൺ ഉപയോഗിക്കാം. Chrome ക്രമീകരണങ്ങളിൽ എപ്പോൾ വേണമെങ്കിലും ഇത് പിൻവലിക്കാം.",
    retryButton: "വീണ്ടും ശ്രമിക്കുക",
    settingsButton: "അനുമതി ക്രമീകരണങ്ങൾ തുറക്കുക",
    closeButton: "അടയ്ക്കുക",
    privacyNote: "നിങ്ങളുടെ സംസാരം ടെക്‌സ്റ്റാക്കി മാറ്റാൻ മാത്രമാണ് ഓഡിയോ ഉപയോഗിക്കുന്നത്; അത് സംരക്ഷിക്കില്ല.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "mr": {
    title: "AI चॅट - मायक्रोफोन प्रवेश",
    idle: "या विस्ताराला मायक्रोफोन वापरण्याची परवानगी देण्यासाठी बटणावर क्लिक करा.",
    description: "या विस्ताराला मायक्रोफोन वापरण्याची परवानगी देण्यासाठी बटणावर क्लिक करा.",
    button: "मायक्रोफोन परवानगी द्या",
    requesting: "मायक्रोफोन परवानगी मागितली जात आहे...",
    blockedDesc: "Chrome सध्या AI Chat साठी मायक्रोफोन ब्लॉक करत आहे. काही क्लिकमध्ये तुम्ही प्रवेश पुनर्संचयित करू शकता.",
    deniedBanner: "प्रवेश दिला गेला नाही. “पुन्हा प्रयत्न करा” वर क्लिक करा आणि Chrome मध्ये “परवानगी द्या” निवडा.",
    successDesc: "आता तुम्ही थेट साइड पॅनेलमध्ये संदेश डिक्टेट करू शकता.",
    successBanner: "AI Chat तुमचा मायक्रोफोन वापरू शकते. Chrome सेटिंग्जमध्ये तुम्ही कधीही प्रवेश रद्द करू शकता.",
    retryButton: "पुन्हा प्रयत्न करा",
    settingsButton: "परवानगी सेटिंग्ज उघडा",
    closeButton: "बंद करा",
    privacyNote: "ऑडिओचा वापर फक्त तुमचे बोलणे मजकुरात रूपांतरित करण्यासाठी केला जातो आणि तो जतन केला जात नाही.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ms": {
    title: "AI Chat - Akses mikrofon",
    idle: "Klik butang untuk membenarkan sambungan ini menggunakan mikrofon.",
    description: "Klik butang untuk membenarkan sambungan ini menggunakan mikrofon.",
    button: "Benarkan mikrofon",
    requesting: "Meminta akses mikrofon...",
    blockedDesc: "Chrome sedang menyekat mikrofon untuk AI Chat. Anda boleh memulihkan akses dengan beberapa klik sahaja.",
    deniedBanner: "Akses tidak diberikan. Klik “Cuba lagi”, kemudian pilih “Benarkan” dalam Chrome.",
    successDesc: "Kini anda boleh mendikte mesej terus dalam panel sisi.",
    successBanner: "AI Chat boleh menggunakan mikrofon anda. Anda boleh membatalkan kebenaran ini pada bila-bila masa dalam tetapan Chrome.",
    retryButton: "Cuba lagi",
    settingsButton: "Buka tetapan kebenaran",
    closeButton: "tutup",
    privacyNote: "Audio hanya digunakan untuk menukar pertuturan anda kepada teks dan tidak disimpan.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "nl": {
    title: "AI Chat - Microfoontoegang",
    idle: "Klik op de knop om deze extensie toegang tot de microfoon te geven.",
    description: "Klik op de knop om deze extensie toegang tot de microfoon te geven.",
    button: "Microfoon toestaan",
    requesting: "Microfoontoegang wordt aangevraagd...",
    blockedDesc: "Chrome blokkeert momenteel de microfoon voor AI Chat. U kunt de toegang met een paar klikken herstellen.",
    deniedBanner: "De toegang is niet verleend. Klik op „Opnieuw proberen” en selecteer „Toestaan” in Chrome.",
    successDesc: "U kunt nu berichten rechtstreeks in het zijpaneel dicteren.",
    successBanner: "AI Chat kan uw microfoon gebruiken. U kunt dit op elk moment intrekken in de Chrome-instellingen.",
    retryButton: "Opnieuw proberen",
    settingsButton: "Machtigingsinstellingen openen",
    closeButton: "Dichtbij",
    privacyNote: "Audio wordt alleen gebruikt om uw spraak naar tekst om te zetten en wordt niet opgeslagen.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "no": {
    title: "AI Chat - Mikrofontilgang",
    idle: "Klikk på knappen for å tillate denne utvidelsen å bruke mikrofonen.",
    description: "Klikk på knappen for å tillate denne utvidelsen å bruke mikrofonen.",
    button: "Tillat mikrofon",
    requesting: "Ber om mikrofontilgang...",
    blockedDesc: "Chrome blokkerer for øyeblikket mikrofonen for AI Chat. Du kan gjenopprette tilgangen med noen få klikk.",
    deniedBanner: "Tilgang ble ikke gitt. Klikk på «Prøv igjen» og velg «Tillat» i Chrome.",
    successDesc: "Du kan nå diktere meldinger direkte i sidepanelet.",
    successBanner: "AI Chat kan bruke mikrofonen din. Du kan når som helst trekke tilbake dette i Chrome-innstillingene.",
    retryButton: "Prøv igjen",
    settingsButton: "Åpne tillatelsesinnstillinger",
    closeButton: "Lukke",
    privacyNote: "Lyd brukes bare til å gjøre tale om til tekst og lagres ikke.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "pl": {
    title: "AI Chat - Dostęp do mikrofonu",
    idle: "Kliknij przycisk, aby zezwolić temu rozszerzeniu na korzystanie z mikrofonu.",
    description: "Kliknij przycisk, aby zezwolić temu rozszerzeniu na korzystanie z mikrofonu.",
    button: "Zezwól na mikrofon",
    requesting: "Prośba o dostęp do mikrofonu...",
    blockedDesc: "Chrome obecnie blokuje mikrofon dla AI Chat. Możesz przywrócić dostęp za pomocą kilku kliknięć.",
    deniedBanner: "Dostęp nie został przyznany. Kliknij „Spróbuj ponownie” i wybierz „Zezwól” w Chrome.",
    successDesc: "Możesz teraz dyktować wiadomości bezpośrednio na pasku bocznym.",
    successBanner: "AI Chat może korzystać z mikrofonu. W każdej chwili możesz cofnąć zgodę w ustawieniach Chrome.",
    retryButton: "Spróbuj ponownie",
    settingsButton: "Otwórz ustawienia uprawnień",
    closeButton: "Zamknąć",
    privacyNote: "Dźwięk służy wyłącznie do zamiany mowy na tekst i nie jest zapisywany.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "pt": {
    title: "AI Chat - Acesso ao microfone",
    idle: "Clique no botão para permitir que esta extensão use o microfone.",
    description: "Clique no botão para permitir que esta extensão use o microfone.",
    button: "Permitir microfone",
    requesting: "Solicitando acesso ao microfone...",
    blockedDesc: "O Chrome está atualmente a bloquear o microfone do AI Chat. Pode repor o acesso com apenas alguns cliques.",
    deniedBanner: "O acesso não foi concedido. Clique em «Tentar novamente» e selecione «Permitir» no Chrome.",
    successDesc: "Pode agora ditar mensagens diretamente no painel lateral.",
    successBanner: "O AI Chat pode utilizar o microfone. Pode revogar esta autorização a qualquer momento nas definições do Chrome.",
    retryButton: "Tentar novamente",
    settingsButton: "Abrir definições de permissões",
    closeButton: "Fechar",
    privacyNote: "O áudio é utilizado apenas para converter a sua voz em texto e não é guardado.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "pt-BR": {
    title: "AI Chat - Acesso ao microfone",
    idle: "Clique no botão para permitir que esta extensão use o microfone.",
    description: "Clique no botão para permitir que esta extensão use o microfone.",
    button: "Permitir microfone",
    requesting: "Solicitando acesso ao microfone...",
    blockedDesc: "O Chrome está atualmente a bloquear o microfone do AI Chat. Pode repor o acesso com apenas alguns cliques.",
    deniedBanner: "O acesso não foi concedido. Clique em «Tentar novamente» e selecione «Permitir» no Chrome.",
    successDesc: "Pode agora ditar mensagens diretamente no painel lateral.",
    successBanner: "O AI Chat pode utilizar o microfone. Pode revogar esta autorização a qualquer momento nas definições do Chrome.",
    retryButton: "Tentar novamente",
    settingsButton: "Abrir definições de permissões",
    closeButton: "Fechar",
    privacyNote: "O áudio é utilizado apenas para converter a sua voz em texto e não é guardado.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "pt-PT": {
    title: "AI Chat - Acesso ao microfone",
    idle: "Clique no botão para permitir que esta extensão use o microfone.",
    description: "Clique no botão para permitir que esta extensão use o microfone.",
    button: "Permitir microfone",
    requesting: "Solicitando acesso ao microfone...",
    blockedDesc: "O Chrome está atualmente a bloquear o microfone do AI Chat. Pode repor o acesso com apenas alguns cliques.",
    deniedBanner: "O acesso não foi concedido. Clique em «Tentar novamente» e selecione «Permitir» no Chrome.",
    successDesc: "Pode agora ditar mensagens diretamente no painel lateral.",
    successBanner: "O AI Chat pode utilizar o microfone. Pode revogar esta autorização a qualquer momento nas definições do Chrome.",
    retryButton: "Tentar novamente",
    settingsButton: "Abrir definições de permissões",
    closeButton: "Fechar",
    privacyNote: "O áudio é utilizado apenas para converter a sua voz em texto e não é guardado.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ro": {
    title: "AI Chat - Acces la microfon",
    idle: "Apăsați butonul pentru a permite acestei extensii să folosească microfonul.",
    description: "Apăsați butonul pentru a permite acestei extensii să folosească microfonul.",
    button: "Permite microfonul",
    requesting: "Se solicită accesul la microfon...",
    blockedDesc: "Chrome blochează momentan microfonul pentru AI Chat. Puteți restabili accesul în câteva clicuri.",
    deniedBanner: "Accesul nu a fost acordat. Faceți clic pe „Încercați din nou” și selectați „Permiteți” în Chrome.",
    successDesc: "Acum puteți dicta mesaje direct în bara laterală.",
    successBanner: "AI Chat vă poate folosi microfonul. Puteți revoca permisiunea oricând din setările Chrome.",
    retryButton: "Încercați din nou",
    settingsButton: "Deschideți setările permisiunilor",
    closeButton: "Aproape",
    privacyNote: "Sunetul este folosit doar pentru a transforma vorbirea în text și nu este salvat.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ru": {
    title: "AI Chat - Доступ к микрофону",
    idle: "Нажмите кнопку, чтобы разрешить этому расширению доступ к микрофону.",
    description: "Нажмите кнопку, чтобы разрешить этому расширению доступ к микрофону.",
    button: "Разрешить микрофон",
    requesting: "Запрашивается доступ к микрофону...",
    blockedDesc: "Chrome сейчас блокирует микрофон для AI Chat. Доступ можно восстановить всего за пару кликов.",
    deniedBanner: "Доступ не предоставлен. Нажмите «Попробовать снова» и выберите «Разрешить» в Chrome.",
    successDesc: "Теперь вы можете диктовать сообщения прямо в боковой панели.",
    successBanner: "AI Chat может использовать микрофон. Вы можете в любой момент отозвать разрешение в настройках Chrome.",
    retryButton: "Попробовать снова",
    settingsButton: "Открыть настройки разрешений",
    closeButton: "Закрыть",
    privacyNote: "Аудио используется только для преобразования речи в текст и не сохраняется.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ru-RU": {
    title: "AI Chat - Доступ к микрофону",
    idle: "Нажмите кнопку, чтобы разрешить этому расширению доступ к микрофону.",
    description: "Нажмите кнопку, чтобы разрешить этому расширению доступ к микрофону.",
    button: "Разрешить микрофон",
    requesting: "Запрашивается доступ к микрофону...",
    blockedDesc: "Chrome сейчас блокирует микрофон для AI Chat. Доступ можно восстановить всего за пару кликов.",
    deniedBanner: "Доступ не предоставлен. Нажмите «Попробовать снова» и выберите «Разрешить» в Chrome.",
    successDesc: "Теперь вы можете диктовать сообщения прямо в боковой панели.",
    successBanner: "AI Chat может использовать микрофон. Вы можете в любой момент отозвать разрешение в настройках Chrome.",
    retryButton: "Попробовать снова",
    settingsButton: "Открыть настройки разрешений",
    closeButton: "Закрыть",
    privacyNote: "Аудио используется только для преобразования речи в текст и не сохраняется.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "sk": {
    title: "AI Chat - Prístup k mikrofónu",
    idle: "Kliknite na tlačidlo a povoľte tomuto rozšíreniu prístup k mikrofónu.",
    description: "Kliknite na tlačidlo a povoľte tomuto rozšíreniu prístup k mikrofónu.",
    button: "Povoliť mikrofón",
    requesting: "Žiada sa o prístup k mikrofónu...",
    blockedDesc: "Chrome momentálne blokuje mikrofón pre AI Chat. Prístup môžete obnoviť niekoľkými kliknutiami.",
    deniedBanner: "Prístup nebol udelený. Kliknite na „Skúsiť znova“ a v Chrome vyberte „Povoliť“.",
    successDesc: "Teraz môžete diktovať správy priamo v bočnom paneli.",
    successBanner: "AI Chat môže používať váš mikrofón. Povolenie môžete kedykoľvek odvolať v nastaveniach Chrome.",
    retryButton: "Skúsiť znova",
    settingsButton: "Otvoriť nastavenia povolení",
    closeButton: "Zavrieť",
    privacyNote: "Zvuk sa používa iba na prevod reči na text a neukladá sa.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "sl": {
    title: "AI Chat - Dostop do mikrofona",
    idle: "Kliknite gumb, da dovolite tej razširitvi uporabo mikrofona.",
    description: "Kliknite gumb, da dovolite tej razširitvi uporabo mikrofona.",
    button: "Dovoli mikrofon",
    requesting: "Zahteva se dostop do mikrofona...",
    blockedDesc: "Chrome trenutno blokira mikrofon za AI Chat. Dostop lahko obnovite z nekaj kliki.",
    deniedBanner: "Dostop ni bil odobren. Kliknite »Poskusi znova« in v Chromu izberite »Dovoli«.",
    successDesc: "Zdaj lahko narekujete sporočila neposredno v stranski vrstici.",
    successBanner: "AI Chat lahko uporablja vaš mikrofon. Dovoljenje lahko kadar koli prekličete v nastavitvah Chroma.",
    retryButton: "Poskusi znova",
    settingsButton: "Odpri nastavitve dovoljenj",
    closeButton: "Zapri",
    privacyNote: "Zvok se uporablja samo za pretvorbo govora v besedilo in se ne shranjuje.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "sr": {
    title: "AI Chat - Pristup mikrofonu",
    idle: "Kliknite dugme da biste dozvolili ovom proširenju pristup mikrofonu.",
    description: "Kliknite dugme da biste dozvolili ovom proširenju pristup mikrofonu.",
    button: "Dozvoli mikrofon",
    requesting: "Traži se pristup mikrofonu...",
    blockedDesc: "Chrome тренутно блокира микрофон за AI Chat. Приступ можете да вратите са неколико кликова.",
    deniedBanner: "Приступ није одобрен. Кликните на „Покушај поново“ и изаберите „Дозволи“ у Chrome-у.",
    successDesc: "Сада можете да диктирате поруке директно у бочној траци.",
    successBanner: "AI Chat може да користи ваш микрофон. Дозволу можете опозвати у било ком тренутку у подешавањима Chrome-а.",
    retryButton: "Покушај поново",
    settingsButton: "Отвори подешавања дозвола",
    closeButton: "Затвори",
    privacyNote: "Аудио се користи само за претварање говора у текст и не чува се.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "sv": {
    title: "AI Chat - Mikrofonåtkomst",
    idle: "Klicka på knappen för att tillåta den här tillägget att använda mikrofonen.",
    description: "Klicka på knappen för att tillåta den här tillägget att använda mikrofonen.",
    button: "Tillåt mikrofon",
    requesting: "Begär mikrofonåtkomst...",
    blockedDesc: "Chrome blockerar för närvarande mikrofonen för AI Chat. Du kan återställa åtkomsten med några klick.",
    deniedBanner: "Åtkomst beviljades inte. Klicka på ”Försök igen” och välj ”Tillåt” i Chrome.",
    successDesc: "Du kan nu diktera meddelanden direkt i sidopanelen.",
    successBanner: "AI Chat kan använda din mikrofon. Du kan återkalla detta när som helst i Chrome-inställningarna.",
    retryButton: "Försök igen",
    settingsButton: "Öppna behörighetsinställningar",
    closeButton: "Nära",
    privacyNote: "Ljud används endast för att omvandla ditt tal till text och sparas inte.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "sw": {
    title: "AI Chat - Ufikiaji wa maikrofoni",
    idle: "Bonyeza kitufe ili kuruhusu kiendelezi hiki kutumia maikrofoni.",
    description: "Bonyeza kitufe ili kuruhusu kiendelezi hiki kutumia maikrofoni.",
    button: "Ruhusu maikrofoni",
    requesting: "Inaomba ufikiaji wa maikrofoni...",
    blockedDesc: "Chrome inazuia kwa sasa maikrofoni ya AI Chat. Unaweza kurejesha ufikiaji kwa mibofyo michache.",
    deniedBanner: "Ufikiaji haukutolewa. Bofya “Jaribu tena” na uchague “Ruhusu” katika Chrome.",
    successDesc: "Sasa unaweza kuamuru ujumbe moja kwa moja kwenye paneli ya pembeni.",
    successBanner: "AI Chat inaweza kutumia maikrofoni yako. Unaweza kuondoa ruhusa hii wakati wowote katika mipangilio ya Chrome.",
    retryButton: "Jaribu tena",
    settingsButton: "Fungua mipangilio ya ruhusa",
    closeButton: "Funga",
    privacyNote: "Sauti hutumiwa tu kubadilisha usemi wako kuwa maandishi na haihifadhiwi.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "ta": {
    title: "AI Chat - மைக்ரோஃபோன் அணுகல்",
    idle: "இந்த நீட்டிப்பிற்கு மைக்ரோஃபோன் பயன்பாட்டை அனுமதிக்க பொத்தானை கிளிக் செய்யவும்.",
    description: "இந்த நீட்டிப்பிற்கு மைக்ரோஃபோன் பயன்பாட்டை அனுமதிக்க பொத்தானை கிளிக் செய்யவும்.",
    button: "மைக்ரோஃபோனை அனுமதி",
    requesting: "மைக்ரோஃபோன் அணுகல் கேட்கப்படுகிறது...",
    blockedDesc: "Chrome தற்போது AI Chat-க்கான மைக்ரோஃபோனைத் தடுக்கிறது. சில கிளிக்குகளில் அணுகலை மீட்டெடுக்கலாம்.",
    deniedBanner: "அணுகல் வழங்கப்படவில்லை. “மீண்டும் முயற்சிக்கவும்” என்பதைக் கிளிக் செய்து Chrome-ல் “அனுமதி” என்பதைத் தேர்ந்தெடுக்கவும்.",
    successDesc: "இப்போது பக்கப் பேனலில் இருந்தபடியே செய்திகளைப் பேசி உள்ளிடலாம்.",
    successBanner: "AI Chat உங்கள் மைக்ரோஃபோனைப் பயன்படுத்தலாம். Chrome அமைப்புகளில் இதை எப்போது வேண்டுமானாலும் திரும்பப் பெறலாம்.",
    retryButton: "மீண்டும் முயற்சிக்கவும்",
    settingsButton: "அனுமதி அமைப்புகளைத் திறக்கவும்",
    closeButton: "மூடு",
    privacyNote: "உங்கள் பேச்சை உரையாக மாற்ற மட்டுமே ஆடியோ பயன்படுத்தப்படுகிறது; அது சேமிக்கப்படாது.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "te": {
    title: "AI చాట్ - మైక్రోఫోన్ ప్రాప్తి",
    idle: "ఈ ఎక్స్‌టెన్షన్‌కు మైక్రోఫోన్ ఉపయోగాన్ని అనుమతించడానికి బటన్‌ను క్లిక్ చేయండి.",
    description: "ఈ ఎక్స్‌టెన్షన్‌కు మైక్రోఫోన్ ఉపయోగాన్ని అనుమతించడానికి బటన్‌ను క్లిక్ చేయండి.",
    button: "మైక్రోఫోన్‌ను అనుమతించండి",
    requesting: "మైక్రోఫోన్ ప్రాప్తి కోసం అభ్యర్థిస్తోంది...",
    blockedDesc: "Chrome ప్రస్తుతం AI Chat కోసం మైక్రోఫోన్‌ను బ్లాక్ చేస్తోంది. కొన్ని క్లిక్‌లలో యాక్సెస్‌ను పునరుద్ధరించవచ్చు.",
    deniedBanner: "యాక్సెస్ మంజూరు కాలేదు. “మళ్లీ ప్రయత్నించండి”పై క్లిక్ చేసి Chromeలో “అనుమతించు” ఎంచుకోండి.",
    successDesc: "ఇప్పుడు మీరు సైడ్ ప్యానెల్‌లోనే సందేశాలను డిక్టేట్ చేయవచ్చు.",
    successBanner: "AI Chat మీ మైక్రోఫోన్‌ను ఉపయోగించగలదు. Chrome సెట్టింగ్‌లలో ఎప్పుడైనా యాక్సెస్‌ను ఉపసంహరించుకోవచ్చు.",
    retryButton: "మళ్లీ ప్రయత్నించండి",
    settingsButton: "అనుమతి సెట్టింగ్‌లను తెరవండి",
    closeButton: "మూసివేయి",
    privacyNote: "మీ మాటలను టెక్స్ట్‌గా మార్చడానికి మాత్రమే ఆడియో ఉపయోగించబడుతుంది; అది సేవ్ చేయబడదు.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "th": {
    title: "AI Chat - การเข้าถึงไมโครโฟน",
    idle: "คลิกปุ่มเพื่ออนุญาตให้ส่วนขยายนี้ใช้ไมโครโฟน",
    description: "คลิกปุ่มเพื่ออนุญาตให้ส่วนขยายนี้ใช้ไมโครโฟน",
    button: "อนุญาตไมโครโฟน",
    requesting: "กำลังขอสิทธิ์เข้าถึงไมโครโฟน...",
    blockedDesc: "ขณะนี้ Chrome กำลังบล็อกไมโครโฟนสำหรับ AI Chat คุณสามารถกู้คืนการเข้าถึงได้ด้วยการคลิกเพียงไม่กี่ครั้ง",
    deniedBanner: "ไม่ได้รับอนุญาต โปรดคลิก “ลองอีกครั้ง” แล้วเลือก “อนุญาต” ใน Chrome",
    successDesc: "ตอนนี้คุณสามารถพูดข้อความได้โดยตรงในแถบด้านข้าง",
    successBanner: "AI Chat สามารถใช้ไมโครโฟนของคุณได้ คุณสามารถเพิกถอนสิทธิ์ได้ทุกเมื่อในการตั้งค่า Chrome",
    retryButton: "ลองอีกครั้ง",
    settingsButton: "เปิดการตั้งค่าสิทธิ์",
    closeButton: "ปิด",
    privacyNote: "เสียงจะใช้เพื่อแปลงคำพูดเป็นข้อความเท่านั้นและจะไม่ถูกบันทึก",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "tr": {
    title: "AI Chat - Mikrofon erişimi",
    idle: "Bu uzantının mikrofon kullanmasına izin vermek için düğmeye tıklayın.",
    description: "Bu uzantının mikrofon kullanmasına izin vermek için düğmeye tıklayın.",
    button: "Mikrofona izin ver",
    requesting: "Mikrofon erişimi isteniyor...",
    blockedDesc: "Chrome şu anda AI Chat için mikrofonu engelliyor. Birkaç tıklamayla erişimi geri yükleyebilirsiniz.",
    deniedBanner: "Erişim izni verilmedi. “Tekrar deneyin” seçeneğine tıklayın ve Chrome’da “İzin ver”i seçin.",
    successDesc: "Artık yan panelde doğrudan mesaj dikte edebilirsiniz.",
    successBanner: "AI Chat mikrofonunuzu kullanabilir. Bu izni Chrome ayarlarından istediğiniz zaman iptal edebilirsiniz.",
    retryButton: "Tekrar deneyin",
    settingsButton: "İzin ayarlarını aç",
    closeButton: "Kapat",
    privacyNote: "Ses yalnızca konuşmanızı metne dönüştürmek için kullanılır ve kaydedilmez.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "tr-TR": {
    title: "AI Chat - Mikrofon erişimi",
    idle: "Bu uzantının mikrofon kullanmasına izin vermek için düğmeye tıklayın.",
    description: "Bu uzantının mikrofon kullanmasına izin vermek için düğmeye tıklayın.",
    button: "Mikrofona izin ver",
    requesting: "Mikrofon erişimi isteniyor...",
    blockedDesc: "Chrome şu anda AI Chat için mikrofonu engelliyor. Birkaç tıklamayla erişimi geri yükleyebilirsiniz.",
    deniedBanner: "Erişim izni verilmedi. “Tekrar deneyin” seçeneğine tıklayın ve Chrome’da “İzin ver”i seçin.",
    successDesc: "Artık yan panelde doğrudan mesaj dikte edebilirsiniz.",
    successBanner: "AI Chat mikrofonunuzu kullanabilir. Bu izni Chrome ayarlarından istediğiniz zaman iptal edebilirsiniz.",
    retryButton: "Tekrar deneyin",
    settingsButton: "İzin ayarlarını aç",
    closeButton: "Kapat",
    privacyNote: "Ses yalnızca konuşmanızı metne dönüştürmek için kullanılır ve kaydedilmez.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "uk": {
    title: "AI Chat - Доступ до мікрофона",
    idle: "Натисніть кнопку, щоб дозволити цьому розширенню доступ до мікрофона.",
    description: "Натисніть кнопку, щоб дозволити цьому розширенню доступ до мікрофона.",
    button: "Дозволити мікрофон",
    requesting: "Запитується доступ до мікрофона...",
    blockedDesc: "Chrome наразі блокує мікрофон для AI Chat. Доступ можна відновити за кілька натискань.",
    deniedBanner: "Доступ не надано. Натисніть «Спробувати ще раз» і виберіть «Дозволити» в Chrome.",
    successDesc: "Тепер ви можете надиктовувати повідомлення просто в бічній панелі.",
    successBanner: "AI Chat може використовувати ваш мікрофон. Ви можете будь-коли скасувати дозвіл у налаштуваннях Chrome.",
    retryButton: "Спробувати ще раз",
    settingsButton: "Відкрити налаштування дозволів",
    closeButton: "Закрити",
    privacyNote: "Аудіо використовується лише для перетворення мовлення на текст і не зберігається.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "vi": {
    title: "AI Chat - Quyền truy cập micro",
    idle: "Nhấp vào nút để cho phép tiện ích này sử dụng micro.",
    description: "Nhấp vào nút để cho phép tiện ích này sử dụng micro.",
    button: "Cho phép micro",
    requesting: "Đang yêu cầu quyền truy cập micro...",
    blockedDesc: "Chrome hiện đang chặn micrô cho AI Chat. Bạn có thể khôi phục quyền truy cập chỉ với vài lần nhấp.",
    deniedBanner: "Quyền truy cập chưa được cấp. Hãy nhấp vào “Thử lại” rồi chọn “Cho phép” trong Chrome.",
    successDesc: "Giờ đây bạn có thể đọc chính tả tin nhắn ngay trong thanh bên.",
    successBanner: "AI Chat có thể sử dụng micrô của bạn. Bạn có thể thu hồi quyền này bất cứ lúc nào trong phần cài đặt Chrome.",
    retryButton: "Thử lại",
    settingsButton: "Mở cài đặt quyền",
    closeButton: "Đóng",
    privacyNote: "Âm thanh chỉ được dùng để chuyển lời nói thành văn bản và không được lưu lại.",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
  "zh": {
    title: "AI 聊天 - 麦克风访问",
    idle: "点击按钮，允许此扩展访问麦克风。",
    description: "点击按钮，允许此扩展访问麦克风。",
    button: "允许麦克风",
    requesting: "正在请求麦克风访问...",
    blockedDesc: "Chrome 当前阻止 AI Chat 使用麦克风。点击几下即可恢复访问权限。",
    deniedBanner: "未获得权限。请点击“重试”，然后在 Chrome 中选择“允许”。",
    successDesc: "现在，您可以直接在侧边栏中口述消息。",
    successBanner: "AI Chat 可以使用您的麦克风。您可以随时在 Chrome 设置中撤销权限。",
    retryButton: "重试",
    settingsButton: "打开权限设置",
    closeButton: "关闭",
    privacyNote: "音频仅用于将您的语音转换为文本，不会被保存。",
    mockUrl: "chrome-extension://ai-chat/permission",
  },
};

const FALLBACK_COPY = {
  title: "Allow microphone access",
  idle: "Chrome will show a permission request. Select “Allow” to dictate messages in the side panel.",
  description: "Chrome will show a permission request. Select “Allow” to dictate messages in the side panel.",
  button: "Allow microphone",
  requesting: "Requesting microphone access...",
  blockedDesc:
    "Chrome is currently blocking the microphone for AI Chat. You can restore access in a couple of clicks.",
  deniedBanner: "Access was not granted. Click “Try again” and select “Allow” in Chrome.",
  successDesc: "You can now dictate messages right in the side panel.",
  successBanner:
    "AI Chat can use your microphone. You can revoke this anytime in Chrome settings.",
  retryButton: "Try again",
  settingsButton: "Open permission settings",
  closeButton: "Close",
  privacyNote: "Audio is used only to turn your speech into text and is not saved.",
  mockUrl: "chrome-extension://ai-chat/permission",
};

/** Delay before the granted state closes its tab. */
const GRANTED_AUTOCLOSE_DELAY_MS = 5000;

const titleNode = document.getElementById("page-title");
const descNode = document.getElementById("page-desc");
const privacyNode = document.getElementById("privacy-note");
const grantButton = document.getElementById("grant-access");
const mockUrlNode = document.getElementById("mock-url");
const grantLabel = document.getElementById("grant-access-label");
const mockNode = document.getElementById("chrome-mock");
const bannerNode = document.getElementById("status-banner");
const bannerTextNode = document.getElementById("status-text");
const bannerErrorIcon = document.getElementById("status-icon-error");
const bannerSuccessIcon = document.getElementById("status-icon-success");
const secondaryButton = document.getElementById("open-settings");
const secondaryLabel = document.getElementById("open-settings-label");

if (
  !(titleNode instanceof HTMLElement) ||
  !(descNode instanceof HTMLElement) ||
  !(privacyNode instanceof HTMLElement) ||
  !(grantButton instanceof HTMLButtonElement) ||
  !(mockNode instanceof HTMLElement) ||
  !(bannerNode instanceof HTMLElement) ||
  !(bannerTextNode instanceof HTMLElement) ||
  !(bannerErrorIcon instanceof HTMLElement) ||
  !(bannerSuccessIcon instanceof HTMLElement) ||
  !(secondaryButton instanceof HTMLButtonElement) ||
  !(secondaryLabel instanceof HTMLElement)
) {
  throw new Error("Grant page elements are missing");
}
const normalizeLocale = (value) => {
  const normalized = value.trim().replaceAll("_", "-");

  if (!normalized) {
    return "en";
  }

  if (normalized.toLowerCase() === "iw") {
    return "he";
  }

  if (normalized.toLowerCase().startsWith("iw-")) {
    return `he-${normalized.slice(3)}`;
  }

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

const resolveGrantLocale = async () => {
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

/** Resolves the copy table for a locale, falling back to English (same as the welcome page). */
const getLocalization = (locale) => LOCALIZATION[resolveAvailableLocale(locale)] || FALLBACK_COPY;

let closeTimer;

const closeTab = () => {
  window.close();
  try {
    if (typeof chrome !== "undefined" && chrome.tabs && typeof chrome.tabs.getCurrent === "function") {
      chrome.tabs.getCurrent((tab) => {
        if (tab && typeof tab.id === "number") chrome.tabs.remove(tab.id);
      });
    }
  } catch {
    // Tab removal is best-effort: window.close() above already ran.
  }
};

const init = async () => {
  trackAnalytics("$pageview", { $current_url: location.href });

  const requestedLocale = await resolveGrantLocale();
  const locale = resolveAvailableLocale(requestedLocale);
  const copy = getLocalization(requestedLocale);

  document.documentElement.lang = locale;
  document.title = copy.title;
  titleNode.textContent = copy.title;
  privacyNode.textContent = copy.privacyNote;
  if (mockUrlNode instanceof HTMLElement) {
    mockUrlNode.textContent = copy.mockUrl;
  }
  secondaryLabel.textContent = copy.settingsButton;

  const setPrimary = (label, handler) => {
    if (grantLabel instanceof HTMLElement) {
      grantLabel.textContent = label;
    } else {
      grantButton.textContent = label;
    }
    grantButton.onclick = handler;
  };

  const setBanner = (kind, text) => {
    if (kind == null) {
      bannerNode.hidden = true;
      return;
    }
    bannerNode.hidden = false;
    bannerNode.dataset.kind = kind;
    bannerTextNode.textContent = text;
    bannerErrorIcon.hidden = kind !== "error";
    bannerSuccessIcon.hidden = kind !== "success";
  };

  const showIdle = () => {
    document.body.dataset.state = "idle";
    clearTimeout(closeTimer);
    descNode.textContent = copy.description ?? copy.idle;
    setBanner(null);
    mockNode.hidden = false;
    secondaryButton.hidden = true;
    grantButton.disabled = false;
    setPrimary(copy.button, requestAccess);
  };

  const showDenied = () => {
    document.body.dataset.state = "denied";
    clearTimeout(closeTimer);
    descNode.textContent = copy.blockedDesc;
    setBanner("error", copy.deniedBanner);
    mockNode.hidden = false;
    secondaryButton.hidden = false;
    secondaryButton.disabled = false;
    grantButton.disabled = false;
    setPrimary(copy.retryButton, requestAccess);
  };

  const showGranted = () => {
    document.body.dataset.state = "granted";
    trackAnalytics("mic_permission_granted");
    clearTimeout(closeTimer);
    descNode.textContent = copy.successDesc;
    setBanner("success", copy.successBanner);
    mockNode.hidden = true;
    secondaryButton.hidden = true;
    grantButton.disabled = false;
    setPrimary(copy.closeButton, closeTab);
    closeTimer = setTimeout(closeTab, GRANTED_AUTOCLOSE_DELAY_MS);
  };

  async function requestAccess() {
    grantButton.disabled = true;
    secondaryButton.disabled = true;
    descNode.textContent = copy.requesting;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      for (const track of stream.getTracks()) {
        track.stop();
      }

      showGranted();
    } catch (error) {
      console.error("Microphone permission request failed:", error);
      trackAnalytics("mic_permission_denied");
      showDenied();
    }
  }

  async function openSettings() {
    // A dismissed prompt leaves the state at "prompt": Chrome will show the
    // normal popup bubble again, so re-request directly. Only a hard block
    // ("denied") makes getUserMedia reject without a bubble — that case needs
    // the site settings.
    let blocked = false;
    try {
      const query =
        navigator.permissions && typeof navigator.permissions.query === "function"
          ? navigator.permissions.query.bind(navigator.permissions)
          : null;
      if (query) {
        const status = await query({ name: "microphone" });
        blocked = !!status && status.state === "denied";
      }
    } catch (error) {
      console.error("Microphone permission check failed:", error);
    }

    if (!blocked) {
      await requestAccess();
      return;
    }

    try {
      if (
        typeof chrome !== "undefined" &&
        chrome.tabs &&
        typeof chrome.tabs.create === "function"
      ) {
        chrome.tabs.create({
          url: `chrome://settings/content/siteDetails?site=${encodeURIComponent(location.origin)}`,
        });
        return;
      }
    } catch (error) {
      console.error("Opening permission settings failed:", error);
    }

    // No tabs API (e.g. under test): fall back to re-attempting the prompt.
    void requestAccess();
  }

  secondaryButton.onclick = openSettings;
  showIdle();
};

void init();
