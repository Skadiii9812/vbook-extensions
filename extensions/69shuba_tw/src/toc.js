load('libs.js');
load('config.js');

function execute(url) {
    var t0 = Date.now();
    Console.log("[TOC] start: " + url);

    var indexUrl = resolveIndexUrl(url);
    var chapters = readIndexChapters(indexUrl);
    if (!chapters) {
        Console.log("[TOC] failed to load indexlist ms=" + (Date.now() - t0));
        return cfSessionError();
    }

    var list = [];
    for (var i = 0; i < chapters.length; i++) {
        var link = chapters[i].url + "";
        if (link.indexOf("/") === 0) link = BASE_URL + link;
        list.push({ name: chapters[i].name + "", url: link, host: BASE_URL });
    }
    Console.log("[TOC] chapters: " + list.length + " ms=" + (Date.now() - t0));
    return Response.success(list);
}
