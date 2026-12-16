load("config.js");

function execute() {
    return Response.success([
        { title: "PC Library", input: BASE_URL + "/books", script: "gen.js" }
    ]);
}
