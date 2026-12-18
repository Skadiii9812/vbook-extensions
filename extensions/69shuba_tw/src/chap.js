load('libs.js');
load('config.js');

function execute(url) {
    var t0 = Date.now();
    url = url.replace("http://", "https://");
    // Console.log("[CHAP] start: " + url);

    var doc = fetchChapCF(url);

    if (!doc) {
        Console.log("[CHAP] fetch fail ms=" + (Date.now() - t0));
        return Response.error(_CF_ERR);
    }

    doc.select(".hide720, .ads, .txtinfo, .reader-ad, script, noscript").remove();

    var content = doc.select("#nr1").html() + "";

    if (!content || content.trim().length === 0) {
        Console.log("[CHAP] empty #nr1 ms=" + (Date.now() - t0));
        return Response.error("Chapter content not found");
    }
    // Encrypted text that was not decrypted leaves only the blob div (noscript notice
    // removed above): never return it, or the site's notice, as chapter text.
    var visible = (doc.select("#nr1").text() + "").trim();
    if (visible.length === 0 || content.indexOf("請開啟 JavaScript") >= 0) {
        Console.log("[CHAP] still encrypted ms=" + (Date.now() - t0));
        return Response.error("Chapter is encrypted and could not be decrypted. Retry, or open 69shuba.tw in the app browser");
    }

    content = content
        .replace(/&nbsp;/g, " ")
        .replace(/\(本章完\)/g, "")
        .replace(/（本章完）/g, "")
        .replace(/69書吧/g, "")
        .replace(/69书吧/g, "")
        .replace(/www\.69shuba\.tw/g, "")
        .replace(/<p>.*?69shuba.*?<\/p>/g, "")
        .replace(/<br\s*\/?>|\n/g, "<br><br>");

    // Console.log("[CHAP] ok len=" + content.length + " ms=" + (Date.now() - t0));
    return Response.success(content);
}
