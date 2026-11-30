import { usePatient } from '@/auth/AuthContext';
import { LoginRequired } from '@/components/LoginRequired';
import NotificationsScreen, { NotificationsHeader } from '@/components/NotificationsScreen';

export default function PatientNotifications() {
  if (usePatient()) return <NotificationsScreen />;
  return (
    <>
      <NotificationsHeader role="patient" />
      <LoginRequired reason="notifications" />
    </>
  );
}
