# TNEA Compass · TNEA திசைகாட்டி

**A Python web scraping project: similar college names shouldn't cost a student their seat.**

TNEA Compass is a Tamil + English cutoff dashboard for Tamil Nadu engineering admissions (TNEA). It helps students, especially first-generation applicants without paid counselling, tell look-alike colleges apart before they fill in their choice list.

## The problem

Many Tamil Nadu engineering colleges have nearly identical names or short forms. **SSN** and **SSM** differ by one letter. There are several *Sri Venkateswara*, *Sri Krishna* and *R.M.* colleges. A student who picks the wrong one in choice filling may not find out until it's too late.

Searching a confusing name shows the look-alikes side by side, with area, district, college code, cutoff and seats filled:

![Searching "ssn" shows SSN next to the two SSM colleges](docs/lookalikes.png)

## The web scraping pipeline

Cutoffs are spread over hundreds of separate college pages, which makes comparing look-alike colleges slow. [`scripts/scrape_tneahelp_cutoffs.py`](scripts/scrape_tneahelp_cutoffs.py) is written to gather them into two CSV files that the dashboard reads.

```
college list (CSV) → requests → BeautifulSoup parsing → CSV datasets → dashboard
```

| Step | What the scraper does |
| --- | --- |
| Input | Reads each college's page URL from `tn_engineering_colleges_master.csv` |
| Fetch | Downloads pages with `requests`, with a 30-second timeout and a 2-second pause between requests |
| Parse | Uses `BeautifulSoup` to find the college code, the 2025 community-wise table and the 2017–2025 OC trend table |
| Clean | Splits branch code from branch name and filled seats from total seats; leaves non-numeric marks blank |
| Errors | Logs a failed college and carries on with the rest |
| Output | Writes `cutoffs_2025_by_category.csv` and `oc_trend_2017_2025.csv` |

**Tech:** Python, requests, BeautifulSoup, csv and regular expressions for the data; HTML, CSS and JavaScript for the dashboard.

## Features

- **Look-alike warnings** when searching, and a confirmation step before adding such a college to your list
- **Cutoff calculator**: Maths + Physics ÷ 2 + Chemistry ÷ 2
- **2025 closing marks** by community (OC, BC, BCM, MBC/DNC, SC, SCA, ST), branch and district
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

`margin = your cutoff − 2025 closing mark` for your community.

| Margin | Label |
| --- | --- |
| +2 or more | Safe |
| −1 up to +2 | Target |
| −5 up to −1 | Dream |
| below −5 | Unlikely |

If the college's OC closing mark rose by more than 2 marks over three years, the label moves one step harder; if it fell by more than 2, one step easier. These are rules of thumb, not probabilities. Change them in `CHANCE_THRESHOLDS` at the top of `app.js`.

## Data

| File | Contents |
| --- | --- |
| `tn_engineering_colleges_master.csv` | 447 colleges: district, address, type, source link |
| `cutoffs_2025_by_category.csv` | 23,114 rows: 2025 closing marks and seats by branch and community |
| `oc_trend_2017_2025.csv` | 22,161 rows: OC closing marks, 2017–2025 |

The data was compiled from TNEA allotment statistics via [TNEAhelp](https://tneahelp.in).

To run the scraper, use the repository root and check the site's terms first. It overwrites the two cutoff files, and it depends on the site's current page layout.

```bash
pip install -r requirements.txt
```

```bash
python3 scripts/scrape_tneahelp_cutoffs.py
```

## Limitations

- **Past cutoffs do not guarantee admission.** Always confirm the college code and details on [tneaonline.org](https://tneaonline.org).
- The data is third-party and has not been verified row by row against the official portal.
- 27 of the 447 colleges have no 2025 cutoff data, and many community-wise marks are blank.
- The 7.5% government-school quota and special categories are not covered.
- Some districts are inferred from the address.
- The look-alike lists are partly hand-written and partly automatic, so some similar names may be missed.

## AI helper and privacy

There is no server and no account. The AI helper is off unless you paste a Gemini API key; the key is not saved, and your question and the matching data rows are sent to Google. AI answers can be wrong, so check them against the cards.

## Built with

The dashboard is plain HTML, CSS and JavaScript, with [PapaParse](https://www.papaparse.com/) (MIT, included in `vendor/`).
