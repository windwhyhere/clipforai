const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

async function handleCreemLicenseActivate(request, env) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405);
  }
  const apiKey = String((env && env.CREEM_API_KEY) || "").trim();
  if (!apiKey) {
    return jsonResponse(
      { ok: false, error: "License server is not configured yet. Please contact goodabear6@gmail.com." },
      503
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400);
  }

  const key = String((body && body.key) || "").trim();
  const instanceName = String((body && body.instance_name) || "ClipForAI Chrome").trim().slice(0, 80);
  if (!key || key.length < 6) {
    return jsonResponse({ ok: false, error: "Missing or invalid license key." }, 400);
  }

  const apiBase = String((env && env.CREEM_API_BASE) || "https://api.creem.io").replace(/\/+$/, "");
  const resp = await fetch(`${apiBase}/v1/licenses/activate`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      key,
      instance_name: instanceName,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data.status === "disabled" || data.status === "expired") {
    return jsonResponse(
      {
        ok: false,
        error: String(data.message || data.error || "License key could not be activated."),
      },
      resp.status >= 400 && resp.status < 500 ? 400 : 502
    );
  }

  return jsonResponse({
    ok: true,
    activated: true,
    provider: "creem",
    instance_id: String((data.instance && data.instance.id) || data.instance_id || ""),
    status: String(data.status || "active"),
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/license/activate") {
      return handleCreemLicenseActivate(request, env);
    }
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
