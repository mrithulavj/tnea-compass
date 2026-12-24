"""
Builds the 2025 and 2026 cutoffs from the official TNEA allotment lists.

Downloads the three general academic round lists of each year, and the seat matrix, from
static.tneaonline.org, then writes:
  cutoffs_2026_by_category.csv   closing mark per college, branch and allotted community
  cutoffs_2025_by_category.csv   2025 closing marks replaced by the official figures (seats are kept)
  oc_trend_2017_2025.csv         2025 and 2026 OC closing marks (file name kept for the app)

A closing mark is the lowest aggregate mark allotted in any of the three rounds.
7.5% government-school and vocational lists are not included.

The PDFs list application numbers, so they are kept out of the repository
(.cache/ is git-ignored) and only the totals are written.

Run from the repository root. Needs pdftotext (poppler-utils) and:
  pip install -r requirements.txt
  python3 scripts/fetch_allotments.py
"""
import csv, subprocess
from pathlib import Path

import pdfplumber
import requests

BASE = "https://static.tneaonline.org/docs/"
ROUNDS = [f"{BASE}TNEA-2026-ROUND-{n}-GENERAL-ACADEMIC-PROVISIONAL-ALLOTMENT-LIST.pdf" for n in (1, 2, 3)]
SEAT_MATRIX = BASE + "GENERAL_ACADEMIC_SEAT_MATRIX_BEFORE_SPECIAL_RESERVATION_COUNSELLING_2026.pdf"
# 2025 file names differ by round, and round 2 puts the mark before the community.
ROUNDS_2025 = [(BASE + "GENERAL_ACADEMIC_ROUND1_2025.pdf", 3),
               (BASE + "GEN_ALLOTMENT_ROUND_2_2025.pdf", 2),
               (BASE + "Round3-gen-allotments.pdf", 3)]
CACHE = Path(".cache")
CATS = ["OC", "BC", "BCM", "MBC", "SC", "SCA", "ST"]

# College codes with no 2025 data that are already in the college master file.
NEW_CODE_SLUGS = {
    "1121": "sri-venkateswara-institute-of-science-and-technology",
    "1415": "t-s-m-jain-college-of-technology",
    "2368": "vishnu-lakshmi-college-of-engineering-and-technology",
    "2378": "cheran-college-of-technology",
    "4998": "mahakavi-bharathiyar-college-of-engineering-and-technology",
    "5924": "ganapathy-chettiar-college-of-engineering-and-technology",
}


def download(url):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / url.rsplit("/", 1)[-1]
    if not path.exists():
        response = requests.get(url, timeout=180)
        response.raise_for_status()
        path.write_bytes(response.content)
    return path


def allotments(path, mark_column=3):
    """Yields (college_code, branch_code, category, mark) for every allotted student."""
    text = subprocess.run(["pdftotext", "-layout", str(path), "-"],
                          capture_output=True, text=True, check=True).stdout
    expected = 1
    for line in text.splitlines():
        # S.No, application no, community/mark/rank (order varies), college, branch, allotted community
        cells = line.split()
        if not cells or not cells[0].isdigit():
            continue
        if len(cells) != 8 or int(cells[0]) != expected or cells[7] not in CATS:
            raise ValueError(f"{path.name}: unexpected row at serial number {expected}")
        expected += 1
        yield cells[5], cells[6], cells[7], float(cells[mark_column])


def seat_matrix_names(path):
    colleges, branches = {}, {}
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables():
                for row in table:
                    if row and (row[0] or "").strip().isdigit():
                        code, name, branch, branch_name = [" ".join((c or "").split()) for c in row[:4]]
                        if name:
                            colleges[code] = name
                        if branch and branch_name:
                            branches[branch] = branch_name
    return colleges, branches


def read_csv(name):
    with open(name, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(name, rows):
    with open(name, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def closing_marks(rounds):
    """Lowest allotted mark per (college, branch, category), with the list it came from."""
    closing = {}
    for url, mark_column in rounds:
        for college, branch, category, mark in allotments(download(url), mark_column):
            key = (college, branch, category)
            if key not in closing or mark < closing[key][0]:
                closing[key] = (mark, url)
    return closing


def as_text(mark):
    return f"{mark:.3f}".rstrip("0").rstrip(".")


def update_2025():
    """Puts the official marks into the 2025 file, which also carries seat counts."""
    official = closing_marks(ROUNDS_2025)
    rows = read_csv("cutoffs_2025_by_category.csv")
    for row in rows:
        found = official.get((row["college_code"], row["branch_code"], row["category"]))
        if row["closing_mark"] and not found:
            raise ValueError(f"2025 mark not in the official lists: {row['college_code']} {row['branch_code']}")
        row.setdefault("slug", "")
        row["slug"] = row["slug"] or row["source_url"].rstrip("/").rsplit("/", 1)[-1]
        row["closing_mark"] = as_text(found[0]) if found else ""
        row["source_url"] = found[1] if found else ROUNDS_2025[-1][0]
    write_csv("cutoffs_2025_by_category.csv", rows)
    return rows


def main():
    previous = update_2025()
    closing = closing_marks((url, 3) for url in ROUNDS)

    colleges, branches, slugs = {}, {}, dict(NEW_CODE_SLUGS)
    for row in previous:
        colleges[row["college_code"]] = row["college"]
        branches[row["branch_code"]] = row["branch_name"]
        slugs[row["college_code"]] = row["slug"]
    new_colleges, new_branches = seat_matrix_names(download(SEAT_MATRIX))

    rows = []
    for college, branch in sorted({key[:2] for key in closing}, key=lambda k: (int(k[0]), k[1])):
        for category in CATS:
            mark, url = closing.get((college, branch, category), ("", ROUNDS[-1]))
            rows.append({
                "college_code": college,
                "college": colleges.get(college) or new_colleges.get(college, "").split(",")[0] or f"College code {college} (name not published)",
                "branch_code": branch,
                "branch_name": branches.get(branch) or new_branches.get(branch) or branch,
                "year": 2026,
                "category": category,
                "closing_mark": "" if mark == "" else as_text(mark),
                "seats_filled": "",
                "seats_total": "",
                "source_url": url,
                "slug": slugs.get(college, f"code-{college}"),
            })
    write_csv("cutoffs_2026_by_category.csv", rows)

    trend = [r for r in read_csv("oc_trend_2017_2025.csv") if r["year"] not in ("2025", "2026")]
    trend += [{"college_code": r["college_code"], "slug": r["slug"], "branch_code": r["branch_code"],
               "year": r["year"], "oc_closing_mark": r["closing_mark"]}
              for r in previous + rows if r["category"] == "OC" and r["closing_mark"]]
    write_csv("oc_trend_2017_2025.csv", trend)
    print(f"{len(rows)} cutoff rows, {len({r['college_code'] for r in rows})} colleges")


if __name__ == "__main__":
    main()
