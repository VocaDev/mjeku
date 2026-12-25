// Shown instead of the app when Supabase mode is on but its two variables are missing or wrong.
import { ScrollView, StyleSheet, Text } from 'react-native';

import { makeStyles, space, sys, type } from '@/theme';

export function ConfigProblem({ text }: { text: string }) {
  const st = useStyles();
  return (
    <ScrollView style={st.page} contentContainerStyle={st.content} contentInsetAdjustmentBehavior="automatic">
      <Text style={st.title} accessibilityRole="header">Lidhja me serverin nuk është konfiguruar</Text>
      <Text style={st.body} selectable>{text}</Text>
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.paper },
  content: { flexGrow: 1, justifyContent: 'center', padding: space[24], gap: space[12] },
  title: { ...type.body, ...sys.bold, color: c.ink },
  body: { ...type.body, color: c.ink },
}));
