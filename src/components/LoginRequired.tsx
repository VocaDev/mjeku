// What a guest sees on a screen that needs an account: why, and the two ways in.
import { GATE_REASONS, openLogin, openRegister, type GateReason } from '@/auth/gate';
import { Button, Empty, Screen, SheetBody } from '@/components/ui';

/** `sheet`: for the screens shown as a bottom sheet (reserve, book). */
export function LoginRequired({ reason, sheet }: { reason: GateReason; sheet?: boolean }) {
  const Body = sheet ? SheetBody : Screen;
  return (
    <Body>
      <Empty
        title={GATE_REASONS[reason]}
        text="Barnat, barnatoret dhe mjekët i shfleton pa llogari. Për këtë hap të duhet një llogari."
      />
      <Button label="Hyr" onPress={() => openLogin(reason)} />
      <Button label="Regjistrohu" variant="ghost" onPress={openRegister} />
    </Body>
  );
}
