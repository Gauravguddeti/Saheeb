"""
Phase 1: Comprehensive Motor Vehicle Act Scraper
=================================================
Scrapes all 14 chapters (222 sections) of the Indian Motor Vehicle Act, 1988
from devgan.in — a verified, open-access legal resource by Advocate Raman Devgan.

Output: data/raw/motor_vehicle_act_full.md  (single consolidated Markdown file)
        data/raw/chapters/chapter_XX.md     (individual chapter files)
"""

import os
import re
import time
import requests
from bs4 import BeautifulSoup

# ─── Configuration ───────────────────────────────────────────────────────────
BASE_URL = "https://devgan.in/mva/"
CHAPTERS = [
    ("chapter_01.php", "Chapter I – Preliminary"),
    ("chapter_02.php", "Chapter II – Licensing of Drivers of Motor Vehicles"),
    ("chapter_03.php", "Chapter III – Licensing of Conductors of Stage Carriages"),
    ("chapter_04.php", "Chapter IV – Registration of Motor Vehicles"),
    ("chapter_05.php", "Chapter V – Control of Transport Vehicles"),
    ("chapter_06.php", "Chapter VI – Special Provisions Relating to State Transport Undertakings"),
    ("chapter_07.php", "Chapter VII – Construction, Equipment and Maintenance of Motor Vehicles"),
    ("chapter_08.php", "Chapter VIII – Control of Traffic"),
    ("chapter_09.php", "Chapter IX – Motor Vehicles Temporarily Leaving or Visiting India"),
    ("chapter_10.php", "Chapter X – Liability Without Fault in Certain Cases"),
    ("chapter_11.php", "Chapter XI – Insurance of Motor Vehicles Against Third Party Risks"),
    ("chapter_12.php", "Chapter XII – Claims Tribunals"),
    ("chapter_13.php", "Chapter XIII – Offences, Penalties and Procedure"),
    ("chapter_14.php", "Chapter XIV – Miscellaneous"),
]

RAW_DIR = os.path.join(os.path.dirname(__file__), "data", "raw")
CHAPTERS_DIR = os.path.join(RAW_DIR, "chapters")
CONSOLIDATED_FILE = os.path.join(RAW_DIR, "motor_vehicle_act_full.md")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

# Polite delay between requests (seconds)
REQUEST_DELAY = 2


# ─── Helper Functions ────────────────────────────────────────────────────────

def fetch_page(url: str) -> str | None:
    """Fetch a page with error handling and anti-bot fallback."""
    try:
        resp = requests.get(url, headers=HEADERS, timeout=30)
        if resp.status_code == 200:
            return resp.text
        elif resp.status_code == 403:
            print(f"  ⚠ BLOCKED (403) on {url} — anti-bot protection detected.")
            return None
        elif resp.status_code == 429:
            print(f"  ⚠ RATE-LIMITED (429) on {url} — waiting 10s and retrying...")
            time.sleep(10)
            return fetch_page(url)
        else:
            print(f"  ⚠ HTTP {resp.status_code} on {url}")
            return None
    except requests.exceptions.RequestException as e:
        print(f"  ✗ Network error on {url}: {e}")
        return None


def parse_chapter(html: str, chapter_title: str) -> str:
    """
    Parse a chapter page into clean Markdown.
    Extracts section numbers, titles, and full legal text with sub-clauses.
    """
    soup = BeautifulSoup(html, "html.parser")

    # The main content is in div.card-body or the main article area
    # devgan.in uses a fairly clean structure with <h2> for sections and <p>/<ol> for content
    content_area = soup.find("div", class_="card-body")
    if not content_area:
        # Fallback: try the main body
        content_area = soup.find("body")

    if not content_area:
        return f"# {chapter_title}\n\n*Could not parse content.*\n"

    md_lines = [f"# {chapter_title}\n"]
    md_lines.append(f"*Source: {BASE_URL}*\n")

    # Extract all elements in order
    for element in content_area.find_all(["h1", "h2", "h3", "h4", "p", "ol", "ul", "table", "div"]):
        tag = element.name
        text = element.get_text(separator=" ", strip=True)

        if not text:
            continue

        # Skip navigation / boilerplate
        if any(skip in text.lower() for skip in ["prev", "next", "top", "home", "devgan", "whatsapp", "facebook", "twitter", "linkedin"]):
            continue

        if tag == "h1":
            # Chapter heading (already added)
            if "chapter" in text.lower():
                continue
            md_lines.append(f"\n# {text}\n")
        elif tag == "h2":
            # Section heading — these are the most important
            md_lines.append(f"\n## {text}\n")
        elif tag == "h3":
            md_lines.append(f"\n### {text}\n")
        elif tag == "h4":
            md_lines.append(f"\n#### {text}\n")
        elif tag == "p":
            # Clean up section number references that appear as standalone
            cleaned = text.strip()
            if cleaned and len(cleaned) > 2:
                md_lines.append(f"{cleaned}\n")
        elif tag == "ol":
            items = element.find_all("li", recursive=False)
            for i, li in enumerate(items, 1):
                li_text = li.get_text(separator=" ", strip=True)
                if li_text:
                    md_lines.append(f"{i}. {li_text}")
            md_lines.append("")
        elif tag == "ul":
            items = element.find_all("li", recursive=False)
            for li in items:
                li_text = li.get_text(separator=" ", strip=True)
                if li_text and len(li_text) > 2:
                    # Skip share buttons / nav items
                    if not any(skip in li_text.lower() for skip in ["prev", "next", "top", "home", "click", "share"]):
                        md_lines.append(f"- {li_text}")
            md_lines.append("")
        elif tag == "table":
            # Parse penalty tables if present
            rows = element.find_all("tr")
            if rows:
                md_lines.append("")
                for i, row in enumerate(rows):
                    cells = row.find_all(["th", "td"])
                    cell_texts = [c.get_text(separator=" ", strip=True) for c in cells]
                    md_lines.append("| " + " | ".join(cell_texts) + " |")
                    if i == 0:
                        md_lines.append("| " + " | ".join(["---"] * len(cell_texts)) + " |")
                md_lines.append("")

    result = "\n".join(md_lines)

    # Clean up excessive blank lines
    result = re.sub(r"\n{3,}", "\n\n", result)
    return result


def scrape_all_chapters():
    """Scrape all chapters and save as Markdown files."""
    os.makedirs(CHAPTERS_DIR, exist_ok=True)

    all_content = []
    all_content.append("# The Motor Vehicles Act, 1988 (Act No. 59 of 1988)\n")
    all_content.append("*An Act to consolidate and amend the law relating to motor vehicles.*\n")
    all_content.append(f"*Source: devgan.in/mva/ — Scraped on {time.strftime('%Y-%m-%d')}*\n")
    all_content.append("---\n")

    success_count = 0
    fail_count = 0

    for filename, chapter_title in CHAPTERS:
        url = BASE_URL + filename
        chapter_num = filename.replace("chapter_", "").replace(".php", "")
        print(f"📖 Scraping {chapter_title}...")

        html = fetch_page(url)
        if html is None:
            print(f"  ✗ FAILED — skipping {chapter_title}")
            fail_count += 1
            all_content.append(f"\n# {chapter_title}\n*Scraping failed — provide manually.*\n\n---\n")
            continue

        chapter_md = parse_chapter(html, chapter_title)
        
        # Save individual chapter file
        chapter_file = os.path.join(CHAPTERS_DIR, f"chapter_{chapter_num}.md")
        with open(chapter_file, "w", encoding="utf-8") as f:
            f.write(chapter_md)

        all_content.append(chapter_md)
        all_content.append("\n---\n")
        success_count += 1
        print(f"  ✓ Saved ({len(chapter_md):,} chars)")

        # Be polite — don't hammer the server
        time.sleep(REQUEST_DELAY)

    # Save consolidated file
    consolidated = "\n".join(all_content)
    with open(CONSOLIDATED_FILE, "w", encoding="utf-8") as f:
        f.write(consolidated)

    print(f"\n{'='*60}")
    print(f"✅ SCRAPING COMPLETE")
    print(f"   Chapters scraped: {success_count}/{len(CHAPTERS)}")
    if fail_count:
        print(f"   ⚠ Chapters failed: {fail_count}")
    print(f"   Consolidated file: {CONSOLIDATED_FILE}")
    print(f"   Total size: {len(consolidated):,} characters")
    print(f"{'='*60}")

    return consolidated


def print_sample(content: str):
    """Print a sample of the scraped data for user review."""
    print(f"\n{'='*60}")
    print("📋 SAMPLE DATA (first 3000 chars of Chapter XIII — Penalties)")
    print(f"{'='*60}\n")

    # Find chapter 13 (penalties) to show the most relevant sample
    ch13_start = content.find("# Chapter XIII")
    if ch13_start != -1:
        sample = content[ch13_start:ch13_start + 3000]
    else:
        # Fallback: show from the beginning
        sample = content[:3000]

    print(sample)
    print(f"\n{'='*60}")
    print("👆 Review the above sample. The full data is saved in:")
    print(f"   📁 {CONSOLIDATED_FILE}")
    print(f"   📁 {CHAPTERS_DIR}/ (14 individual chapter files)")
    print(f"{'='*60}")


# ─── Main ────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("🚗 Street-Smart Citizen Rights RAG — Phase 1: Data Scraper")
    print(f"   Target: Motor Vehicles Act, 1988 (All 14 Chapters, 222 Sections)")
    print(f"   Source: devgan.in/mva/")
    print(f"   Output: {RAW_DIR}/")
    print()

    content = scrape_all_chapters()
    print_sample(content)
