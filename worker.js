export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let needsRedirect = false;

    if (url.hostname === "www.clipforai.app") {
      url.hostname = "clipforai.app";
      url.protocol = "https:";
      needsRedirect = true;
    } else if (url.hostname === "clipforai.app" && url.protocol === "http:") {
      url.protocol = "https:";
      needsRedirect = true;
    }

    if (request.method === "GET" || request.method === "HEAD") {
      let pathname = url.pathname.replace(/\/{2,}/g, "/");

      if (pathname.length > 1 && pathname.endsWith("/")) {
        pathname = pathname.replace(/\/+$/, "") || "/";
      }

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

    const response = await env.ASSETS.fetch(request);
    const contentType = response.headers.get("content-type") || "";
    if (
      (request.method === "GET" || request.method === "HEAD") &&
      response.status === 200 &&
      contentType.toLowerCase().includes("text/html")
    ) {
      const headers = new Headers(response.headers);
      const canonical = `https://clipforai.app${url.pathname}`;
      headers.set("Link", `<${canonical}>; rel="canonical"`);
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return response;
  },
};
