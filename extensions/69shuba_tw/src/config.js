var BASE_URL = "https://69shuba.tw";
try {
    if (CONFIG_URL) {
        BASE_URL = CONFIG_URL;
    }
} catch (e) {}

// ============ Asset Blocking Lists ============
var _BLOCK_ADS = [
    "cn.macacusdame.com",
    "cenotessnawle.com",
    "googletagmanager",
    "google-analytics",
    "cloudflareinsights"
];

var _BLOCK_HEAVY = [
    ".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg",
    ".css", ".woff", ".woff2", ".ttf", ".eot"
];

// ============ Cloudflare Cookie Session (only cache we keep) ============
var _cfCookie = null;
var _cfUA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
var _CF_COOKIE_KEY = "69sh_cf";
var _CF_COOKIE_TS_KEY = "69sh_cf_ts";
var _GLOBAL_FETCH_MIN_MS = 400;
var _LAST_ANY_FETCH_KEY = "69sh_last_any_fetch";
var _CF_ERR = "69shuba verification needed — open the 69shuba.tw homepage in the app browser, then retry";

function isCfChallengeText(t) {
    t = (t || "") + "";
    if (t.indexOf("Just a moment") >= 0) return true;
    if (t.indexOf("Please complete human verification") >= 0) return true;
    if (t.indexOf("Verify you are human") >= 0) return true;
    // Short last indexlist pages are real (e.g. 2 chapters, tlen~180) and contain 69書吧.
    // Only treat tiny bodies as CF when they look like a blank/challenge page.
    if (t.length < 200 && t.indexOf("69書吧") === -1 && t.indexOf("章節目錄") === -1) return true;
    return false;
}

function isValid69shDoc(doc, url) {
    if (!doc) return false;
    var t = doc.text() + "";
    if (isCfChallengeText(t)) return false;
    url = (url || "") + "";
    if (url.indexOf("/indexlist/") >= 0) return isValidIndexDoc(doc);
    if (url.indexOf("/book/") >= 0) {
        var metaTitle = doc.select('meta[property="og:title"]').attr("content") + "";
        return metaTitle.length > 0 || t.indexOf("69\u66f8\u5427") >= 0;
    }
    if (url.indexOf("/txt/") >= 0 || url.indexOf("/read/") >= 0) {
        return doc.select("#nr1").size() > 0 || t.length > 500;
    }
    if (url.indexOf("/search") >= 0) {
        return doc.select("table.list-item").size() > 0 || t.length > 500;
    }
    var title = doc.select("title").text() + "";
    return title.indexOf("69\u66f8\u5427") >= 0 || t.indexOf("69\u66f8\u5427") >= 0;
}

function loadCookie() {
    if (_cfCookie) return _cfCookie;
    // Prefer localCookie — shares HttpOnly cf_clearance with app / WebView jar
    try {
        var lc = localCookie.getCookie() + "";
        if (lc && lc.length > 10) { _cfCookie = lc; return _cfCookie; }
    } catch (e) {}
    try {
        var ls = localStorage.getItem(_CF_COOKIE_KEY);
        if (ls && ls.length > 10) { _cfCookie = ls; return _cfCookie; }
    } catch (e) {}
    return null;
}

function storeCookie(cookie) {
    if (!cookie || cookie.length < 5) return;
    _cfCookie = cookie;
    try {
        localStorage.setItem(_CF_COOKIE_KEY, cookie);
        localStorage.setItem(_CF_COOKIE_TS_KEY, String(Date.now()));
    } catch (e) {}
    try {
        var parts = cookie.split(";");
        for (var i = 0; i < parts.length; i++) {
            var p = parts[i].trim();
            if (p) localCookie.setCookie(p);
        }
    } catch (e) {}
}

function invalidateCookie() {
    _cfCookie = null;
    try {
        localStorage.removeItem(_CF_COOKIE_KEY);
        localStorage.removeItem(_CF_COOKIE_TS_KEY);
    } catch (e) {}
}

function cfSessionError() {
    return Response.error(_CF_ERR);
}

function globalFetchWait() {
    var now = Date.now();
    var last = 0;
    try {
        last = parseInt(localStorage.getItem(_LAST_ANY_FETCH_KEY) || "0", 10);
    } catch (e) {}
    var gap = now - last;
    if (gap < _GLOBAL_FETCH_MIN_MS) {
        sleep(_GLOBAL_FETCH_MIN_MS - gap);
    }
}

function markGlobalFetch() {
    try {
        localStorage.setItem(_LAST_ANY_FETCH_KEY, String(Date.now()));
    } catch (e) {}
}

function extractCookiesFromBrowser(browser) {
    var cookie = "";
    // Prefer localCookie (HttpOnly cf_clearance) over document.cookie
    try { cookie = localCookie.getCookie() + ""; } catch (e) {}
    if (!cookie || cookie.length < 10) {
        try {
            browser.callJs("window._69shc = document.cookie;", 300);
            cookie = browser.getVariable("_69shc") + "";
        } catch (e2) {}
    }
    if (cookie && cookie.length > 5) {
        storeCookie(cookie);
    }
}

function harvestCookieAfterBrowser() {
    try {
        var lc = localCookie.getCookie() + "";
        if (lc && lc.length > 10) storeCookie(lc);
    } catch (e) {}
}

function buildFetchHeaders(extra) {
    var headers = {
        "User-Agent": _cfUA,
        "Accept": "text/html",
        "Accept-Language": "zh-TW,zh;q=0.9"
    };
    var cookie = loadCookie();
    if (cookie) headers["Cookie"] = cookie;
    if (extra) {
        for (var k in extra) {
            if (extra.hasOwnProperty(k)) headers[k] = extra[k];
        }
    }
    return headers;
}

// Always try fetch (CF assumed ready after user opens app browser).
// Only fail when response is a CF challenge / invalid doc.
function fetchFast(url, extraHeaders) {
    globalFetchWait();
    try {
        var res = fetch(url, { headers: buildFetchHeaders(extraHeaders) });
        if (res && res.ok) {
            var doc = res.html();
            if (doc && isValid69shDoc(doc, url)) {
                markGlobalFetch();
                return doc;
            }
            if (doc && isCfChallengeText(doc.text() + "")) {
                invalidateCookie();
            }
        }
    } catch (e) {}
    return null;
}

function fetchChapReadFast(url) {
    url = (url || "").replace("http://", "https://");
    if (url.indexOf("/read/") < 0) return null;
    var bookMatch = url.match(/\/read\/(\d+)\/(\d+)/);
    if (!bookMatch || !bookMatch[1]) return null;
    var referer = BASE_URL + "/book/" + bookMatch[1] + "/";
    return fetchFast(url, { "Referer": referer });
}

// fetch() first; the site can block it with a captcha. Fall back to a request made
// from a light site page: opening chapter pages in the WebView froze the app.
function fetchChapCF(url) {
    url = (url || "").replace("http://", "https://");
    var doc = url.indexOf("/read/") >= 0 ? fetchChapReadFast(url) : fetchFast(url);
    if (doc) return doc;
    doc = requestViaPage(url.replace(/^https:\/\/[^\/]+/, ""));
    return doc && doc.select("#nr1").size() > 0 ? doc : null;
}

function waitForCfBrowser(browser, maxMs) {
    var elapsed = 0;
    var step = 250;
    var limit = maxMs !== undefined ? maxMs : 12000;
    var doc = null;
    while (elapsed < limit) {
        try { doc = browser.html(); } catch (e) { doc = null; }
        if (doc) {
            var t = doc.text() + "";
            if (!isCfChallengeText(t) && (t.indexOf("69\u66f8\u5427") >= 0 || t.length > 800)) {
                return doc;
            }
        }
        sleep(step);
        elapsed += step;
    }
    try { return browser.html(); } catch (e2) {}
    return doc;
}

// Browser fallback for detail/page/toc. Needed when fetch gets 403
// because Engine/WebView cookies often do not sync into localCookie for fetch().
function fetchBrowserCF(url, timeout) {
    var t = timeout !== undefined ? timeout : 12000;
    globalFetchWait();
    Console.log("[69sh] browser fallback url=" + url);
    var browser = Engine.newBrowser();
    var doc = null;
    try {
        browser.setUserAgent(UserAgent.android());
        browser.block(_BLOCK_ADS.concat(_BLOCK_HEAVY));
        browser.launch(url, t);
        doc = waitForCfBrowser(browser, 12000);
        if (doc && !isCfChallengeText(doc.text() + "") && isValid69shDoc(doc, url)) {
            extractCookiesFromBrowser(browser);
            markGlobalFetch();
        } else {
            doc = null;
        }
    } finally {
        try { browser.close(); } catch (e) {}
        harvestCookieAfterBrowser();
    }
    return doc;
}

function fetchCFOnce(url) {
    url = (url || "").replace("http://", "https://");
    var doc = null;
    if (url.indexOf("/indexlist/") >= 0) {
        var m = url.match(/\/indexlist\/(\d+)/);
        if (m && m[1]) {
            doc = fetchFast(url, { "Referer": BASE_URL + "/book/" + m[1] + "/" });
            if (doc) return doc;
        }
    }
    doc = fetchFast(url);
    if (doc) return doc;
    return fetchBrowserCF(url);
}

function fetchCF(url) {
    return fetchCFOnce(url);
}

// ============ Run JS inside a site page ============
// Loads pageUrl, runs script(arg) in it and returns what the script returns.
// The script runs in the WebView, not in Rhino.
function runInPage(pageUrl, script, arg) {
    globalFetchWait();
    var js = "(function(){var r;try{r=(" + script.toString() + ")(" + JSON.stringify(arg) + ");}"
        + "catch(e){r={error:String(e)};}"
        + "var t=document.createElement('textarea');t.id='_vb';t.textContent=JSON.stringify(r);"
        + "document.body.appendChild(t);})();";
    var browser = Engine.newBrowser();
    try {
        browser.setUserAgent(UserAgent.android());
        browser.block(_BLOCK_ADS.concat(_BLOCK_HEAVY));
        browser.launch(pageUrl, 8000);
        browser.callJs(js, 1000);
        for (var i = 0; i < 12; i++) {
            var out = browser.html().select("#_vb");
            if (out.size() > 0) {
                markGlobalFetch();
                return JSON.parse(out.text() + "");
            }
            sleep(250);
        }
    } catch (e) {
        Console.log("[69sh] runInPage failed: " + e);
    } finally {
        try { browser.close(); } catch (e2) {}
    }
    return null;
}

// Same-origin request made by the WebView. Returns a Jsoup doc, or null.
// Used where fetch() is blocked and opening the URL directly does not work.
function requestViaPage(path, body) {
    var res = runInPage(BASE_URL + "/DMCA.html", function(req) {
        var x = new XMLHttpRequest();
        x.open(req.body ? "POST" : "GET", req.path, false);
        if (req.body) x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
        x.send(req.body);
        return { status: x.status, html: x.responseText };
    }, { path: path, body: body || null });
    if (!res || res.status !== 200) {
        Console.log("[69sh] request failed path=" + path + " res=" + (res ? res.status || res.error : "none"));
        return null;
    }
    return Html.parse(res.html);
}

// Index pages carry no chapter hrefs: an inline script decodes them on a real tap.
// Run that script against a copy of the page and record the URL each item opens.
// Returns [{name, url}] with site-relative urls, or null.
function readIndexChapters(indexUrl) {
    var res = runInPage(indexUrl, function() {
        var x = new XMLHttpRequest();
        x.open("GET", location.href, false);
        x.send();
        var page = new DOMParser().parseFromString(x.responseText, "text/html");
        var scripts = page.querySelectorAll("script:not([src])");
        var code = "";
        for (var i = 0; i < scripts.length; i++) {
            if (scripts[i].textContent.indexOf("isTrusted") >= 0) code = scripts[i].textContent;
        }
        var box = page.querySelector(".lb_mulu");
        if (!code || !box) return { error: "chapter script not found" };
        document.body.innerHTML = box.outerHTML;

        var clicks = [];
        var opened = "";
        var add = EventTarget.prototype.addEventListener;
        EventTarget.prototype.addEventListener = function(type, fn) {
            if (type === "click") clicks.push({ el: this, fn: fn });
            return add.apply(this, arguments);
        };
        window.open = function(u) { opened = u; };
        (new Function(code))();
        EventTarget.prototype.addEventListener = add;

        var items = document.querySelectorAll(".ch-item");
        var list = [];
        for (var k = 0; k < items.length; k++) {
            var el = items[k];
            opened = "";
            for (var c = 0; c < clicks.length; c++) {
                // ctrlKey makes the site script use window.open instead of navigating
                if (clicks[c].el.contains(el)) {
                    clicks[c].fn({ isTrusted: true, ctrlKey: true, target: el, preventDefault: function() {} });
                }
            }
            if (!opened) return { error: "no url for item " + k };
            list.push({ name: el.textContent.trim(), url: opened });
        }
        return { list: list };
    }, null);
    if (!res || !res.list || res.list.length === 0) {
        Console.log("[69sh] index read failed: " + (res ? res.error || "empty" : "no result"));
        return null;
    }
    return res.list;
}

// ============ Indexlist URL + parsing helpers ============
function resolveIndexUrl(url) {
    url = (url || "").replace("http://", "https://");
    if (url.indexOf("/indexlist/") >= 0) return url;
    var bookIdMatch = url.match(/\/(?:book|txt|indexlist)\/(\d+)/);
    if (bookIdMatch && bookIdMatch[1]) {
        return BASE_URL + "/indexlist/" + bookIdMatch[1] + "/";
    }
    return url;
}

function isValidIndexDoc(doc) {
    if (!doc) return false;
    var title = doc.select("title").text() + "";
    if (!title || title.indexOf("69書吧") === -1) return false;
    var listItems = doc.select("#catalog ul li");
    if (listItems.size() === 0) listItems = doc.select("li");
    if (listItems.size() > 0) return true;
    // Last index pages can omit #catalog and only keep a[href*=/read/]
    return doc.select('a[href*="/read/"]').size() > 0;
}

function parseIndexPages(doc, indexUrl) {
    var pageList = [];
    var options = doc.select("#indexselect-top option, #indexselect option");
    for (var i = 0; i < options.size(); i++) {
        var e = options.get(i);
        var value = e.attr("value") + "";
        if (value) {
            if (value.indexOf("/") === 0) value = BASE_URL + value;
            pageList.push(value);
        }
    }
    var idMatch = indexUrl.match(/\/indexlist\/(\d+)/);
    if (pageList.length === 0 && idMatch) {
        var count = doc.select("#indexselect-top option").size();
        var root = BASE_URL + "/indexlist/" + idMatch[1] + "/";
        pageList.push(root);
        for (var p = 2; p <= count; p++) pageList.push(root + p + "/");
    }
    if (pageList.length === 0) pageList.push(indexUrl);
    return pageList;
}
