export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let needsRedirect = false;

    if (url.hostname === "www.clipforai.app") {
      url.hostname = "clipforai.app";
      url.protocol = "https:";
      needsRedirect = true;
    }

    if (request.method === "GET" || request.method === "HEAD") {
      let pathname = url.pathname;
      if (/^\/index\.html$/i.test(pathname)) {
        pathname = "/";
      } else if (/\/index\.html$/i.test(pathname)) {
        pathname = pathname.replace(/\/index\.html$/i, "") || "/";
      } else if (/\.html$/i.test(pathname)) {
        pathname = pathname.replace(/\.html$/i, "") || "/";
      }

      if (pathname.length > 1 && pathname.endsWith("/")) {
        pathname = pathname.replace(/\/+$/, "") || "/";
      }

      if (pathname !== url.pathname) {
        url.pathname = pathname;
        needsRedirect = true;
      }
    }

    if (needsRedirect) {
      return Response.redirect(url.toString(), 301);
    }

    return env.ASSETS.fetch(request);
  },
};
