/** Where each role lands after logging in or registering. */
export function homeFor(role: string): string {
  if (role === 'host') return '/host'
  if (role === 'admin') return '/admin'
  return '/'
}

/** The room search page (grid + filters). The home page is the landing page. */
export const SEARCH_PATH = '/tim-phong'

/** Host and admin pages: wider, with a one-line footer and a small Đức button that does not cover the tables. */
export const isWorkArea = (pathname: string) => /^\/(host|admin)(\/|$)/.test(pathname)
