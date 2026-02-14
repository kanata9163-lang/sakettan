/**
 * 酒探 SAKETTAN — メインアプリケーション
 * 全ページ共通 + ページ別ロジック
 */
(function () {
  "use strict";

  let D = null; // sake_data.json

  /* ===== データ読み込み ===== */
  /* ===== データ読み込み ===== */
  async function boot() {
    // ローカル閲覧(CORS回避)のため window.SAKE_DATA を使用
    if (window.SAKE_DATA) {
      D = window.SAKE_DATA;
    } else {
      // フォールバック: JSファイルが読み込まれていない場合はfetchを試みる
      try {
        const r = await fetch("data/sake_data.json");
        if (!r.ok) throw new Error(r.status);
        D = await r.json();
      } catch (e) {
        console.error("データ読込エラー:", e);
        // エラー表示などをここですることも可能
        return;
      }
    }
    initCommon();
    routePage();
  }

  /* ===== 共通初期化 ===== */
  function initCommon() {
    // スクロール : ヘッダー影 + トップボタン
    const hdr = document.getElementById("header");
    const btt = document.getElementById("backToTop");
    window.addEventListener("scroll", () => {
      hdr && hdr.classList.toggle("scrolled", scrollY > 10);
      btt && btt.classList.toggle("visible", scrollY > 400);
    });
    btt && btt.addEventListener("click", () => scrollTo({ top: 0, behavior: "smooth" }));

    // モバイルメニュー
    const mb = document.getElementById("mobileMenuBtn");
    const nv = document.getElementById("nav");
    mb && mb.addEventListener("click", () => nv.classList.toggle("open"));
    document.querySelectorAll(".nav-link").forEach(l => l.addEventListener("click", () => nv && nv.classList.remove("open")));

    // 最終更新
    const lu = document.getElementById("lastUpdate");
    if (lu && D.metadata && D.metadata.scraped_at) {
      lu.textContent = new Date(D.metadata.scraped_at).toLocaleString("ja-JP");
    }
  }

  /* ===== ページルーティング ===== */
  function routePage() {
    const path = location.pathname.split("/").pop() || "index.html";
    if (path === "index.html" || path === "") pageIndex();
    else if (path === "ranking.html") pageRanking();
    else if (path === "brands.html") pageBrands();
    else if (path === "breweries.html") pageBreweries();
    else if (path === "articles.html") pageArticles();
    fadeInObserve();
  }

  /* =========================================================
     INDEX — トップページ
     ========================================================= */
  function pageIndex() {
    // 統計カウントアップ
    const c = D.metadata && D.metadata.counts;
    if (c) {
      animNum("statRankings", c.rankings || 0);
      animNum("statBrands", c.brands || 0);
      animNum("statBreweries", c.breweries || 0);
      animNum("statAreas", c.areas || 0);
    }
    // Top10プレビュー
    const grid = document.getElementById("rankingPreview");
    if (grid && D.rankings) renderRankingCards(grid, D.rankings.slice(0, 10));

    // 検索→ランキングページへ
    bindSearch("globalSearch", "searchBtn", q => {
      location.href = "brands.html?q=" + encodeURIComponent(q);
    });
  }

  /* =========================================================
     RANKING — ランキングページ
     ========================================================= */
  function pageRanking() {
    const grid = document.getElementById("rankingGrid");
    if (grid && D.rankings) renderRankingCards(grid, D.rankings);

    // 地域別ランキング
    const bar = document.getElementById("areaFilterBar");
    const container = document.getElementById("areaRankingContainer");
    if (!bar || !container || !D.area_rankings) return;

    const areas = Object.keys(D.area_rankings).sort();
    // 先頭5地域をデフォルト表示
    const defaultAreas = ["東京都", "新潟県", "山形県", "秋田県", "京都府"];

    areas.forEach(a => {
      const btn = document.createElement("button");
      btn.className = "filter-btn" + (defaultAreas.includes(a) ? " active" : "");
      btn.textContent = a;
      btn.dataset.area = a;
      btn.addEventListener("click", () => {
        btn.classList.toggle("active");
        renderAreaRankings();
      });
      bar.appendChild(btn);
    });

    function renderAreaRankings() {
      const selected = [...bar.querySelectorAll(".filter-btn.active")].map(b => b.dataset.area);
      if (selected.length === 0) { container.innerHTML = '<div class="no-results">地域を選択してください</div>'; return; }
      container.innerHTML = selected.map(area => {
        const items = D.area_rankings[area] || [];
        const rows = items.map(it =>
          `<tr><td class="rank-cell">${it.rank}</td><td>${esc(it.name)}</td><td>${esc(it.brewery)}</td><td class="score-cell">${it.score}</td></tr>`
        ).join("");
        return `<div class="area-section fade-in"><h3 class="area-title">${esc(area)}</h3>
          <table class="area-table"><thead><tr><th>順位</th><th>銘柄</th><th>酒蔵</th><th>スコア</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      }).join("");
      fadeInObserve();
    }
    renderAreaRankings();
  }

  /* =========================================================
     BRANDS — 銘柄一覧ページ
     ========================================================= */
  function pageBrands() {
    if (!D.brands) return;
    const PER = 60;
    let page = 1, filtered = D.brands;

    // 都道府県フィルター構築
    const sel = document.getElementById("brandRegionFilter");
    if (sel) {
      const regions = [...new Set(D.brands.map(b => b.region).filter(Boolean))].sort();
      regions.forEach(r => { const o = document.createElement("option"); o.value = r; o.textContent = r; sel.appendChild(o); });
      sel.addEventListener("change", () => { page = 1; applyFilter(); });
    }

    // URLパラメータから検索語取得
    const params = new URLSearchParams(location.search);
    const initQ = params.get("q") || "";
    const searchInput = document.getElementById("brandSearch");
    if (searchInput && initQ) searchInput.value = initQ;

    bindSearch("brandSearch", "brandSearchBtn", () => { page = 1; applyFilter(); });

    function applyFilter() {
      const q = (document.getElementById("brandSearch")?.value || "").trim().toLowerCase();
      const region = sel ? sel.value : "all";
      filtered = D.brands.filter(b => {
        if (region !== "all" && b.region !== region) return false;
        if (q && !(b.name || "").toLowerCase().includes(q) && !(b.brewery || "").toLowerCase().includes(q)) return false;
        return true;
      });
      render();
    }

    function render() {
      const grid = document.getElementById("brandGrid");
      const pgn = document.getElementById("brandPagination");
      const cnt = document.getElementById("brandCount");
      if (!grid) return;
      const total = filtered.length;
      const pages = Math.ceil(total / PER);
      if (page > pages) page = pages || 1;
      const slice = filtered.slice((page - 1) * PER, page * PER);
      if (cnt) cnt.textContent = `${total.toLocaleString()} 件`;

      grid.innerHTML = slice.map(b => {
        const href = b.url ? esc(b.url) : "#";
        return `
        <a href="${href}" target="_blank" rel="noopener" class="brand-card card fade-in">
          <div class="brand-name">${esc(b.name)}</div>
          <div class="brand-brewery">${esc(b.brewery)} / ${esc(b.region)}</div>
          ${b.flavor && Object.keys(b.flavor).length ? flavorBars(b.flavor) : ""}
        </a>`;
      }).join("");

      if (pgn) {
        pgn.innerHTML = "";
        if (pages > 1) {
          for (let i = 1; i <= Math.min(pages, 10); i++) {
            const btn = document.createElement("button");
            btn.className = "page-btn" + (i === page ? " active" : "");
            btn.textContent = i;
            btn.addEventListener("click", () => { page = i; render(); scrollTo({ top: 300, behavior: "smooth" }); });
            pgn.appendChild(btn);
          }
          if (pages > 10) {
            const sp = document.createElement("span");
            sp.textContent = `… / ${pages}`;
            sp.style.cssText = "font-size:12px;color:var(--ink-muted);line-height:36px;margin-left:8px";
            pgn.appendChild(sp);
          }
        }
      }
      fadeInObserve();
    }

    applyFilter();
  }

  /* =========================================================
     BREWERIES — 酒蔵ガイドページ
     ========================================================= */
  function pageBreweries() {
    if (!D.breweries) return;
    const PER = 48;
    let page = 1, filtered = D.breweries;

    const sel = document.getElementById("breweryRegionFilter");
    if (sel) {
      const regions = [...new Set(D.breweries.map(b => b.region).filter(Boolean))].sort();
      regions.forEach(r => { const o = document.createElement("option"); o.value = r; o.textContent = r; sel.appendChild(o); });
      sel.addEventListener("change", () => { page = 1; applyFilter(); });
    }

    bindSearch("brewerySearch", "brewerySearchBtn", () => { page = 1; applyFilter(); });

    function applyFilter() {
      const q = (document.getElementById("brewerySearch")?.value || "").trim().toLowerCase();
      const region = sel ? sel.value : "all";
      filtered = D.breweries.filter(b => {
        if (region !== "all" && b.region !== region) return false;
        if (q && !(b.name || "").toLowerCase().includes(q)) return false;
        return true;
      });
      render();
    }

    function render() {
      const grid = document.getElementById("breweryGrid");
      const pgn = document.getElementById("breweryPagination");
      const cnt = document.getElementById("breweryCount");
      if (!grid) return;
      const total = filtered.length;
      const pages = Math.ceil(total / PER);
      if (page > pages) page = pages || 1;
      const slice = filtered.slice((page - 1) * PER, page * PER);
      if (cnt) cnt.textContent = `${total.toLocaleString()} 蔵`;

      grid.innerHTML = slice.map(b => {
        const brands = (b.representative_brands || []).slice(0, 4).map(n => `<span class="tag">${esc(n)}</span>`).join("");
        const href = b.url ? esc(b.url) : "#";
        return `<a href="${href}" target="_blank" rel="noopener" class="brewery-card card fade-in">
          <div class="brewery-name">${esc(b.name)}</div>
          <div class="brewery-region">${esc(b.region)}</div>
          ${brands ? `<div class="brewery-brands">${brands}</div>` : ""}
        </a>`;
      }).join("");

      if (pgn) {
        pgn.innerHTML = "";
        if (pages > 1) {
          for (let i = 1; i <= Math.min(pages, 10); i++) {
            const btn = document.createElement("button");
            btn.className = "page-btn" + (i === page ? " active" : "");
            btn.textContent = i;
            btn.addEventListener("click", () => { page = i; render(); scrollTo({ top: 300, behavior: "smooth" }); });
            pgn.appendChild(btn);
          }
          if (pages > 10) {
            const sp = document.createElement("span");
            sp.textContent = `… / ${pages}`;
            sp.style.cssText = "font-size:12px;color:var(--ink-muted);line-height:36px;margin-left:8px";
            pgn.appendChild(sp);
          }
        }
      }
      fadeInObserve();
    }

    applyFilter();
  }

  /* =========================================================
     ARTICLES — コラムページ
     ========================================================= */
  function pageArticles() {
    const grid = document.getElementById("articleGrid");
    if (!grid) return;
    const arts = D.articles || [];
    if (arts.length === 0) {
      grid.innerHTML = '<div class="no-results"><div class="no-results-icon">📰</div><div class="no-results-text">記事データがありません。スクレイピングを実行してください。</div></div>';
      return;
    }

    grid.innerHTML = arts.map(a => `
      <a href="${esc(a.url)}" target="_blank" rel="noopener" class="article-card card fade-in">
        ${a.image ? `<div class="card-img" style="background-image:url('${esc(a.image)}')"></div>` : `<div class="card-img"></div>`}
        <div class="card-body">
          <div class="article-source">${esc(a.source)} — ${esc(a.category || "")}</div>
          <div class="article-title">${esc(a.title)}</div>
        </div>
      </a>`).join("");
    fadeInObserve();
  }

  /* =========================================================
     共通レンダリング関数
     ========================================================= */
  function renderRankingCards(container, items) {
    container.innerHTML = items.map(it => {
      const rc = it.rank <= 3 ? ` rank-${it.rank}` : "";
      const stars = "★".repeat(Math.floor(it.score)) + (it.score % 1 >= 0.3 ? "☆" : "");
      const href = it.url ? esc(it.url) : "#";
      return `
      <a href="${href}" target="_blank" rel="noopener" class="ranking-card card fade-in">
        <div class="ranking-badge${rc}">${it.rank}</div>
        <div class="ranking-info">
          <div class="ranking-name">${esc(it.name)}</div>
          <div class="ranking-meta">
            <span>${esc(it.brewery)}</span><span>${esc(it.region)}</span>
          </div>
          <div class="ranking-score">
            <span class="stars">${stars}</span>
            <span class="score-value">${it.score}</span>
          </div>
          ${it.flavor && Object.keys(it.flavor).length ? flavorBars(it.flavor) : ""}
        </div>
      </a>`;
    }).join("");
    fadeInObserve();
  }

  function flavorBars(f) {
    if (!f) return "";
    const keys = ["f1", "f2", "f3", "f4", "f5", "f6"];
    const labels = ["華やか", "芳醇", "重厚", "穏やか", "ドライ", "軽快"];
    return `<div class="flavor-mini" title="フレーバーチャート">${keys.map((k, i) => {
      const v = Math.round((f[k] || 0) * 100);
      return `<div class="flavor-bar" style="height:${Math.max(v * 0.28, 2)}px" title="${labels[i]}: ${v}%"></div>`;
    }).join("")
      }</div>`;
  }

  /* ===== ユーティリティ ===== */
  function esc(s) { if (!s) return ""; const d = document.createElement("div"); d.textContent = s; return d.innerHTML; }

  function animNum(id, target) {
    const el = document.getElementById(id);
    if (!el) return;
    let cur = 0;
    const step = Math.max(1, Math.ceil(target / 40));
    const t = setInterval(() => { cur = Math.min(cur + step, target); el.textContent = cur.toLocaleString(); if (cur >= target) clearInterval(t); }, 30);
  }

  function bindSearch(inputId, btnId, cb) {
    const inp = document.getElementById(inputId);
    const btn = document.getElementById(btnId);
    if (inp) inp.addEventListener("keydown", e => { if (e.key === "Enter") cb(inp.value.trim()); });
    if (btn) btn.addEventListener("click", () => cb(inp ? inp.value.trim() : ""));
  }

  function fadeInObserve() {
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("visible"); io.unobserve(e.target); } });
    }, { threshold: 0.08 });
    document.querySelectorAll(".fade-in:not(.visible)").forEach(el => io.observe(el));
  }

  /* ===== 起動 ===== */
  document.addEventListener("DOMContentLoaded", boot);
})();
