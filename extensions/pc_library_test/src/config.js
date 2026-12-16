var BASE_URL = "http://192.168.50.26:8090";
try {
    if (CONFIG_URL) {
        BASE_URL = CONFIG_URL;
    }
} catch (e) {}

function getJson(url) {
    var path = url.replace(/^https?:\/\/[^\/]+/, "").replace(/\/+$/, "");
    Console.log("[PC] GET " + BASE_URL + path);
    var res = fetch(BASE_URL + path);
    if (!res.ok) {
        Console.log("[PC] status " + res.status);
        return null;
    }
    return res.json();
}
