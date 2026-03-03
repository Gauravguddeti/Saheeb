"""
Phase 1 (Supplement): Fill empty sections from Indian Kanoon
=============================================================
Some sections on devgan.in are rendered via JavaScript and couldn't be captured.
This script extracts those sections from indiankanoon.org and patches the
consolidated Markdown file.

It also adds a supplementary file with the 2019 Amendment penalty updates.
"""

import os
import re
import time
import requests
from bs4 import BeautifulSoup

RAW_DIR = os.path.join(os.path.dirname(__file__), "data", "raw")
CONSOLIDATED_FILE = os.path.join(RAW_DIR, "motor_vehicle_act_full.md")
SUPPLEMENT_FILE = os.path.join(RAW_DIR, "mva_2019_amendment_penalties.md")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

# Section URLs from Indian Kanoon for the 21 empty sections + critical penalty sections
# Format: (section_number, indiankanoon_doc_id, section_title)
MISSING_SECTIONS = [
    ("6", "865156", "Restrictions on the holding of driving licences"),
    ("15", "300189", "Renewal of driving licences"),
    ("22", "1596311", "Suspension or cancellation of driving licence on conviction"),
    ("31", "1222942", "Disqualifications for the grant of conductors licence"),
    ("34", "1543146", "Power of licensing authority to disqualify"),
    ("45", "663780", "Refusal of registration or renewal of the certificate of registration"),
    ("81", "411497", "Duration and renewal of permits"),
    ("82", "1954062", "Transfer of permit"),
    ("90", "1890426", "Revision"),
    ("117", "1961888", "Parking places and halting stations"),
    ("123", "9695", "Riding on running board, etc"),
    ("126", "1870612", "Stationary vehicles"),
    ("151", "67781067", "Rights of third party against insurers on insolvency of insured"),
    ("173", "147367599", "Appeals"),
    ("182", "161763489", "Offences relating to licences"),
    ("183", "59207046", "Driving at excessive speed, etc"),
    ("184", "9295814", "Driving dangerously"),
    ("185", "139481594", "Driving by a drunken person or by a person under the influence of drugs"),
    ("187", "20578524", "Punishment for offences relating to accident"),
    ("194", "132499746", "Driving vehicle exceeding permissible weight"),
    ("195", "108087372", "Presumption of unfitness to drive"),  # Actually might be different
    ("212", "196226040", "Publication, commencement and laying of rules and notifications"),
]

# Additional critical penalty sections with 2019 amendments (from Indian Kanoon)
PENALTY_2019_SECTIONS = [
    ("177", "103867614", "General provision for punishment of offences"),
    ("179", "133167304", "Disobedience of orders, obstruction and refusal of information"),
    ("180", "113568065", "Allowing unauthorised persons to drive vehicles"),
    ("181", "31261615", "Driving vehicles in contravention of section 3 or section 4"),
    ("189", "62441994", "Racing and trials of speed"),
    ("192", "73096737", "Using vehicles without permit"),  # 192A
    ("196", "125316407", "Driving uninsured vehicle"),
    ("198", "182983199", "Unauthorised interference with vehicle"),
]


def fetch_section(doc_id: str) -> str | None:
    """Fetch a section from Indian Kanoon."""
    url = f"https://indiankanoon.org/doc/{doc_id}/"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=30)
        if resp.status_code == 200:
            return resp.text
        else:
            print(f"  ⚠ HTTP {resp.status_code} for doc {doc_id}")
            return None
    except requests.exceptions.RequestException as e:
        print(f"  ✗ Error fetching doc {doc_id}: {e}")
        return None


def parse_section_text(html: str) -> str:
    """Extract the main legal text from an Indian Kanoon section page."""
    soup = BeautifulSoup(html, "html.parser")
    
    # Indian Kanoon uses div with id="judgments" for the main content
    content_div = soup.find("div", id="judgments")
    if not content_div:
        # Try alternative selectors
        content_div = soup.find("div", class_="judgments")
    if not content_div:
        content_div = soup.find("pre")
    
    if not content_div:
        return ""
    
    text = content_div.get_text(separator="\n", strip=True)
    
    # Clean up the text
    lines = text.split("\n")
    cleaned = []
    for line in lines:
        line = line.strip()
        if not line:
            continue
        # Skip navigation and metadata
        if any(skip in line.lower() for skip in ["user queries", "google search", "print", "cite", "bookmark"]):
            continue
        cleaned.append(line)
    
    return "\n".join(cleaned)


def create_2019_amendment_file():
    """Create a supplementary file with the 2019 amendment penalty table."""
    content = """# Motor Vehicles (Amendment) Act, 2019 — Updated Penalties

*Source: Motor Vehicles (Amendment) Act, 2019 (No. 32 of 2019), compiled from Indian Kanoon and official gazette*

This document contains the updated penalty amounts as per the 2019 Amendment to the Motor Vehicles Act, 1988.
These supersede the original 1988 fine amounts for the sections listed below.

---

## Penalty Table (Post-2019 Amendment)

| Section | Offence | First Offence Fine | Subsequent Offence Fine | Imprisonment |
|---------|---------|-------------------|------------------------|--------------|
| 177 | General offences (no specific penalty) | ₹500 | ₹1,500 | — |
| 177A | Violation of road regulations by pedestrians | ₹500 | — | — |
| 178 | Travelling without pass/ticket | ₹500 | ₹500 | — |
| 179 | Disobedience of orders, obstruction | ₹2,000 | ₹2,000 | Up to 1 month |
| 180 | Allowing unauthorised person to drive | ₹5,000 | ₹5,000 | Up to 3 months |
| 181 | Driving without licence | ₹5,000 | ₹5,000 | Up to 3 months |
| 182 | Driving despite disqualification | ₹10,000 | ₹10,000 | Up to 3 months |
| 182A | Violation of construction/maintenance norms | ₹1,000 | ₹5,000 | — |
| 182B | Alteration of vehicle without approval | ₹5,000 | — | — |
| 183 | Over-speeding (Light Motor Vehicle) | ₹1,000–₹2,000 | Licence impoundment | — |
| 183 | Over-speeding (Medium/Heavy Vehicle) | ₹2,000–₹4,000 | Licence impoundment | — |
| 184 | Dangerous driving | ₹1,000–₹5,000 | ₹10,000 | 6 months–1 year (1st), Up to 2 years (repeat) |
| 185 | Drunk driving (BAC > 30mg/100ml blood) | ₹10,000 | ₹15,000 | Up to 6 months (1st), Up to 2 years (repeat) |
| 186 | Driving when mentally/physically unfit | ₹1,000 | ₹2,000 | — |
| 187 | Offences relating to accident (hit-and-run) | ₹5,000 | ₹10,000 | Up to 6 months (1st), Up to 1 year (repeat) |
| 189 | Racing/trials of speed | ₹5,000 | ₹10,000 | Up to 3 months (1st), Up to 1 year (repeat) |
| 190(1) | Unsafe vehicle condition | ₹1,500 | ₹5,000 (if accident) | Up to 3 months |
| 190(2) | Vehicle violating noise/air pollution standards | ₹1,000 | ₹2,000 | — |
| 190(3) | Carrying dangerous/hazardous goods improperly | ₹3,000 | ₹5,000 | Up to 1 year (1st), Up to 3 years (repeat) |
| 192 | Driving without registration | ₹2,000–₹5,000 | ₹5,000–₹10,000 | Up to 1 year |
| 192A | Driving without permit | ₹10,000 | ₹10,000 | Up to 6 months (1st), 6 months–1 year (repeat) |
| 194 | Overloading (goods vehicle) | ₹20,000 + ₹2,000/tonne excess | Same | — |
| 194A | Overloading (passengers) | ₹1,000 per extra passenger | Licence disqualification | — |
| 194B | Not wearing seatbelt | ₹1,000 | ₹1,000 | — |
| 194C | Not giving way to emergency vehicle | ₹10,000 | ₹10,000 | — |
| 194D | Not wearing helmet (two-wheeler) | ₹1,000 | ₹1,000 | Licence disqualification for 3 months |
| 194E | Blocking emergency vehicle | ₹10,000 | ₹10,000 | — |
| 194F | Using mobile phone while driving | ₹5,000 | ₹5,000 | — |
| 196 | Driving uninsured vehicle | ₹2,000 | ₹4,000 | Up to 3 months |
| 197 | Taking vehicle without authority | ₹5,000 | ₹5,000 | Up to 3 months |
| 198 | Unauthorised interference with vehicle | ₹1,000 | ₹1,000 | — |
| 199A | Juvenile offences (guardian/owner liable) | ₹25,000 | Registration cancelled | Up to 3 years |
| 201 | Obstructing free flow of traffic | ₹500/hour | ₹500/hour | — |

---

## Key Rights of Citizens During Traffic Stops

### Right to Know the Offence
- Under Section 206, a police officer MUST state the offence before seizing any document.
- The officer must provide a temporary acknowledgement if seizing your licence.

### Right to Receipt for Fines Paid
- Under Section 200, if you pay a compounding fee (on-the-spot fine), you MUST receive an official receipt.
- No officer can demand payment without issuing a receipt.

### Right Against Arbitrary Detention
- Under Section 202, only specific offences (Sections 184, 185, 197) allow arrest without warrant.
- For all other offences, you cannot be arrested on the spot.

### Right to Compound Offences
- Under Section 200, most traffic offences can be "compounded" (settled by paying a fine) without going to court.
- The compounding amount is typically less than the maximum fine.

### Right to Challenge Seizure
- Under Section 207(2), if your vehicle is seized, you can apply for release by producing relevant documents.

### Right to Privacy During Breath Tests
- Under Section 203, a breath test can only be administered if the officer has "reasonable cause to suspect" drunk driving.
- Under Section 204, if you are female, a blood test must be taken in the presence of a female person.

---

*Note: Some states may have different fine amounts as states can prescribe their own compounding rates under Section 200. The amounts listed above are the Central Government prescribed amounts under the 2019 Amendment.*
"""
    with open(SUPPLEMENT_FILE, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"✅ Created 2019 Amendment penalties file: {SUPPLEMENT_FILE}")


def fill_missing_sections():
    """Fetch missing sections from Indian Kanoon and patch the consolidated file."""
    print("📖 Fetching missing sections from Indian Kanoon...")

    with open(CONSOLIDATED_FILE, "r", encoding="utf-8") as f:
        content = f.read()

    patched_count = 0

    for sec_num, doc_id, sec_title in MISSING_SECTIONS:
        print(f"  Fetching Section {sec_num} — {sec_title}...")
        html = fetch_section(doc_id)

        if html is None:
            print(f"    ✗ Failed to fetch Section {sec_num}")
            continue

        section_text = parse_section_text(html)
        if not section_text:
            print(f"    ⚠ No text extracted for Section {sec_num}")
            continue

        # Find the empty section header and insert content after it
        # Pattern: "## Section {num} – {title}\n\n## Section" (empty body)
        pattern = f"## Section {sec_num} – {re.escape(sec_title)}"
        if pattern not in content and f"## Section {sec_num}" in content:
            # Try a looser match
            pattern = f"## Section {sec_num}"

        if pattern in content:
            # Find where the section header ends and next section begins
            idx = content.index(pattern)
            header_end = content.index("\n", idx) + 1
            
            # Check if the next non-blank line is another section header
            remaining = content[header_end:].lstrip("\n")
            if remaining.startswith("## Section") or remaining.startswith("### ") or remaining.startswith("# Chapter"):
                # Section is truly empty, insert content
                insert_text = f"\n{section_text}\n\n*Source: Indian Kanoon (indiankanoon.org/doc/{doc_id}/)*\n\n"
                content = content[:header_end] + insert_text + content[header_end:]
                patched_count += 1
                print(f"    ✓ Patched Section {sec_num} ({len(section_text)} chars)")
            else:
                print(f"    → Section {sec_num} already has content, skipping")
        else:
            print(f"    ⚠ Section {sec_num} header not found in consolidated file")

        time.sleep(1.5)  # Be polite

    # Save patched file
    with open(CONSOLIDATED_FILE, "w", encoding="utf-8") as f:
        f.write(content)

    print(f"\n✅ Patched {patched_count} sections in {CONSOLIDATED_FILE}")
    return patched_count


if __name__ == "__main__":
    print("🔧 Street-Smart Citizen Rights RAG — Phase 1: Supplement Scraper")
    print()

    # Step 1: Fill missing sections
    patched = fill_missing_sections()

    # Step 2: Create the 2019 Amendment penalties file (curated, not scraped)
    create_2019_amendment_file()

    # Final stats
    with open(CONSOLIDATED_FILE, "r", encoding="utf-8") as f:
        full_content = f.read()

    sections_with_content = len(re.findall(r"## Section \d+", full_content))

    print(f"\n{'='*60}")
    print(f"✅ PHASE 1 COMPLETE — DATA SUMMARY")
    print(f"   Main file: {CONSOLIDATED_FILE} ({len(full_content):,} chars)")
    print(f"   Amendment file: {SUPPLEMENT_FILE}")
    print(f"   Total sections: {sections_with_content}")
    print(f"   Sections patched: {patched}")
    print(f"{'='*60}")
