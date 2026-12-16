load("config.js");

function execute(url) {
    var chapter = getJson(url);
    if (!chapter) return Response.error("PC server not reachable");
    return Response.success(chapter.content);
}
