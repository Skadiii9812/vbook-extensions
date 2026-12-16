load('libs.js');
load('config.js');

// toc.js reads every index page in one paced session, so there is one entry here
// and no request is needed.
function execute(url) {
    url = (url || "").replace("http://", "https://");
    var id = url.match(/\/(?:book|txt|indexlist)\/(\d+)/);
    if (!id) return Response.error("Unknown book URL: " + url);
    return Response.success([BASE_URL + "/indexlist/" + id[1] + "/"]);
}
