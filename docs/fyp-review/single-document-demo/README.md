# Dravya supervisor demonstration

Use only the isolated review server below. The numbered files, names, 987xxx lots, agencies, advertisements and salary evidence are fictional. The fixture URLs mimic the stored source format for identity checks. Do not visit them as evidence of real jobs. The historical date describes the fixture. It does not establish an open application, authenticity, safety or payment.

## Start the local demonstration

Use PowerShell from the Dravya project root. Windows needs PostgreSQL 18 in the standard Program Files location, Tesseract with English data, Node, the existing frontend dependencies and the backend virtual environment. Install missing dependencies if needed. The prebuilt practice files do not require ReportLab.

```powershell
.\backend\.venv\Scripts\python.exe -m pip install -r .\backend\requirements.txt
npm.cmd --prefix frontend ci
```

For the first terminal run the following command. At the first prompt choose a disposable password of at least 12 characters. Use a password unrelated to any real account.

```powershell
.\backend\.venv\Scripts\python.exe -B .\docs\fyp-review\single-document-demo\review.py serve
```

In a second PowerShell terminal from the project root run the following commands.

```powershell
Set-Location frontend
node ..\docs\fyp-review\single-document-demo\preview.mjs
```

Open [the local review site](http://127.0.0.1:5194) and sign in as `demo@example.com` with that password. Use a private browser window to keep local cookies separate. The proxy routes to port 8194. Stop both terminals with Ctrl+C after the demonstration. The launcher stops its own PostgreSQL cluster and retains the fictional cases. It refuses to start over an existing running review cluster.

The launcher uses a local PostgreSQL data directory under `%LOCALAPPDATA%\DravyaReview\20270101-single`, database `single_review`, loopback port 55493, separate uploads and generated test credentials. It ignores the application .env file. The first run on a clean machine creates the disposable cluster, uses existing migrations and loads [seven fixture roles](roles.json). Never point these scripts at another database. The ordinary application does not contain these roles.

## Demonstrate the two cards

1. Create a new case with no linked role. Upload [01](01_Offer_With_Lot.pdf) as Offer Letter. Expand Evidence and show page 1, the lot and role suggestion. Reload. Show the provisional preview. Open Comparison before confirming and show zero findings.
2. Return to Documents. Select **Confirm DOFE Reference**. Open Comparison and show six matches and seven unavailable terms. The salary is AED 1,200 per month. The unavailable terms contribute no matches or findings.
3. Upload [08](08_Contract_Salary_Difference.pdf) as Employment Contract in the same case. Inspect the salary evidence. The contract offers AED 200 less per month than both the offer and the reference. Accommodation appears in the offer only. The report has two findings. Open Findings, download the PDF and ask “Is my contract salary different from DOFE?” in case mode.
4. In fresh cases try [07](07_Offer_Multiple_Roles.pdf) to switch roles and [06](06_Contract_Unknown_Lot.pdf) to correct the lot or continue without linking. Manual lookup of 987005 demonstrates incomplete identity evidence. Switch to नेपाली and try the 360px layout.

## Practice inputs

Start a new case for each row unless combining 01 and 08. Single inputs have zero discrepancy findings before linking. The results below describe what to expect after the indicated selection.

| File | Select | Expected lot and reference | Result and evidence to point out |
|---|---|---|---|
| [01](01_Offer_With_Lot.pdf) | Offer Letter | 987001, Warehouse Helper | 6 matches, 7 unavailable, 0 findings. Show label and provisional role. |
| [02](02_Contract_With_Lot.pdf) | Employment Contract | 987001, Warehouse Helper | Matching salary, 0 findings. The omitted accommodation term is unavailable in DOFE. |
| [03](03_Offer_With_Lot.png) | Offer Letter | 987001 | English OCR. Confirm for a salary match, 0 findings. |
| [04](04_Contract_With_Lot.png) | Employment Contract | 987001 | English OCR. Inspect the page and matching salary, 0 findings. |
| [05](05_Offer_Without_Lot.pdf) | Offer Letter | No labelled lot | Pending, 0 findings. Show ignored numbers and manual entry. |
| [06](06_Contract_Unknown_Lot.pdf) | Employment Contract | 987099, unknown | Pending, 0 findings. Edit to 987001 to retry and inspect the original. |
| [07](07_Offer_Multiple_Roles.pdf) | Offer Letter | 987002, three roles | Workshop Helper suggested, matching salary and 0 findings if confirmed. Switching roles changes the selection. |
| [08](08_Contract_Salary_Difference.pdf) | Employment Contract | 987001 | One salary finding alone. With 01, one salary difference and one omission. |
| [09](09_Offer_Nepali_Digits.pdf) | Offer Letter | ९८७००१ → 987001 | Digital text, original digits retained. Matching salary and 0 findings with 987001. |

## Repeat the automated checks

Stop the demo first. Use the project root. These runs add fictional cases and refresh generated evidence. Playwright uses installed Chrome. The temporary npm prefix leaves the project manifests unchanged.

```powershell
.\backend\.venv\Scripts\python.exe -B docs/fyp-review/single-document-demo/review.py test
npm.cmd install --prefix "$env:TEMP\dravya-browser-check" playwright
$env:NODE_PATH = "$env:TEMP\dravya-browser-check\node_modules"
.\backend\.venv\Scripts\python.exe -B docs/fyp-review/single-document-demo/review.py browser
```

Use `review.py check` for a cluster and fixture count check. The browser run expects the test run's local case IDs. The optional [generator](generate.py) uses ReportLab, pypdfium2 and Nirmala on Windows. Report export with complex scripts needs uharfbuzz and a supported font. Scans of Nepali text require Tesseract's nep.traineddata. See the [verification report](../single-document-verification.md) for evidence and scope.
