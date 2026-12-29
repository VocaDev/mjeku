// Placeholder until the real scanner arrives with the pharmacy screens (same name and props). It only says that scanning
// isn't available yet. Render it only while it is open.
import { Modal, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui';
import { space, useColors } from '@/theme';

export type ScannerProps = {
  mode: 'qr' | 'barcode';
  /** Return a sentence to refuse the code: it is shown, and scanning goes on. */
  onScan: (text: string) => void | string | Promise<void | string>;
  onClose: () => void;
  onType?: () => void;
};

export function Scanner({ mode, onClose }: ScannerProps) {
  const c = useColors();
  return (
    <Modal visible animationType="none" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.page }}>
        <View style={{ padding: space[20] }}>
          <EmptyState title="Skanimi ende nuk punon" text={mode === 'barcode' ? 'Shkruaje emrin e barit te kërkimi.' : 'Shkruaje kodin me 4 shifra.'}
            actionLabel="Mbyll" onAction={onClose} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
