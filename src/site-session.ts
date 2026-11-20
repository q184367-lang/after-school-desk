export const siteSignInPath = "/signin-with-chatgpt?return_to=%2F";

export function isLocalWorkbench() {
  const hostname = globalThis.location?.hostname;
  return hostname === "127.0.0.1" || hostname === "localhost";
}

export class SiteSessionExpired extends Error {
  constructor() {
    super("工作台登录状态已失效，请重新登录");
  }
}

export function checkSiteSession(response: Response) {
  if (
    !isLocalWorkbench() &&
    (response.status === 401 || response.type === "opaqueredirect")
  )
    throw new SiteSessionExpired();
}
