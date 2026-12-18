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
// Every request to the site waits for this gap; faster bursts raise a captcha.
var _GLOBAL_FETCH_MIN_MS = 3000;
// After fetch() is refused, do not try it again for this long.
var _FETCH_BLOCKED_KEY = "69sh_fetch_blocked";
var _FETCH_BLOCKED_MS = 600000;
var _LAST_ANY_FETCH_KEY = "69sh_last_any_fetch";
var _CF_ERR = "69shuba did not answer (captcha or rate limit). Wait a while, or open 69shuba.tw in the app browser, then retry";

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
    var last = 0;
    try {
        last = parseInt(localStorage.getItem(_LAST_ANY_FETCH_KEY) || "0", 10);
    } catch (e) {}
    var gap = Date.now() - last;
    if (gap >= 0 && gap < _GLOBAL_FETCH_MIN_MS) {
        sleep(_GLOBAL_FETCH_MIN_MS - gap);
    }
    markGlobalFetch();
}

function markGlobalFetch() {
    try {
        localStorage.setItem(_LAST_ANY_FETCH_KEY, String(Date.now()));
    } catch (e) {}
}

function isFetchBlocked() {
    try {
        var at = parseInt(localStorage.getItem(_FETCH_BLOCKED_KEY) || "0", 10);
        return Date.now() - at < _FETCH_BLOCKED_MS;
    } catch (e) {}
    return false;
}

function markFetchBlocked() {
    try {
        localStorage.setItem(_FETCH_BLOCKED_KEY, String(Date.now()));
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
    if (isFetchBlocked()) return null;
    globalFetchWait();
    try {
        var res = fetch(url, { headers: buildFetchHeaders(extraHeaders) });
        if (res && res.status === 403) markFetchBlocked();
        if (res && res.ok) {
            var doc = res.html();
            if (doc && isValid69shDoc(doc, url)) {
                return doc;
            }
            if (doc && isCfChallengeText(doc.text() + "")) {
                invalidateCookie();
            }
        }
    } catch (e) {}
    return null;
}

// Chapters skip fetch(): it gets the captcha (403), since the pass lives in the
// WebView cookies. They also skip the global gap: the app spaces downloads itself
// (5 s or more). The request is still recorded so other scripts keep their gap.
// Runs in a light site page: opening chapter pages in the WebView froze the app.
function fetchChapCF(url) {
    url = (url || "").replace("http://", "https://");
    return decryptChapInPage(url.replace(/^https:\/\/[^\/]+/, ""));
}

// Returns a doc whose #nr1 holds the decrypted chapter, or null.
function decryptChapInPage(path) {
    var res = withSitePage(function(browser) {
        return runInPage(browser, chapterPageScript, { path: path });
    }, true);
    if (!res || res.error || !res.html) {
        Console.log("[69sh] chap decrypt failed path=" + path + " err=" + (res ? res.error : "none")
            + (res && res.title ? " title=" + res.title : ""));
        return null;
    }
    // Console.log("[69sh] chap decrypt ok encrypted=" + !!res.encrypted + " ms=" + res.ms);
    return Html.parse('<div id="nr1">' + res.html + '</div>');
}

// Chapter text is encrypted: #nr1 holds <div id="_xxxx" data-yyyy="<blob>"> plus a
// <noscript> notice, and an inline script decrypts it. Both names change per request.
// Runs in the WebView. Gets the chapter page by same-origin XHR, puts
// its #nr1 into this page, runs the inline script that names the encrypted div,
// and waits for readable text.
function chapterPageScript(req, done) {
    var NOTICE = "請開啟 JavaScript";
    function work(html) {
        var page = new DOMParser().parseFromString(html, "text/html");
        var nr1 = page.getElementById("nr1");
        if (!nr1) return done({ error: "no #nr1", title: page.title });
        var box = nr1.querySelector("div[id]");
        var code = "";
        if (box && box.id) {
            var scripts = page.querySelectorAll("script:not([src])");
            for (var i = 0; i < scripts.length; i++) {
                if (scripts[i].textContent.indexOf(box.id) >= 0) { code = scripts[i].textContent; break; }
            }
        }
        if (!code) return done({ html: nr1.innerHTML, ms: 0 });
        document.body.innerHTML = nr1.outerHTML;
        (new Function(code))();
        var t0 = Date.now();
        (function poll() {
            var el = document.getElementById("nr1");
            // innerText skips the hidden <noscript>; textContent would not
            var txt = el ? String(el.innerText != null ? el.innerText : "").trim() : "";
            if (txt && txt.indexOf(NOTICE) < 0) return done({ html: el.innerHTML, encrypted: true, ms: Date.now() - t0 });
            if (Date.now() - t0 > 6000) return done({ error: "decrypt timeout", title: page.title });
            setTimeout(poll, 100);
        })();
    }
    try {
        var x = new XMLHttpRequest();
        x.open("GET", req.path, true);
        x.timeout = 10000;
        x.onerror = x.ontimeout = function() { done({ error: "request failed" }); };
        x.onload = function() {
            try {
                if (x.status !== 200) return done({ error: "status " + x.status });
                work(x.responseText);
            } catch (e) { done({ error: String(e) }); }
        };
        x.send();
    } catch (e) {
        done({ error: String(e) });
    }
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
        browser.block(_BLOCK_ADS.concat(_BLOCK_HEAVY));
        browser.launch(url, t);
        doc = waitForCfBrowser(browser, 12000);
        if (doc && !isCfChallengeText(doc.text() + "") && isValid69shDoc(doc, url)) {
            extractCookiesFromBrowser(browser);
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
    var doc = fetchFast(url);
    if (doc) return doc;
    return fetchBrowserCF(url);
}

function fetchCF(url) {
    return fetchCFOnce(url);
}

// ============ Run JS inside a site page ============
// The WebView keeps the app's own User-Agent, so a captcha passed in the app
// browser has a chance to count here too.

// Opens one light site page, hands the browser to work(browser), then closes it.
// noWait skips the global gap (chapters: the app paces those) but still records it.
function withSitePage(work, noWait) {
    if (noWait) markGlobalFetch(); else globalFetchWait();
    var browser = Engine.newBrowser();
    try {
        browser.block(_BLOCK_ADS.concat(_BLOCK_HEAVY));
        browser.launch(BASE_URL + "/DMCA.html", 8000);
        return work(browser);
    } catch (e) {
        Console.log("[69sh] site page failed: " + e);
    } finally {
        try { browser.close(); } catch (e2) {}
    }
    return null;
}

// Runs script(arg, done) in the page and waits for done(result). The script runs
// in the WebView, not in Rhino.
function runInPage(browser, script, arg) {
    var js = "(function(){var old=document.getElementById('_vb');if(old)old.remove();"
        + "function done(r){var t=document.createElement('textarea');t.id='_vb';"
        + "t.textContent=JSON.stringify(r);document.body.appendChild(t);}"
        + "try{(" + script.toString() + ")(" + JSON.stringify(arg) + ",done);}"
        + "catch(e){done({error:String(e)});}})();";
    browser.callJs(js, 500);
    for (var i = 0; i < 48; i++) {
        var out = browser.html().select("#_vb");
        if (out.size() > 0) return JSON.parse(out.text() + "");
        sleep(250);
    }
    return { error: "timeout" };
}

// Same-origin request made by the WebView. Returns a Jsoup doc, or null.
// Used where fetch() is blocked and opening the URL directly does not work.
function requestViaPage(path, body) {
    var res = withSitePage(function(browser) {
        globalFetchWait();
        return runInPage(browser, function(req, done) {
            var x = new XMLHttpRequest();
            x.open(req.body ? "POST" : "GET", req.path, true);
            x.timeout = 10000;
            if (req.body) x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
            x.onload = function() { done({ status: x.status, html: x.responseText }); };
            x.onerror = x.ontimeout = function() { done({ error: "request failed" }); };
            x.send(req.body);
        }, { path: path, body: body || null });
    });
    if (!res || res.status !== 200) {
        Console.log("[69sh] request failed path=" + path + " res=" + (res ? res.status || res.error : "none"));
        return null;
    }
    return Html.parse(res.html);
}

// Index pages carry no chapter hrefs: an inline script decodes them on a real tap.
// This runs in the WebView: it fetches one index page, runs that script against a
// copy of the list and records the URL each item opens.
function indexPageScript(req, done) {
    var x = new XMLHttpRequest();
    x.open("GET", req.path, true);
    x.timeout = 10000;
    x.onerror = x.ontimeout = function() { done({ error: "request failed" }); };
    x.onload = function() {
        var add = EventTarget.prototype.addEventListener;
        try {
            if (x.status !== 200) return done({ error: "status " + x.status });
            var page = new DOMParser().parseFromString(x.responseText, "text/html");
            var scripts = page.querySelectorAll("script:not([src])");
            var code = "";
            for (var i = 0; i < scripts.length; i++) {
                if (scripts[i].textContent.indexOf("isTrusted") >= 0) code = scripts[i].textContent;
            }
            var box = page.querySelector(".lb_mulu");
            if (!code || !box) return done({ error: "chapter script not found" });
            var pages = page.querySelectorAll("#indexselect-top option").length;
            document.body.innerHTML = box.outerHTML;

            var clicks = [];
            var opened = "";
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
                if (!opened) return done({ error: "no url for item " + k });
                list.push({ name: el.textContent.trim(), url: opened });
            }
            done({ list: list, pages: pages });
        } catch (e) {
            EventTarget.prototype.addEventListener = add;
            done({ error: String(e) });
        }
    };
    x.send();
}

// Reads index pages of one book in a single WebView. onlyPage limits it to that
// page. Returns [{name, url}] with site-relative urls, or null if any page fails:
// a partial chapter list would look complete to the reader.
function readChapters(bookId, onlyPage) {
    return withSitePage(function(browser) {
        var all = [];
        var first = onlyPage || 1;
        var last = first;
        for (var p = first; p <= last; p++) {
            var path = "/indexlist/" + bookId + "/" + (p > 1 ? p + "/" : "");
            globalFetchWait();
            var res = runInPage(browser, indexPageScript, { path: path });
            if (!res.list || res.list.length === 0) {
                Console.log("[69sh] index page " + p + " failed: " + (res.error || "empty"));
                return null;
            }
            all = all.concat(res.list);
            if (!onlyPage && p === 1 && res.pages > 1) last = res.pages;
            // Console.log("[69sh] index page " + p + "/" + last + " chapters=" + all.length);
        }
        return all;
    });
}
