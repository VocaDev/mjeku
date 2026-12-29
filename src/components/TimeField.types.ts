export type TimeFieldProps = {
  /** "08:00" */
  value: string;
  onChange: (next: string) => void;
  /** What the time is for, for screen readers: "Ora e parë". */
  label: string;
};
