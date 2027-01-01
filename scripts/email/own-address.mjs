// Our own address out of the saved setting GMAIL_USER. A word was once saved in front of it: Gmail let us send
// all the same, but the mailbox did not open (1 Jan 2027). Everything that writes to or from ourselves uses this.
export const ownAddress = (saved) => (String(saved || '').match(/[^\s<>"']+@[^\s<>"']+/) || [''])[0];
