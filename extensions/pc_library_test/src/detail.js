load("config.js");

function execute(url) {
    var book = getJson(url);
    if (!book) return Response.error("PC server not reachable");
    return Response.success({
        name: book.name,
        author: book.author,
        description: book.description,
        ongoing: book.ongoing,
        host: BASE_URL
    });
}
