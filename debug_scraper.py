
import requests
from bs4 import BeautifulSoup

url = "https://jp.sake-times.com/knowledge"
headers = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
}

res = requests.get(url, headers=headers)
res.encoding = res.apparent_encoding
soup = BeautifulSoup(res.text, "lxml")

# Check for .read-article
container = soup.select_one(".read-article")
print(f"Container .read-article found: {container is not None}")

# Find links
links = soup.select("a[href*='sake-times.com']")
print(f"Total links found: {len(links)}")

# Print some links and their parents to understand structure
count = 0
for link in links:
    href = link.get("href")
    title = link.get_text(strip=True)
    if "銀ブラ" in title or "2025年最高の日本酒" in title:
        print(f"Found target article:")
        print(f"  Href: {href}")
        print(f"  Title: {title}")
        print(f"  Parent classes: {link.parent.get('class')}")
        print(f"  Grandparent classes: {link.parent.parent.get('class')}")
        count += 1
        if count > 3: break
