import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import NotificationsScreen from '@/components/NotificationsScreen';

export default function PatientNotifications() {
  return usePatient() ? <NotificationsScreen /> : <LoginRequired reason="notifications" />;
}
