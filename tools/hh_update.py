#!/usr/bin/env python3
"""Ежедневное обновление вакансий Караганды через официальный API hh.ru.

Запускается из GitHub Actions (.github/workflows/hh.yml) раз в день и пишет vacancies.json.
Сайт при открытии читает vacancies.json; если файла нет или он пустой, показывает срез из data.js.

Что нужно (секреты репозитория, Settings -> Secrets and variables -> Actions):
  HH_CLIENT_ID, HH_CLIENT_SECRET  - из приложения на dev.hh.ru (после модерации hh)
  HH_USER_AGENT                   - название и почта для связи, например "Youthera/1.0 (mail@example.com)"
  или вместо пары ключей:  HH_APP_TOKEN - готовый токен приложения.

Локальная проверка без ключей:  python3 tools/hh_update.py --from-file ответ_api.json
Только стандартная библиотека Python 3.9+.
"""
import argparse
import datetime as dt
import json
import math
import os
import sys
import urllib.parse
import urllib.request

API = 'https://api.hh.ru'
AREA = '177'           # Караганда в справочнике hh (/areas)
LIMIT = 60             # сколько вакансий показывать на карте
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'vacancies.json')
# Сданная на хакатон версия не меняется: 14.12.2026 23:59 - 15.12.2026 17:00 по Казахстану (UTC+5)
FREEZE = (dt.datetime(2026, 12, 14, 18, 59, tzinfo=dt.timezone.utc), dt.datetime(2026, 12, 15, 12, 0, tzinfo=dt.timezone.utc))

# Центры районов, как в data.js (DISTRICTS): ключ -> (lon, lat)
DISTRICTS = {
    'center': (73.1027, 49.8161), 'old': (73.0939, 49.8767), 'maik': (73.1920, 49.8594),
    'prish': (73.0820, 49.9005), 'mikh': (73.1400, 49.8420), 'uv': (73.1450, 49.7819), 'sort': (73.0750, 49.7900),
}
# Направления (DIRS в data.js) по словам в названии вакансии и профессиональной роли
TAG_WORDS = [
    ('mining', ['шахт', 'горн', 'уголь', 'угол', 'рудник', 'проходчик', 'маркшейдер', 'обогатит', 'геолог']),
    ('industry', ['завод', 'металл', 'сварщ', 'токар', 'чпу', 'станк', 'слесар', 'литейщ', 'фрезеров', 'технолог', 'производств', 'оператор линии', 'качеств']),
    ('tech', ['инженер', 'механик', 'электр', 'монтаж', 'ремонт', 'сервис', 'техник', 'наладчик', 'лифт', 'автомеханик', 'энергет']),
    ('it', ['программист', 'разработчик', 'системн', 'администратор сети', 'тестировщик', 'аналитик данных', 'devops', 'техническ', 'поддержк', '1с', ' it ']),
    ('finance', ['бухгалтер', 'банк', 'финанс', 'кредит', 'экономист', 'кассир', 'взыскан', 'платеж', 'страхов']),
    ('logistics', ['водитель', 'логист', 'склад', 'курьер', 'экспедитор', 'диспетчер', 'грузчик', 'комплектовщик', 'кладовщик', 'машинист']),
    ('food', ['пищев', 'хлеб', 'мук', 'кондитер', 'повар', 'пекар', 'молоч', 'мясн', 'кулинар', 'ресторан', 'кафе', 'бариста']),
    ('office', ['менеджер', 'продаж', 'офис', 'администратор', 'оператор call', 'call-центр', 'консультант', 'продавец', 'юрист', ' hr ', 'кадр', 'секретар', 'маркетолог', 'ассистент', 'помощник']),
]
INTERN_WORDS = ['стажер', 'стажёр', 'стажиров', 'практикант', 'intern', 'ученик', 'trainee', 'junior']


def get(url, token, ua):
    req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + token, 'HH-User-Agent': ua, 'User-Agent': ua})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def app_token(ua):
    if os.environ.get('HH_APP_TOKEN'):
        return os.environ['HH_APP_TOKEN']
    cid, sec = os.environ.get('HH_CLIENT_ID'), os.environ.get('HH_CLIENT_SECRET')
    if not cid or not sec:
        return None
    body = urllib.parse.urlencode({'grant_type': 'client_credentials', 'client_id': cid, 'client_secret': sec}).encode()
    req = urllib.request.Request(API + '/token', data=body, headers={'HH-User-Agent': ua, 'User-Agent': ua, 'Content-Type': 'application/x-www-form-urlencoded'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)['access_token']


def fetch_all(token, ua):
    """Свежие вакансии для выпускников: без опыта и стажировки, Караганда, сначала новые."""
    seen, items = set(), []
    queries = [{'experience': 'noExperience'}, {'employment': 'probation'}, {'text': 'стажер OR стажёр OR практикант'}]
    for q in queries:
        for page in range(2):
            params = {'area': AREA, 'per_page': '100', 'page': str(page), 'order_by': 'publication_time', **q}
            data = get(API + '/vacancies?' + urllib.parse.urlencode(params), token, ua)
            for v in data.get('items', []):
                if v.get('id') not in seen:
                    seen.add(v.get('id'))
                    items.append(v)
            if page + 1 >= data.get('pages', 1):
                break
    return items


def nearest_district(addr):
    lat, lng = (addr or {}).get('lat'), (addr or {}).get('lng')
    if lat is None or lng is None:
        return 'center'
    k = math.cos(math.radians(49.85))
    best = min(DISTRICTS.items(), key=lambda kv: ((kv[1][0] - lng) * k) ** 2 + (kv[1][1] - lat) ** 2)
    far = math.hypot((best[1][0] - lng) * k, best[1][1] - lat) * 111
    return best[0] if far < 8 else None   # дальше 8 км от районов - не Караганда (например, вахта)


def text_of(v):
    roles = ' '.join(r.get('name', '') for r in v.get('professional_roles') or [])
    return ' ' + (v.get('name', '') + ' ' + roles).lower().replace(',', ' ').replace('/', ' ') + ' '


def tags_of(v):
    s = text_of(v)
    tags = [t for t, words in TAG_WORDS if any(w in s for w in words)]
    return tags[:2] or ['office']


def salary_of(v):
    s = v.get('salary_range') or v.get('salary') or {}
    if not s or (s.get('currency') or 'KZT') != 'KZT':
        return 0, 0, 'month', None
    mode = ((s.get('mode') or {}).get('id') or 'MONTH').upper()
    if mode not in ('MONTH', 'SHIFT'):
        return 0, 0, 'month', None
    gross = s.get('gross')
    return int(s.get('from') or 0), int(s.get('to') or 0), ('shift' if mode == 'SHIFT' else 'month'), (None if gross is None else not gross)


def ids_of(v, key):
    x = v.get(key)
    if isinstance(x, list):
        return [str(i.get('id', '')).lower() for i in x]
    return [str((x or {}).get('id', '')).lower()]


def sched_of(v, per):
    ids = ids_of(v, 'schedule') + ids_of(v, 'employment') + ids_of(v, 'employment_form') + ids_of(v, 'work_schedule_by_days') + ids_of(v, 'working_hours')
    s = ' '.join(ids)
    if 'part' in s or 'project' in s or 'hours_4' in s:
        return ['part']
    if 'shift' in s or 'flyinflyout' in s or 'fly_in_fly_out' in s or per == 'shift':
        return ['shift']
    return ['full']


def type_of(v, sched):
    s = text_of(v)
    emp = ' '.join(ids_of(v, 'employment') + ids_of(v, 'employment_form'))
    if 'probation' in emp or any(w in s for w in INTERN_WORDS):
        return 'intern'
    if sched == ['part'] or 'подработ' in s:
        return 'task'
    return 'job'


def to_opp(v):
    addr = v.get('address') or {}
    dist = nearest_district(addr)
    if dist is None:
        return None
    pay, pay_to, per, net = salary_of(v)
    sched = sched_of(v, per)
    exp = 'none' if (v.get('experience') or {}).get('id') == 'noExperience' else 'some'
    pub = (v.get('published_at') or '')[:10]
    raw = addr.get('raw') or ', '.join(x for x in [addr.get('street'), addr.get('building')] if x) or 'Караганда'
    name = (v.get('name') or '').strip()
    return {
        'id': 'hh' + str(v['id']), 'pub': '.'.join(reversed(pub.split('-'))) if pub else '',
        'type': type_of(v, sched), 'tags': tags_of(v), 'dist': dist, 'exp': exp, 'sched': sched, 'perks': [],
        'pay': pay, 'payTo': pay_to, 'per': per, 'net': net, 'phone': '',
        'company': ((v.get('employer') or {}).get('name') or '').strip(),
        'title': {'ru': name, 'kk': name}, 'addr': raw,
        'src': 'https://karaganda.hh.kz/vacancy/' + str(v['id']),
    }


def build(raw_items, now):
    opps = [o for o in (to_opp(v) for v in raw_items if not v.get('archived')) if o]
    # Сначала стажировки и вакансии без опыта, внутри - самые свежие
    day = lambda o: ''.join(reversed(o['pub'].split('.')))
    opps.sort(key=day, reverse=True)
    opps.sort(key=lambda o: (o['type'] != 'intern', o['exp'] != 'none'))
    fresh = sorted(opps[:LIMIT], key=day, reverse=True)
    kz = now.astimezone(dt.timezone(dt.timedelta(hours=5)))
    return {'updated': now.isoformat(timespec='seconds'), 'date': kz.strftime('%d.%m.%Y'), 'source': 'api.hh.ru', 'area': AREA, 'items': fresh}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from-file', help='готовый ответ API /vacancies (JSON с items) для проверки без ключей')
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--ignore-freeze', action='store_true')
    a = ap.parse_args()
    now = dt.datetime.now(dt.timezone.utc)
    if FREEZE[0] <= now < FREEZE[1] and not a.ignore_freeze:
        print('Пауза: сданная на хакатон версия не меняется до 15.12.2026 17:00.')
        return 0
    if a.from_file:
        with open(a.from_file, encoding='utf-8') as f:
            raw = json.load(f).get('items', [])
    else:
        ua = os.environ.get('HH_USER_AGENT') or 'Youthera/1.0'
        token = app_token(ua)
        if not token:
            print('Нет ключей hh (HH_CLIENT_ID/HH_CLIENT_SECRET или HH_APP_TOKEN). Сайт показывает срез из data.js.')
            return 0
        raw = fetch_all(token, ua)
    out = build(raw, now)
    if len(out['items']) < 5:
        print('Слишком мало вакансий (%d), файл не меняю.' % len(out['items']))
        return 0
    with open(a.out, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print('Записано вакансий: %d (%s)' % (len(out['items']), out['date']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
