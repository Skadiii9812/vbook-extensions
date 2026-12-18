load('libs.js');
load('config.js');

function execute(url) {
    var t0 = Date.now();
    // Console.log("[TOC] start: " + url);

    var m = (url || "").match(/\/(?:book|txt|indexlist)\/(\d+)(?:\/(\d+))?/);
    if (!m) return Response.error("Unknown book URL: " + url);

    var chapters = readChapters(m[1], m[2] ? parseInt(m[2], 10) : 0);
    if (!chapters) {
        Console.log("[TOC] failed ms=" + (Date.now() - t0));
        return cfSessionError();
    }

    var list = [];
    for (var i = 0; i < chapters.length; i++) {
        var link = chapters[i].url + "";
        if (link.indexOf("/") === 0) link = BASE_URL + link;
        list.push({ name: chapters[i].name + "", url: link, host: BASE_URL });
    }
    // Console.log("[TOC] chapters: " + list.length + " ms=" + (Date.now() - t0));
    return Response.success(list);
}
