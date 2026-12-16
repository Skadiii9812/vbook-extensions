load("config.js");

function execute(url) {
    var chapters = getJson(url.replace(/\/+$/, "") + "/toc");
    if (!chapters) return Response.error("PC server not reachable");
    return Response.success(chapters.map(function (c) {
        return { name: c.name, url: c.url, host: BASE_URL };
    }));
}
