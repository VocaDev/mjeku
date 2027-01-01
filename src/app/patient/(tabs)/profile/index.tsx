import { usePatient } from '@/auth/AuthContext';
import { GuestProfile } from '@/components/GuestProfile';
import { ProfileScreen } from '@/components/ProfileScreen';
import { StockAlertsSettings } from '@/components/StockAlertsSettings';

export default function PatientProfile() {
  return usePatient() ? <ProfileScreen><StockAlertsSettings /></ProfileScreen> : <GuestProfile />;
}
