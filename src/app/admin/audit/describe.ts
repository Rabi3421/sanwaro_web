const labels: Record<string, string> = {
  'auth.login_otp': 'signed in with OTP',
  'auth.signup_otp': 'created an account',
  'auth.login_password': 'signed in with password',
  'auth.login_failed': 'failed a password sign in',
  'auth.login_blocked': 'was blocked (suspended)',
  'auth.activated': 'activated their owner account',
  'application.submitted': 'submitted a salon application',
  'application.resubmitted': 'resubmitted a salon application',
  'application.claimed': 'started reviewing an application',
  'application.approved': 'approved a salon',
  'application.rejected': 'rejected an application',
  'application.changes_requested': 'asked for changes on an application',
  'admin.created': 'was made an admin',
  'pay.recorded': 'recorded a staff payment',
  'pay.voided': 'voided a staff payment',
  'service.added': 'added a service',
  'service.updated': 'edited a service',
  'service.hidden': 'hid a service',
  'service.shown': 'put a service back on the menu',
  'service.deleted': 'deleted a service',
  'salon.updated': 'updated the salon profile',
  'customer.updated': 'updated a customer',
};

export function describeAction(action: string): string {
  return labels[action] ?? action;
}
