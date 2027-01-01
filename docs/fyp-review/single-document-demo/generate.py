"""Generate the fictional documents and OCR inputs. No database access."""

from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
import pypdfium2 as pdfium

HERE = Path(__file__).resolve().parent


def write(name, lot, contract=False, salary=1200, position="Warehouse Helper"):
    path = HERE / name
    c = Canvas(str(path), pagesize=A4)
    c.setTitle("Academic sample | " + name.split(".")[0])
    c.setAuthor("Dravya academic demonstration")

    def text(x, y, value, size=12, color="#173047", font="Helvetica"):
        c.setFillColor(HexColor(color))
        c.setFont(font, size)
        c.drawString(x, y, value)

    def rule(y):
        c.setStrokeColor(HexColor("#C8DADB"))
        c.line(45, y, 550, y)

    text(45, 787, "CEDAR BAY    /    LOGISTICS", 13, "#096C69", "Helvetica-Bold")
    text(375, 787, "ACADEMIC SAMPLE    /    01", 10)
    rule(770)
    text(45, 719, "Employment contract" if contract else "Offer of employment", 27, font="Helvetica-Bold")
    text(45, 688, "Fictional worker     /     Mira Sample                         01 January 2027")
    if lot:
        text(
            45, 650, "DOFE Lot No: " + lot, 15, "#096C69", "Digits" if not lot.isascii() else "Helvetica-Bold"
        )
    else:
        text(45, 650, "Employee ID: 642813     |     Telephone: 9800000000")
    rule(627)
    rows = [
        "Job Position: " + position,
        "Employer: Cedar Bay Logistics LLC",
        "Destination Country: UAE",
        "Recruitment Agency: Pine Bridge Staffing",
        f"Salary: AED {salary:,} per month",
        "Working Hours: 8 hours daily",
        "Overtime: By written agreement",
        "Food: Provided",
        "Contract Duration: 2 years",
        "Recruitment Fee: AED 0",
        "Insurance: Provided",
    ]
    if not contract:
        rows.append("Accommodation: Provided by employer")
    for i, line in enumerate(rows):
        text(45, 594 - i * 34, line, 13)
    rule(163)
    text(45, 131, "For classroom demonstration only", 13, "#096C69", "Helvetica-Bold")
    text(45, 109, "All names, numbers and employment terms are fictional. No recruitment is offered.", 11)
    text(45, 88, "This sample has no legal or official status.", 11)
    c.save()
    return path


if __name__ == "__main__":
    pdfmetrics.registerFont(TTFont("Digits", "C:/Windows/Fonts/Nirmala.ttc", subfontIndex=0))
    for i, title in enumerate(("Offer", "Contract")):
        path = write(f"0{i + 1}_{title}_With_Lot.pdf", "987001", bool(i))
        with pdfium.PdfDocument(path) as pdf:
            page = pdf[0]
            page.render(scale=3).to_pil().save(HERE / f"0{i + 3}_{title}_With_Lot.png")
            page.close()
    write("05_Offer_Without_Lot.pdf", "")
    write("06_Contract_Unknown_Lot.pdf", "987099", True)
    write("07_Offer_Multiple_Roles.pdf", "987002", position="Workshop Helper")
    write("08_Contract_Salary_Difference.pdf", "987001", True, 1000)
    write("09_Offer_Nepali_Digits.pdf", "९८७००१")
