#!/usr/bin/env python3
"""
日本酒スクレイピングスクリプト
- さけのわ: 公開JSON API（銘柄・酒蔵・ランキング・フレーバー）
- SAKETIMES: HTMLスクレイピング（記事・コラム）

使い方:
  pip install -r requirements.txt
  python scraper/sake_scraper.py
"""

import json
import os
import time
import logging
from datetime import datetime
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
}

REQUEST_DELAY = 2

# ===== さけのわ 公開API =====
SAKENOWA_API = "https://muro.sakenowa.com/sakenowa-data/api"


def fetch_json(url):
    """JSON APIからデータ取得"""
    try:
        time.sleep(1)
        res = requests.get(url, headers=HEADERS, timeout=15)
        res.raise_for_status()
        return res.json()
    except Exception as e:
        logger.error(f"API取得エラー: {url} - {e}")
        return None


def fetch_page(url):
    """HTMLページを取得"""
    try:
        time.sleep(REQUEST_DELAY)
        res = requests.get(url, headers=HEADERS, timeout=15)
        res.raise_for_status()
        res.encoding = res.apparent_encoding
        return BeautifulSoup(res.text, "lxml")
    except Exception as e:
        logger.error(f"ページ取得エラー: {url} - {e}")
        return None


def fetch_sakenowa_all():
    """さけのわAPIから全データを取得して結合"""
    logger.info("=== さけのわAPI データ取得開始 ===")

    # 全エンドポイントからデータ取得
    areas_data = fetch_json(f"{SAKENOWA_API}/areas")
    brands_data = fetch_json(f"{SAKENOWA_API}/brands")
    breweries_data = fetch_json(f"{SAKENOWA_API}/breweries")
    rankings_data = fetch_json(f"{SAKENOWA_API}/rankings")
    flavor_charts_data = fetch_json(f"{SAKENOWA_API}/flavor-charts")
    flavor_tags_data = fetch_json(f"{SAKENOWA_API}/flavor-tags")

    if not all([areas_data, brands_data, breweries_data, rankings_data]):
        logger.error("さけのわAPIの必須データ取得に失敗")
        return None, None, None

    # ルックアップテーブル作成
    areas = {a["id"]: a["name"] for a in areas_data.get("areas", [])}
    brands_list = brands_data.get("brands", [])
    brands_map = {b["id"]: b for b in brands_list}
    breweries_list = breweries_data.get("breweries", [])
    breweries_map = {b["id"]: b for b in breweries_list}

    # フレーバーチャートのルックアップ
    flavor_map = {}
    if flavor_charts_data:
        for fc in flavor_charts_data.get("flavorCharts", []):
            flavor_map[fc["brandId"]] = {
                "f1": fc.get("f1", 0),
                "f2": fc.get("f2", 0),
                "f3": fc.get("f3", 0),
                "f4": fc.get("f4", 0),
                "f5": fc.get("f5", 0),
                "f6": fc.get("f6", 0),
            }

    # フレーバータグのルックアップ
    tag_map = {}
    if flavor_tags_data:
        for t in flavor_tags_data.get("tags", []):
            tag_map[t["id"]] = t.get("tag", t.get("name", ""))

    # --- ランキングを構築 ---
    overall_ranking = rankings_data.get("overall", [])
    rankings = []
    for item in overall_ranking[:50]:  # 上位50件
        brand_id = item.get("brandId")
        brand = brands_map.get(brand_id, {})
        brewery_id = brand.get("breweryId")
        brewery = breweries_map.get(brewery_id, {})
        area_id = brewery.get("areaId")
        flavor = flavor_map.get(brand_id, {})

        rankings.append({
            "rank": item.get("rank", 0),
            "name": brand.get("name", "不明"),
            "score": round(item.get("score", 0), 2),
            "brewery": brewery.get("name", ""),
            "region": areas.get(area_id, ""),
            "brand_id": brand_id,
            "brewery_id": brewery_id,
            "flavor": flavor,
            "url": f"https://www.sakenowa.com/brand/{brand_id}" if brand_id else "",
            "source": "さけのわ",
        })

    logger.info(f"さけのわランキング: {len(rankings)}件取得")

    # --- 酒蔵データを構築 ---
    breweries_out = []
    # 各酒蔵の代表銘柄を検索
    brewery_brands = {}
    for b in brands_list:
        bid = b.get("breweryId")
        if bid not in brewery_brands:
            brewery_brands[bid] = []
        brewery_brands[bid].append(b.get("name", ""))

    for br in breweries_list:
        area_id = br.get("areaId")
        br_id = br.get("id")
        rep_brands = brewery_brands.get(br_id, [])

        breweries_out.append({
            "name": br.get("name", ""),
            "region": areas.get(area_id, ""),
            "brewery_id": br_id,
            "representative_brands": rep_brands[:5],
            "url": f"https://www.sakenowa.com/brewery/{br_id}" if br_id else "",
            "source": "さけのわ",
        })

    logger.info(f"さけのわ酒蔵: {len(breweries_out)}件取得")

    # --- 銘柄データを構築 ---
    brands_out = []
    for b in brands_list:
        brewery_id = b.get("breweryId")
        brewery = breweries_map.get(brewery_id, {})
        area_id = brewery.get("areaId")
        brand_id = b.get("id")
        flavor = flavor_map.get(brand_id, {})

        brands_out.append({
            "name": b.get("name", ""),
            "brand_id": brand_id,
            "brewery": brewery.get("name", ""),
            "brewery_id": brewery_id,
            "region": areas.get(area_id, ""),
            "flavor": flavor,
            "url": f"https://www.sakenowa.com/brand/{brand_id}" if brand_id else "",
            "source": "さけのわ",
        })

    logger.info(f"さけのわ銘柄: {len(brands_out)}件取得")

    # --- 地域別ランキング ---
    area_rankings = {}
    for area_data in rankings_data.get("areas", []):
        area_id = area_data.get("areaId")
        area_name = areas.get(area_id, f"地域{area_id}")
        area_ranking = []
        for item in area_data.get("ranking", [])[:10]:
            brand_id = item.get("brandId")
            brand = brands_map.get(brand_id, {})
            brewery_id = brand.get("breweryId")
            brewery = breweries_map.get(brewery_id, {})

            area_ranking.append({
                "rank": item.get("rank", 0),
                "name": brand.get("name", "不明"),
                "score": round(item.get("score", 0), 2),
                "brewery": brewery.get("name", ""),
                "brand_id": brand_id,
            })
        area_rankings[area_name] = area_ranking

    return rankings, breweries_out, brands_out, areas, area_rankings


def scrape_saketimes():
    """SAKETIMESから記事情報をスクレイピング"""
    logger.info("=== SAKETIMES 記事取得開始 ===")
    articles = []

    urls = [
        ("https://jp.sake-times.com/", "トップ"),
        ("https://jp.sake-times.com/knowledge", "知る"),
        ("https://jp.sake-times.com/special", "特集"),
    ]

    for url, category in urls:
        soup = fetch_page(url)
        if not soup:
            continue

        # 記事カードのコンテナを探す
        # .article-box: トップページや特集ページの記事カード
        # .post-list: カテゴリページなどの記事リスト
        links = []
        for selector in [".article-box a[href]", ".post-list a[href]", ".read-article a[href]"]:
            found = soup.select(selector)
            if found:
                links.extend(found)
        
        # 以前のフォールバック (もし上記で見つからなければ)
        if not links:
            links = soup.select("a[href*='sake-times.com']")

        seen_urls = set()
        for link in links:
            href = link.get("href", "")
            if not href or href in seen_urls:
                continue
            # 記事URLのみフィルタ
            if "/knowledge/" not in href and "/special/" not in href and "/enjoy/" not in href:
                continue
            seen_urls.add(href)

            # タイトルはaタグ内テキスト
            title = link.get_text(strip=True)
            # 画像
            img = link.select_one("img")
            image_url = ""
            if img:
                image_url = img.get("data-src", "") or img.get("src", "")
                # SVGプレースホルダを除外
                if "svg" in image_url and "data:image" in image_url:
                    image_url = img.get("data-src", "")

            if not title or len(title) < 5:
                continue

            articles.append({
                "title": title,
                "url": href,
                "image": image_url,
                "category": category,
                "source": "SAKETIMES",
            })

    # 重複除去
    unique = {}
    for a in articles:
        unique[a["url"]] = a
    articles = list(unique.values())

    logger.info(f"SAKETIMES記事: {len(articles)}件取得")
    return articles



def save_data(data, filename):
    """JSONファイルとJSファイルに保存"""
    os.makedirs(DATA_DIR, exist_ok=True)
    
    # JSON保存 (互換性のため残す)
    filepath_json = os.path.join(DATA_DIR, filename)
    with open(filepath_json, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    logger.info(f"JSON保存完了: {filepath_json}")

    # JS保存 (ローカル閲覧用: window.SAKE_DATA = { ... })
    filename_js = filename.replace(".json", ".js")
    filepath_js = os.path.join(DATA_DIR, filename_js)
    with open(filepath_js, "w", encoding="utf-8") as f:
        json_str = json.dumps(data, ensure_ascii=False, indent=2)
        f.write(f"window.SAKE_DATA = {json_str};")
    logger.info(f"JS保存完了: {filepath_js}")


def main():
    logger.info("=" * 50)
    logger.info("日本酒スクレイピング開始")
    logger.info("=" * 50)

    # さけのわAPIからデータ取得
    result = fetch_sakenowa_all()
    if result is None:
        logger.error("さけのわAPIからのデータ取得に失敗しました")
        return

    rankings, breweries, brands, areas, area_rankings = result

    # SAKETIMES記事取得
    articles = scrape_saketimes()

    # 全データ統合
    all_data = {
        "metadata": {
            "scraped_at": datetime.now().isoformat(),
            "sources": ["さけのわ (API)", "SAKETIMES"],
            "counts": {
                "rankings": len(rankings),
                "breweries": len(breweries),
                "brands": len(brands),
                "articles": len(articles),
                "areas": len(areas),
            },
        },
        "rankings": rankings,
        "area_rankings": area_rankings,
        "breweries": breweries,
        "brands": brands,
        "articles": articles,
        "areas": {str(k): v for k, v in areas.items()},
    }

    save_data(all_data, "sake_data.json")

    logger.info("=" * 50)
    total = len(rankings) + len(breweries) + len(brands) + len(articles)
    logger.info(f"完了: 合計 {total} 件")
    logger.info(f"  ランキング: {len(rankings)}件")
    logger.info(f"  酒蔵: {len(breweries)}件")
    logger.info(f"  銘柄: {len(brands)}件")
    logger.info(f"  記事: {len(articles)}件")
    logger.info(f"  地域別ランキング: {len(area_rankings)}地域")
    logger.info("=" * 50)


if __name__ == "__main__":
    main()
