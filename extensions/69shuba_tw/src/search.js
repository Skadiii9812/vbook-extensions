load('config.js');

function execute(key, page) {
    if (!page) page = '1';

    var doc = requestViaPage("/search/", "searchkey=" + encodeURIComponent(key) + "&searchtype=all");

    if (doc) {
        let list = [];
        let items = doc.select("table.list-item");

        for (let i = 0; i < items.size(); i++) {
            let item = items.get(i);

            let titleEl = item.select("div.article a").first();
            let imgEl = item.select("img").first();
            let authorEl = item.select("p.fs12.gray span.mr15").first();
            let introEl = item.select("div.article a").last();

            if (titleEl && imgEl) {
                let name = titleEl.text().trim() + "";
                let link = titleEl.attr("href") + "";
                let cover = imgEl.attr("src") + "";
                if (cover && cover.indexOf("//") === 0) cover = "https:" + cover;
                let author = authorEl ? (authorEl.text() + "").replace(/作者[:：]/, "").trim() : "";
                let description = introEl ? (introEl.text() + "").trim() : "";

                if (link.indexOf("/") === 0) {
                    link = BASE_URL + link;
                }

                list.push({
                    name: name,
                    link: link,
                    cover: cover,
                    description: author ? author : description,
                    host: BASE_URL
                });
            }
        }

        return Response.success(list);
    }

    return cfSessionError();
}
