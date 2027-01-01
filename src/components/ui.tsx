// The component kit. Screens import everything from here: `import { Group, Row } from '@/components/ui'`.
// What each component is for, its props and an example: docs/KOMPONENTET.md.
export { BrandMark, Icon, type IconName } from './ui/icon';
export { AboveKeyboard } from './ui/keyboard';
export { Screen, SheetBody } from './ui/layout';
export { Body, Footnote, Meta, SectionTitle, Title, TITLE } from './ui/text';
export { useWordFit } from './ui/fit';
export { NowBlock, TopBar, type BlockAction } from './ui/block';
export { CountRow, Group, GroupCell, Row, RowTime, Section, SwitchRow, ValueRow, type RowProps } from './ui/group';
export { Button, ButtonPair, HeaderAction, type ButtonVariant, type Tone } from './ui/button';
export {
  dayItem, DayStrip, FilterBar, FilterButton, FilterTabs, Segmented, SlotGrid, SlotRow, Stepper, type DayItem, type FilterTab,
} from './ui/choice';
export { SearchField } from './ui/search-field';
export { DayBar, type DayBarSlot, type DayBarState } from './ui/day-bar';
export { FormIcon } from './ui/form-icon';
export { formKey, formLabel, type FormKey } from './ui/forms';
export { Ground } from './ui/ground';
export { Avatar, initials } from './ui/picture';
export { distanceLabel, rxLabel, shortPharmacy } from './ui/words';
export { statusColor, StatusText, type StatusTone } from './ui/status-text';
export { EmptyState, ErrorState, LoadingRows, Notice, OfflineNote } from './ui/states';
export { ProgressBar } from './ui/progress-bar';
export { CAN_DRAW_QR, QrCode } from './ui/qr-code';
export { TicketFrame, TicketScreen, ticketState, type Offer, type TicketState } from './ui/ticket-screen';

// Old names, for screens that were not rebuilt yet.
export {
  BigNumber, Card, Chip, Divider, Empty, Eyebrow, LinkText, ListRow, LOW_STOCK_MAX, MedLabel, Muted, Pill, Skeleton, Stat,
  stockLabel, StockPill,
} from './ui/legacy';
