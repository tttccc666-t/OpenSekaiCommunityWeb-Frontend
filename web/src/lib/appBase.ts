/**
 * The same immutable build can be reviewed at /next/ and served at the site root.
 * Asset URLs keep Vite's /next/ base so old tabs can still load hashed chunks;
 * the router's navigation base follows the page which loaded this document.
 * The reverse proxy owns the eventual /next/... -> /... redirect.
 */
export function applicationHistoryBase(pathname: string, assetBase: string): string {
  if (assetBase === '/next/' && (pathname === '/next' || pathname.startsWith('/next/')))
    return '/next/';
  return '/';
}
