import { NotificationsButton } from '@/components/NotificationsButton';
import { TabStack } from '@/components/nav';

export default function Layout() {
  return <TabStack title="Të miat" right={() => <NotificationsButton />} />;
}
