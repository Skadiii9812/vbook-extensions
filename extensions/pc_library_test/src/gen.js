load("config.js");

function execute(url, page) {
    var books = getJson(url);
    if (!books) return Response.error("PC server not reachable");
    return Response.success(books.map(function (b) {
        return { name: b.name, link: b.link, description: b.author, host: BASE_URL };
    }));
}
