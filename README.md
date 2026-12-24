# TNEA Compass · TNEA திசைகாட்டி

**A Python web scraping and PDF data-extraction project: similar college names shouldn't cost a student their seat.**

TNEA Compass is a Tamil + English cutoff dashboard for Tamil Nadu engineering admissions (TNEA). It helps students, especially first-generation applicants without paid counselling, tell look-alike colleges apart before they fill in their choice list.

## The problem

Many Tamil Nadu engineering colleges have nearly identical names or short forms. **SSN** and **SSM** differ by one letter. There are several *Sri Venkateswara*, *Sri Krishna* and *R.M.* colleges. A student who picks the wrong one in choice filling may not find out until it's too late.

Searching a confusing name shows the look-alikes side by side, with area, district, college code, cutoff and seats filled:

![TNEA Compass home page](docs/home.png)

![SSN shown next to the two SSM colleges](docs/lookalikes.png)

## The Python data pipeline

[`scripts/fetch_2026_allotments.py`](scripts/fetch_2026_allotments.py) downloads the official TNEA 2026 allotment lists and turns about 127,000 rows of PDF tables into the dataset the dashboard reads.

```
official PDFs → requests → pdftotext / pdfplumber → validation → CSV datasets → dashboard
```

| Step | What the script does |
| --- | --- |
| Download | Gets the three general academic round lists and the seat matrix from `static.tneaonline.org` |
| Parse | Reads each allotment row, and takes new college and branch names from the seat matrix |
| Validate | Stops if a row is missing, out of order or has an unknown community |
| Calculate | Takes the lowest mark allotted per college, branch and community across the three rounds |
| Privacy | Keeps the PDFs, which list application numbers, out of the repository and writes only totals |

```bash
pip install -r requirements.txt
```

```bash
python3 scripts/fetch_2026_allotments.py
```

It also needs `pdftotext` (the `poppler-utils` package).

## Features

- **Same-name explorer** on the home page: SSN and SSM, SVCE and SVCT, REC and RIT and more, side by side
- **College pages** with every branch, both years and the OC cutoff trend since 2017
- **Chance summary** that counts Safe, Target, Dream and Unlikely options and filters by them
- **Saves your progress** on your own device: cutoff, category, language and list
- **Look-alike warnings** when searching, and a confirmation step before adding such a college to your list
- **Cutoff calculator**: Maths + Physics ÷ 2 + Chemistry ÷ 2
- **2026 closing marks, with 2025 beside them**, by community (OC, BC, BCM, MBC/DNC, SC, SCA, ST), branch and district
- **Safe / Target / Dream / Unlikely** labels, adjusted by the 3-year OC cutoff trend
- **My List**: up to 25 choices, reorder, print or export to CSV
- **Tamil and English** interface, usable on a phone
- **Optional AI helper** using your own Gemini API key

## Run it

No build step and nothing to install. The page loads CSV files, so it needs a local server rather than opening `index.html` directly.

```bash
git clone https://github.com/mrithulavj/tnea-compass.git
```

```bash
cd tnea-compass
```

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. It can also be hosted as is on GitHub Pages (Settings → Pages → deploy from the `main` branch).

## How the chance label works

`margin = your cutoff − 2026 closing mark` for your community.

| Margin | Label |
| --- | --- |
| +2 or more | Safe |
| −1 up to +2 | Target |
| −5 up to −1 | Dream |
| below −5 | Unlikely |

If the college's OC closing mark rose by more than 2 marks over three years, the label moves one step harder; if it fell by more than 2, one step easier. These are rules of thumb, not probabilities. Change them in `CHANCE_THRESHOLDS` at the top of `app.js`.

## Data

| File | Contents | Source |
| --- | --- | --- |
| `cutoffs_2026_by_category.csv` | 23,338 rows, 419 colleges | Official TNEA 2026 allotment lists |
| `cutoffs_2025_by_category.csv` | 23,114 rows of 2025 closing marks and seats | TNEAhelp |
| `oc_trend_2017_2025.csv` | OC closing marks, 2017–2026 | TNEAhelp, plus official lists for 2026 |
| `tn_engineering_colleges_master.csv` | 447 colleges: district, address, type | TNEAhelp |

## Limitations

- **Past cutoffs do not guarantee admission.** Always confirm the college code and details on [tneaonline.org](https://tneaonline.org).
- 2026 marks come from provisional allotment lists for rounds 1–3. Supplementary counselling, the 7.5% government-school quota, vocational and special categories are not included.
- 2025 and 2026 come from different sources, so compare year-to-year changes with caution.
- 15 colleges in the 2025 data, including SSN, are not in the 2026 lists. The app marks them "Not in 2026 TNEA list".
- Five new college codes have no published name in the seat matrix.
- Seat counts shown are from 2025.
- The look-alike lists are partly hand-written and partly automatic, so some similar names may be missed.

## AI helper and privacy

There is no server and no account. Your cutoff, category, language and list are stored only in your browser. The AI helper is off unless you paste a Gemini API key; the key is not saved, and your question and the matching data rows are sent to Google. AI answers can be wrong, so check them against the cards.

## Built with

The dashboard is plain HTML, CSS and JavaScript, with [PapaParse](https://www.papaparse.com/) (MIT, included in `vendor/`).
