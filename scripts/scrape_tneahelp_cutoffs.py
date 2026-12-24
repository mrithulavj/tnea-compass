"""
Pulls per-college cutoff tables from tneahelp.in for every college in
tn_engineering_colleges_master.csv.

Outputs (in the same folder):
  cutoffs_2025_by_category.csv   college_code, college, branch_code, branch_name, year, category, closing_mark, seats_filled, seats_total, source_url
  oc_trend_2017_2025.csv         college_code, slug, branch_code, year, oc_closing_mark

Run locally (NOT tested against the live site; written from the page structure of the CEG page):
  pip install requests beautifulsoup4
  python scrape_tneahelp_cutoffs.py

Be polite: 2s delay between requests. Check the site's disclaimer/terms and credit TNEAhelp.
Cross-check a sample against the official portal (cutoff.tneaonline.org) before you rely on it.
"""
import csv, re, time
import requests
from bs4 import BeautifulSoup

CATS = ["OC", "BC", "BCM", "MBC", "SC", "SCA", "ST"]
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; TNEA cutoff data request)"}

def num(x):
    x = x.strip().replace("—", "").replace("·", "")
    try:
        return float(x)
    except ValueError:
        return ""

def parse(html, slug):
    soup = BeautifulSoup(html, "html.parser")
    text = soup.get_text(" ", strip=True)
    m = re.search(r"College code:\s*(\d+)", text)
    code = m.group(1) if m else ""
    cat_rows, trend_rows = [], []
    for table in soup.find_all("table"):
        headers = [th.get_text(strip=True) for th in table.find_all("th")]
        body = table.find_all("tr")[1:]
        if "OC" in headers and "BCM" in headers:            # 2025 by category
            for tr in body:
                tds = [td.get_text(" ", strip=True) for td in tr.find_all("td")]
                if len(tds) < 9: continue
                bm = re.match(r"([A-Z]{2})\s*[—-]\s*(.+)", tds[0])
                if not bm: continue
                sf, _, st = tds[8].partition("/")
                for c, v in zip(CATS, tds[1:8]):
                    cat_rows.append([code, slug, bm.group(1), bm.group(2), 2025, c, num(v), sf, st])
        elif "Trend" in headers:                             # OC trend 2017-2025
            years = [2000 + int(h) for h in headers if h.isdigit()]
            for tr in body:
                tds = [td.get_text(" ", strip=True) for td in tr.find_all("td")]
                if not tds or not tds[0]: continue
                for y, v in zip(years, tds[1:1 + len(years)]):
                    if num(v) != "":
                        trend_rows.append([code, slug, tds[0], y, num(v)])
    return cat_rows, trend_rows

def main():
    with open("tn_engineering_colleges_master.csv", encoding="utf-8-sig") as f:
        colleges = list(csv.DictReader(f))
    fa = open("cutoffs_2025_by_category.csv", "w", newline="", encoding="utf-8-sig")
    fb = open("oc_trend_2017_2025.csv", "w", newline="", encoding="utf-8-sig")
    wa, wb = csv.writer(fa), csv.writer(fb)
    wa.writerow(["college_code","college","branch_code","branch_name","year","category","closing_mark","seats_filled","seats_total","source_url"])
    wb.writerow(["college_code","slug","branch_code","year","oc_closing_mark"])
    for i, c in enumerate(colleges, 1):
        try:
            r = requests.get(c["tneahelp_url"], headers=HEADERS, timeout=30)
            r.raise_for_status()
            a, b = parse(r.text, c["tneahelp_slug"])
            wa.writerows(
                [row[0], c["college_name_short"], *row[2:], c["tneahelp_url"]]
                for row in a
            )
            wb.writerows(b)
            print(f"[{i}/{len(colleges)}] {c['tneahelp_slug']}: {len(a)} cutoff rows, {len(b)} trend rows")
        except Exception as e:
            print(f"[{i}] FAILED {c['tneahelp_slug']}: {e}")
        time.sleep(2)
    fa.close(); fb.close()

if __name__ == "__main__":
    main()
