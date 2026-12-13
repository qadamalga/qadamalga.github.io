/* =========================================================
   ДАННЫЕ САЙТА. Здесь меняется всё содержимое без правки логики.
   Компании реальные и работают в Караганде и области,
   но вакансии, зарплаты и расположение на схеме — ПРИМЕРЫ.
   Перед сдачей сверьте с hh.kz, enbek.kz и сайтами компаний,
   а номера HR впишите в поле phone только после согласия компании.
   ========================================================= */

const CONFIG = {
  town: { ru: 'Караганда', kk: 'Қарағанды' },
  townIn: { ru: 'Караганды', kk: 'Қарағандының' },
  region: { ru: 'Карагандинская область', kk: 'Қарағанды облысы' },
  // Номер команды для заявок от работодателей и жалоб, формат 77001234567.
  adminPhone: '',
  // Примерные расходы в месяц, ₸ (тестовые, замените данными krisha.kz / stat.gov.kz с датой)
  rentLocal: 140000,
  rentBig: 250000,
  livingLocal: 120000,
  livingBig: 150000,
  bigCity: { ru: 'Астана', kk: 'Астана' },
  dataDate: '13.12.2026'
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
  office:    { ru: 'Продажи, сервис, офис',    kk: 'Сауда, сервис, кеңсе' }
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

// Профессия-ориентир по направлению и зарплаты (ПРИМЕРНЫЕ, ₸ в месяц).
// Замените данными enbek.kz / hh.kz с датой среза.
const CAREERS = {
  industry:  { ru: 'Электромонтёр на заводе',  kk: 'Зауыттағы электромонтер',  local: 380000, big: 400000 },
  mining:    { ru: 'Горный мастер',            kk: 'Тау-кен шебері',           local: 550000, big: 450000 },
  tech:      { ru: 'Механик по ремонту техники', kk: 'Техника жөндеу механигі', local: 400000, big: 430000 },
  it:        { ru: 'Инженер техподдержки',     kk: 'Техникалық қолдау инженері', local: 300000, big: 420000 },
  finance:   { ru: 'Менеджер банка',           kk: 'Банк менеджері',           local: 280000, big: 360000 },
  logistics: { ru: 'Помощник машиниста',       kk: 'Машинист көмекшісі',       local: 350000, big: 380000 },
  food:      { ru: 'Технолог производства',    kk: 'Өндіріс технологы',        local: 280000, big: 330000 },
  office:    { ru: 'Специалист по продажам',   kk: 'Сату маманы',              local: 250000, big: 350000 }
};

/* Возможности — РЕАЛЬНЫЕ вакансии и стажировки Караганды с hh.kz (срез на CONFIG.dataDate)
   и госпрограмма «Молодёжная практика» (inkaraganda.kz, 09.09.2026). У каждой есть src — ссылка на источник.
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
  // Госпрограмма «Молодёжная практика»: оплачивается государством, направляет карьерный центр
  { id: 'gp1', pub: '09.09.2026', type: 'intern', tags: ['industry', 'mining', 'tech', 'it', 'finance', 'logistics', 'food', 'office'], dist: 'center', exp: 'none', sched: ['full'], perks: ['official'], pay: 129750, payTo: 0, per: 'month', net: false, phone: '', company: 'Карьерный центр Караганды',
    org: { ru: 'Госпрограмма через карьерный центр', kk: 'Мансап орталығы арқылы мемлекеттік бағдарлама' },
    title: { ru: '«Молодёжная практика»: первая работа по специальности', kk: '«Жастар практикасы»: мамандық бойынша алғашқы жұмыс' },
    desc: { ru: 'Для безработных выпускников колледжей и вузов до 35 лет (окончили не больше 5 лет назад, нет опыта по специальности). Работа на предприятии до 12 месяцев, зарплату до 30 МРП (129 750 ₸ в 2026 году) платит государство. Нужно встать на учёт как безработный на Enbek.kz или прийти в карьерный центр по месту жительства. В 2026 году в области направили 709 человек при плане 720 (данные на 9 сентября).', kk: 'Жасы 35-ке дейінгі жұмыссыз колледж және ЖОО түлектеріне (оқуды 5 жылдан аспай бітірген, мамандығы бойынша тәжірибесі жоқ). Кәсіпорында 12 айға дейін жұмыс, жалақыны 30 АЕК-ке дейін (2026 жылы 129 750 ₸) мемлекет төлейді. Enbek.kz сайтында жұмыссыз ретінде тіркелу немесе тұрғылықты жердегі мансап орталығына бару керек. 2026 жылы облыста 720 жоспардың 709 адамы жолданды (9 қыркүйектегі дерек).' },
    addr: 'Карьерный центр по месту жительства', src: 'https://inkaraganda.kz/trends/kak-najti-rabotu-molodym-karagandincam/' },
  { id: 'h01', pub: '30.11.2026', type: 'intern', tags: ['office'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "Efes Kazakhstan",
    title: { ru: "Стажёр в отдел HR (HR бизнес-партнёрство)", kk: "HR бөліміне тағылымдамашы (HR бизнес-серіктестік)" }, addr: "Караганда", src: "https://karaganda.hh.kz/vacancy/139960718" },
  { id: 'h02', pub: '10.12.2026', type: 'intern', tags: ['tech'], dist: 'mikh', exp: 'none', sched: ['full'], perks: [], pay: 250000, payTo: 400000, per: 'month', net: true, phone: '', company: "ЛифтСтрой Караганда",
    title: { ru: "Электромеханик по обслуживанию лифтов (стажёр)", kk: "Лифтіге қызмет көрсету электромеханигі (тағылымдамашы)" }, addr: "ул. Алимхана Ермекова, 55", src: "https://karaganda.hh.kz/vacancy/140339155" },
  { id: 'h03', pub: '11.12.2026', type: 'intern', tags: ['tech'], dist: 'sort', exp: 'none', sched: ['part'], perks: [], pay: 200000, payTo: 360000, per: 'month', net: true, phone: '', company: "OASIS ENGINEERING KARAGANDA",
    title: { ru: "Ученик мастера по ремонту холодильного оборудования", kk: "Тоңазытқыш жабдығын жөндеу шеберінің шәкірті" }, addr: "ул. Складская, 10/3", src: "https://karaganda.hh.kz/vacancy/140401157" },
  { id: 'h04', pub: '13.11.2026', type: 'job', tags: ['it'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 240000, payTo: 300000, per: 'month', net: false, phone: '', company: "X NET",
    title: { ru: "Специалист технической поддержки", kk: "Техникалық қолдау маманы" }, addr: "ул. Чкалова, 7/2", src: "https://karaganda.hh.kz/vacancy/138476092" },
  { id: 'h05', pub: '26.11.2026', type: 'job', tags: ['it',  'finance'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "WOOPPAY",
    title: { ru: "Специалист поддержки пользователей", kk: "Пайдаланушыларды қолдау маманы" }, addr: "ул. Алалыкина, 12", src: "https://karaganda.hh.kz/vacancy/139878954" },
  { id: 'h06', pub: '28.11.2026', type: 'job', tags: ['tech'], dist: 'mikh', exp: 'none', sched: ['full'], perks: [], pay: 250000, payTo: 400000, per: 'month', net: true, phone: '', company: "СФТ Казахстан",
    title: { ru: "Специалист по сервису оборудования", kk: "Жабдық сервисі маманы" }, addr: "ул. Таттимбета, 18/2А", src: "https://karaganda.hh.kz/vacancy/137883972" },
  { id: 'h07', pub: '03.12.2026', type: 'job', tags: ['tech',  'it'], dist: 'old', exp: 'none', sched: ['full'], perks: [], pay: 200000, payTo: 400000, per: 'month', net: true, phone: '', company: "almaPLUS (Алма Телекоммуникейшнс)",
    title: { ru: "Техник сервисного центра", kk: "Сервис орталығының технигі" }, addr: "ул. Карла Маркса, 5", src: "https://karaganda.hh.kz/vacancy/139305658" },
  { id: 'h08', pub: '13.11.2026', type: 'job', tags: ['it',  'tech'], dist: 'uv', exp: 'none', sched: ['full'], perks: [], pay: 180000, payTo: 250000, per: 'month', net: true, phone: '', company: "Access Point",
    title: { ru: "Инженер по радиооборудованию", kk: "Радиожабдық инженері" }, addr: "пр. Строителей, 4", src: "https://karaganda.hh.kz/vacancy/139466239" },
  { id: 'h09', pub: '11.12.2026', type: 'job', tags: ['industry',  'tech'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 500000, payTo: 0, per: 'month', net: true, phone: '', company: "КАЗПРОМКРАН",
    title: { ru: "Сервисный инженер (краны и подъёмное оборудование)", kk: "Сервистік инженер (крандар және көтеру жабдығы)" }, addr: "ул. Гоголя, 31", src: "https://karaganda.hh.kz/vacancy/140061242" },
  { id: 'h10', pub: '02.12.2026', type: 'job', tags: ['tech'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "Витанова",
    title: { ru: "Сервисный инженер по лабораторному оборудованию", kk: "Зертханалық жабдық бойынша сервистік инженер" }, addr: "ул. Абая, 71", src: "https://karaganda.hh.kz/vacancy/140062797" },
  { id: 'h11', pub: '09.12.2026', type: 'job', tags: ['food',  'logistics'], dist: 'maik', exp: 'none', sched: ['full'], perks: [], pay: 360000, payTo: 0, per: 'month', net: false, phone: '', company: "Евразиан Фудс Корпорэйшн",
    title: { ru: "Грузчик на пищевом производстве", kk: "Тамақ өндірісіндегі жүкші" }, addr: "ул. Бытовая, 20А", src: "https://karaganda.hh.kz/vacancy/140281515" },
  { id: 'h12', pub: '08.12.2026', type: 'job', tags: ['logistics'], dist: 'maik', exp: 'none', sched: ['full'], perks: [], pay: 0, payTo: 0, per: 'month', net: null, phone: '', company: "Star Brands Asia",
    title: { ru: "Комплектовщик на складе", kk: "Қоймадағы жинақтаушы" }, addr: "ул. Бытовая, 15", src: "https://karaganda.hh.kz/vacancy/140246963" },
  { id: 'h13', pub: '07.12.2026', type: 'job', tags: ['logistics'], dist: 'center', exp: 'none', sched: ['full'], perks: [], pay: 257000, payTo: 0, per: 'month', net: false, phone: '', company: "Многопрофильная больница № 2",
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
];
// Название организации = название компании
OPPS.forEach((o) => { if (!o.org) o.org = { ru: o.company, kk: o.company }; });
