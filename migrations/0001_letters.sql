-- One row for each letter. Your own system adds rows, and the Worker mails them.
CREATE TABLE letters (
  id TEXT PRIMARY KEY,              -- your own number, such as INV-1042. The same one is never mailed twice.
  name TEXT NOT NULL,
  line1 TEXT NOT NULL,
  line2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  zip TEXT NOT NULL,
  text TEXT NOT NULL,               -- the letter, from "Dear …" on
  status TEXT NOT NULL DEFAULT 'waiting', -- waiting, held, then what USPS says: paid, printed, mailed, in_transit, delivered, returned
  mail_id TEXT,
  tracking_number TEXT,
  note TEXT                         -- why a letter is held, and the link to look at it
);
