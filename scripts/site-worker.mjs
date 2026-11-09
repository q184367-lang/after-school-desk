import { handleSiteApi } from "../server/site-api.mjs";
import { assets } from "../dist/site-assets.mjs";
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleSiteApi(request, env);
    if (!["GET", "HEAD"].includes(request.method))
      return new Response("Method Not Allowed", { status: 405 });
    const asset =
      assets[url.pathname] ||
      (!url.pathname.split("/").pop().includes(".")
        ? assets["/index.html"]
        : null);
    if (!asset) return new Response("Not Found", { status: 404 });
    const bytes = Uint8Array.from(atob(asset.body), (c) => c.charCodeAt(0));
    return new Response(request.method === "HEAD" ? null : bytes, {
      headers: {
        "Content-Type": asset.contentType,
        "Cache-Control": url.pathname.startsWith("/assets/")
          ? "public, max-age=31536000, immutable"
          : "no-cache",
      },
    });
  },
};
