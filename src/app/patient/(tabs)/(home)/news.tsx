import { router } from 'expo-router';

import { NewsFeed } from '@/components/NewsFeed';

export default function PatientNews() {
  return <NewsFeed onBack={() => router.canGoBack() ? router.back() : router.replace('/patient/(tabs)/(home)')} />;
}
