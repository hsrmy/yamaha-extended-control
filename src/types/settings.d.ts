/** Settings shared by every key, as the Property Inspector's text fields store them. */
export type GlobalSettings = {
  ipAddress: string;
  /** Unset until something is typed in the field. */
  port?: string;
};
