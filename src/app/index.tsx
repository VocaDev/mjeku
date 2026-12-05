// "/": everyone starts in their own area. Without an account that is the patient app, as a guest.
// The route guards also send people here when their area closes (a staff account signs in or out).
import { Redirect } from 'expo-router';

import { useAuth } from '@/auth/AuthContext';

export default function Start() {
  const { user } = useAuth();
  return <Redirect href={user ? `/${user.role}` : '/patient'} />;
}
