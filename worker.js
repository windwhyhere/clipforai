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
      if (pathname === "/index.html") {
        pathname = "/";
      } else if (pathname.endsWith("/index.html")) {
        pathname = pathname.slice(0, -"/index.html".length) || "/";
      } else if (pathname.endsWith(".html")) {
        pathname = pathname.slice(0, -".html".length) || "/";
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
