"""
Отчёт Qadamalga в Word из JSON-файлов, скачанных с телефонов.

Как запустить:
    pip install python-docx
    python report.py data1.json data2.json ... -o report.docx
или передайте папку:  python report.py ./exports -o report.docx

Скрипт считает то же, что раздел «Отчёт и цифровой след» на сайте:
действия, сессии, воронку (просмотры → отклики → приглашения →
собеседования → офферы), активность по дням, популярные вакансии
и полный цифровой след каждого устройства. Имён и телефонов в файлах нет.
"""
import argparse
import glob
import json
import os
from collections import Counter, defaultdict
from datetime import datetime

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

SESSION_GAP = 30 * 60 * 1000  # новая сессия после 30 минут без действий
STATUS = {"sent": "Отправлен", "confirmed": "Пригласили", "done": "Прошёл собеседование", "declined": "Нет ответа / отказ"}


def load(paths):
    """Читает JSON-файлы, пропускает чужие и повторы одного устройства."""
    files = []
    for p in paths:
        files += sorted(glob.glob(os.path.join(p, "*.json"))) if os.path.isdir(p) else [p]
    sets = {}
    for f in files:
        try:
            with open(f, encoding="utf-8") as fh:
                d = json.load(fh)
        except (OSError, ValueError) as e:
            print(f"Пропущен {f}: {e}")
            continue
        if d.get("app") != "youthera" or not isinstance(d.get("log"), list):
            print(f"Пропущен {f}: это не экспорт сайта")
            continue
        dev = str(d.get("device") or os.path.basename(f))
        # если с одного телефона пришло несколько файлов, берём самый свежий
        if dev not in sets or d.get("exported", 0) > sets[dev].get("exported", 0):
            sets[dev] = d
    return list(sets.values())


def fmt(ts):
    return datetime.fromtimestamp(ts / 1000).strftime("%d.%m.%Y %H:%M")


def stats(sets):
    s = {"events": 0, "sessions": 0, "first": None, "last": None, "by_action": Counter(), "by_day": Counter(),
         "cards": Counter(), "titles": {}, "opened": 0, "to_hh": 0, "applied": 0, "sent": 0, "invited": 0, "done": 0,
         "offers": 0, "trail": [], "per_device": [], "tests": []}
    for d in sets:
        log = sorted((e for e in d["log"] if isinstance(e, dict) and isinstance(e.get("ts"), (int, float))), key=lambda e: e["ts"])
        prev, opened, sessions = 0, set(), 0
        for e in log:
            s["events"] += 1
            if not prev or e["ts"] - prev > SESSION_GAP:
                sessions += 1
            prev = e["ts"]
            s["first"] = e["ts"] if s["first"] is None else min(s["first"], e["ts"])
            s["last"] = e["ts"] if s["last"] is None else max(s["last"], e["ts"])
            s["by_action"][e.get("act") or e.get("a")] += 1
            s["by_day"][datetime.fromtimestamp(e["ts"] / 1000).strftime("%Y-%m-%d")] += 1
            if e.get("a") == "card":
                s["cards"][e.get("d")] += 1
                s["titles"][e.get("d")] = e.get("text") or e.get("d")
                opened.add(e.get("d"))
            if e.get("a") in ("open_hh", "open_src"):
                s["to_hh"] += 1
            if e.get("a") in ("apply_wa", "apply_copy", "apply_hh", "apply_src"):
                s["applied"] += 1
            s["trail"].append((e["ts"], d.get("device"), e.get("act") or e.get("a"), e.get("text") or e.get("d", "")))
        s["sessions"] += sessions
        s["opened"] += len(opened)
        apps = d.get("apps") or []
        inv = sum(1 for a in apps if a.get("status") in ("confirmed", "done"))
        s["sent"] += len(apps)
        s["invited"] += inv
        s["done"] += sum(1 for a in apps if a.get("status") == "done")
        s["offers"] += sum(1 for a in apps if a.get("liked") is True)
        s["per_device"].append((d.get("device"), len(log), sessions, len(apps), inv))
        for x in d.get("tests") or []:
            if isinstance(x, dict) and isinstance(x.get("tasks"), list):
                s["tests"].append(dict(x, device=d.get("device")))
    s["trail"].sort(key=lambda x: x[0])
    return s


def shade(cell, color="E6F0FA"):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color)
    tc_pr.append(shd)


def add_table(doc, head, rows):
    t = doc.add_table(rows=1, cols=len(head))
    t.style = "Table Grid"
    for i, h in enumerate(head):
        c = t.rows[0].cells[i]
        c.text = str(h)
        c.paragraphs[0].runs[0].bold = True
        shade(c)
    for r in rows:
        cells = t.add_row().cells
        for i, v in enumerate(r):
            cells[i].text = str(v)
    for row in t.rows:
        for c in row.cells:
            for p in c.paragraphs:
                for run in p.runs:
                    run.font.size = Pt(9.5)
    doc.add_paragraph()


def build(sets, out):
    s = stats(sets)
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Arial"
    style.font.size = Pt(10.5)
    h = doc.add_heading("Отчёт Qadamalga — карта первой работы Караганды", 0)
    h.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p = doc.add_paragraph(f"Сформирован {datetime.now():%d.%m.%Y %H:%M}. Устройств: {len(sets)}. Данные без имён и номеров телефонов.")
    p.runs[0].font.color.rgb = RGBColor(0x5B, 0x66, 0x78)

    doc.add_heading("Итоги", 1)
    period = f"{fmt(s['first'])} — {fmt(s['last'])}" if s["first"] else "—"
    add_table(doc, ["Показатель", "Значение"], [["Период", period], ["Действий", s["events"]], ["Сессий", s["sessions"]], ["Устройств", len(sets)]])

    doc.add_heading("Воронка: от просмотра до оффера", 1)
    funnel = [("Открыли вакансий", s["opened"]), ("Перешли на сайт вакансии", s["to_hh"]), ("Откликов", s["applied"]), ("Приглашений", s["invited"]),
              ("Собеседований", s["done"]), ("Офферов", s["offers"])]
    base = s["opened"] or 1
    add_table(doc, ["Шаг", "Количество", "Доля от просмотров"], [[k, v, f"{v / base:.0%}"] for k, v in funnel])
    doc.add_paragraph("Метрика проекта: число откликов, после которых работодатель пригласил на собеседование "
                      f"или стажировку. Сейчас: {s['invited']}.")

    doc.add_heading("По устройствам", 1)
    add_table(doc, ["Устройство", "Действий", "Сессий", "Откликов", "Приглашений"], s["per_device"])

    doc.add_heading("Действия по типам", 1)
    add_table(doc, ["Действие", "Количество"], s["by_action"].most_common())

    if s["cards"]:
        doc.add_heading("Чаще всего открывали", 1)
        add_table(doc, ["Вакансия", "Просмотров"], [[s["titles"][k], n] for k, n in s["cards"].most_common(10)])

    doc.add_heading("Активность по дням", 1)
    add_table(doc, ["Дата", "Действий"], [[datetime.strptime(d, "%Y-%m-%d").strftime("%d.%m.%Y"), n] for d, n in sorted(s["by_day"].items())])

    if s["tests"]:
        doc.add_heading("Проверка удобства (SUS)", 1)
        sus = [x["sus"] for x in s["tests"] if isinstance(x.get("sus"), (int, float))]
        if sus:
            doc.add_paragraph(f"Средний SUS: {sum(sus) / len(sus):.1f} из 100 (проверок: {len(sus)}). 68 и выше — удобство выше среднего.")
        names = {"find": "Найти вакансию", "apply": "Откликнуться", "status": "Отметить статус"}
        clock = lambda sec: f"{sec // 60}:{sec % 60:02d}"
        rows = []
        for k, name in names.items():
            all_ = [y for x in s["tests"] for y in x["tasks"] if y.get("k") == k]
            ok = [y for y in all_ if y.get("ok")]
            avg = clock(round(sum(y["sec"] for y in ok) / len(ok))) if ok else "—"
            rows.append([name, f"{len(ok)} / {len(all_)}", avg])
        add_table(doc, ["Задача", "Справились", "Среднее время"], rows)
        cell = lambda y: ("✓ " if y.get("ok") else "✗ ") + clock(int(y.get("sec", 0))) if y else "—"
        add_table(doc, ["Участник", "Устройство"] + list(names.values()) + ["SUS"],
                  [[x.get("id"), x.get("device")] + [cell(next((y for y in x["tasks"] if y.get("k") == k), None)) for k in names] + [x.get("sus", "—")] for x in s["tests"]])
        for x in s["tests"]:
            if x.get("note"):
                doc.add_paragraph(f"{x.get('id')} ({x.get('device')}): «{x['note']}»")

    doc.add_heading("Цифровой след", 1)
    add_table(doc, ["Время", "Устройство", "Действие", "Подробно"], [[fmt(ts), dev, act, text] for ts, dev, act, text in s["trail"]])

    doc.save(out)
    print(f"Готово: {out}. Действий: {s['events']}, устройств: {len(sets)}.")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Отчёт в Word из JSON-файлов сайта")
    ap.add_argument("files", nargs="+", help="JSON-файлы или папка с ними")
    ap.add_argument("-o", "--out", default="report.docx", help="куда сохранить .docx")
    args = ap.parse_args()
    data = load(args.files)
    if not data:
        raise SystemExit("Нет подходящих файлов")
    build(data, args.out)
