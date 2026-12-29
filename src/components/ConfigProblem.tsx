// Shown instead of the app when Supabase mode is on but its two variables are missing or wrong.
import { ScrollView, StyleSheet } from 'react-native';

import { Body, Title } from '@/components/ui';
import { makeStyles, space } from '@/theme';

export function ConfigProblem({ text }: { text: string }) {
  const st = useStyles();
  return (
    <ScrollView style={st.page} contentContainerStyle={st.content} contentInsetAdjustmentBehavior="automatic">
      <Title>Lidhja me serverin nuk është konfiguruar</Title>
      <Body>{text}</Body>
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.page },
  content: { flexGrow: 1, justifyContent: 'center', padding: space[24], gap: space[12] },
}));
