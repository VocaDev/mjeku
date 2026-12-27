// The component kit. Screens import everything from here: `import { Group, Row } from '@/components/ui'`.
// What each component is for, its props and an example: docs/KOMPONENTET.md.
export { BrandMark, Icon, type IconName } from './ui/icon';
export { Screen, SheetBody } from './ui/layout';
export { Body, Footnote, Meta, SectionTitle, Title } from './ui/text';
export { FocusRow, Group, GroupCell, HeroCard, Row, Section, SwitchRow, ValueRow, type RowProps } from './ui/group';
export { Button, ButtonPair, HeaderAction, type ButtonVariant, type Tone } from './ui/button';
export { dayItem, DayStrip, FilterBar, FilterButton, Segmented, SlotGrid, SlotRow, Stepper, type DayItem } from './ui/choice';
export { SearchField } from './ui/search-field';
export { Avatar, initials, PackThumb } from './ui/picture';
export { statusColor, StatusText, type StatusTone } from './ui/status-text';
export { EmptyState, ErrorState, LoadingRows, Notice, OfflineNote } from './ui/states';
export { ProgressBar, Stamp } from './ui/ticket';

// Old names, for screens that were not rebuilt yet.
export {
  BigNumber, Card, Chip, Divider, Empty, Eyebrow, LinkText, ListRow, LOW_STOCK_MAX, MedLabel, Muted, Pill, Skeleton, Stat,
  stockLabel, StockPill,
} from './ui/legacy';
