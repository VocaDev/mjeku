// One of a few answers, as a full-width row: a bigger target than a segmented control, and long answers fit.
import { Icon, Row } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { useColors } from '@/theme';

export function ChoiceRow({ label, chosen, onPress }: { label: string; chosen: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Row
      leading={<Icon ios={chosen ? 'largecircle.fill.circle' : 'circle'} md={chosen ? 'radio_button_checked' : 'radio_button_unchecked'}
        size={24} color={chosen ? c.greenText : c.secondary} />}
      title={label}
      accessibilityRole="radio"
      accessibilityLabel={chosen ? `${label}, e zgjedhur` : label}
      onPress={() => {
        haptic.tick();
        onPress();
      }}
    />
  );
}
