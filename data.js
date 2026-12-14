/* =========================================================
   ДАННЫЕ САЙТА. Здесь меняется всё содержимое без правки логики.
   Вакансии — реальные объявления (ссылка на оригинал в src, дата в pub).
   Расположение на карте — примерное, по району. Номера HR впишите
   в поле phone только после согласия компании.
   ========================================================= */

const CONFIG = {
  town: { ru: 'Караганда', kk: 'Қарағанды' },
  townIn: { ru: 'Караганды', kk: 'Қарағандының' },
  region: { ru: 'Карагандинская область', kk: 'Қарағанды облысы' },
  // Номер команды для заявок от работодателей и жалоб, формат 77001234567.
  adminPhone: '', // номер для жалоб и заявок работодателей; пусто = блоки скрыты
  // Адрес ИИ-помощника (Cloudflare Worker, папка ai/ в проекте). Пусто: кнопка чата скрыта.
  aiUrl: 'https://qadam-ai.mirasiztoleu.workers.dev/',
  // Демо-номера в вакансиях без номера HR: +7 700 000 XX XX, свой для каждой вакансии. Это НЕ настоящие номера:
  // WhatsApp и звонок на них не открываются, отклик засчитывается как демо. Настоящий номер HR вписывается в поле phone
  // вакансии только с согласия компании. false — демо-номера не показываются.
  fakePhones: true,
  dataDate: '14.12.2026',
  // Вычеты из зарплаты работника по Налоговому кодексу РК 2026 и проезд.
  // ОПВ 10%, ВОСМС 2% (с дохода не выше 20 МЗП), ИПН 10% после вычета 30 МРП в месяц
  // (вычет — по заявлению работника у одного работодателя). Автобус Караганды: 100 ₸ по карте или QR.
  tax: { mrp: 4325, mzp: 85000, deductMrp: 30, opv: 0.10, vosms: 0.02, vosmsCapMzp: 20, ipn: 0.10, bus: 100, year: 2026 }
};

/* Районы на карте. lon/lat — центр района по OpenStreetMap (© участники OpenStreetMap).
   Михайловка и Сортировка поставлены примерно. */
const DISTRICTS = {
  center: { ru: 'Центр (Новый город)', kk: 'Орталық (Жаңа қала)', lon: 73.1027, lat: 49.8161 },
  old:    { ru: 'Старый город',        kk: 'Ескі қала',           lon: 73.0939, lat: 49.8767 },
  maik:   { ru: 'Майкудук',            kk: 'Майқұдық',            lon: 73.1920, lat: 49.8594 },
  prish:  { ru: 'Пришахтинск',         kk: 'Пришахтинск',         lon: 73.0820, lat: 49.9005, lp: 'r' },
  mikh:   { ru: 'Михайловка',          kk: 'Михайловка',          lon: 73.1400, lat: 49.8420 },
  uv:     { ru: 'Юго-Восток',          kk: 'Оңтүстік-Шығыс',      lon: 73.1450, lat: 49.7819 },
  sort:   { ru: 'Сортировка',          kk: 'Сортировка',          lon: 73.0750, lat: 49.7900 }
};
// Перевод координат в точки на холсте карты (та же проекция, что у подложки)
Object.values(DISTRICTS).forEach((d) => {
  if (d.lon === undefined) return;
  d.x = (d.lon - MAPBG.lon0) * MAPBG.kx * MAPBG.s;
  d.y = (MAPBG.lat1 - d.lat) * MAPBG.s;
});

// Направления (интересы)
const DIRS = {
  industry:  { ru: 'Заводы и металлургия',     kk: 'Зауыттар және металлургия' },
  mining:    { ru: 'Горное дело',              kk: 'Тау-кен ісі' },
  tech:      { ru: 'Техника и ремонт',         kk: 'Техника және жөндеу' },
  it:        { ru: 'IT и связь',               kk: 'IT және байланыс' },
  finance:   { ru: 'Финансы и банки',          kk: 'Қаржы және банктер' },
  logistics: { ru: 'Логистика и транспорт',    kk: 'Логистика және көлік' },
  food:      { ru: 'Пищевое производство',     kk: 'Тамақ өндірісі' },
  office:    { ru: 'Продажи, сервис, офис',    kk: 'Сауда, сервис, кеңсе' },
  med:       { ru: 'Медицина и аптеки',        kk: 'Медицина және дәріханалар' }
};

/* Группы для цвета на карте */
const GROUPS = {
  job:    { ru: 'Вакансии',   kk: 'Бос орындар',     color: '#2f6fed' },
  intern: { ru: 'Стажировки', kk: 'Тағылымдамалар',  color: '#178a52' },
  task:   { ru: 'Подработка', kk: 'Қосымша жұмыс',   color: '#e8590c' }
};

// Типы. stage = шаг в «Моём пути» (1 подработка, 2 стажировка, 3 работа)
const TYPES = {
  task:   { ru: 'Подработка и проект',      kk: 'Қосымша жұмыс және жоба', stage: 1, group: 'task' },
  intern: { ru: 'Стажировка',               kk: 'Тағылымдама',            stage: 2, group: 'intern' },
  job:    { ru: 'Вакансия',                 kk: 'Бос орын',               stage: 3, group: 'job' }
};

// Условия работы
const PERKS = {
  official: { ru: 'Официальное трудоустройство', kk: 'Ресми жұмысқа орналасу' },
  training: { ru: 'Обучение за счёт компании',   kk: 'Компания есебінен оқыту' },
  transport:{ ru: 'Развозка до работы',          kk: 'Жұмысқа тасымалдау' },
  housing:  { ru: 'Общежитие или жильё',         kk: 'Жатақхана немесе тұрғын үй' },
  noexp:    { ru: 'Можно без опыта',             kk: 'Тәжірибесіз болады' },
  social:   { ru: 'Соцпакет и медстраховка',     kk: 'Әлеуметтік пакет және медсақтандыру' }
};

/* Возможности — РЕАЛЬНЫЕ вакансии и стажировки Караганды с hh.kz, zarplata.kz и knopka.kz (срез на CONFIG.dataDate)
   У каждой есть src — ссылка на вакансию.
   Поля:
   id      — уникальный код, не меняйте у существующих (на нём хранятся отклики)
   type    — ключ из TYPES
   tags    — ключи из DIRS
   dist    — ключ района из DISTRICTS (точка на карте примерная, точный адрес в addr)
   exp     — 'none' без опыта (так указано на hh.kz), 'some' нужен опыт
   sched   — full (полный день), shift (смены / вахта), part (подработка)
   pay, payTo — зарплата от/до в ₸ (0 = не указано); per — 'month' или 'shift'; net — true «на руки», false «до вычета налогов»
   phone   — номер HR в формате 77001234567 (пусто: отклик на hh.kz или номер вписывает выпускник)
*/
const OPPS = [
  { id: 'h01', pub: '30.11.2026', type: 'intern', tags: ['office'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "Efes Kazakhstan",
    title: { ru: "Стажёр в отдел HR (HR бизнес-партнёрство)", kk: "HR бөліміне тағылымдамашы (HR бизнес-серіктестік)" }, addr: "Караганда", src: "https://karaganda.hh.kz/vacancy/139960718" },
  { id: 'h02', pub: '10.12.2026', type: 'intern', tags: ['tech'], dist: 'mikh', exp: 'none', sched: ['full'], perks: [], pay: 250000, payTo: 400000, per: 'month', net: true, phone: '', company: "ЛифтСтрой Караганда",
    title: { ru: "Электромеханик по обслуживанию лифтов (стажёр)", kk: "Лифтіге қызмет көрсету электромеханигі (тағылымдамашы)" }, addr: "ул. Алимхана Ермекова, 55", src: "https://karaganda.hh.kz/vacancy/140339155" },
  { id: 'h03', pub: '11.12.2026', type: 'intern', tags: ['tech'], dist: 'sort', exp: 'none', sched: ['part'], perks: [], pay: 200000, payTo: 360000, per: 'month', net: true, phone: '', company: "OASIS ENGINEERING KARAGANDA",
    title: { ru: "Ученик мастера по ремонту холодильного оборудования", kk: "Тоңазытқыш жабдығын жөндеу шеберінің шәкірті" }, addr: "ул. Складская, 10/3", src: "https://karaganda.hh.kz/vacancy/140401157" },
  { id: 'h04', pub: '13.11.2026', type: 'job', tags: ['it'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 240000, payTo: 300000, per: 'month', net: false, phone: '', company: "X NET",
    title: { ru: "Специалист технической поддержки", kk: "Техникалық қолдау маманы" }, addr: "ул. Чкалова, 7/2", src: "https://karaganda.hh.kz/vacancy/138476092" },
  { id: 'h06', pub: '28.11.2026', type: 'job', tags: ['tech'], dist: 'mikh', exp: 'none', sched: ['full'], perks: [], pay: 250000, payTo: 400000, per: 'month', net: true, phone: '', company: "СФТ Казахстан",
    title: { ru: "Специалист по сервису оборудования", kk: "Жабдық сервисі маманы" }, addr: "ул. Таттимбета, 18/2А", src: "https://karaganda.hh.kz/vacancy/137883972" },
  { id: 'h07', pub: '03.12.2026', type: 'job', tags: ['tech',  'it'], dist: 'old', exp: 'none', sched: ['full'], perks: [], pay: 200000, payTo: 400000, per: 'month', net: true, phone: '', company: "almaPLUS (Алма Телекоммуникейшнс)",
    title: { ru: "Техник сервисного центра", kk: "Сервис орталығының технигі" }, addr: "ул. Карла Маркса, 5", src: "https://karaganda.hh.kz/vacancy/139305658" },
  { id: 'h09', pub: '11.12.2026', type: 'job', tags: ['industry',  'tech'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 500000, payTo: 0, per: 'month', net: true, phone: '', company: "КАЗПРОМКРАН",
    title: { ru: "Сервисный инженер (краны и подъёмное оборудование)", kk: "Сервистік инженер (крандар және көтеру жабдығы)" }, addr: "ул. Гоголя, 31", src: "https://karaganda.hh.kz/vacancy/140061242" },
  { id: 'h10', pub: '02.12.2026', type: 'job', tags: ['tech'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "Витанова",
    title: { ru: "Сервисный инженер по лабораторному оборудованию", kk: "Зертханалық жабдық бойынша сервистік инженер" }, addr: "ул. Абая, 71", src: "https://karaganda.hh.kz/vacancy/140062797" },
  { id: 'h11', pub: '09.12.2026', type: 'job', tags: ['food',  'logistics'], dist: 'maik', exp: 'none', sched: ['full'], perks: [], pay: 360000, payTo: 0, per: 'month', net: false, phone: '', company: "Евразиан Фудс Корпорэйшн",
    title: { ru: "Грузчик на пищевом производстве", kk: "Тамақ өндірісіндегі жүкші" }, addr: "ул. Бытовая, 20А", src: "https://karaganda.hh.kz/vacancy/140281515" },
  { id: 'h12', pub: '08.12.2026', type: 'job', tags: ['logistics'], dist: 'maik', exp: 'none', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "Star Brands Asia",
    title: { ru: "Комплектовщик на складе", kk: "Қоймадағы жинақтаушы" }, addr: "ул. Бытовая, 15", src: "https://karaganda.hh.kz/vacancy/140246963" },
  { id: 'h13', pub: '07.12.2026', type: 'job', tags: ['logistics', 'med'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 257000, payTo: 0, per: 'month', net: false, phone: '', company: "Многопрофильная больница № 2",
    title: { ru: "Рабочий аптечного склада", kk: "Дәріхана қоймасының жұмысшысы" }, addr: "ул. Крылова, 23", src: "https://karaganda.hh.kz/vacancy/140202991" },
  { id: 'h14', pub: '10.12.2026', type: 'job', tags: ['finance'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 200000, payTo: 0, per: 'month', net: false, phone: '', company: "Kaspi.kz",
    title: { ru: "Менеджер по сбору платежей", kk: "Төлемдерді жинау менеджері" }, addr: "Караганда (можно удалённо)", src: "https://karaganda.hh.kz/vacancy/140356818" },
  { id: 'h15', pub: '02.12.2026', type: 'job', tags: ['finance'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "Freedom Bank Kazakhstan",
    title: { ru: "Младший специалист банка", kk: "Банктің кіші маманы" }, addr: "пр. Нуркена Абдирова, 12", src: "https://karaganda.hh.kz/vacancy/140079854" },
  { id: 'h16', pub: '09.12.2026', type: 'job', tags: ['finance',  'office'], dist: 'center', exp: 'none', sched: ['full',  'part'], perks: [], pay: 173600, payTo: 250000, per: 'month', net: false, phone: '', company: "Home Credit Bank (ForteBank)",
    title: { ru: "Специалист call-центра (входящая линия)", kk: "Call-орталық маманы (кіріс желісі)" }, addr: "Караганда (можно удалённо)", src: "https://karaganda.hh.kz/vacancy/140282343" },
  { id: 'h17', pub: '10.12.2026', type: 'job', tags: ['logistics'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 250000, payTo: 350000, per: 'month', net: true, phone: '', company: "FDM Tech",
    title: { ru: "Диспетчер-логист", kk: "Диспетчер-логист" }, addr: "ул. Сабита Муканова, 47/2", src: "https://karaganda.hh.kz/vacancy/140225587" },
  { id: 'h18', pub: '10.12.2026', type: 'job', tags: ['office'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 240000, payTo: 0, per: 'month', net: false, phone: '', company: "Common Market Corporation",
    title: { ru: "Помощник юриста", kk: "Заңгер көмекшісі" }, addr: "Караганда", src: "https://karaganda.hh.kz/vacancy/140346415" },
  { id: 'h19', pub: '02.12.2026', type: 'job', tags: ['office'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "Витанова",
    title: { ru: "Ассистент специалиста по регистрации лекарств", kk: "Дәрілерді тіркеу маманының ассистенті" }, addr: "ул. Абая, 71", src: "https://karaganda.hh.kz/vacancy/140080061" },
  { id: 'h20', pub: '09.12.2026', type: 'job', tags: ['industry',  'mining'], dist: 'center', exp: 'none', sched: ['shift'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "KAZPROM ENGINEERING",
    title: { ru: "Инженер по технике безопасности и охране труда (вахта)", kk: "Қауіпсіздік техникасы және еңбекті қорғау инженері (вахта)" }, addr: "Караганда, работа вахтой", src: "https://karaganda.hh.kz/vacancy/139976706" },
  { id: 'h21', pub: '11.12.2026', type: 'job', tags: ['industry'], dist: 'sort', exp: 'some', sched: ['full'], perks: [], pay: 400000, payTo: 0, per: 'month', net: true, phone: '', company: "Еврогидросервис",
    title: { ru: "Оператор станка с ЧПУ", kk: "СББ станогының операторы" }, addr: "ул. Хайруллы Кабжанова, 82", src: "https://karaganda.hh.kz/vacancy/140363627" },
  { id: 'h22', pub: '10.12.2026', type: 'job', tags: ['industry'], dist: 'prish', exp: 'some', sched: ['full'], perks: [], pay: 336000, payTo: 400000, per: 'month', net: true, phone: '', company: "Karadel Mechanics",
    title: { ru: "Оператор плазменной резки на заводе металлоконструкций", kk: "Металл конструкциялары зауытындағы плазмалық кесу операторы" }, addr: "018-й учётный квартал, 226", src: "https://karaganda.hh.kz/vacancy/140007061" },
  { id: 'h23', pub: '23.11.2026', type: 'job', tags: ['industry'], dist: 'old', exp: 'some', sched: ['full'], perks: [], pay: 330000, payTo: 0, per: 'month', net: true, phone: '', company: "Kaz-metiz",
    title: { ru: "Специалист по качеству (метизный завод)", kk: "Сапа жөніндегі маман (метиз зауыты)" }, addr: "учётный квартал 042", src: "https://karaganda.hh.kz/vacancy/139757076" },
  { id: 'h24', pub: '11.12.2026', type: 'job', tags: ['food'], dist: 'center', exp: 'some', sched: ['full'], perks: [], pay: 250000, payTo: 0, per: 'month', net: true, phone: '', company: "BEST MILL",
    title: { ru: "Лаборант по качеству зерна и муки", kk: "Астық пен ұн сапасы зертханашысы" }, addr: "ул. Григория Потанина", src: "https://karaganda.hh.kz/vacancy/134510786" },
  { id: 'h25', pub: '11.12.2026', type: 'job', tags: ['industry'], dist: 'uv', exp: 'some', sched: ['full'], perks: [], pay: 390000, payTo: 500000, per: 'month', net: false, phone: '', company: "Карагандинский фармацевтический комплекс",
    title: { ru: "Специалист отдела обеспечения качества", kk: "Сапаны қамтамасыз ету бөлімінің маманы" }, addr: "ул. Газалиева, 16", src: "https://karaganda.hh.kz/vacancy/140149940" },
  { id: 'h26', pub: '08.12.2026', type: 'job', tags: ['mining'], dist: 'center', exp: 'some', sched: ['full'], perks: [], pay: 350000, payTo: 0, per: 'month', net: null, phone: '', company: "НИЦ «Уголь»",
    title: { ru: "Химик лаборатории угля", kk: "Көмір зертханасының химигі" }, addr: "Караганда", src: "https://karaganda.hh.kz/vacancy/140251620" },
  { id: 'h27', pub: '10.12.2026', type: 'job', tags: ['it'], dist: 'maik', exp: 'some', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "FLSmidth",
    title: { ru: "Специалист по технической поддержке IT (опыт 3–6 лет)", kk: "IT техникалық қолдау маманы (тәжірибе 3–6 жыл)" }, addr: "ул. Пригородная, 9/12", src: "https://karaganda.hh.kz/vacancy/140347061" },
  { id: 'h28', pub: '21.11.2026', type: 'task', tags: ['logistics'], dist: 'mikh', exp: 'none', sched: ['part',  'shift'], perks: [], pay: 8000, payTo: 15000, per: 'shift', net: true, phone: '', company: "UniGroup Юг",
    title: { ru: "Грузчик (подработка)", kk: "Жүкші (қосымша жұмыс)" }, addr: "ул. Таттимбета, 10/2", src: "https://karaganda.hh.kz/vacancy/139712043" },
  { id: 'h29', pub: '05.12.2026', type: 'task', tags: ['logistics'], dist: 'center', exp: 'none', sched: ['part',  'shift'], perks: [], pay: 9000, payTo: 0, per: 'shift', net: true, phone: '', company: "AV Company (Градусы24)",
    title: { ru: "Комплектовщик заказов (посменно)", kk: "Тапсырыс жинаушы (ауысыммен)" }, addr: "пр. Бухар-Жырау, 70", src: "https://karaganda.hh.kz/vacancy/138941689" },
  { id: 'h30', pub: '07.12.2026', type: 'task', tags: ['food'], dist: 'old', exp: 'none', sched: ['part',  'shift'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "Burger King (ТОО QSR)",
    title: { ru: "Сотрудник ресторана", kk: "Мейрамхана қызметкері" }, addr: "Караганда", src: "https://karaganda.hh.kz/vacancy/140218576" },
  // ---- zarplata.kz и knopka.kz (проверены 13.12.2026; только с названным работодателем; район на карте примерный)
  { id: 'z01', pub: '11.12.2026', type: 'job', tags: ['finance'], dist: 'center', exp: 'some', sched: ['full'], perks: [], pay: 250000, payTo: 300000, per: 'month', net: true, phone: '', company: "Ирбис 2016",
    title: { ru: "Специалист по дебиторской задолженности", kk: "Дебиторлық берешек жөніндегі маман" }, addr: "ул. Жамбыла, 42", src: "https://zarplata.kz/vacancy/153276" },
  { id: 'z02', pub: '11.12.2026', type: 'job', tags: ['office'], dist: 'uv', exp: 'none', sched: ['full'], perks: [], pay: 200000, payTo: 300000, per: 'month', net: null, phone: '', company: "NovuMedical",
    title: { ru: "Продавец-консультант в демонстрационный центр", kk: "Демонстрациялық орталықтағы сатушы-кеңесші" }, addr: "ул. Абая, 76-А", src: "https://zarplata.kz/vacancy/141762" },
  { id: 'z03', pub: '10.12.2026', type: 'job', tags: ['logistics', 'office'], dist: 'uv', exp: 'some', sched: ['full'], perks: [], pay: 230000, payTo: 253000, per: 'month', net: null, phone: '', company: "Guljan",
    title: { ru: "Оператор приёмки в офис супермаркета", kk: "Супермаркет кеңсесіндегі қабылдау операторы" }, addr: "мкр Степной-1, 5-А", src: "https://zarplata.kz/vacancy/141500" },
  { id: 'z04', pub: '11.12.2026', type: 'job', tags: ['logistics'], dist: 'uv', exp: 'none', sched: ['shift'], perks: [], pay: 175000, payTo: 192500, per: 'month', net: null, phone: '', company: "Guljan",
    title: { ru: "Грузчик в супермаркет", kk: "Супермаркеттегі жүкші" }, addr: "мкр Степной-1, 5-А", src: "https://zarplata.kz/vacancy/141498" },
  { id: 'k01', pub: '13.12.2026', type: 'job', tags: ['finance'], dist: 'old', exp: 'none', sched: ['full'], perks: [], pay: 450000, payTo: 450000, per: 'month', net: null, phone: '', company: "ТОО «Лидер-2010»",
    title: { ru: "Помощник бухгалтера", kk: "Бухгалтер көмекшісі" }, addr: "ул. Ипподромная, 5/6", src: "https://knopka.kz/pomoshhnik-buhgaltera--2030195.html" },
  { id: 'k02', pub: '13.12.2026', type: 'task', tags: ['tech'], dist: 'center', exp: 'some', sched: ['part'], perks: [], pay: 150000, payTo: 150000, per: 'month', net: null, phone: '', company: "ТОО «Торговый дом \"Шыгыс\"»",
    title: { ru: "Электрик участка", kk: "Учаске электригі" }, addr: "ул. Космонавтов, 1Б", src: "https://knopka.kz/rabota-elektrik-uchastka--2030280.html" },
  { id: 'k03', pub: '13.12.2026', type: 'job', tags: ['mining'], dist: 'old', exp: 'some', sched: ['shift'], perks: [], pay: 239000, payTo: 239000, per: 'month', net: null, phone: '', company: "ТОО «Гол Д Али»",
    title: { ru: "Техник-маркшейдер (вахта 3/3)", kk: "Маркшейдер-техник (вахта 3/3)" }, addr: "Октябрьский район", src: "https://knopka.kz/vakansija-tehnik-markshejder--2029902.html" },
  { id: 'k04', pub: '13.12.2026', type: 'job', tags: ['it', 'office'], dist: 'old', exp: 'some', sched: ['full'], perks: [], pay: 250000, payTo: 250000, per: 'month', net: null, phone: '', company: "ТОО «Карагандинская региональная энергетическая компания»",
    title: { ru: "Специалист по внутренней безопасности", kk: "Ішкі қауіпсіздік жөніндегі маман" }, addr: "учётный квартал 108, строение 7", src: "https://knopka.kz/rabota-specialist-po-vnutrennej-bezopasnosti--2029292.html" },
  { id: 'k05', pub: '13.12.2026', type: 'task', tags: ['finance', 'food'], dist: 'center', exp: 'some', sched: ['part'], perks: [], pay: 350000, payTo: 350000, per: 'month', net: null, phone: '', company: "ТОО «Карагандинский мелькомбинат»",
    title: { ru: "Бухгалтер", kk: "Бухгалтер" }, addr: "ул. Резника, 5", src: "https://knopka.kz/buhgalter-srednej-kvalifikacii--2028193.html" },
  { id: 'k06', pub: '12.12.2026', type: 'job', tags: ['food'], dist: 'uv', exp: 'some', sched: ['full'], perks: [], pay: 270000, payTo: 270000, per: 'month', net: null, phone: '', company: "ТОО «Алып-2008»",
    title: { ru: "Кондитер", kk: "Кондитер" }, addr: "мкр Степной-3, 3Б", src: "https://knopka.kz/rabota-konditer--2027568.html" },
  { id: 'k07', pub: '12.12.2026', type: 'job', tags: ['mining', 'industry'], dist: 'old', exp: 'some', sched: ['full'], perks: [], pay: 380000, payTo: 380000, per: 'month', net: null, phone: '', company: "ТОО «Tas Komir Trade»",
    title: { ru: "Машинист технологических установок", kk: "Технологиялық қондырғылар машинисі" }, addr: "ул. Красина, 7", src: "https://knopka.kz/vakansija-mashinist-tehnologicheskih-ustanovok--2027230.html" },
  // ---- стажировки без опыта для студентов и выпускников (karaganda.hh.kz, проверены 14.12.2026)
  { id: 'h31', pub: '13.12.2026', type: 'intern', tags: ['office'], dist: 'center', exp: 'none', sched: ['full'], perks: ['training', 'noexp'], pay: 300000, payTo: 1000000, per: 'month', net: true, phone: '', company: "ЦАН",
    title: { ru: "Начинающий менеджер по продажам / стажёр", kk: "Сатудың бастаушы менеджері / тағылымдамашы" }, addr: "ул. Саттара Ерубаева, 68А", src: "https://karaganda.hh.kz/vacancy/137105222" },
  { id: 'h32', pub: '13.12.2026', type: 'intern', tags: ['office'], dist: 'center', exp: 'none', sched: ['full'], perks: ['training', 'noexp'], pay: 300000, payTo: 1000000, per: 'month', net: true, phone: '', company: "ЦАН",
    title: { ru: "Агент по недвижимости (стажёр), обучение с нуля", kk: "Жылжымайтын мүлік агенті (тағылымдамашы), нөлден оқыту" }, addr: "ул. Саттара Ерубаева, 68А", src: "https://karaganda.hh.kz/vacancy/137295760" },
  // Медицина: реальные вакансии hh.kz, проверены 14.12.2026
  { id: 'm01', pub: '20.11.2026', type: 'job', tags: ['med'], dist: 'center', exp: 'none', sched: ['full'], perks: ['noexp'], pay: 180000, payTo: 300000, per: 'month', net: true, phone: '', company: "GalaКлиника",
    title: { ru: "Санитарка / санитар-уборщик в клинике", kk: "Клиникадағы санитар-тазалаушы" }, addr: "ул. Ержанова, 41/1", src: "https://karaganda.hh.kz/vacancy/139685364" },
  { id: 'm02', pub: '07.12.2026', type: 'job', tags: ['med'], dist: 'center', exp: 'none', sched: ['part'], perks: ['noexp'], pay: 120000, payTo: 0, per: 'month', net: true, phone: '', company: "Olymp Medical Group",
    title: { ru: "Санитарка / санитар (4 часа в день)", kk: "Санитар (күніне 4 сағат)" }, addr: "ул. Касыма Аманжолова, 76/3", src: "https://karaganda.hh.kz/vacancy/140191204" },
  { id: 'm03', pub: '10.12.2026', type: 'job', tags: ['med'], dist: 'center', exp: 'some', sched: ['full'], perks: [], pay: 170000, payTo: 0, per: 'month', net: false, phone: '', company: "Стоматология «Дантист»",
    title: { ru: "Медсестра / медбрат стерилизационного отделения (ЦСО)", kk: "Стерилизация бөлімінің мейіргері (ОСБ)" }, addr: "ул. Костенко, 10", src: "https://karaganda.hh.kz/vacancy/140332649" },
  { id: 'm04', pub: '14.12.2026', type: 'job', tags: ['med'], dist: 'center', exp: 'some', sched: ['full'], perks: [], pay: 250000, payTo: 270000, per: 'month', net: false, phone: '', company: "Областной центр крови",
    title: { ru: "Медицинская сестра / медицинский брат", kk: "Медбике / медбрат" }, addr: "пр. Шахтёров, 81", src: "https://karaganda.hh.kz/vacancy/140450128" },
];
// Название организации = название компании
OPPS.forEach((o) => { if (!o.org) o.org = { ru: o.company, kk: o.company }; });

/* Лестница карьеры: что дальше после первой работы. РЕАЛЬНЫЕ открытые вакансии
   Караганды с hh.kz для людей с опытом (lvl 2 — опыт 1–3 года, lvl 3 — от 3 лет).
   Проверены вручную на CONFIG.dataDate. net: true — сумма указана на руки,
   false — до вычета налогов. Первая ступень (старт) считается из OPPS. */
const HH = 'https://karaganda.hh.kz/vacancy/';
const LADDER = {
  industry: [
    { lvl: 2, title: { ru: 'Специалист по качеству', kk: 'Сапа жөніндегі маман' }, company: 'Kaz-metiz', pay: 330000, payTo: 0, net: true, src: HH + '139757076' },
    { lvl: 2, title: { ru: 'Сервисный инженер-механик (вахта 15/15)', kk: 'Сервистік инженер-механик (вахта 15/15)' }, company: 'ZOOMLION CENTRAL ASIA', pay: 700000, payTo: 0, net: false, src: HH + '140303717' },
    { lvl: 3, title: { ru: 'Начальник производственного цеха', kk: 'Өндірістік цех бастығы' }, company: 'Karadel Mechanics', pay: 700000, payTo: 0, net: true, src: HH + '139646110' },
    { lvl: 3, title: { ru: 'Технолог производства', kk: 'Өндіріс технологы' }, company: 'ЦентрСнабСтрой', pay: 500000, payTo: 0, net: true, src: HH + '139610780' }
  ],
  mining: [
    { lvl: 2, title: { ru: 'Полевой геолог', kk: 'Далалық геолог' }, company: 'Карагандинский институт изысканий', pay: 250000, payTo: 0, net: true, src: HH + '139774589' },
    { lvl: 3, title: { ru: 'Главный механик', kk: 'Бас механик' }, company: 'KazMiningSolutions', pay: 600000, payTo: 1000000, net: true, src: HH + '140335043' },
    { lvl: 3, title: { ru: 'Начальник участка буровзрывных работ', kk: 'Бұрғылау-жару жұмыстары учаскесінің бастығы' }, company: 'Explosion Solutions', pay: 600000, payTo: 700000, net: true, src: HH + '139919981' }
  ],
  tech: [
    { lvl: 2, title: { ru: 'Сервисный инженер-механик (вахта 15/15)', kk: 'Сервистік инженер-механик (вахта 15/15)' }, company: 'ZOOMLION CENTRAL ASIA', pay: 700000, payTo: 0, net: false, src: HH + '140303717' },
    { lvl: 3, title: { ru: 'Мастер электромонтажного участка', kk: 'Электр монтаждау учаскесінің шебері' }, company: 'НС Система', pay: 450000, payTo: 500000, net: true, src: HH + '139644752' },
    { lvl: 3, title: { ru: 'Главный механик', kk: 'Бас механик' }, company: 'KazMiningSolutions', pay: 600000, payTo: 1000000, net: true, src: HH + '140335043' }
  ],
  it: [
    { lvl: 2, title: { ru: 'Инженер-программист АСУТП', kk: 'ТП АБЖ инженер-бағдарламашысы' }, company: 'KAZPROM ENGINEERING', pay: 600000, payTo: 0, net: false, src: HH + '139702224' },
    { lvl: 2, title: { ru: 'Мастер по ремонту компьютеров', kk: 'Компьютер жөндеу шебері' }, company: 'ElFORCE', pay: 270000, payTo: 450000, net: false, src: HH + '139819833' }
  ],
  finance: [
    { lvl: 2, title: { ru: 'Бухгалтер', kk: 'Бухгалтер' }, company: '220 VOLT', pay: 360000, payTo: 0, net: true, src: HH + '140250451' },
    { lvl: 2, title: { ru: 'Старший бухгалтер-калькулятор', kk: 'Аға бухгалтер-калькулятор' }, company: 'Алып-2008', pay: 360000, payTo: 390000, net: true, src: HH + '139961325' },
    { lvl: 3, title: { ru: 'Бухгалтер-материалист', kk: 'Материалдық есеп бухгалтері' }, company: 'Бизнес Инжиниринг', pay: 550000, payTo: 0, net: true, src: HH + '140281585' },
    { lvl: 3, title: { ru: 'Бухгалтер клиники', kk: 'Клиника бухгалтері' }, company: 'Line Rent', pay: 400000, payTo: 0, net: true, src: HH + '140390232' }
  ],
  logistics: [
    { lvl: 2, title: { ru: 'Логист', kk: 'Логист' }, company: 'ЭКСПРЕСС ТРАНСПОРТ', pay: 450000, payTo: 0, net: true, src: HH + '139541215' },
    { lvl: 2, title: { ru: 'Приёмосдатчик (железнодорожная логистика)', kk: 'Қабылдаушы-тапсырушы (темір жол логистикасы)' }, company: 'Евразиан Фудс', pay: 400000, payTo: 0, net: true, src: HH + '140246559' }
  ],
  food: [
    { lvl: 2, title: { ru: 'Кондитер-технолог', kk: 'Кондитер-технолог' }, company: 'Food group-K', pay: 450000, payTo: 0, net: true, src: HH + '140334291' },
    { lvl: 2, title: { ru: 'Технолог кулинарии', kk: 'Аспаздық өнімдер технологы' }, company: 'АНТАРЕС 7', pay: 550000, payTo: 650000, net: true, src: HH + '139660257' },
    { lvl: 3, title: { ru: 'Руководитель кулинарного цеха и пекарни', kk: 'Аспаздық цех пен наубайхана жетекшісі' }, company: 'Людмила-KZ (ТМ «Аян»)', pay: 0, payTo: 500000, net: false, src: HH + '139864370' },
    { lvl: 3, title: { ru: 'Старший повар', kk: 'Аға аспаз' }, company: 'Well.kz', pay: 350000, payTo: 400000, net: true, src: HH + '140193529' }
  ],
  office: [
    { lvl: 2, title: { ru: 'Офис-менеджер', kk: 'Офис-менеджер' }, company: 'Asia FerroAlloys', pay: 350000, payTo: 0, net: true, src: HH + '140120689' },
    { lvl: 3, title: { ru: 'Категорийный менеджер', kk: 'Санат менеджері' }, company: 'Алып-2008', pay: 0, payTo: 700000, net: true, src: HH + '139514876' },
    { lvl: 3, title: { ru: 'HR-менеджер', kk: 'HR-менеджер' }, company: 'Optimus kz', pay: 600000, payTo: 0, net: false, src: HH + '139508910' }
  ]
};
