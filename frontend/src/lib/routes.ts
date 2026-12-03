/** Where each role lands after logging in or registering. */
export function homeFor(role: string): string {
  return role === 'host' ? '/host/bookings' : role === 'admin' ? '/admin/approvals' : '/'
}
