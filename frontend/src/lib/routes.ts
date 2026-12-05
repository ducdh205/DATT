/** Where each role lands after logging in or registering. */
export function homeFor(role: string): string {
  return role === 'host' ? '/host/bookings' : role === 'admin' ? '/admin/approvals' : '/'
}

/** The room search page (grid + filters). The home page is the landing page. */
export const SEARCH_PATH = '/tim-phong'
