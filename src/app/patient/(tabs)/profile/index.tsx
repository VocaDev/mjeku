import { usePatient } from '@/auth/AuthContext';
import { GuestProfile } from '@/components/GuestProfile';
import { ProfileScreen } from '@/components/ProfileScreen';

export default function PatientProfile() {
  return usePatient() ? <ProfileScreen /> : <GuestProfile />;
}
